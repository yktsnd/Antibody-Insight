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
CAI_RECODE_METHOD_VERSION = "maximum-reference-frequency-synonym-v1"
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


def _require_profiles():
    if not REFERENCE_PATH.is_file():
        raise ValueError("Codon reference profiles are not included in this installation. "
                         "CAI, tAI and reference-based recoding require these profiles.")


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
    _require_profiles()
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
            _require_profiles()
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


def _codon_scores(codons, host):
    profile = reference(host)
    cai = _cai(codons, profile["codon_reference"]["codon_counts"])
    tai_weights, zero_codons = _tai_weights(profile["trna_reference"]["anticodon_counts"])
    tai = _tai(codons, tai_weights)
    gc_percent = 100 * sum(base in "GC" for codon in codons for base in codon) / (3 * len(codons))
    return {"cai": cai, "tai": tai, "gc_percent": gc_percent,
            "zero_tai_weight_codons": zero_codons}


def _known_cds_strand(detail, feature_index):
    features = detail.get("features", [])
    if type(feature_index) is not int or not 0 <= feature_index < len(features):
        raise ValueError("Select an annotated CDS.")
    feature = features[feature_index]
    parts = feature.get("parts", [])
    if feature.get("type") != "CDS" or not parts or any(
            not isinstance(part, (list, tuple)) or len(part) != 3 or part[2] not in {-1, 1}
            for part in parts):
        raise ValueError("Codon recoding needs a verified CDS with one known strand direction.")
    strands = {part[2] for part in parts}
    if len(strands) != 1:
        raise ValueError("Codon recoding needs a verified CDS with one known strand direction.")
    return next(iter(strands))


def _feature_sha256(feature):
    canonical = json.dumps(feature, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def propose_cai_recode(detail, feature_index, host):
    """Choose the highest-frequency synonymous codon at each verified CDS residue.

    This creates a transparent, reference-relative candidate. It is not an expression
    prediction. Source nucleotides outside translated codons, including start/frame
    offsets and a terminal stop, are left untouched.
    """
    strand = _known_cds_strand(detail, feature_index)
    identity = analysis_identity(detail, feature_index, host)
    feature, _coding, protein, codons = _codon_sequence(detail, feature_index)
    profile = reference(host)
    counts = profile["codon_reference"]["codon_counts"]
    synonymous = defaultdict(list)
    for codon, amino_acid in TABLE.forward_table.items():
        synonymous[amino_acid].append(codon)

    chosen = []
    changes = []
    from . import imports

    source_positions = set()
    for residue, codon in enumerate(codons, 1):
        amino_acid = protein[residue - 1]
        candidates = synonymous[amino_acid]
        best_count = max(counts.get(candidate, 0) for candidate in candidates)
        if best_count <= 0:
            raise ValueError(f"The selected reference has no positive frequency for {amino_acid} synonyms.")
        target = codon if counts.get(codon, 0) == best_count else min(
            candidate for candidate in candidates if counts.get(candidate, 0) == best_count)
        chosen.append(target)
        if target == codon:
            continue
        positions = imports.codon_positions(feature, residue)
        if len(positions) != 3 or len(set(positions)) != 3 or any(
                position in source_positions or not 1 <= position <= len(detail["seq"])
                for position in positions):
            raise ValueError("The CDS codons do not have unique, exact source-base coordinates.")
        source_positions.update(positions)
        changes.append({"residue": residue, "positions": positions, "before": codon, "after": target})

    after_cds = "".join(chosen)
    if not changes:
        raise ValueError("This CDS already uses a maximum-frequency synonymous codon at every position.")
    sequence = list(detail["seq"])
    for change in changes:
        for position, base in zip(change["positions"], change["after"], strict=True):
            sequence[position - 1] = base if strand == 1 else COMPLEMENT[base]
    after_sequence = "".join(sequence)
    after_detail = {**detail, "seq": after_sequence}
    after_feature, _after_coding, after_protein, after_codons = _codon_sequence(after_detail, feature_index)
    if after_protein != protein or after_codons != chosen:
        raise ValueError("The proposed codons did not preserve the exact annotated translation.")

    before_scores = _codon_scores(codons, host)
    after_scores = _codon_scores(after_codons, host)
    if after_scores["cai"] is not None and after_scores["cai"] + 1e-12 < (before_scores["cai"] or 0):
        raise ValueError("The selected synonymous codons did not improve the chosen CAI reference score.")
    changed_bases = sum(detail["seq"][position - 1] != after_sequence[position - 1]
                        for change in changes for position in change["positions"])
    profile_hash = profile["profile_sha256"]
    return {
        "type": "codon_recode", "feature_index": feature_index,
        "feature_label": feature.get("label") or f"CDS {feature_index + 1}",
        "feature_location": feature.get("location", ""),
        "feature_sha256": _feature_sha256(feature),
        "host": host, "host_label": "Human" if host == "human" else "Mouse",
        "reference_profile_sha256": profile_hash,
        "reference_source": profile["codon_reference"]["source"],
        "reference_population": profile["codon_reference"]["population"],
        "reference_object_id": profile["codon_reference"]["object_id"],
        "reference_cds_count": profile["codon_reference"]["cds_count"],
        "reference_source_sha256": profile["codon_reference"]["source_sha256"],
        "reference_source_url": profile["codon_reference"]["source_url"],
        "method_version": CAI_RECODE_METHOD_VERSION,
        "method": ("At every translated residue, select a synonymous codon with the maximum count in the "
                   "selected bundled RefSeq genome-wide CDS reference; retain the source codon on ties. "
                   "This maximizes the app's reference-relative CAI for this profile; it is not an expression prediction."),
        "before_cds": "".join(codons), "after_cds": after_cds,
        "codon_changes": changes, "changed_codons": len(changes), "changed_bases": changed_bases,
        "start": min(position for change in changes for position in change["positions"]),
        "end": max(position for change in changes for position in change["positions"]),
        "input_sequence_sha256": identity["input_sha256"],
        "protein_sha256": hashlib.sha256(protein.encode("ascii")).hexdigest(),
        "scores_before": before_scores, "scores_after": after_scores,
        "translation_sha256_before": hashlib.sha256(protein.encode("ascii")).hexdigest(),
        "translation_sha256_after": hashlib.sha256(after_protein.encode("ascii")).hexdigest(),
        "reason": (f"CAI-guided synonymous recoding · {('Human' if host == 'human' else 'Mouse')} "
                   "genome-wide RefSeq CDS reference; no expression prediction."),
    }


def replay_cai_recode(sequence, features, operation):
    """Replay and verify a saved codon recode against the current annotated CDS."""
    if not isinstance(operation, dict) or operation.get("method_version") != CAI_RECODE_METHOD_VERSION:
        raise ValueError("This saved codon recoding method is not supported.")
    host = operation.get("host")
    feature_index = operation.get("feature_index")
    if host not in {"human", "mouse"}:
        raise ValueError("The saved codon recoding has an unsupported reference host.")
    detail = {"kind": "DNA", "seq": sequence, "features": features}
    strand = _known_cds_strand(detail, feature_index)
    feature, _coding, protein, before_codons = _codon_sequence(detail, feature_index)
    sequence_sha256 = hashlib.sha256(sequence.encode("ascii")).hexdigest()
    protein_sha256 = hashlib.sha256(protein.encode("ascii")).hexdigest()
    if operation.get("input_sequence_sha256") != sequence_sha256:
        raise ValueError("The source sequence changed since this codon recoding was generated.")
    if operation.get("protein_sha256") != protein_sha256:
        raise ValueError("The source CDS translation changed since this codon recoding was generated.")
    feature_label = feature.get("label") or f"CDS {feature_index + 1}"
    if (operation.get("feature_label") != feature_label
            or operation.get("feature_location") != feature.get("location", "")
            or operation.get("feature_sha256") != _feature_sha256(feature)):
        raise ValueError("The annotated CDS changed since this codon recoding was generated.")
    if (operation.get("translation_sha256_before") != protein_sha256
            or operation.get("translation_sha256_after") != protein_sha256):
        raise ValueError("The saved codon recoding does not retain its verified translation hash.")
    if operation.get("before_cds") != "".join(before_codons):
        raise ValueError("The source CDS changed since this codon recoding was generated.")
    after_cds = operation.get("after_cds")
    if not isinstance(after_cds, str) or len(after_cds) != len(before_codons) * 3 or set(after_cds) - set("ACGT"):
        raise ValueError("The saved codon recoding does not contain a complete unambiguous CDS translation.")
    after_codons = [after_cds[index:index + 3] for index in range(0, len(after_cds), 3)]
    if len(after_codons) != len(before_codons) or any(
            TABLE.forward_table.get(before) != TABLE.forward_table.get(after)
            for before, after in zip(before_codons, after_codons, strict=True)):
        raise ValueError("The saved codon recoding changes the translated amino-acid sequence.")
    changes = []
    source_positions = set()
    from . import imports

    for residue, (before, after) in enumerate(zip(before_codons, after_codons, strict=True), 1):
        if before == after:
            continue
        positions = imports.codon_positions(feature, residue)
        if len(positions) != 3 or len(set(positions)) != 3 or any(
                position in source_positions or not 1 <= position <= len(sequence)
                for position in positions):
            raise ValueError("The CDS codons do not have unique, exact source-base coordinates.")
        source_positions.update(positions)
        changes.append({"residue": residue, "positions": positions, "before": before, "after": after})
    if operation.get("codon_changes") != changes or operation.get("changed_codons") != len(changes):
        raise ValueError("The saved codon change ledger does not match the annotated CDS.")
    if not changes:
        raise ValueError("The saved codon recoding does not change any codons.")
    start = min(position for change in changes for position in change["positions"])
    end = max(position for change in changes for position in change["positions"])
    if operation.get("start") != start or operation.get("end") != end:
        raise ValueError("The saved codon recoding coordinates no longer match the annotated CDS.")

    profile = reference(host)
    reference_matches = operation.get("reference_profile_sha256") == profile["profile_sha256"]
    scores_before = _codon_scores(before_codons, host)
    scores_after = _codon_scores(after_codons, host)
    if reference_matches:
        source_reference = profile["codon_reference"]
        recorded_reference = {
            "reference_source": source_reference["source"],
            "reference_population": source_reference["population"],
            "reference_object_id": source_reference["object_id"],
            "reference_cds_count": source_reference["cds_count"],
            "reference_source_sha256": source_reference["source_sha256"],
            "reference_source_url": source_reference["source_url"],
        }
        if any(operation.get(key) != value for key, value in recorded_reference.items()):
            raise ValueError("The saved codon reference metadata does not match its recorded profile hash.")
        if operation.get("scores_before") != scores_before or operation.get("scores_after") != scores_after:
            raise ValueError("The saved codon metrics do not match their recorded reference profile.")
        counts = profile["codon_reference"]["codon_counts"]
        for amino_acid, codon in zip(protein, after_codons, strict=True):
            family = [item for item, residue in TABLE.forward_table.items() if residue == amino_acid]
            if counts.get(codon, 0) != max(counts.get(item, 0) for item in family):
                raise ValueError("The saved codon recoding is not maximal for its recorded reference profile.")

    result = list(sequence)
    for change in changes:
        for position, base in zip(change["positions"], change["after"], strict=True):
            result[position - 1] = base if strand == 1 else COMPLEMENT[base]
    result_sequence = "".join(result)
    updated_detail = {"kind": "DNA", "seq": result_sequence, "features": features}
    _updated_feature, _updated_coding, updated_protein, updated_codons = _codon_sequence(
        updated_detail, feature_index)
    if updated_protein != protein or updated_codons != after_codons:
        raise ValueError("The saved codon recoding failed the source-coordinate translation check.")
    changed_bases = sum(a != b for a, b in zip(sequence, result_sequence, strict=True))
    if operation.get("changed_bases") != changed_bases:
        raise ValueError("The saved changed-base count does not match the source-coordinate recoding.")
    return {"sequence": result_sequence, "feature": feature,
            "before_cds": "".join(before_codons), "after_cds": "".join(updated_codons),
            "codon_changes": changes, "changed_codons": len(changes), "changed_bases": changed_bases,
            "start": start, "end": end,
            "reference_matches": reference_matches,
            "scores_before": scores_before,
            "scores_after": scores_after,
            "translation_sha256_before": hashlib.sha256(protein.encode("ascii")).hexdigest(),
            "translation_sha256_after": hashlib.sha256(updated_protein.encode("ascii")).hexdigest()}
