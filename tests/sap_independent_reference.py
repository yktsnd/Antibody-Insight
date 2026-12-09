"""Compare production static SAP with an intentionally unoptimized reference formula.

Uses caller-provided public RCSB coordinate files. It writes only a JSON receipt and
does not copy either source file into the repository or application bundle.
"""
import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path
import sys

import numpy as np
from Bio.Data.PDBData import protein_letters_3to1
from Bio.PDB import PDBParser
from Bio.PDB.SASA import ShrakeRupley

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from antibody_insight import sap, structures


DATASET_SHA256 = "4fed9d17118d587a46b369e2dd40941f42506e40a7850d8d896de37742a29c37"
STRUCTURE_SHA256 = {
    "1N8Z": "9f22f02b6e514de56dab8a48bc31a16302a51397779e64c398ad3a7f05cb19a2",
    "7V5N": "17dcbe892483e8a9f269d4071dcdf58020ca8af5978852a770aad8939a1df5c3",
}
CASES = {
    "GDPa1-230": {"candidate": "trastuzumab", "pdb": "1N8Z", "chains": ("B",)},
    "GDPa1-023": {"candidate": "bevacizumab", "pdb": "7V5N", "chains": ("B", "F")},
}
RADIUS_SQUARED = sap.RADIUS_ANGSTROM ** 2


def _is_heavy(atom):
    return atom.element.strip().upper() not in {"H", "D"}


def direct_reference(display_pdb, chain_id, sequence, mapping, context_chain_id=None):
    """Evaluate the published per-atom SAP sum directly, without spatial bins."""
    parsed = PDBParser(PERMISSIVE=False, QUIET=True).get_structure(
        "independent-sap-reference", io.StringIO(display_pdb))
    models = list(parsed)
    if len(models) != 1 or chain_id not in models[0]:
        raise ValueError("The reference calculation requires one model and the selected chain.")
    model = models[0]
    chain = model[chain_id]
    if context_chain_id is not None:
        if (not isinstance(context_chain_id, str) or not context_chain_id
                or context_chain_id == chain_id):
            raise ValueError("Choose a different structure chain for the SAP context.")
        if context_chain_id not in model:
            raise ValueError("The selected SAP context chain is unavailable in this structure.")
    context_chains = [chain]
    if context_chain_id is not None:
        context_chains.append(model[context_chain_id])

    mapped = {}
    for position, key in enumerate(mapping, 1):
        if key is None:
            continue
        residue_id = (" ", int(key[0]), (str(key[1] or " ")[:1] or " "))
        residue = chain.child_dict.get(residue_id)
        if residue is None:
            continue
        symbol = protein_letters_3to1.get(residue.resname.upper())
        if symbol != sequence[position - 1] or residue.is_disordered() == 2:
            raise ValueError(f"The structure mapping no longer matches sequence position {position}.")
        mapped[residue_id] = (position, symbol, residue)

    if not mapped:
        raise ValueError("No sequence positions map to the selected coordinate chain.")
    context_ids = {item.id for item in context_chains}
    for other in list(model):
        if other.id not in context_ids:
            model.detach_child(other.id)
    for context in context_chains:
        for residue in list(context):
            if context.id == chain_id and residue.id not in mapped:
                context.detach_child(residue.id)
                continue
            if context.id != chain_id and (residue.id[0] != " "
                                            or residue.resname.upper() not in protein_letters_3to1):
                context.detach_child(residue.id)
                continue
            for atom in list(residue):
                if not _is_heavy(atom) or (atom.occupancy is not None and atom.occupancy <= 0):
                    residue.detach_child(atom.id)

    if context_chain_id is not None and not any(
            residue.resname.upper() in protein_letters_3to1 for residue in model[context_chain_id]):
        raise ValueError("The selected SAP context chain contains no standard protein residues.")

    selected = {}
    for residue_id, (position, symbol, residue) in mapped.items():
        atoms = [atom for atom in residue if _is_heavy(atom)]
        expected = set(sap.SIDECHAIN_ATOMS[symbol])
        observed = {atom.id.strip() for atom in atoms}
        selected[residue_id] = (position, symbol, atoms, expected.issubset(observed))
    if not any(complete and atoms for _, _, atoms, complete in selected.values()):
        raise ValueError("No complete mapped side chains are available for SAP.")

    ShrakeRupley(probe_radius=sap.PROBE_RADIUS_ANGSTROM, n_points=sap.SASA_POINTS).compute(model, level="A")
    neighbor_residues = []
    context_incomplete_sidechains = 0
    for context in context_chains:
        for residue in context:
            symbol = protein_letters_3to1.get(residue.resname.upper())
            if symbol is None:
                continue
            side_names = set(sap.SIDECHAIN_ATOMS[symbol])
            side_atoms = [atom for atom in residue if _is_heavy(atom) and atom.id.strip() in side_names]
            observed = {atom.id.strip() for atom in residue if _is_heavy(atom)}
            complete = side_names.issubset(observed)
            if (context_chain_id is not None and context.id == context_chain_id
                    and side_names and not complete):
                context_incomplete_sidechains += 1
            if complete and side_atoms and sap.FULL_SIDECHAIN_SASA[symbol] > 0:
                neighbor_residues.append((symbol, side_atoms, sap.FULL_SIDECHAIN_SASA[symbol]))

    rows, positive_atom_sum, scored_positions = [], 0.0, 0
    for residue_id, (position, symbol, atoms, complete) in selected.items():
        if not complete or not atoms:
            rows.append({"position": position, "symbol": symbol, "value": None})
            continue
        atom_scores = []
        for center_atom in atoms:
            center = np.asarray(center_atom.coord, dtype=float)
            score = 0.0
            # Deliberately inspect every side-chain atom: no grid, cell index,
            # cutoff prefilter, or production SAP helper is reused here.
            for neighbor_symbol, side_atoms, reference_area in neighbor_residues:
                nearby = [atom for atom in side_atoms
                          if float(np.sum((np.asarray(atom.coord, dtype=float) - center) ** 2)) <= RADIUS_SQUARED]
                if nearby:
                    local_area = sum(float(atom.sasa) for atom in nearby)
                    score += local_area / reference_area * sap.HYDROPHOBICITY[neighbor_symbol]
            if not math.isfinite(score):
                raise ValueError("The independent reference produced a non-finite atomic value.")
            atom_scores.append(score)
        positive_atom_sum += sum(max(0.0, value) for value in atom_scores)
        scored_positions += 1
        rows.append({"position": position, "symbol": symbol,
                     "value": float(np.mean(atom_scores)) if atom_scores else None})

    return {
        "value": positive_atom_sum,
        "residues": sorted(rows, key=lambda row: row["position"]),
        "mapped_positions": len(mapped),
        "scored_positions": scored_positions,
        "incomplete_sidechains": len(mapped) - scored_positions,
        "context_incomplete_sidechains": context_incomplete_sidechains,
    }


def verify(dataset_path, structure_dir, output_path):
    dataset_path, structure_dir, output_path = map(Path, (dataset_path, structure_dir, output_path))
    raw_dataset = dataset_path.read_bytes()
    dataset_hash = hashlib.sha256(raw_dataset).hexdigest()
    if dataset_hash != DATASET_SHA256:
        raise ValueError(f"Unexpected GDPa1 bytes: {dataset_hash}")
    with dataset_path.open(encoding="utf-8-sig", newline="") as stream:
        rows = {row["antibody_id"]: row for row in csv.DictReader(stream)}

    cases = []
    for identifier, spec in CASES.items():
        row = rows[identifier]
        pdb = spec["pdb"]
        coordinate_path = structure_dir / f"{pdb}.cif"
        raw_coordinates = coordinate_path.read_bytes()
        coordinate_hash = hashlib.sha256(raw_coordinates).hexdigest()
        if coordinate_hash != STRUCTURE_SHA256[pdb]:
            raise ValueError(f"Unexpected RCSB {pdb} bytes: {coordinate_hash}")
        sequence = row["hc_protein_sequence"]
        terminal_stop_removed = sequence.endswith("*")
        if terminal_stop_removed:
            sequence = sequence[:-1]
        if any(residue not in sap.HYDROPHOBICITY for residue in sequence):
            raise ValueError(f"{identifier} contains a non-standard amino acid outside its terminal stop.")
        packet = structures.parse_coordinates(raw_coordinates, coordinate_path.name,
                                               {"id": identifier, "kind": "AA", "seq": sequence})
        chain_results = []
        for chain in spec["chains"]:
            if chain not in packet["mappings"]:
                continue
            mapping = packet["mappings"][chain]
            app_result = sap.calculate(packet["display"], chain, sequence, mapping)
            reference = direct_reference(packet["display"], chain, sequence, mapping)
            difference = abs(app_result["value"] - reference["value"])
            if (difference > 1e-10 or app_result["mapped_positions"] != reference["mapped_positions"]
                    or app_result["scored_positions"] != reference["scored_positions"]
                    or len(app_result["residues"]) != len(reference["residues"])):
                raise AssertionError(f"Production and independent SAP disagree: {identifier} {chain}")
            residue_differences = [
                abs(left["value"] - right["value"])
                for left, right in zip(app_result["residues"], reference["residues"], strict=True)
                if left["value"] is not None and right["value"] is not None
            ]
            max_residue_difference = max(residue_differences, default=0.0)
            if max_residue_difference > 1e-12:
                raise AssertionError(f"Per-residue SAP differs: {identifier} {chain}")
            mapped_positions = [index + 1 for index, key in enumerate(mapping) if key is not None]
            chain_results.append({
                "chain": chain,
                "mapped_sequence_interval": [min(mapped_positions), max(mapped_positions)],
                "mapped_positions": reference["mapped_positions"],
                "scored_positions": reference["scored_positions"],
                "production_value": app_result["value"],
                "independent_value": reference["value"],
                "absolute_difference": difference,
                "max_residue_absolute_difference": max_residue_difference,
                "values_match_within_tolerance": True,
            })
        if not chain_results:
            raise AssertionError(f"No exact heavy-chain mapping was found for {identifier}.")
        cases.append({
            "candidate": spec["candidate"],
            "dataset_record": identifier,
            "terminal_stop_removed_for_sequence_component": terminal_stop_removed,
            "structure": pdb,
            "coordinate_sha256": coordinate_hash,
            "chains": chain_results,
        })

    receipt = {
        "date": "2026-12-04",
        "purpose": "Independent direct-formula verification of static SAP implementation and spatial-cell prefilter.",
        "dataset": {"file": dataset_path.name, "sha256": dataset_hash,
                    "source": "https://github.com/ginkgobioworks/abdev-benchmark"},
        "method": {
            "source": "Chennamsetty et al., Predictive tools for stabilization of therapeutic proteins, mAbs 2009, doi:10.4161/mabs.1.6.9773",
            "formula": "For each target heavy atom, sum within-radius neighbor side-chain SASA / fully exposed A-X-A side-chain SASA * Black-Mould hydrophobicity; sum positive atomic values for the selected chain.",
            "neighbor_radius_angstrom": sap.RADIUS_ANGSTROM,
            "glycine_zero_hydrophobicity": True,
            "sasa_engine_shared_for_comparable_area_inputs": "Biopython Shrake-Rupley, 1.4 A probe, 960 points; this check independently re-evaluates the SAP neighbor sum, not the SASA engine.",
            "reference_sasa_sha256": sap.REFERENCE_SET_SHA256,
            "independent_algorithm": "Exhaustive atom-to-sidechain-atom squared-distance checks; no production spatial cells or SAP calculation function.",
            "tolerance_total_score": 1e-10,
            "tolerance_per_residue": 1e-12,
        },
        "cases": cases,
        "limits": [
            "This is a static-coordinate arithmetic cross-check, not an independent SASA-engine validation.",
            "No experimental aggregation measurements were supplied by these structures; this does not establish predictive or assay validity.",
            "Each target is evaluated as an isolated selected chain; multi-chain context and molecular-dynamics averaging are separate calculations."
        ],
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--structure-dir", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(verify(args.dataset, args.structure_dir, args.output), ensure_ascii=False, indent=2))
