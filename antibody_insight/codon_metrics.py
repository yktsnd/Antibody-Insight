"""Whole-CDS codon indices with fixed, traceable offline references."""
import hashlib
import json
import math
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

from Bio import __version__ as biopython_version
from Bio.Data import CodonTable
from Bio.Seq import Seq


REFERENCE_PATH = Path(__file__).with_name("data") / "codon_references.json"
METHOD_VERSION = ("CAI-Sharp-Li-1987-relative-adaptiveness-v1; "
                  "tAI-dos-Reis-2004-optimized-eukaryotic-v1; GC-whole-CDS-v1")
SOFTWARE_VERSION = "Antibody Insight codon metrics 1 · Biopython " + biopython_version
S_VALUES = {"G:T": 0.41, "I:C": 0.28, "I:A": 0.9999, "T:G": 0.68}
INOSINE_A34_ISOTYPES = {"Ala", "Arg", "Ile", "Leu", "Pro", "Ser", "Thr", "Val"}
AA_NAMES = {
    "Ala": "A", "Arg": "R", "Asn": "N", "Asp": "D", "Cys": "C",
    "Gln": "Q", "Glu": "E", "Gly": "G", "His": "H", "Ile": "I",
    "Leu": "L", "Lys": "K", "Met": "M", "Phe": "F", "Pro": "P",
    "Ser": "S", "Thr": "T", "Trp": "W", "Tyr": "Y", "Val": "V",
}
COMPLEMENT = {"A": "T", "C": "G", "G": "C", "T": "A"}
TABLE = CodonTable.unambiguous_dna_by_id[1]


@lru_cache(maxsize=1)
def _reference_asset():
    raw = REFERENCE_PATH.read_bytes()
    data = json.loads(raw.decode("utf-8"))
    if data.get("format") != "antibody-insight-codon-references/1":
        raise ValueError("The bundled codon reference package is not supported.")
    for profile in data.get("profiles", {}).values():
        checksum = profile.get("profile_sha256")
        basis = {key: value for key, value in profile.items() if key != "profile_sha256"}
        actual = hashlib.sha256(json.dumps(basis, sort_keys=True, separators=(",", ":")).encode("utf-8")).hexdigest()
        if checksum != actual:
            raise ValueError("The bundled codon reference checksum does not match its contents.")
    return data


def reference(host):
    if host not in {"human", "mouse"}:
        raise ValueError("Choose the human or mouse reference.")
    return _reference_asset()["profiles"][host]


def _codon_sequence(detail, feature_index):
    if detail.get("kind") != "DNA":
        raise ValueError("Select a registered DNA component.")
    features = detail.get("features", [])
    if type(feature_index) is not int or not 0 <= feature_index < len(features):
        raise ValueError("Select an annotated CDS.")
    feature = features[feature_index]
    if feature.get("type") != "CDS":
        raise ValueError("The selected annotation is not a CDS.")
    coding = feature.get("coding")
    if not coding:
        reason = feature.get("translation_issue")
        raise ValueError("This CDS has no verified translation" + (": " + reason if reason else "."))
    if coding.get("table") != 1:
        raise ValueError("Codon indices currently require the verified standard nuclear genetic code (table 1).")
    if coding.get("partial_start"):
        raise ValueError("A partial 5′ CDS cannot be compared as a whole coding sequence.")
    protein = feature.get("translation")
    if not isinstance(protein, str) or not protein or any(aa not in TABLE.protein_alphabet for aa in protein):
        raise ValueError("The CDS translation is empty, ambiguous, or contains unsupported amino acids.")
    from . import imports

    codons = []
    for residue in range(1, len(protein) + 1):
        positions = imports.codon_positions(feature, residue)
        if len(positions) != 3:
            raise ValueError("The CDS does not map every translated residue to exactly three source bases.")
        codon = "".join(detail["seq"][position - 1] for position in positions).upper()
        if feature["parts"][0][2] == -1:
            codon = str(Seq(codon).complement())
        if len(codon) != 3 or set(codon) - set("ACGT"):
            raise ValueError("The CDS contains ambiguous or unavailable source bases.")
        translated = TABLE.forward_table.get(codon)
        if translated != protein[residue - 1]:
            raise ValueError("The source codon does not match the registered CDS translation.")
        codons.append(codon)
    if coding.get("terminal_stop", True):
        stop_positions = imports.codon_positions(feature, len(protein) + 1)
        if len(stop_positions) != 3:
            raise ValueError("The annotated terminal stop codon has no exact source mapping.")
        stop = "".join(detail["seq"][position - 1] for position in stop_positions).upper()
        if feature["parts"][0][2] == -1:
            stop = str(Seq(stop).complement())
        if stop not in TABLE.stop_codons:
            raise ValueError("The annotated terminal stop does not match the source DNA.")
    joined = "".join(codons)
    if str(Seq(joined).translate(table=1)) != protein:
        raise ValueError("The full CDS translation differs from its registered protein sequence.")
    return feature, coding, protein, codons


def feature_options(detail):
    options = []
    for index, feature in enumerate(detail.get("features", [])):
        if feature.get("type") != "CDS":
            continue
        row = {"index": index, "label": feature.get("label") or "CDS",
               "location": feature.get("location", ""), "length": len(feature.get("translation") or "")}
        try:
            _codon_sequence(detail, index)
        except ValueError as error:
            row.update(available=False, reason=str(error))
        else:
            row.update(available=True, reason="")
        options.append(row)
    return options


def analysis_identity(detail, feature_index, host):
    """Return the exact stored-result key after revalidating the annotated CDS."""
    _codon_sequence(detail, feature_index)
    profile = reference(host)
    sequence_hash = hashlib.sha256(detail["seq"].encode("ascii")).hexdigest()
    return {
        "component": detail["id"], "feature_index": feature_index, "host": host,
        "input_sha256": sequence_hash, "reference_sha256": profile["profile_sha256"],
        "method_version": METHOD_VERSION, "software_version": SOFTWARE_VERSION,
    }


def _cai(codons, reference_counts):
    by_amino_acid = defaultdict(list)
    for codon, amino_acid in TABLE.forward_table.items():
        by_amino_acid[amino_acid].append(codon)
    total_log = 0.0
    informative = 0
    for codon in codons:
        amino_acid = TABLE.forward_table[codon]
        synonymous = by_amino_acid[amino_acid]
        if len(synonymous) < 2:
            continue
        values = [reference_counts.get(item, 0) for item in synonymous]
        maximum = max(values)
        if maximum <= 0 or reference_counts.get(codon, 0) <= 0:
            raise ValueError(f"The selected CAI reference has no positive frequency for {codon}.")
        relative_adaptiveness = reference_counts[codon] / maximum
        total_log += math.log(relative_adaptiveness)
        informative += 1
    if informative == 0:
        return None
    return math.exp(total_log / informative)


def _pairing_penalty(anticodon_base, codon_base):
    if anticodon_base == "I":
        if codon_base == "T":
            return 0.0
        if codon_base == "C":
            return S_VALUES["I:C"]
        if codon_base == "A":
            return S_VALUES["I:A"]
        return None
    if (anticodon_base, codon_base) in (("G", "C"), ("T", "A"), ("C", "G"), ("A", "T")):
        return 0.0
    if (anticodon_base, codon_base) in (("G", "T"), ("T", "G")):
        return S_VALUES[anticodon_base + ":" + codon_base]
    return None


def _tai_weights(anticodon_counts):
    absolute = {}
    for codon, amino_acid in TABLE.forward_table.items():
        total = 0.0
        for anticodon, copy_number in anticodon_counts.items():
            if len(anticodon) != 3:
                continue
            # Anticodon is 5′→3′; its last two bases pair with codon bases 1–2.
            if anticodon[1] != COMPLEMENT[codon[1]] or anticodon[2] != COMPLEMENT[codon[0]]:
                continue
            penalty = _pairing_penalty(anticodon[0], codon[2])
            if penalty is not None:
                total += (1.0 - penalty) * copy_number
        absolute[codon] = total
    eligible = {codon: value for codon, value in absolute.items()
                if codon not in TABLE.stop_codons and codon != "ATG"}
    maximum = max(eligible.values(), default=0.0)
    if maximum <= 0:
        raise ValueError("The selected tAI reference contains no usable tRNA copy numbers.")
    weights = {codon: value / maximum for codon, value in eligible.items()}
    nonzero = [value for value in weights.values() if value > 0]
    zero_weight_fallback = math.exp(sum(math.log(value) for value in nonzero) / len(nonzero))
    zero_codons = []
    for codon, value in weights.items():
        if value == 0:
            weights[codon] = zero_weight_fallback
            zero_codons.append(codon)
    return weights, sorted(zero_codons)


def _tai(codons, weights):
    informative = [codon for codon in codons if codon != "ATG"]
    if not informative:
        return None
    return math.exp(sum(math.log(weights[codon]) for codon in informative) / len(informative))


def calculate(detail, feature_index, host):
    identity = analysis_identity(detail, feature_index, host)
    profile = reference(host)
    feature, coding, protein, codons = _codon_sequence(detail, feature_index)
    counts = Counter(codons)
    cai_counts = profile["codon_reference"]["codon_counts"]
    cai = _cai(codons, cai_counts)
    tai_weights, zero_codons = _tai_weights(profile["trna_reference"]["anticodon_counts"])
    tai = _tai(codons, tai_weights)
    total = len(codons)
    codon_rows = []
    for codon in sorted(TABLE.forward_table):
        codon_rows.append({"codon": codon, "amino_acid": TABLE.forward_table[codon],
                           "count": counts[codon], "per_1000": counts[codon] * 1000 / total})
    sequence = detail["seq"]
    sequence_hash = hashlib.sha256(sequence.encode("ascii")).hexdigest()
    profile_hash = profile["profile_sha256"]
    host_label = "Human" if host == "human" else "Mouse"
    assembly = "GRCh38/hg38" if host == "human" else "GRCm39/mm39"
    method = ("CAI: Sharp & Li 1987 geometric mean of synonymous relative adaptiveness; excludes stop, Met, and Trp; "
              "HIVE CoCoPUTs RefSeq genome-wide CDS counts. "
              "tAI: dos Reis et al. 2004 optimized eukaryotic s-values and geometric-mean zero-weight fallback; "
              "excludes stop and Met; GtRNAdb high-confidence genomic tRNA gene copies with the documented A34 inosine model. "
              "Standard nuclear genetic code 1.")
    conditions = (f"Host: {host_label} · CAI: RefSeq genome-wide (CoCoPUTs 537) · "
                  f"tAI: genomic tRNA copies (GtRNAdb R22 {assembly}) · genetic code 1 · whole CDS")
    feature_label = feature.get("label") or f"CDS {feature_index + 1}"
    return {
        "component": identity["component"], "feature_index": feature_index, "feature": feature_label,
        "region": feature.get("location", "whole annotated CDS"), "translation_length": len(protein),
        "codon_count": total, "terminal_stop_included": bool(coding.get("terminal_stop", True)),
        "host": host, "host_label": host_label, "assembly": assembly,
        "cai": cai, "tai": tai, "gc_percent": 100 * sum(c in "GC" for codon in codons for c in codon) / (3 * total),
        "codon_usage": codon_rows,
        "input": {"filename": detail["filename"], "source_sha256": detail["hash"],
                  "sequence_sha256": identity["input_sha256"], "feature_index": feature_index,
                  "feature_location": feature.get("location", ""), "strand": feature["parts"][0][2],
                  "codon_start_offset": coding["frame_offset"], "genetic_code": coding["table"]},
        "reference": {"profile_sha256": profile_hash,
                      "cai_source": profile["codon_reference"]["source"],
                      "cai_population": profile["codon_reference"]["population"],
                      "cai_object_id": profile["codon_reference"]["object_id"],
                      "cai_cds_count": profile["codon_reference"]["cds_count"],
                      "cai_source_sha256": profile["codon_reference"]["source_sha256"],
                      "cai_source_url": profile["codon_reference"]["source_url"],
                      "tai_source": profile["trna_reference"]["source"],
                      "tai_release": profile["trna_reference"]["release"],
                      "tai_assembly": profile["trna_reference"]["assembly"],
                      "tai_gene_count": profile["trna_reference"]["high_confidence_standard_amino_acid_genes"],
                      "tai_source_sha256": profile["trna_reference"]["source_sha256"],
                      "tai_source_url": profile["trna_reference"]["source_url"]},
        "method": method, "method_version": identity["method_version"],
        "software_version": identity["software_version"],
        "conditions": conditions, "source": "Antibody Insight sequence analysis",
        "zero_tai_weight_codons": zero_codons,
        "interpretation": "Reference-relative sequence indices; not measured expression, tRNA abundance, or a host-specific expression prediction.",
    }

\n