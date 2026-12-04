"""Replay deposited disulfide annotations from 8J6F in the Windows desktop UI."""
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


EXPECTED_LINKS = [(22, 96), (146, 202)]
EXPECTED_AUTHOR_LINKS = [(22, 96), (146, 202)]


def polymer_sequence(data, entity):
    positions = {}
    for owner, number, monomer in zip(
        data["_entity_poly_seq.entity_id"], data["_entity_poly_seq.num"],
        data["_entity_poly_seq.mon_id"], strict=True,
    ):
        if owner == entity:
            positions[int(number)] = seq1(monomer, custom_map={"UNK": "X"})
    if not positions or set(positions) != set(range(1, len(positions) + 1)):
        raise ValueError("The deposited antibody polymer sequence is incomplete.")
    sequence = "".join(positions[index] for index in range(1, len(positions) + 1))
    if "X" in sequence:
        raise ValueError("The deposited antibody polymer contains an unresolved residue.")
    return sequence


def build_project(path, cif_path):
    data = MMCIF2Dict(str(cif_path))
    entities = sorted({entity for chain, entity, group in zip(
        data["_atom_site.auth_asym_id"], data["_atom_site.label_entity_id"],
        data["_atom_site.group_PDB"], strict=True,
    ) if chain == "H" and group == "ATOM"})
    if len(entities) != 1:
        raise ValueError(f"Expected one deposited polymer entity for author chain H: {entities}")
    entity = entities[0]
    sequence = polymer_sequence(data, entity)
    source = path.parent / "8J6F-heavy-chain.faa"
    source.write_text(f">8J6F_H|entity_{entity}\n{sequence}\n", encoding="ascii")
    project.create_project(path)
    packet = imports.parse_file(source)
    components = project.commit(path, packet, [{"candidate": "8J6F antibody", "component": "Heavy chain"}])
    component = project.component_detail(path, components[0])
    coordinates = structures.preview(cif_path, component)
    if coordinates["mappings"].get("H") is None:
        raise AssertionError("The deposited author chain H did not map to the antibody sequence.")
    links = coordinates["disulfides"].get("H", [])
    fields = ("id", "conn_type_id", "ptnr1_auth_asym_id", "ptnr1_auth_seq_id",
              "pdbx_ptnr1_PDB_ins_code", "ptnr1_label_comp_id", "ptnr2_auth_asym_id",
              "ptnr2_auth_seq_id", "pdbx_ptnr2_PDB_ins_code", "ptnr2_label_comp_id")
    columns = [data.get("_struct_conn." + field, []) for field in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The deposited structural connection table is incomplete.")
    deposited = []
    for row in zip(*columns, strict=True):
        record, kind, chain1, number1, insertion1, residue1, chain2, number2, insertion2, residue2 = row
        if kind.lower().startswith("disulf") and "H" in (chain1, chain2):
            deposited.append({
                "source_record": record,
                "author_residues": [[chain1, int(number1), "" if insertion1 in (".", "?") else insertion1,
                                     residue1],
                                    [chain2, int(number2), "" if insertion2 in (".", "?") else insertion2,
                                     residue2]],
            })
    raw_author_links = [tuple(endpoint[1] for endpoint in record["author_residues"])
                        for record in deposited]
    if raw_author_links != EXPECTED_AUTHOR_LINKS or any(
        any(endpoint[0] != "H" or endpoint[3] != "CYS" for endpoint in record["author_residues"])
        for record in deposited
    ):
        raise AssertionError({"independent_deposited_links": deposited})
    observed_links = [tuple(endpoint["sequence_position"] for endpoint in link["endpoints"])
                      for link in links]
    if observed_links != EXPECTED_LINKS:
        raise AssertionError({"expected_sequence_positions": EXPECTED_LINKS,
                              "observed_sequence_positions": observed_links})
    for link, record in zip(links, deposited, strict=True):
        if link["source_record"] != record["source_record"] or [
            [endpoint["chain"], *endpoint["author_residue"], endpoint["residue_name"]]
            for endpoint in link["endpoints"]
        ] != record["author_residues"]:
            raise AssertionError({"parsed_link": link, "independent_source_record": record})
    method = "; ".join(data.get("_exptl.method", []))
    if not method:
        raise ValueError("The coordinate deposition does not report an experimental method.")
    structures.save(path, coordinates, "H", "Experimental")
    return {
        "pdb": "8J6F", "coordinate_file": cif_path.name,
        "coordinate_bytes": cif_path.stat().st_size,
        "coordinate_sha256": hashlib.sha256(cif_path.read_bytes()).hexdigest(),
        "entity": entity, "author_chain": "H", "sequence_length": len(sequence),
        "experimental_method": method, "source_records": [link["source_record"] for link in links],
        "sequence_positions": [list(link) for link in observed_links],
        "independent_deposited_records": deposited,
        "author_positions": [[endpoint["author_residue"] for endpoint in item["endpoints"]]
                             for item in links],
        "component_id": component["id"],
    }


def selected_atoms(page, positions):
    return page.evaluate("""positions => {
      const selectors=positions.map(index=>coordinates.mapping[index-1]).filter(Boolean).map(position=>({
        chain:coordinates.chain,resi:position[0],icode:position[1]||" ",hetflag:false
      }));
      const atoms=fixedModel.selectedAtoms({or:selectors});
      return [...new Set(atoms.map(atom=>String(atom.resi)+(atom.icode||"").trim()))];
    }""", positions)


def exercise_factory(component_id, output, reopen):
    def exercise(page, _pid):
        if not reopen:
            page.locator(f'.component-row[data-key="{component_id}"] button.part').click()
        expect(page.locator("#identity")).to_contain_text("8J6F antibody / Heavy chain")
        if reopen:
            expect(page.locator("#pos")).to_have_value("202")
            expect(page.locator("#visibleRange")).to_have_text("1–226 aa")
        else:
            page.locator("#sequenceZoom").evaluate("""element=>{
              element.value="0";
              element.dispatchEvent(new Event("input",{bubbles:true}));
            }""")
            expect(page.locator("#visibleRange")).to_have_text("1–226 aa")
        expect(page.locator(".disulfide-row")).to_have_count(2)
        expected = [(22, 96), (146, 202)]
        rows = page.locator(".disulfide-row")
        for index, (first, second) in enumerate(expected):
            row = rows.nth(index)
            expect(row).to_contain_text(f"seq {first} ↔ seq {second}")
            title = row.locator("span").get_attribute("title") or ""
            assert "8J6F.cif" in title and "Experimental coordinates" in title, title
            assert "no geometry-based inference" in title, title
            for position in (first, second):
                marker = page.locator(f'.disulfide-endpoint[data-position="{position}"]')
                expect(marker).to_be_visible()
                marker.click()
                expect(page.locator("#pos")).to_have_value(str(position))
                expect(page.locator("#coordinate")).to_contain_text(f"sequence {position}")
                assert selected_atoms(page, [position]), f"No deposited atoms selected at sequence {position}."
        assert len(page.locator(".disulfide-endpoint").all()) == 4
        page.screenshot(path=str(output / ("reopened-8j6f-disulfides.png" if reopen
                                           else "8j6f-disulfide-track.png")))
        page.locator("#pos").fill("202")
        page.locator("#pos").press("Enter")
        page.evaluate("async()=>await save()")
    return exercise


def verify(output, cif_path, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    cif_path = Path(cif_path).resolve()
    with tempfile.TemporaryDirectory(prefix="antibody-insight-8j6f-disulfide-") as tmp:
        project_path = Path(tmp) / "8J6F disulfide review.ais"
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
                "deposited _struct_conn disulfide records map to exact author chain and sequence positions",
                "both endpoints select the mapped residue in the 3D structure",
                "source filename, experimental origin, and no-inference status are visible",
                "both links and their endpoints are restored after a fresh application process",
            ],
            "screenshots": ["8j6f-disulfide-track.png", "reopened-8j6f-disulfides.png"],
            "runs": runs,
        }
        (output / "public-disulfide-replay.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--coordinates", type=Path, required=True,
                        help="A local copy of the public RCSB 8J6F mmCIF coordinate file")
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.coordinates, args.executable), ensure_ascii=True))
