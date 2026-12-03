"""Static chain-level SAP calculation with explicit molecular context."""
import hashlib
import io
import json
import math
from collections import defaultdict

import numpy as np
from Bio.Data.PDBData import protein_letters_3to1
from Bio.PDB import PDBParser
from Bio.PDB.SASA import ShrakeRupley

METHOD_VERSION = "antibody-insight-sap-static/2"
RADIUS_ANGSTROM = 5.0
PROBE_RADIUS_ANGSTROM = 1.4
SASA_POINTS = 960
REFERENCE_SET_SHA256 = "987e19a865292ed2bc6d6f3ad5a7799fd0c3a586c01911d7258427282fae258d"

# Black–Mould scale with the conventional glycine-zero offset.
HYDROPHOBICITY = {
    "A": 0.115, "R": -0.501, "N": -0.265, "D": -0.473, "C": 0.179,
    "Q": -0.250, "E": -0.458, "G": 0.0, "H": -0.336, "I": 0.442,
    "L": 0.442, "K": -0.218, "M": 0.237, "F": 0.499, "P": 0.210,
    "S": -0.142, "T": -0.051, "W": 0.377, "Y": 0.379, "V": 0.324,
}

# Central-residue side-chain areas from fully extended ALA-X-ALA references.
# Generated with Biopython 1.88 Shrake–Rupley, default radii, 1.4 Å probe,
# 960 sphere points. The 20 source files are FreeSASA's MIT-licensed
# scripts/rsa reference coordinates; the canonical-order input-set digest is above.
FULL_SIDECHAIN_SASA = {
    "A": 56.355983, "R": 128.296655, "N": 97.019255, "D": 99.936696,
    "C": 85.988925, "Q": 116.766964, "E": 130.583980, "G": 0.0,
    "H": 134.628764, "I": 121.643384, "L": 123.027125, "K": 149.943701,
    "M": 138.115540, "F": 152.337268, "P": 97.239230, "S": 44.958364,
    "T": 67.468870, "W": 179.579556, "Y": 149.759863, "V": 94.723338,
}

SIDECHAIN_ATOMS = {
    "A": ("CB",), "R": ("CB", "CG", "CD", "NE", "CZ", "NH1", "NH2"),
    "N": ("CB", "CG", "OD1", "ND2"), "D": ("CB", "CG", "OD1", "OD2"),
    "C": ("CB", "SG"), "Q": ("CB", "CG", "CD", "OE1", "NE2"),
    "E": ("CB", "CG", "CD", "OE1", "OE2"), "G": (),
    "H": ("CB", "CG", "ND1", "CD2", "CE1", "NE2"),
    "I": ("CB", "CG1", "CG2", "CD1"),
    "L": ("CB", "CG", "CD1", "CD2"),
    "K": ("CB", "CG", "CD", "CE", "NZ"),
    "M": ("CB", "CG", "SD", "CE"),
    "F": ("CB", "CG", "CD1", "CD2", "CE1", "CE2", "CZ"),
    "P": ("CB", "CG", "CD"), "S": ("CB", "OG"),
    "T": ("CB", "OG1", "CG2"),
    "W": ("CB", "CG", "CD1", "CD2", "NE1", "CE2", "CE3", "CZ2", "CZ3", "CH2"),
    "Y": ("CB", "CG", "CD1", "CD2", "CE1", "CE2", "CZ", "OH"),
    "V": ("CB", "CG1", "CG2"),
}


def parameters(context_chain_id=None):
    values = {
        "method": METHOD_VERSION,
        "neighbor_radius_A": RADIUS_ANGSTROM,
        "sasa": "Biopython 1.88 Shrake-Rupley; default atomic radii",
        "probe_radius_A": PROBE_RADIUS_ANGSTROM,
        "sphere_points": SASA_POINTS,
        "target_atoms": "all observed heavy atoms of mapped residues with a complete standard side chain",
        "neighbor_atoms": "complete standard side-chain heavy atoms in the selected coordinate context within radius",
        "reference": "extended ALA-X-ALA; central side-chain ASA; Gly-normalized Black-Mould",
        "reference_set_sha256": REFERENCE_SET_SHA256,
        "context": ("isolated selected registered chain" if context_chain_id is None else
                    f"selected registered chain with explicitly selected polymer chain {context_chain_id} as context"),
        "context_chain_id": context_chain_id,
        "residue_score": "mean atomic SAP over the residue heavy atoms",
        "structure_score": "sum of positive atomic SAP values",
    }
    encoded = json.dumps(values, ensure_ascii=True, sort_keys=True, separators=(",", ":"))
    values["sha256"] = hashlib.sha256(encoded.encode("ascii")).hexdigest()
    return values


def _heavy(atom):
    return atom.element.strip().upper() not in {"H", "D"}


def calculate(display_pdb, chain_id, sequence, mapping, context_chain_id=None):
    """Calculate one mapped chain, optionally with one explicit protein-chain context."""
    if not isinstance(sequence, str) or not sequence or any(residue not in HYDROPHOBICITY for residue in sequence):
        raise ValueError("SAP requires a registered sequence of standard amino acids.")
    if not isinstance(mapping, list) or len(mapping) != len(sequence):
        raise ValueError("The selected structure does not have a valid sequence mapping.")
    if not isinstance(chain_id, str) or not chain_id:
        raise ValueError("Select a structure chain with an exact sequence match before calculating SAP.")

    try:
        structure = PDBParser(PERMISSIVE=False, QUIET=True).get_structure("sap", io.StringIO(display_pdb))
    except Exception as exc:
        raise ValueError("The selected coordinate model cannot be parsed for SAP.") from exc
    models = list(structure)
    if len(models) != 1 or chain_id not in models[0]:
        raise ValueError("SAP requires the registered single model and mapped chain.")
    model = models[0]
    chain = model[chain_id]
    if context_chain_id is not None:
        if not isinstance(context_chain_id, str) or not context_chain_id or context_chain_id == chain_id:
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
        if not isinstance(key, (list, tuple)) or len(key) != 2:
            raise ValueError("The selected structure has an invalid residue coordinate mapping.")
        try:
            residue_id = (" ", int(key[0]), str(key[1] or " ")[:1] or " ")
        except (TypeError, ValueError) as exc:
            raise ValueError("The selected structure has an invalid residue coordinate mapping.") from exc
        if residue_id in mapped:
            raise ValueError("Two sequence positions map to the same structure residue.")
        residue = chain.child_dict.get(residue_id)
        if residue is None:
            continue
        symbol = protein_letters_3to1.get(residue.resname.upper())
        if symbol != sequence[position - 1] or residue.is_disordered() == 2:
            raise ValueError(f"Sequence position {position} no longer matches the selected structure.")
        mapped[residue_id] = (position, symbol, residue)

    if not mapped:
        raise ValueError("No observed residues in the selected chain map to the registered sequence.")

    # Keep only the selected target and the explicitly chosen polymer context.
    context_ids = {item.id for item in context_chains}
    for other in list(model):
        if other.id not in context_ids:
            model.detach_child(other.id)
    for context in context_chains:
        for residue in list(context):
            is_target = context.id == chain_id
            if is_target and residue.id not in mapped:
                context.detach_child(residue.id)
                continue
            if not is_target and (residue.id[0] != " " or residue.resname.upper() not in protein_letters_3to1):
                context.detach_child(residue.id)
                continue
            for atom in list(residue):
                if not _heavy(atom) or (atom.occupancy is not None and atom.occupancy <= 0):
                    residue.detach_child(atom.id)
    if context_chain_id is not None and not any(
            residue.resname.upper() in protein_letters_3to1 for residue in model[context_chain_id]):
        raise ValueError("The selected SAP context chain contains no standard protein residues.")

    selected_residues = {}
    for residue_id, (position, symbol, residue) in mapped.items():
        atoms = [atom for atom in residue if _heavy(atom)]
        if not atoms:
            continue
        observed = {atom.id.strip() for atom in atoms}
        expected = set(SIDECHAIN_ATOMS[symbol])
        complete = expected.issubset(observed)
        selected_residues[residue_id] = (position, symbol, atoms, complete)

    if not selected_residues:
        raise ValueError("No mapped heavy atoms are available in the selected chain.")

    ShrakeRupley(probe_radius=PROBE_RADIUS_ANGSTROM, n_points=SASA_POINTS).compute(model, level="A")
    sidechain_sources = []
    context_incomplete_sidechains = 0
    for context in context_chains:
        for residue in context:
            symbol = protein_letters_3to1.get(residue.resname.upper())
            if symbol is None:
                continue
            expected = set(SIDECHAIN_ATOMS[symbol])
            observed = {atom.id.strip() for atom in residue if _heavy(atom)}
            side_atoms = [atom for atom in residue if _heavy(atom) and atom.id.strip() in expected]
            if context_chain_id is not None and context.id == context_chain_id and expected and not expected.issubset(observed):
                context_incomplete_sidechains += 1
            if expected.issubset(observed) and side_atoms and FULL_SIDECHAIN_SASA[symbol] > 0:
                sidechain_sources.append((symbol, side_atoms, FULL_SIDECHAIN_SASA[symbol]))

    # Use a conservative 5 Å spatial-cell prefilter, then keep the exact
    # squared-distance test below. A pair within 5 Å cannot be more than one
    # 5 Å cell apart on any Cartesian axis.
    cell_width = RADIUS_ANGSTROM
    cell_sources = defaultdict(set)
    source_coordinates = []
    for source_index, (_, side_atoms, _) in enumerate(sidechain_sources):
        source_coordinates.append(np.asarray([atom.coord for atom in side_atoms], dtype=float))
        for atom in side_atoms:
            cell = tuple(math.floor(float(value) / cell_width) for value in atom.coord)
            cell_sources[cell].add(source_index)

    atom_scores = {}
    position_rows = []
    for residue_id, (position, symbol, atoms, complete) in selected_residues.items():
        if not complete:
            position_rows.append({"position": position, "symbol": symbol, "value": None})
            continue
        scores = []
        for atom in atoms:
            center = np.asarray(atom.coord, dtype=float)
            center_cell = tuple(math.floor(float(value) / cell_width) for value in center)
            nearby_sources = set()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for dz in (-1, 0, 1):
                        nearby_sources.update(cell_sources.get(
                            (center_cell[0] + dx, center_cell[1] + dy, center_cell[2] + dz), ()))
            score = 0.0
            for source_index in sorted(nearby_sources):
                neighbor_symbol, side_atoms, reference_area = sidechain_sources[source_index]
                coordinates = source_coordinates[source_index]
                distances_sq = np.sum((coordinates - center) ** 2, axis=1)
                within = distances_sq <= RADIUS_ANGSTROM ** 2
                if within.any():
                    area = sum(neighbor.sasa for neighbor, included in zip(side_atoms, within) if included)
                    score += area / reference_area * HYDROPHOBICITY[neighbor_symbol]
            if not math.isfinite(score):
                raise ValueError("SAP calculation produced a non-finite result.")
            scores.append(score)
        atom_scores[position] = scores
        position_rows.append({"position": position, "symbol": symbol,
                              "value": float(np.mean(scores)) if scores else None})

    if not atom_scores:
        raise ValueError("No mapped residue has a complete standard side chain for SAP calculation.")

    positive_atom_sum = sum(max(0.0, score) for scores in atom_scores.values() for score in scores)
    scored_positions = len(atom_scores)
    all_positions = sorted(position for position, _, _ in mapped.values())
    return {
        "metric": ("SAP positive atom-score sum" if context_chain_id is None else
                   "SAP positive atom-score sum (explicit chain context)"),
        "value": float(positive_atom_sum),
        "unit": "SAP score",
        "region": (f"Chain {chain_id} · sequence positions {min(all_positions)}–{max(all_positions)}"+
                   (f" · context chain {context_chain_id}" if context_chain_id is not None else "")),
        "conditions": json.dumps(parameters(context_chain_id), ensure_ascii=True, sort_keys=True, separators=(",", ":")),
        "source": "Antibody Insight static SAP",
        "context_chain": context_chain_id,
        "residues": sorted(position_rows, key=lambda row: row["position"]),
        "mapped_positions": len(all_positions),
        "scored_positions": scored_positions,
        "incomplete_sidechains": len(all_positions) - scored_positions,
        "context_incomplete_sidechains": context_incomplete_sidechains,
        "first_position": min(all_positions),
        "last_position": max(all_positions),
    }
