"""Explicit CDR sequence descriptors built from verified antibody numbering."""
import hashlib
import math

from Bio import __version__ as biopython_version
from Bio.SeqUtils.ProtParamData import kd
from immunum import __version__ as immunum_version

from . import numbering


METRIC = "Mean CDR hydropathy"
UNIT = "Kyte-Doolittle index"
METHOD_VERSION = "cdr-mean-hydropathy/1"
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


def validate(scheme, chain_type, region):
    if scheme not in numbering.SCHEMES:
        raise ValueError("Choose IMGT or Kabat numbering.")
    if chain_type not in CHAIN_TYPES:
        raise ValueError("Choose Heavy or Light chain type.")
    if region not in REGIONS:
        raise ValueError("Choose CDR1, CDR2, or CDR3.")


def calculate(sequence, scheme, chain_type, region):
    """Return one saved-feature payload for one source protein sequence."""
    validate(scheme, chain_type, region)
    sequence=normalize_protein_sequence(sequence)

    scheme_label = numbering.SCHEMES[scheme]
    chain_label = CHAIN_LABELS[chain_type]
    conditions = (f"Numbering: {scheme_label} · complete variable domain · chain group: {chain_label} · "
                  f"region: {region} · arithmetic mean · Kyte-Doolittle (Biopython {biopython_version}) · "
                  f"Immunum {immunum_version}")
    base = dict(metric=METRIC, unit=UNIT, scheme=scheme, chain_type=chain_type, region=region,
                series_region=f"{scheme_label} {region} · {chain_label}", conditions=conditions,
                source=f"Antibody Insight sequence analysis · Immunum {immunum_version} / Biopython {biopython_version}",
                input_sha256=sequence_digest(sequence), method_version=METHOD_VERSION,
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
        unknown = [row["position"] for row in residues if row["aa"] not in kd]
        value = None if not residues or unknown else math.fsum(kd[row["aa"]] for row in residues) / len(residues)
        reason = ("No residues assigned to the selected CDR" if not residues else
                  "Non-standard amino acid in selected CDR" if unknown else "")
        domains.append(dict(domain_index=domain_index, chain=domain["chain"],
                            domain_sequence_sha256=sequence_digest(domain_sequence),
                            domain_residue_count=len(domain["residues"]),
                            cdr_residue_count=len(residues),
                            cdr_positions=[row["position"] for row in residues],
                            value=value, missing_reason=reason))

    missing_reason = "No complete variable domain for the selected chain type" if not domains else ""
    return dict(base, domains=domains, skipped_domains=skipped, missing_reason=missing_reason)
