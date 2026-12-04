"""Explicit CDR sequence descriptors built from verified antibody numbering."""
import hashlib
import math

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


def feature_definition(feature, pH=7.0, residue="A"):
    if not isinstance(feature, str) or feature not in FEATURES:
        raise ValueError("Choose hydropathy, residue count, residue composition, or estimated side-chain charge.")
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


def validate(scheme, chain_type, region, feature="hydropathy", pH=7.0, residue="A"):
    if scheme not in numbering.SCHEMES:
        raise ValueError("Choose IMGT or Kabat numbering.")
    if chain_type not in CHAIN_TYPES:
        raise ValueError("Choose Heavy or Light chain type.")
    if region not in REGIONS:
        raise ValueError("Choose CDR1, CDR2, or CDR3.")
    feature_definition(feature, pH, residue)


def calculate(sequence, scheme, chain_type, region, feature="hydropathy", pH=7.0, residue="A"):
    """Return one saved-feature payload for one source protein sequence."""
    validate(scheme, chain_type, region, feature, pH, residue)
    definition = feature_definition(feature, pH, residue)
    sequence=normalize_protein_sequence(sequence)

    scheme_label = numbering.SCHEMES[scheme]
    chain_label = CHAIN_LABELS[chain_type]
    if feature == "hydropathy":
        calculation = f"arithmetic mean · Kyte-Doolittle (Biopython {biopython_version})"
    elif feature == "length":
        calculation = "count of numbered residues"
    elif feature == "composition":
        calculation = f"numbered CDR residue composition · {definition['residue']}/all numbered residues · percent"
    else:
        calculation = (f"estimated side-chain charge · Biopython ProtParam pK values at pH "
                       f"{definition['pH']} · free-peptide termini excluded")
    conditions = (f"Numbering: {scheme_label} · complete variable domain · chain group: {chain_label} · "
                  f"region: {region} · {calculation} · Immunum {immunum_version}")
    base = dict(metric=definition["metric"], unit=definition["unit"], feature=feature,
                residue=definition.get("residue"), pH=definition["pH"], scheme=scheme, chain_type=chain_type, region=region,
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
        unknown = [row["position"] for row in residues if row["aa"] not in kd]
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
        else:
            value = estimated_side_chain_charge(cdr_sequence, definition["pH"])
            reason = ""
        domains.append(dict(domain_index=domain_index, chain=domain["chain"],
                            domain_sequence_sha256=sequence_digest(domain_sequence),
                            domain_residue_count=len(domain["residues"]),
                            cdr_residue_count=len(residues),
                            cdr_positions=[row["position"] for row in residues],
                            value=value, feature=feature, missing_reason=reason))

    missing_reason = "No complete variable domain for the selected chain type" if not domains else ""
    return dict(base, domains=domains, skipped_domains=skipped, missing_reason=missing_reason)
