"""Export public FreeSASA residue ASA using exact registered author coordinates."""
import argparse
import csv
import hashlib
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from Bio.Data.PDBData import protein_letters_3to1

from antibody_insight import structures
from snaggr_public_replay import chains_from_cif


EXPECTED_COORDINATE_SHA256 = "cfa925a647a7cb97c07a4f13a7632ee7a6bdfdad1033d9f4a21c679f255a95b6"
METRIC = "FreeSASA total accessible surface area"
UNIT = "Å²"


def export_metrics(coordinate_path, display_pdb_path, rsa_path, output_path, summary_path):
    coordinate_path, display_pdb_path, rsa_path, output_path, summary_path = map(
        Path, (coordinate_path, display_pdb_path, rsa_path, output_path, summary_path))
    coordinates = coordinate_path.read_bytes()
    coordinate_sha = hashlib.sha256(coordinates).hexdigest()
    if coordinate_sha != EXPECTED_COORDINATE_SHA256:
        raise ValueError(f"Unexpected 6MXR coordinate bytes: {coordinate_sha}")
    chain = chains_from_cif(coordinates, coordinate_path.name)["H"]
    sequence = chain["sequence"]
    packet = structures.parse_coordinates(coordinates, coordinate_path.name,
                                          {"id": "public-6mxr-H", "kind": "AA", "seq": sequence})
    display_bytes = packet["display"].encode("ascii")
    if display_pdb_path.read_bytes() != display_bytes:
        raise ValueError("FreeSASA input is not the exact registered display coordinates derived from 6MXR.")
    display_sha = hashlib.sha256(display_bytes).hexdigest()

    rsa_bytes = rsa_path.read_bytes()
    rsa_sha = hashlib.sha256(rsa_bytes).hexdigest()
    rsa_text = rsa_bytes.decode("utf-8", errors="strict")
    required_headers = (
        "REM  FreeSASA 2.1.2",
        "REM  Atomic radii and reference values for relative SASA: ProtOr",
        "REM  Algorithm: Shrake & Rupley",
        "REM  Probe-radius: 1.40",
        "REM  Test-points: 960",
    )
    if any(header not in rsa_text for header in required_headers):
        raise ValueError("FreeSASA output headers do not match the recorded method and parameters.")
    chain_header = next((line for line in rsa_text.splitlines() if line.startswith("REM  Chains: ")), None)
    if chain_header is None:
        raise ValueError("FreeSASA output does not list the included protein chains.")
    chains = tuple(chain_header.split(":", 1)[1].strip())
    if "H" not in chains:
        raise ValueError("FreeSASA output does not include author chain H.")

    rsa_records = {}
    for line_number, line in enumerate(rsa_text.splitlines(), 1):
        if not line.startswith("RES "):
            continue
        fields = line.split()
        if len(fields) < 6:
            raise ValueError(f"Malformed FreeSASA RSA line {line_number}.")
        residue_match = re.fullmatch(r"(-?\d+)([A-Za-z]?)", fields[3])
        if residue_match is None:
            raise ValueError(f"Invalid author residue key on FreeSASA RSA line {line_number}.")
        author_number, insertion_code = int(residue_match.group(1)), residue_match.group(2)
        chain_id, resname = fields[2], fields[1].upper()
        symbol = protein_letters_3to1.get(resname)
        if symbol is None:
            continue
        key = (chain_id, author_number, insertion_code)
        if key in rsa_records:
            raise ValueError(f"Duplicate FreeSASA RSA residue {chain_id} {author_number}{insertion_code}.")
        value = float(fields[4])
        if not math.isfinite(value) or value < 0:
            raise ValueError(f"Invalid FreeSASA area at {chain_id} {author_number}{insertion_code}.")
        rsa_records[key] = (symbol, value)

    mapping = packet["mappings"].get("H")
    if mapping is None or len(mapping) != len(sequence):
        raise ValueError("6MXR author chain H does not map exactly to its deposited polymer sequence.")
    mapped, missing, records, insertion_records = 0, 0, [], []
    for position, author_key in enumerate(mapping, 1):
        if author_key is None:
            continue
        mapped += 1
        residue_number, insertion_code = int(author_key[0]), str(author_key[1] or "")
        result = rsa_records.get(("H", residue_number, insertion_code))
        if result is None:
            missing += 1
            continue
        symbol, area = result
        if symbol != sequence[position - 1]:
            raise ValueError(f"FreeSASA author residue {residue_number}{insertion_code} is {symbol}, "
                             f"but 6MXR sequence position {position} is {sequence[position - 1]}.")
        if insertion_code:
            insertion_records.append({"position": position, "author_residue": [residue_number, insertion_code]})
        records.append((position, residue_number, insertion_code, symbol, area))

    insertion = next((row for row in records if row[1:3] == (52, "A")), None)
    if insertion is None or insertion[3] != "P" or insertion[0] != 53:
        raise ValueError("FreeSASA author residue 52A must map to Pro at 6MXR heavy-chain position 53.")
    next_position = next((position for position in range(insertion[0] + 1, len(mapping) + 1)
                          if mapping[position - 1] is not None), None)
    if next_position is None:
        raise ValueError("No mapped residue follows author residue 52A.")
    if not records:
        raise ValueError("FreeSASA returned no mapped heavy-chain areas.")

    priority = {insertion[0]: 0, next_position: 1}
    records.sort(key=lambda row: (priority.get(row[0], 2), row[0]))
    conditions = ("FreeSASA 2.1.2; Shrake-Rupley; ProtOr; 1.40 Å probe; 960 points; chains " +
                  "/".join(chains))
    source = f"RCSB {coordinate_path.name}; FreeSASA RSA output"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t", lineterminator="\n")
        writer.writerow(("chain", "residue_number", "insertion_code", "symbol", "metric",
                         "value", "unit", "conditions", "source"))
        for _, residue_number, insertion_code, symbol, value in records:
            writer.writerow(("H", residue_number, insertion_code or ".", symbol, METRIC,
                             f"{value:.2f}", UNIT, conditions, source))

    output_sha = hashlib.sha256(output_path.read_bytes()).hexdigest()
    summary = {
        "coordinate_file": coordinate_path.name,
        "coordinate_sha256": coordinate_sha,
        "registered_display_pdb": display_pdb_path.name,
        "registered_display_pdb_sha256": display_sha,
        "freesasa_rsa_file_sha256": rsa_sha,
        "freesasa_version": "2.1.2",
        "algorithm": "Shrake-Rupley",
        "radii": "ProtOr",
        "probe_radius_angstrom": 1.4,
        "test_points": 960,
        "protein_chain_ids": list(chains),
        "author_chain": "H",
        "registered_sequence_length": len(sequence),
        "mapped_observed_positions": mapped,
        "freesasa_values_imported": len(records),
        "mapped_positions_without_freesasa_record": missing,
        "insertion_coded_records": len(insertion_records),
        "author_52A_maps_to_sequence_position": insertion[0],
        "author_52A_residue": insertion[3],
        "metric": METRIC,
        "unit": UNIT,
        "output_sha256": output_sha,
        "individual_values_in_summary": False,
    }
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text(json.dumps(summary, ensure_ascii=True, indent=2) + "\n", encoding="utf-8")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--coordinates", type=Path, required=True)
    parser.add_argument("--display-pdb", type=Path, required=True)
    parser.add_argument("--rsa", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--summary", type=Path, required=True)
    arguments = parser.parse_args()
    print(json.dumps(export_metrics(arguments.coordinates, arguments.display_pdb, arguments.rsa,
                                    arguments.output, arguments.summary), ensure_ascii=True, indent=2))
