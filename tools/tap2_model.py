"""Calculate TAP 2.0.1 on a locally supplied, declared ABodyBuilder2 Fv model.

Read one JSON object on stdin and write one JSON object on stdout. No network
access, model generation, or installation is performed. The caller must verify
the model's provenance. The SHA-256 covers the exact UTF-8 pdb_text string.
"""

import contextlib
import hashlib
import importlib.metadata
import io
import json
import math
import os
from pathlib import Path
import re
import sys
import tempfile


TAP_VERSION = "2.0.1"
MAX_INPUT = 2 * 1024 * 1024
AMINO_ACIDS = dict(zip(
    "ALA ARG ASN ASP CYS GLN GLU GLY HIS ILE LEU LYS MET PHE PRO SER THR TRP TYR VAL".split(),
    "ARNDCQEGHILKMFPSTWYV",
))
# Heavy atoms required for each standard residue. The model must be complete.
SIDE_CHAINS = {
    "A": "CB", "R": "CB CG CD NE CZ NH1 NH2", "N": "CB CG OD1 ND2",
    "D": "CB CG OD1 OD2", "C": "CB SG", "Q": "CB CG CD OE1 NE2",
    "E": "CB CG CD OE1 OE2", "G": "", "H": "CB CG ND1 CD2 CE1 NE2",
    "I": "CB CG1 CG2 CD1", "L": "CB CG CD1 CD2", "K": "CB CG CD CE NZ",
    "M": "CB CG SD CE", "F": "CB CG CD1 CD2 CE1 CE2 CZ", "P": "CB CG CD",
    "S": "CB OG", "T": "CB OG1 CG2", "W": "CB CG CD1 CD2 NE1 CE2 CE3 CZ2 CZ3 CH2",
    "Y": "CB CG CD1 CD2 CE1 CE2 CZ OH", "V": "CB CG1 CG2",
}
CDR_RANGES = ((27, 38), (56, 65), (105, 117))


class ModelError(ValueError):
    """An input or runtime error whose message is safe for the caller."""


def validate_model(text, heavy, light):
    """Validate complete H/L PDB coordinates and count IMGT CDR residues."""
    if not isinstance(text, str) or not text or len(text.encode("utf-8")) > MAX_INPUT:
        raise ModelError("A PDB model of at most 2 MiB is required.")
    for sequence in (heavy, light):
        if not isinstance(sequence, str) or not re.fullmatch(r"[ARNDCQEGHILKMFPSTWYV]{80,160}", sequence):
            raise ModelError("Provide complete, uppercase VH and VL amino-acid sequences.")

    chains = {"H": {}, "L": {}}
    models = 0
    for line in text.splitlines():
        record = line[:6].strip()
        if record == "MODEL":
            models += 1
            if models > 1 or any(chains.values()):
                raise ModelError("Only one PDB model is supported.")
        if record == "HETATM":
            raise ModelError("Only the two protein chains may be present.")
        if record != "ATOM":
            continue
        if len(line) < 78 or line[16] != " ":
            raise ModelError("Complete coordinates without alternate locations are required.")
        chain, residue, atom = line[21], line[17:20].strip(), line[12:16].strip()
        element = line[76:78].strip().upper()
        if (chain not in chains or residue not in AMINO_ACIDS or element not in {"C", "N", "O", "S"}
                or not atom or element != atom[0]):
            raise ModelError("Use standard, hydrogen-free IMGT H/L model atoms only.")
        try:
            number = int(line[22:26])
            insertion = line[26].strip()
            coordinates = [float(line[i:i + 8]) for i in (30, 38, 46)]
        except ValueError as error:
            raise ModelError("Invalid PDB residue number or coordinates.") from error
        if not 1 <= number <= 128 or (insertion and not re.fullmatch("[A-Z]", insertion)):
            raise ModelError("Residue identifiers must use IMGT numbering.")
        if not all(math.isfinite(x) for x in coordinates):
            raise ModelError("Coordinates must be finite.")
        key = (number, insertion)
        chain_residues = chains[chain]
        if key in chain_residues and key != next(reversed(chain_residues)):
            raise ModelError("PDB residues must be contiguous and unique.")
        if chain_residues and key not in chain_residues and number < next(reversed(chain_residues))[0]:
            raise ModelError("IMGT residue numbers must be in sequence order.")
        entry = chain_residues.setdefault(key, {"aa": AMINO_ACIDS[residue], "atoms": set()})
        if entry["aa"] != AMINO_ACIDS[residue] or atom in entry["atoms"]:
            raise ModelError("Duplicate or inconsistent PDB atoms.")
        entry["atoms"].add(atom)

    total = 0
    for chain, expected in (("H", heavy), ("L", light)):
        residues = chains[chain]
        if "".join(entry["aa"] for entry in residues.values()) != expected:
            raise ModelError("PDB chain sequences do not match the selected VH and VL.")
        numbers = [key[0] for key in residues]
        if not numbers or numbers[0] != 1 or numbers[-1] < 125:
            raise ModelError("A complete IMGT-numbered variable domain is required.")
        for entry in residues.values():
            required = {"N", "CA", "C", "O", *SIDE_CHAINS[entry["aa"]].split()}
            if not required <= entry["atoms"] or entry["atoms"] - required - {"OXT"}:
                raise ModelError("A model with complete standard heavy atoms is required.")
        lengths = [sum(lo <= number <= hi for number in numbers) for lo, hi in CDR_RANGES]
        if not all(lengths):
            raise ModelError("All six IMGT CDRs must be present.")
        total += sum(lengths)
    return total


def calculate(request):
    """Run the official TAP surface profiler on the validated local model."""
    if not isinstance(request, dict) or request.get("model_method") != "ABodyBuilder2":
        raise ModelError("An ABodyBuilder2 model must be explicitly declared.")
    model_version = request.get("model_version")
    if (not isinstance(model_version, str) or not model_version.strip()
            or len(model_version) > 120 or not model_version.isprintable()):
        raise ModelError("Declare the ABodyBuilder2 model version or source version.")
    pdb_text = request.get("pdb_text")
    length = validate_model(pdb_text, request.get("heavy_sequence"), request.get("light_sequence"))
    try:
        installed = importlib.metadata.version("tap-developability")
        if installed != TAP_VERSION:
            raise ModelError(f"TAP {TAP_VERSION} is required for this calculation.")
        from tap_developability.Hydrophobicity_and_Charge_Profiler.Hydrophobicity_and_Charge_Assigner import CreateAnnotation
    except (ImportError, importlib.metadata.PackageNotFoundError) as error:
        raise ModelError(f"The local TAP {TAP_VERSION} runtime is unavailable.") from error

    with tempfile.TemporaryDirectory(prefix="antibody-insight-tap2-") as directory:
        path = Path(directory)
        model = path / "model.pdb"
        model.write_bytes(pdb_text.encode("utf-8"))
        # The upstream function writes a pickle and an annotated PDB beside the input.
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            stats = CreateAnnotation(0, 7.4, str(model), str(path / "metrics.pkl"),
                                     "IG", "imgt", str(path), verbose=False)[0]
    fields = (("CDR-vicinity PSH", "Patch_Hydrophob_CDR"),
              ("CDR-vicinity PPC", "Patch_Pos_Charge_CDR"),
              ("CDR-vicinity PNC", "Patch_Neg_Charge_CDR"), ("SFvCSP", "SFvCSP"))
    metrics = [{"metric": "Total CDR Length", "value": length, "unit": "aa"}]
    for label, key in fields:
        value = stats.get(key)
        if not isinstance(value, (float, int)) or not math.isfinite(value):
            raise ModelError("TAP did not return a complete set of finite metrics.")
        metrics.append({"metric": label, "value": value, "unit": "score"})
    runtime_versions = {name: importlib.metadata.version(name)
                        for name in ("biopython", "numpy", "scipy", "freesasa")}
    return {"status": "calculated", "method": "TAP", "version": TAP_VERSION,
            "model_method": "ABodyBuilder2", "model_version": model_version,
            "pdb_sha256": hashlib.sha256(pdb_text.encode("utf-8")).hexdigest(),
            "runtime_versions": runtime_versions, "metrics": metrics,
            "conditions": "IMGT; Kyte & Doolittle; pH 7.4; declared ABodyBuilder2 model",
            "source": "Oxford Protein Informatics Group TAP 2.0.1; doi:10.1073/pnas.1810576116; doi:10.1038/s42003-023-05744-8"}


def main():
    # Isolate native-library output from the JSON protocol, including at process exit.
    protocol = os.fdopen(os.dup(sys.stdout.fileno()), "w", encoding="utf-8")
    with open(os.devnull, "w") as sink:
        os.dup2(sink.fileno(), sys.stdout.fileno())
        os.dup2(sink.fileno(), sys.stderr.fileno())
    try:
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
        if len(raw) > MAX_INPUT:
            raise ModelError("The TAP request exceeds 2 MiB.")
        result = calculate(json.loads(raw))
        code = 0
    except Exception as error:
        # Avoid leaking private PDB data or temporary paths from library exceptions.
        message = str(error) if isinstance(error, ModelError) else "Local TAP calculation failed."
        result, code = {"status": "error", "error": message}, 1
    protocol.write(json.dumps(result, allow_nan=False, ensure_ascii=True) + "\n")
    protocol.flush()
    return code


if __name__ == "__main__":
    raise SystemExit(main())
