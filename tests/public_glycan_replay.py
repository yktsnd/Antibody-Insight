"""Replay deposited protein-to-sugar links from 1N8Z in the Windows desktop UI."""
import argparse
import hashlib
import json
import tempfile
from pathlib import Path

from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.SeqUtils import seq1
from playwright.sync_api import expect

from desktop_replay import run as run_desktop
from antibody_insight import imports, project, structures


EXPECTED_LINKS = [(165, 766, "NAG"), (237, 738, "NAG")]


def polymer_sequence(data, entity):
    positions = {}
    for owner, number, monomer in zip(
        data["_entity_poly_seq.entity_id"], data["_entity_poly_seq.num"],
        data["_entity_poly_seq.mon_id"], strict=True,
    ):
        if owner == entity:
            positions[int(number)] = seq1(monomer, custom_map={"UNK": "X"})
    if not positions or set(positions) != set(range(1, len(positions) + 1)):
        raise ValueError("The deposited protein polymer sequence is incomplete.")
    sequence = "".join(positions[index] for index in range(1, len(positions) + 1))
    if "X" in sequence:
        raise ValueError("The deposited protein polymer contains an unresolved residue.")
    return sequence


def independent_glycan_records(data):
    sugars = {str(identifier).upper(): kind for identifier, kind in zip(
        data.get("_chem_comp.id", []), data.get("_chem_comp.type", []), strict=True)
        if "saccharide" in str(kind).casefold()}
    fields = ("id", "conn_type_id", "ptnr1_auth_asym_id", "ptnr1_auth_seq_id",
              "pdbx_ptnr1_PDB_ins_code", "ptnr1_label_comp_id", "ptnr2_auth_asym_id",
              "ptnr2_auth_seq_id", "pdbx_ptnr2_PDB_ins_code", "ptnr2_label_comp_id")
    columns = [data.get("_struct_conn." + field, []) for field in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The deposited structural connection table is incomplete.")
    records = []
    for row in zip(*columns, strict=True):
        record, kind, chain1, number1, insertion1, comp1, chain2, number2, insertion2, comp2 = row
        if str(kind).casefold() not in {"covale", "glycosyl", "glycosid"}:
            continue
        comp1, comp2 = str(comp1).upper(), str(comp2).upper()
        if (comp1 in sugars) == (comp2 in sugars):
            continue
        protein, sugar = ((chain2, number2, insertion2, comp2),
                          (chain1, number1, insertion1, comp1)) if comp1 in sugars else (
                          (chain1, number1, insertion1, comp1),
                          (chain2, number2, insertion2, comp2))
        if protein[0] != "C":
            continue
        records.append({"source_record": record, "protein_author_residue": [int(protein[1]),
                        "" if protein[2] in (".", "?") else protein[2]],
                        "protein_residue": protein[3], "sugar_author_chain": sugar[0],
                        "sugar_author_residue": [int(sugar[1]),
                        "" if sugar[2] in (".", "?") else sugar[2]],
                        "sugar_component": sugar[3], "chemical_type": sugars[sugar[3]]})
    return records


def independent_author_scheme(data):
    fields = ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")
    columns = [data.get("_pdbx_poly_seq_scheme." + field, []) for field in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The deposited polymer-to-author residue table is incomplete.")
    scheme = {}
    for chain, sequence_position, author_number, insertion in zip(*columns, strict=True):
        if chain != "C" or not author_number.lstrip("-").isdigit():
            continue
        key = (chain, int(sequence_position))
        if key in scheme:
            raise ValueError(f"The deposited author scheme duplicates {key}.")
        scheme[key] = [int(author_number), "" if insertion in (".", "?") else insertion]
    return scheme


def build_project(path, cif_path):
    data = MMCIF2Dict(str(cif_path))
    entities = sorted({entity for chain, entity, group in zip(
        data["_atom_site.auth_asym_id"], data["_atom_site.label_entity_id"],
        data["_atom_site.group_PDB"], strict=True,
    ) if chain == "C" and group == "ATOM"})
    if len(entities) != 1:
        raise ValueError(f"Expected one deposited protein entity for author chain C: {entities}")
    entity = entities[0]
    sequence = polymer_sequence(data, entity)
    source = path.parent / "1N8Z-antigen-chain-c.faa"
    source.write_text(f">1N8Z_HER2_entity_{entity}\n{sequence}\n", encoding="ascii")
    project.create_project(path)
    packet = imports.parse_file(source)
    components = project.commit(path, packet, [{"candidate": "1N8Z complex", "component": "HER2 antigen"}])
    component = project.component_detail(path, components[0])
    coordinates = structures.preview(cif_path, component)
    if coordinates["mappings"].get("C") is None:
        raise AssertionError("The deposited author chain C did not map to the antigen sequence.")
    source_records = independent_glycan_records(data)
    if [(item["protein_author_residue"][0], item["sugar_author_residue"][0], item["sugar_component"])
        for item in source_records] != EXPECTED_LINKS:
        raise AssertionError({"independent_glycan_records": source_records})
    links = coordinates["glycans"].get("C", [])
    parsed = [(item["endpoints"][0]["author_residue"][0],
               item["endpoints"][1]["author_residue"][0],
               item["endpoints"][1]["residue_name"]) for item in links]
    if parsed != EXPECTED_LINKS:
        raise AssertionError({"expected_links": EXPECTED_LINKS, "parsed_links": parsed})
    scheme = independent_author_scheme(data)
    scheme_positions = []
    for record in source_records:
        matches = [position for (chain, position), author in scheme.items()
                   if chain == "C" and author == record["protein_author_residue"]]
        if len(matches) != 1:
            raise AssertionError({"source_record": record, "author_scheme_matches": matches})
        scheme_positions.append(matches[0])
    parsed_positions = [item["endpoints"][0]["sequence_position"] for item in links]
    if parsed_positions != scheme_positions or parsed_positions != [165, 237]:
        raise AssertionError({"sequence_positions": [item["endpoints"][0]["sequence_position"] for item in links]})
    if any(item["endpoints"][1]["sequence_position"] is not None for item in links):
        raise AssertionError("A sugar residue was incorrectly mapped to the protein sequence.")
    for link, record in zip(links, source_records, strict=True):
        site, sugar = link["endpoints"]
        if (link["source_record"] != record["source_record"]
                or link["chemical_type"] != record["chemical_type"]
                or site["author_residue"] != record["protein_author_residue"]
                or site["residue_name"] != record["protein_residue"]
                or sugar["author_residue"] != record["sugar_author_residue"]
                or sugar["residue_name"] != record["sugar_component"]):
            raise AssertionError({"product_link": link, "source_record": record})
    method = "; ".join(data.get("_exptl.method", []))
    if not method:
        raise ValueError("The coordinate deposition does not report an experimental method.")
    structures.save(path, coordinates, "C", "Experimental")
    return {
        "pdb": "1N8Z", "coordinate_file": cif_path.name,
        "coordinate_bytes": cif_path.stat().st_size,
        "coordinate_sha256": hashlib.sha256(cif_path.read_bytes()).hexdigest(),
        "entity": entity, "author_chain": "C", "sequence_length": len(sequence),
        "experimental_method": method, "source_records": source_records,
        "author_scheme_sequence_positions": scheme_positions,
        "sequence_positions": [[item["endpoints"][0]["sequence_position"],
                                item["endpoints"][1]["residue_name"]]
                               for item in links],
        "component_id": component["id"],
    }


def selected_atoms(page, position):
    return page.evaluate("""index => {
      const key=coordinates.mapping[index-1];
      if(!key)return [];
      const atoms=fixedModel.selectedAtoms({chain:coordinates.chain,resi:key[0],icode:key[1]||" ",hetflag:false});
      return [...new Set(atoms.map(atom=>String(atom.resi)+(atom.icode||"").trim()))];
    }""", position)


def exercise_factory(component_id, output, reopen):
    def exercise(page, _pid):
        if not reopen:
            page.locator(f'.component-row[data-key="{component_id}"] button.part').click()
        expect(page.locator("#identity")).to_contain_text("1N8Z complex / HER2 antigen")
        if reopen:
            expect(page.locator("#pos")).to_have_value("237")
            expect(page.locator("#visibleRange")).to_have_text("1–607 aa")
        else:
            page.locator("#sequenceZoom").evaluate("""element=>{
              element.value="0";
              element.dispatchEvent(new Event("input",{bubbles:true}));
            }""")
            expect(page.locator("#visibleRange")).to_have_text("1–607 aa")
        expect(page.locator("#coordinate")).to_contain_text("Chain C", timeout=30000)
        expect(page.locator(".glycan-row")).to_have_count(2, timeout=30000)
        for index, (position, sugar_author, sugar_name) in enumerate(EXPECTED_LINKS):
            row = page.locator(".glycan-row").nth(index)
            expect(row).to_contain_text(f"seq {position} ASN")
            expect(row).to_contain_text(f"{sugar_name} · C:{sugar_author} (sugar)")
            title = row.locator("span").get_attribute("title") or ""
            assert "1N8Z.cif" in title and "Experimental coordinates" in title, title
            assert "D-saccharide, beta linking" in title, title
            assert "no sequence/geometry-based inference" in title, title
            marker = page.locator(f'.glycan-row .glycan-endpoint[data-position="{position}"]')
            expect(marker).to_be_visible()
            marker.click()
            expect(page.locator("#pos")).to_have_value(str(position))
            expect(page.locator("#coordinate")).to_contain_text(f"sequence {position}")
            assert selected_atoms(page, position), f"No deposited atoms selected at sequence {position}."
        assert page.locator(".glycan-row .glycan-endpoint").count() == 2
        page.screenshot(path=str(output / ("reopened-1n8z-glycan-links.png" if reopen
                                           else "1n8z-glycan-links.png")))
        page.locator("#pos").fill("237")
        page.locator("#pos").press("Enter")
        page.evaluate("async()=>await save()")
    return exercise


def verify(output, cif_path, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    cif_path = Path(cif_path).resolve()
    with tempfile.TemporaryDirectory(prefix="antibody-insight-1n8z-glycan-") as tmp:
        project_path = Path(tmp) / "1N8Z glycan review.ais"
        setup = build_project(project_path, cif_path)
        runs = {}
        for reopen in (False, True):
            name = "reopen" if reopen else "initial"
            runs[name] = run_desktop(project_path, output, reopen, executable,
                                     exercise_factory(setup["component_id"], output, reopen), (1440, 920))
        summary = {
            "pass": all(item["pass"] for item in runs.values()),
            "source": {key: value for key, value in setup.items() if key != "component_id"},
            "checks": [
                "mmCIF explicitly classifies the attached chemical component as a saccharide",
                "two covalent protein-to-NAG records map to exact author and sequence coordinates",
                "only the protein endpoint selects a residue; sugar residues are never mis-mapped as protein",
                "source, experimental origin, and chemical type remain visible in the GUI",
                "both annotation records and selected sequence state restore in a fresh process",
            ],
            "screenshots": ["1n8z-glycan-links.png", "reopened-1n8z-glycan-links.png"],
            "runs": runs,
        }
        (output / "public-glycan-replay.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--coordinates", type=Path, required=True,
                        help="A local copy of the public RCSB 1N8Z mmCIF coordinate file")
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.coordinates, args.executable), ensure_ascii=True))
