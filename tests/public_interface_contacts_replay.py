"""Verify source-defined chain-pair proximity against deposited 1N8Z coordinates in WebView2."""
import argparse
import hashlib
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
from Bio.Data.PDBData import protein_letters_3to1
from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import imports, project, structures
from desktop_replay import run as run_desktop


TARGET_CHAINS = {"B": "Trastuzumab Heavy chain", "C": "HER2 antigen"}
CUTOFF = 5.0


def chain_sequences(data):
    entity_by_author = {}
    for author, entity, group in zip(data["_atom_site.auth_asym_id"],
                                     data["_atom_site.label_entity_id"],
                                     data["_atom_site.group_PDB"], strict=True):
        if group == "ATOM":
            entity_by_author.setdefault(author, set()).add(entity)
    polymers = {}
    for entity, number, monomer in zip(data["_entity_poly_seq.entity_id"],
                                       data["_entity_poly_seq.num"],
                                       data["_entity_poly_seq.mon_id"], strict=True):
        if monomer in protein_letters_3to1:
            polymers.setdefault(entity, {})[int(number)] = protein_letters_3to1[monomer]
    result = {}
    for author in TARGET_CHAINS:
        entities = entity_by_author.get(author, set())
        if len(entities) != 1:
            raise ValueError(f"Expected one deposited protein entity for chain {author}: {entities}")
        sequence = "".join(letter for _, letter in sorted(polymers[next(iter(entities))].items()))
        if not sequence:
            raise ValueError(f"The deposited polymer sequence for chain {author} is unavailable.")
        result[author] = sequence
    return result


def independent_author_scheme(data, chain):
    fields = ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")
    columns = [data.get("_pdbx_poly_seq_scheme." + field, []) for field in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The deposited polymer-to-author residue table is incomplete.")
    result = {}
    for author_chain, sequence_position, residue_number, insertion in zip(*columns, strict=True):
        if author_chain != chain or not residue_number.lstrip("-").isdigit():
            continue
        key = (int(residue_number), "" if insertion in (".", "?") else insertion)
        if key in result:
            raise ValueError(f"The deposited author scheme duplicates chain {chain} residue {key}.")
        result[key] = int(sequence_position)
    return result


def independent_direct_contacts(data, target_chain, partner_chain):
    """Brute-force raw mmCIF heavy-atom distances in bounded NumPy chunks."""
    schemes = independent_author_scheme(data, target_chain)
    fields = ("group_PDB", "auth_asym_id", "auth_seq_id", "pdbx_PDB_ins_code", "label_comp_id",
              "type_symbol", "Cartn_x", "Cartn_y", "Cartn_z", "occupancy", "label_entity_id",
              "label_seq_id", "label_alt_id", "label_atom_id")
    columns = [data.get("_atom_site." + field, []) for field in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The deposited atom-site table is incomplete.")
    polymers = {}
    for entity, number, monomer in zip(data["_entity_poly_seq.entity_id"],
                                       data["_entity_poly_seq.num"],
                                       data["_entity_poly_seq.mon_id"], strict=True):
        if monomer in protein_letters_3to1:
            polymers.setdefault(entity, set()).add((int(number), monomer))

    def atoms_for(chain):
        points, residues, names = [], [], []
        for row in zip(*columns, strict=True):
            (group, author, residue, insertion, comp, element, x, y, z, occupancy, entity, label_number,
             alternate, atom_name) = row
            if (group != "ATOM" or author != chain or comp not in protein_letters_3to1 or
                    not residue.lstrip("-").isdigit() or not label_number.isdigit() or
                    (int(label_number), comp) not in polymers.get(entity, set()) or
                    str(element).upper() in {"H", "D"} or alternate not in (".", "?", "") or
                    occupancy in (".", "?", "") or float(occupancy) <= 0):
                continue
            author_key = (int(residue), "" if insertion in (".", "?") else insertion)
            points.append((float(x), float(y), float(z)))
            residues.append(author_key)
            names.append((comp, atom_name))
        return np.asarray(points, dtype=float), residues, names

    target_points, target_residues, _ = atoms_for(target_chain)
    partner_points, partner_residues, _ = atoms_for(partner_chain)
    if not len(target_points) or not len(partner_points):
        raise ValueError("The selected source chains have no observed protein heavy atoms.")
    minimum_by_pair = {}
    for first in range(0, len(target_points), 64):
        difference = target_points[first:first + 64, None, :] - partner_points[None, :, :]
        distances_sq = np.einsum("ijk,ijk->ij", difference, difference)
        rows, columns = np.where(distances_sq <= CUTOFF * CUTOFF + 1e-10)
        for local_row, column in zip(rows, columns, strict=True):
            target_author = target_residues[first + int(local_row)]
            partner_author = partner_residues[int(column)]
            if target_author not in schemes:
                continue
            key = (target_author, partner_author)
            value = float(distances_sq[local_row, column])
            if key not in minimum_by_pair or value < minimum_by_pair[key]:
                minimum_by_pair[key] = value
    return {
        (schemes[target_author], partner_author): float(np.sqrt(distance_sq))
        for (target_author, partner_author), distance_sq in minimum_by_pair.items()
    }


def build_project(path, cif_path):
    data = MMCIF2Dict(str(cif_path))
    sequences = chain_sequences(data)
    fasta_path = path.parent / "1N8Z chain sequences.fasta"
    fasta_path.write_text("".join(f">1N8Z chain {chain}\n{sequence}\n"
                                  for chain, sequence in sequences.items()), encoding="ascii")
    project.create_project(path)
    packet = imports.parse_file(fasta_path, "AA")
    bindings = [{"candidate": "1N8Z trastuzumab–HER2", "component": TARGET_CHAINS[chain]}
                for chain in TARGET_CHAINS]
    component_ids = project.commit(path, packet, bindings)
    components = dict(zip(TARGET_CHAINS, component_ids, strict=True))
    structure_ids = {}
    for chain, component_id in components.items():
        detail = project.component_detail(path, component_id)
        coordinates = structures.preview(cif_path, detail)
        if chain not in coordinates["mappings"]:
            raise AssertionError(f"Deposited chain {chain} did not exactly map to {detail['label']}.")
        structures.save(path, coordinates, chain, "Experimental")
        with project.connection(path) as db:
            row = db.execute("SELECT id FROM structure WHERE component=? ORDER BY rowid DESC LIMIT 1",
                             (component_id,)).fetchone()
        structure_ids[chain] = row["id"]
    return {
        "components": components, "structures": structure_ids,
        "sequence_lengths": {chain: len(sequence) for chain, sequence in sequences.items()},
        "coordinate_bytes": cif_path.stat().st_size,
        "coordinate_sha256": hashlib.sha256(cif_path.read_bytes()).hexdigest(),
        "experimental_method": "; ".join(data.get("_exptl.method", [])),
    }


def selected_atoms(page, chain, author_residue):
    number, insertion = author_residue
    return page.evaluate("""([chain,residue,insertion])=>{
      const model=eval('fixedModel');
      const atoms=model.selectedAtoms({chain,resi:residue,icode:insertion||' ',hetflag:false});
      return [...new Set(atoms.map(atom=>String(atom.resi)+(atom.icode||'').trim()))];
    }""", [chain, number, insertion])


def choose_component(page, component_id, chain, partner_chain, expected, output, screenshot_name):
    page.locator(f'.component-row[data-key="{component_id}"] button.part').click()
    expect(page.locator("#coordinate")).to_contain_text(f"Chain {chain}", timeout=30000)
    page.locator("#sequenceZoom").evaluate("element=>{element.value='0';element.dispatchEvent(new Event('input',{bubbles:true}));}")
    expect(page.locator("#visibleRange")).to_have_text(f"1–{expected['sequence_length']} aa")
    page.locator("#sapContext").select_option(partner_chain)
    expect(page.locator("#findInterfaceResidues")).to_be_enabled(timeout=30000)
    page.locator("#findInterfaceResidues").click()
    marker_positions = sorted({position for position, _ in expected["pairs"]})
    expect(page.locator("#interfaceStatus")).to_contain_text(
        f"≤5.0 Å · {len(marker_positions)} residues / {len(expected['pairs'])} pairs", timeout=30000)
    row = page.locator(".interface-contact-row")
    expect(row).to_contain_text(f"{chain} / {partner_chain} · ≤5.0 Å")
    expect(page.locator(".interface-contact-endpoint")).to_have_count(len(marker_positions))
    position = marker_positions[0]
    pair = next((pair for pair in expected["product_pairs"]
                 if pair["target"]["sequence_position"] == position), None)
    if pair is None:
        raise AssertionError(f"No product contact pair for selected target position {position}.")
    marker = page.locator(f'.interface-contact-endpoint[data-position="{position}"]')
    expect(marker).to_be_visible()
    if chain == "B":
        marker.click()
        selection_control = "sequence marker"
    else:
        page.locator("#interfaceContactPosition").select_option(str(position))
        selection_control = "interface residue selector"
    expect(page.locator("#pos")).to_have_value(str(position))
    expect(page.locator("#coordinate")).to_contain_text(f"sequence {position}")
    if not selected_atoms(page, chain, pair["target"]["author_residue"]):
        raise AssertionError("The selected sequence interface residue has no mapped structure atoms.")
    if not selected_atoms(page, partner_chain, pair["partner"]["author_residue"]):
        raise AssertionError("The reported interface partner residue has no observed structure atoms.")
    title = marker.get_attribute("title") or ""
    partner_key = pair["partner"]["author_residue"]
    partner_label = f"{partner_chain}:{partner_key[0]}{partner_key[1]}"
    if partner_label not in title:
        raise AssertionError({"marker_title": title, "expected_partner": partner_label})
    page.screenshot(path=str(output / screenshot_name))
    page.evaluate("async()=>await save()")
    return {"target_chain": chain, "partner_chain": partner_chain,
            "sequence_position": position, "target_author_residue": pair["target"]["author_residue"],
            "partner_author_residue": pair["partner"]["author_residue"],
            "target_residue_pairs": len(expected["pairs"]), "target_interface_positions": len(marker_positions),
            "selection_control": selection_control, "status": page.locator("#interfaceStatus").inner_text(),
            "screenshot": screenshot_name}


def verify(output, cif_path):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    cif_path = Path(cif_path).resolve()
    runs = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-1n8z-interface-") as temporary:
        root = Path(temporary)
        project_path = root / "1N8Z interface review.ais"
        setup = build_project(project_path, cif_path)
        data = MMCIF2Dict(str(cif_path))
        details = {chain: project.component_detail(project_path, component)
                   for chain, component in setup["components"].items()}
        product = {}
        direct = {}
        for chain, partner in (("B", "C"), ("C", "B")):
            product[chain] = structures.interface_contacts(
                cif_path.read_bytes(), cif_path.name, details[chain]["seq"], chain, partner,
                structures.preview(cif_path, details[chain])["mappings"][chain])
            direct[chain] = independent_direct_contacts(data, chain, partner)
            product_pairs = {
                ((pair["target"]["sequence_position"],
                  tuple(pair["partner"]["author_residue"]))): pair["minimum_distance_angstrom"]
                for pair in product[chain]["pairs"]
            }
            direct_pairs = {(position, partner_author): distance
                            for (position, partner_author), distance in direct[chain].items()}
            if product_pairs.keys() != direct_pairs.keys():
                raise AssertionError({"chain": chain, "product_only": sorted(product_pairs.keys()-direct_pairs.keys()),
                                      "reference_only": sorted(direct_pairs.keys()-product_pairs.keys())})
            for key in product_pairs:
                if abs(product_pairs[key]-direct_pairs[key]) > 1e-5:
                    raise AssertionError({"chain": chain, "pair": key,
                                          "product": product_pairs[key], "reference": direct_pairs[key]})
            direct[chain] = dict(sorted(direct[chain].items(), key=lambda item: (item[0][0], item[0][1])))
        for chain, partner in (("B", "C"), ("C", "B")):
            expected = {"sequence_length": setup["sequence_lengths"][chain],
                        "pairs": list(direct[chain].keys()), "product_pairs": product[chain]["pairs"]}
            name = "interface-heavy-to-her2.png" if chain == "B" else "interface-her2-to-heavy.png"
            def exercise(page, _pid, *, chain=chain, partner=partner, expected=expected, name=name):
                interaction.update(choose_component(page, setup["components"][chain], chain, partner,
                                                    expected, output, name))
                if chain == "C":
                    heavy_id = setup["components"]["B"]
                    page.locator(f'.component-row[data-key="{heavy_id}"] button.part').click()
                    expect(page.locator("#coordinate")).to_contain_text("Chain B", timeout=30000)
                    expect(page.locator("#interfaceStatus")).to_contain_text("B / C · ≤5.0 Å", timeout=30000)
                    page.evaluate("async()=>await save()")
            interaction = {}
            runtime = run_desktop(project_path, output, False, None, exercise, (1440, 920))
            runs[f"{chain}-to-{partner}"] = {"runtime": runtime, "interaction": interaction}
        heavy_id = setup["components"]["B"]
        restored = {}
        def reopen(page, _pid):
            component_row = page.locator(f'.component-row[data-key="{heavy_id}"]')
            expect(component_row).to_be_visible(timeout=30000)
            expect(page.locator("#coordinate")).to_contain_text("Chain B", timeout=30000)
            expect(page.locator("#sapContext")).to_have_value("C")
            positions = sorted({position for position, _ in direct["B"]})
            expect(page.locator("#interfaceStatus")).to_contain_text(
                f"≤5.0 Å · {len(positions)} residues / {len(direct['B'])} pairs", timeout=30000)
            expect(page.locator(".interface-contact-endpoint")).to_have_count(len(positions))
            first = positions[0]
            page.locator(f'.interface-contact-endpoint[data-position="{first}"]').click()
            expect(page.locator("#pos")).to_have_value(str(first))
            page.screenshot(path=str(output / "interface-after-restart.png"))
            restored.update(restored_target_chain="B", restored_partner_chain="C",
                            restored_target_residues=len(positions), restored_residue_pairs=len(direct["B"]),
                            selected_sequence_position=first)
        runtime = run_desktop(project_path, output, True, None, reopen, (1440, 920))
        runs["reopen"] = {"runtime": runtime, "interaction": restored}
        summary = {
            "pass": all(run["runtime"]["pass"] for run in runs.values()),
            "source": {"pdb": "1N8Z", **{key: value for key, value in setup.items()
                                           if key not in {"components", "structures"}},
                       "author_chains": {"B": "trastuzumab heavy", "C": "HER2 antigen"}},
            "independent_reference": {
                chain: {"target_chain": chain, "partner_chain": "C" if chain == "B" else "B",
                        "mapped_interface_positions": len({position for position, _ in direct[chain]}),
                        "residue_pairs": len(direct[chain]),
                        "minimum_distance_angstrom": min(direct[chain].values()),
                        "maximum_distance_angstrom": max(direct[chain].values()),
                        "product_pairs_match": True, "maximum_distance_delta_angstrom": max(
                            abs(next(pair["minimum_distance_angstrom"] for pair in product[chain]["pairs"]
                                     if (pair["target"]["sequence_position"],
                                         tuple(pair["partner"]["author_residue"])) == key)-distance)
                            for key, distance in direct[chain].items())}
                for chain in ("B", "C")
            },
            "gui": runs,
            "limitations": [
                "The 5.0 Å heavy-atom cutoff labels coordinate proximity only; it does not establish binding, energetic interaction, or affinity.",
                "Only observed protein heavy atoms and exact target-chain sequence mappings are used; missing coordinates are not imputed.",
                "This is one deposited experimental complex and does not establish general annotation coverage or Q22/R-23/R-25 acceptance.",
                "The current Windows package was not rebuilt because free disk space is only slightly above the documented 1 GiB build preflight."
            ],
            "screenshots": ["interface-heavy-to-her2.png", "interface-her2-to-heavy.png",
                            "interface-after-restart.png"],
        }
        (output / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--coordinates", type=Path, required=True,
                        help="A local copy of the public RCSB 1N8Z mmCIF coordinate file")
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.coordinates), ensure_ascii=True))
