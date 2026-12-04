"""Explicit CDR sequence descriptors built from verified antibody numbering."""
import hashlib
import math
import re
import statistics

from Bio import __version__ as biopython_version
from Bio.SeqUtils.IsoelectricPoint import negative_pKs, positive_pKs
from Bio.SeqUtils.ProtParam import ProteinAnalysis
from Bio.SeqUtils.ProtParamData import kd
from immunum import __version__ as immunum_version

from . import numbering


METRIC = "Mean CDR hydropathy"
UNIT = "Kyte-Doolittle index"
METHOD_VERSIONS = {
    "hydropathy": "cdr-mean-hydropathy/1",
    "length": "cdr-residue-count/1",
    "composition": "cdr-residue-composition/1",
    "charge": "cdr-estimated-side-chain-charge/1",
    "aaindex": "cdr-aaindex1/1",
}
METHOD_VERSION = METHOD_VERSIONS["hydropathy"]
FEATURES = frozenset(METHOD_VERSIONS)
AA_RESIDUES = tuple("ACDEFGHIKLMNPQRSTVWY")
REGIONS = frozenset({"CDR1", "CDR2", "CDR3"})
CHAIN_TYPES = {"heavy": ("H",), "light": ("K", "L")}
CHAIN_LABELS = {"heavy": "Heavy (H)", "light": "Light (K/L)"}


def sequence_digest(sequence):
    return hashlib.sha256(sequence.encode("ascii")).hexdigest()


def normalize_protein_sequence(sequence):
    if not isinstance(sequence,str) or not sequence.isascii():
        raise ValueError("The numbered source must be an amino acid sequence.")
    if sequence.endswith("*"):
        sequence=sequence[:-1]
    if not sequence or not sequence.isalpha() or "*" in sequence:
        raise ValueError("The numbered source must be one translated protein without an internal stop.")
    return sequence


def feature_definition(feature, pH=7.0, residue="A", aaindex_entry=None, aggregation="mean"):
    if not isinstance(feature, str) or feature not in FEATURES:
        raise ValueError("Choose a supported CDR sequence feature.")
    if feature == "hydropathy":
        return dict(feature=feature, metric=METRIC, unit=UNIT, method_version=METHOD_VERSIONS[feature], pH=None)
    if feature == "length":
        return dict(feature=feature, metric="CDR residue count", unit="aa",
                    method_version=METHOD_VERSIONS[feature], pH=None)
    if feature == "composition":
        if not isinstance(residue, str) or residue not in AA_RESIDUES:
            raise ValueError("Choose one standard amino acid for CDR composition.")
        return dict(feature=feature, residue=residue, metric=f"CDR composition: {residue}", unit="%",
                    method_version=METHOD_VERSIONS[feature], pH=None)
    if feature == "aaindex":
        if aggregation not in {"mean", "median", "sum"}:
            raise ValueError("Choose mean, median, or sum for AAindex aggregation.")
        if not isinstance(aaindex_entry, dict):
            raise ValueError("Load a local AAindex1 file and select one entry.")
        accession = aaindex_entry.get("accession")
        source_sha256 = aaindex_entry.get("source_sha256")
        values = aaindex_entry.get("values")
        if not isinstance(accession, str) or not re.fullmatch(r"[A-Z0-9]{10}", accession):
            raise ValueError("The selected AAindex1 entry has an invalid accession.")
        if not isinstance(source_sha256, str) or not re.fullmatch(r"[a-f0-9]{64}", source_sha256):
            raise ValueError("The selected AAindex1 source has no valid SHA-256 identity.")
        if (not isinstance(values, dict) or set(values) != set(AA_RESIDUES)
                or any(value is not None and
                       (type(value) not in (int, float) or not math.isfinite(value))
                       for value in values.values())):
            raise ValueError("The selected AAindex1 entry must define exactly the standard amino acids.")
        aggregation_label = aggregation.title()
        unit = f"{accession} AAindex value"
        if aggregation == "sum":
            unit += " × residue"
        metadata = {key: aaindex_entry.get(key, "") for key in
                    ("accession", "description", "reference_id", "authors", "title", "journal", "comment")}
        metadata.update(source_sha256=source_sha256, file_name=aaindex_entry.get("file_name", ""),
                        aggregation=aggregation)
        return dict(feature=feature, aggregation=aggregation,
                    metric=f"{aggregation_label} CDR AAindex · {accession}", unit=unit,
                    method_version=f"{METHOD_VERSIONS[feature]}:{aggregation}:{accession}:{source_sha256}",
                    pH=None, aaindex_source=metadata)
    if type(pH) not in (int, float) or not math.isfinite(pH) or not 0 <= pH <= 14:
        raise ValueError("Choose a finite pH from 0 to 14 for estimated side-chain charge.")
    pH = float(pH)
    # Keep the metric identity round-trippable so distinct pH values cannot
    # collapse into one persisted series through display rounding.
    pH_label = str(pH)
    return dict(feature=feature, metric=f"Estimated CDR side-chain charge at pH {pH_label}", unit="e",
                method_version=METHOD_VERSIONS[feature], pH=pH)


def estimated_side_chain_charge(sequence, pH):
    """Estimate ionizable side-chain charge, excluding free-peptide termini."""
    charge = ProteinAnalysis(sequence).charge_at_pH(pH)
    n_term = 1.0 / (10 ** (pH - positive_pKs["Nterm"]) + 1.0)
    c_term = 1.0 / (10 ** (negative_pKs["Cterm"] - pH) + 1.0)
    return float(charge - n_term + c_term)


def validate(scheme, chain_type, region, feature="hydropathy", pH=7.0, residue="A",
             aaindex_entry=None, aggregation="mean"):
    if scheme not in numbering.SCHEMES:
        raise ValueError("Choose IMGT or Kabat numbering.")
    if chain_type not in CHAIN_TYPES:
        raise ValueError("Choose Heavy or Light chain type.")
    if region not in REGIONS:
        raise ValueError("Choose CDR1, CDR2, or CDR3.")
    feature_definition(feature, pH, residue, aaindex_entry, aggregation)


def calculate(sequence, scheme, chain_type, region, feature="hydropathy", pH=7.0, residue="A",
              aaindex_entry=None, aggregation="mean"):
    """Return one saved-feature payload for one source protein sequence."""
    validate(scheme, chain_type, region, feature, pH, residue, aaindex_entry, aggregation)
    definition = feature_definition(feature, pH, residue, aaindex_entry, aggregation)
    sequence=normalize_protein_sequence(sequence)

    scheme_label = numbering.SCHEMES[scheme]
    chain_label = CHAIN_LABELS[chain_type]
    if feature == "hydropathy":
        calculation = f"arithmetic mean · Kyte-Doolittle (Biopython {biopython_version})"
    elif feature == "length":
        calculation = "count of numbered residues"
    elif feature == "composition":
        calculation = f"numbered CDR residue composition · {definition['residue']}/all numbered residues · percent"
    elif feature == "aaindex":
        scale = definition["aaindex_source"]
        calculation = (f"AAindex1 {scale['accession']} · {aggregation} of numbered CDR residue values · "
                       "no additional scaling")
    else:
        calculation = (f"estimated side-chain charge · Biopython ProtParam pK values at pH "
                       f"{definition['pH']} · free-peptide termini excluded")
    conditions = (f"Numbering: {scheme_label} · complete variable domain · chain group: {chain_label} · "
                  f"region: {region} · {calculation} · Immunum {immunum_version}")
    base = dict(metric=definition["metric"], unit=definition["unit"], feature=feature,
                residue=definition.get("residue"), pH=definition["pH"], aggregation=definition.get("aggregation"),
                aaindex_source=definition.get("aaindex_source"), scheme=scheme, chain_type=chain_type, region=region,
                series_region=f"{scheme_label} {region} · {chain_label}", conditions=conditions,
                source=f"Antibody Insight sequence analysis · Immunum {immunum_version} / Biopython {biopython_version}",
                input_sha256=sequence_digest(sequence), method_version=definition["method_version"],
                software_version=f"Immunum {immunum_version}; Biopython {biopython_version}")

    try:
        numbered = numbering.domains(sequence, scheme)
    except ValueError as exc:
        return dict(base, domains=[], skipped_domains=[], missing_reason=str(exc))

    requested = set(CHAIN_TYPES[chain_type])
    domains, skipped = [], []
    for domain_index, domain in enumerate(numbered["domains"]):
        if domain["chain"] not in requested:
            continue
        if not domain["complete"]:
            skipped.append(dict(domain_index=domain_index, chain=domain["chain"],
                                reason="Incomplete variable-domain anchors"))
            continue
        residues = [row for row in domain["residues"] if row["region"] == region]
        domain_sequence = "".join(row["aa"] for row in domain["residues"])
        cdr_sequence = "".join(row["aa"] for row in residues)
        unknown = [row["position"] for row in residues if row["aa"] not in AA_RESIDUES]
        aaindex_residues = None
        if not residues:
            value, reason = None, "No residues assigned to the selected CDR"
        elif feature == "length":
            value, reason = len(residues), ""
        elif unknown:
            value, reason = None, "Non-standard amino acid in selected CDR"
        elif feature == "composition":
            value = 100.0 * sum(row["aa"] == definition["residue"] for row in residues) / len(residues)
            reason = ""
        elif feature == "hydropathy":
            value = math.fsum(kd[row["aa"]] for row in residues) / len(residues)
            reason = ""
        elif feature == "aaindex":
            scale_values = aaindex_entry["values"]
            aaindex_residues = [dict(position=row["position"], aa=row["aa"],
                                      index_value=scale_values.get(row["aa"])) for row in residues]
            missing_values = [row["aa"] for row in aaindex_residues if row["index_value"] is None]
            if missing_values:
                value = None
                reason = "AAindex entry has no value for CDR residue(s): " + ", ".join(dict.fromkeys(missing_values))
            else:
                values = [row["index_value"] for row in aaindex_residues]
                if aggregation == "mean":
                    value = math.fsum(values) / len(values)
                elif aggregation == "median":
                    value = statistics.median(values)
                else:
                    value = math.fsum(values)
                reason = ""
        else:
            value = estimated_side_chain_charge(cdr_sequence, definition["pH"])
            reason = ""
        result_domain = dict(domain_index=domain_index, chain=domain["chain"],
                            domain_sequence_sha256=sequence_digest(domain_sequence),
                            domain_residue_count=len(domain["residues"]),
                            cdr_residue_count=len(residues),
                            cdr_positions=[row["position"] for row in residues],
                            value=value, feature=feature, missing_reason=reason)
        if aaindex_residues is not None:
            result_domain["aaindex_residues"] = aaindex_residues
        domains.append(result_domain)

    missing_reason = "No complete variable domain for the selected chain type" if not domains else ""
    return dict(base, domains=domains, skipped_domains=skipped, missing_reason=missing_reason)
