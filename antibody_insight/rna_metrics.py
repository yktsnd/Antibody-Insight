"""Offline, reproducible RNA folding for verified annotated coding regions."""
import hashlib
import json
import math
from datetime import datetime, timezone

from Bio.Seq import Seq

from . import codon_metrics, imports


METHOD_VERSION = "ViennaRNA-RNAfold-MFE-v1;RNAplfold-pU1-v1"
WINDOW_LIMIT = 70
TEMPERATURE_C = 37.0


def _vienna():
    try:
        import RNA
    except ImportError as error:
        raise RuntimeError("ViennaRNA is unavailable. Reinstall the application dependencies.") from error
    return RNA


def _software_version():
    RNA = _vienna()
    return f"Antibody Insight RNA metrics 1 · ViennaRNA {RNA.__version__}"


def _verified_cds(detail, feature_index):
    if detail.get("kind") != "DNA":
        raise ValueError("Select a registered DNA component.")
    feature, coding, protein, codons = codon_metrics._codon_sequence(detail, feature_index)
    parts = feature.get("parts", [])
    if not parts or any(part[2] != parts[0][2] for part in parts):
        raise ValueError("The annotated CDS does not have one verified transcription strand.")

    source_positions = []
    for start, end, strand in parts:
        source_positions.extend(range(start, end + 1) if strand == 1 else range(end, start - 1, -1))
    frame_offset = coding.get("frame_offset", 0)
    if type(frame_offset) is not int or not 0 <= frame_offset < 3:
        raise ValueError("The annotated CDS has an unsupported reading frame offset.")
    source_positions = source_positions[frame_offset:]
    expected_length = 3 * (len(codons) + int(coding.get("terminal_stop", True)))
    if len(source_positions) != expected_length or not source_positions:
        raise ValueError("The annotated CDS does not map exactly to its translated codons.")

    dna = detail["seq"]
    source_sequence = "".join(dna[position - 1].upper() for position in source_positions)
    transcript = source_sequence if parts[0][2] == 1 else str(Seq(source_sequence).complement())
    transcript = transcript.replace("T", "U")
    expected_rna = "".join(codons).replace("T", "U")
    if coding.get("terminal_stop", True):
        stop_positions = imports.codon_positions(feature, len(protein) + 1)
        stop = "".join(dna[position - 1].upper() for position in stop_positions)
        if parts[0][2] == -1:
            stop = str(Seq(stop).complement())
        expected_rna += stop.replace("T", "U")
    if transcript != expected_rna or set(transcript) - set("ACGU"):
        raise ValueError("The transcribed CDS differs from the verified source codons.")
    return feature, coding, protein, transcript, source_positions


def prepare(detail, feature_index, scope="whole", start=None, end=None):
    """Resolve a CDS region and preserve its one-based source DNA coordinates."""
    if scope not in {"whole", "visible", "selection"}:
        raise ValueError("Choose the whole CDS, visible DNA range, or selected DNA range.")
    feature, coding, protein, full_rna, full_positions = _verified_cds(detail, feature_index)
    if scope == "whole":
        if start is not None or end is not None:
            raise ValueError("The whole-CDS calculation does not accept a DNA range.")
        selected = range(len(full_rna))
    else:
        length = len(detail.get("seq", ""))
        if (type(start) is not int or type(end) is not int or start < 1 or end < start
                or end > length):
            raise ValueError("Choose a valid DNA range within the registered sequence.")
        selected = [index for index, position in enumerate(full_positions) if start <= position <= end]
        if not selected:
            raise ValueError("The selected DNA range contains no annotated CDS bases.")
    indices = list(selected)
    source_positions = [full_positions[index] for index in indices]
    sequence = "".join(full_rna[index] for index in indices)
    if not sequence:
        raise ValueError("The selected RNA region is empty.")
    source_bases = "".join(detail["seq"][position - 1].upper() for position in source_positions)
    if len(sequence) != len(source_positions):
        raise ValueError("The RNA sequence and DNA coordinate mapping have different lengths.")

    RNA = _vienna()
    window = min(WINDOW_LIMIT, len(sequence))
    region = "whole CDS" if scope == "whole" else f"DNA {start}–{end} · {len(sequence)} CDS bases"
    region_key = "whole" if scope == "whole" else f"{scope}:{start}:{end}"
    sequence_sha256 = hashlib.sha256(sequence.encode("ascii")).hexdigest()
    dna_sha256 = hashlib.sha256(detail["seq"].encode("ascii")).hexdigest()
    parameters = {
        "temperature_c": TEMPERATURE_C,
        "fold_model": "ViennaRNA Turner 2004 defaults; dangles=2; turn=3",
        "local_model": "RNAplfold windowed base-pair probabilities",
        "window_size": window,
        "max_bp_span": window,
        "unpaired_length": 1,
    }
    parameters_sha256 = hashlib.sha256(
        json.dumps(parameters, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    software_version = _software_version()
    return {
        "component": detail["id"], "feature_index": feature_index,
        "region_key": region_key, "scope": scope,
        "input_sha256": dna_sha256, "rna_sequence_sha256": sequence_sha256,
        "parameters_sha256": parameters_sha256,
        "method_version": METHOD_VERSION, "software_version": software_version,
        "sequence": sequence, "source_positions": source_positions,
        "source_bases": source_bases, "feature": feature,
        "coding": coding, "protein": protein, "parameters": parameters,
        "region": region,
    }


def analysis_identity(detail, feature_index, scope="whole", start=None, end=None):
    prepared = prepare(detail, feature_index, scope, start, end)
    keys = ("component", "feature_index", "region_key", "input_sha256", "rna_sequence_sha256",
            "parameters_sha256", "method_version", "software_version")
    return {key: prepared[key] for key in keys}


def calculate(detail, feature_index, scope="whole", start=None, end=None, prepared=None):
    prepared = prepared or prepare(detail, feature_index, scope, start, end)
    RNA = _vienna()
    sequence = prepared["sequence"]
    parameters = prepared["parameters"]

    model = RNA.md()
    model.temperature = TEMPERATURE_C
    model.dangles = 2
    model.min_loop_size = 3
    fold = RNA.fold_compound(sequence, model)
    structure, mfe = fold.mfe()
    if (not isinstance(structure, str) or len(structure) != len(sequence)
            or type(mfe) not in (int, float) or not math.isfinite(mfe)):
        raise ValueError("ViennaRNA returned an invalid minimum-free-energy structure.")

    local_defaults = RNA.md()
    if (local_defaults.temperature != TEMPERATURE_C or local_defaults.dangles != 2
            or local_defaults.min_loop_size != 3):
        raise RuntimeError("ViennaRNA local defaults changed; refusing to misstate the folding conditions.")
    probabilities = RNA.pfl_fold_up(
        sequence, 1, parameters["window_size"], parameters["max_bp_span"])
    if len(probabilities) != len(sequence) + 1:
        raise ValueError("ViennaRNA returned an incomplete local probability matrix.")
    unpaired = {}
    for position in range(1, len(sequence) + 1):
        if len(probabilities[position]) <= 1:
            raise ValueError("ViennaRNA returned an incomplete local probability row.")
        value = probabilities[position][1]
        if (type(value) not in (int, float) or not math.isfinite(value)
                or value < -1e-9 or value > 1 + 1e-9):
            raise ValueError("ViennaRNA returned a non-finite unpaired probability.")
        unpaired[position] = min(1.0, max(0.0, float(value)))

    position_values = []
    for index, (rna_base, dna_base, dna_position) in enumerate(
            zip(sequence, prepared["source_bases"], prepared["source_positions"]), 1):
        position_values.append({
            "position": dna_position, "symbol": dna_base, "rna_base": rna_base,
            "transcript_position": index, "value": unpaired[index],
        })

    feature = prepared["feature"]
    conditions = (
        f"ViennaRNA {RNA.__version__} · 37 °C · Turner 2004 default energy model · "
        f"RNAplfold W={parameters['window_size']} nt · L={parameters['max_bp_span']} nt · u=1 nt · {prepared['region']}"
    )
    return {
        **{key: prepared[key] for key in (
            "component", "feature_index", "region_key", "scope", "input_sha256",
            "rna_sequence_sha256", "parameters_sha256", "method_version", "software_version")},
        "candidate": detail["candidate"], "feature": feature.get("label") or f"CDS {feature_index + 1}",
        "feature_location": feature.get("location", ""),
        "strand": feature["parts"][0][2], "region": prepared["region"],
        "source_filename": detail["filename"], "source_sha256": detail["hash"],
        "rna_sequence": sequence, "structure": structure, "mfe_kcal_mol": float(mfe),
        "position_values": position_values, "parameters": parameters,
        "conditions": conditions,
        "method": (
            "Global minimum free energy and dot-bracket structure from ViennaRNA fold_compound.mfe; "
            "local single-nucleotide unpaired probabilities from RNAplfold pfl_fold_up (u=1) "
            "using window-averaged local partition functions and ViennaRNA default model settings."
        ),
        "interpretation": (
            "Predicted sequence-dependent RNA structure under the stated model. MFE and local unpaired "
            "probability are not measured mRNA abundance, half-life, or translation efficiency."
        ),
        "source": "Antibody Insight · ViennaRNA",
        "created": datetime.now(timezone.utc).isoformat(),
    }
