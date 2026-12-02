"""Replay the C098/C099 mutation-to-germline-reference workflow in WebView2."""
import argparse
import hashlib
import json
import tempfile
from pathlib import Path
from urllib.request import Request, urlopen

from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.SeqUtils import seq1
from playwright.sync_api import expect

from desktop_replay import ROOT, run
from antibody_insight import alignment, imports, project, structures
from antibody_insight.numbering import domains


ARTICLE = (
    "Muecksch et al., Immunity 54 (2021), 1853–1868; "
    "DOI 10.1016/j.immuni.2021.07.008"
)
PDB_URL = "https://files.rcsb.org/download/"
ENTRIES = {
    "C098": {"pdb": "7N3G", "candidate": "C098 · 1.3 months",
             "heavy": "C098 Fab Heavy Chain", "light": "C098 Fab Light Chain",
             "resolution_A": 1.42},
    "C099": {"pdb": "7N3H", "candidate": "C099 · 6.2 months",
             "heavy": "C099 Fab Heavy Chain", "light": "C099 Fab Light Chain",
             "resolution_A": 1.26},
}
CHAIN_INFO = {
    "Heavy chain": {"description": "heavy", "author": "H"},
    "Light chain": {"description": "light", "author": "L"},
}
EXAMPLE = ROOT / "examples" / "public-maturation-pair.csv"


def fetch_entry(pdb, directory, public_data=None):
    path = Path(public_data) / f"{pdb}.cif" if public_data else Path(directory) / f"{pdb}.cif"
    if not path.exists():
        if public_data:
            raise FileNotFoundError(f"Supply {path.name} in --public-data.")
        request = Request(PDB_URL + path.name, headers={"User-Agent": "Antibody Insight public workflow replay"})
        with urlopen(request, timeout=60) as response:
            raw = response.read(24 * 1024 * 1024 + 1)
        if len(raw) > 24 * 1024 * 1024:
            raise ValueError(f"RCSB entry {pdb} exceeds the application's coordinate size limit.")
        path.write_bytes(raw)
    raw = path.read_bytes()
    if not raw or len(raw) > 24 * 1024 * 1024:
        raise ValueError(f"RCSB entry {pdb} is empty or exceeds the application's coordinate size limit.")
    return path, raw, MMCIF2Dict(str(path))


def entity_data(data, description):
    entities = dict(zip(data["_entity.id"], data["_entity.pdbx_description"], strict=True))
    entity = next((key for key, value in entities.items() if value.casefold() == description.casefold()), None)
    if entity is None:
        raise ValueError(f"Missing expected PDB entity: {description}")
    sequence = "".join(seq1(monomer, custom_map={"UNK": "X"})
                       for owner, monomer in zip(data["_entity_poly_seq.entity_id"],
                                                data["_entity_poly_seq.mon_id"], strict=True)
                       if owner == entity)
    if not sequence:
        raise ValueError(f"PDB entity has no polymer sequence: {description}")
    return entity, sequence


def author_scheme(data, author_chain):
    fields = ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")
    columns = [data.get("_pdbx_poly_seq_scheme." + key, []) for key in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The PDB polymer-to-author residue table is incomplete.")
    result = {}
    for chain, position, author, insertion in zip(*columns, strict=True):
        if chain == author_chain and author not in (".", "?"):
            result[int(position)] = [int(author), "" if insertion in (".", "?") else insertion]
    return result


def observed_positions(data, entity, author_chain):
    fields = ("group_PDB", "auth_asym_id", "label_entity_id", "label_seq_id")
    columns = [data.get("_atom_site." + key, []) for key in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The PDB atom table is incomplete.")
    return {int(position) for group, chain, owner, position in zip(*columns, strict=True)
            if group == "ATOM" and chain == author_chain and owner == entity and position.isdigit()}


def build_project(path, source_dir, public_data=None):
    if not EXAMPLE.is_file():
        raise FileNotFoundError(EXAMPLE)
    packet = imports.parse_file(EXAMPLE)
    if packet["mode"] != "sequence" or len(packet["records"]) != 4:
        raise AssertionError("The public maturation example must contain four deposited Fab chains.")
    sequence_rows = {(row["candidate"], row["component"]): row["sequence"] for row in packet["records"]}
    project.create_project(path)
    project.commit(path, packet)
    summary = project.summary(path)
    candidate_ids = {row["label"]: row["id"] for row in summary["candidates"]}
    component_ids = {
        (candidate_label, row["label"]): row["id"]
        for candidate_label, candidate_id in candidate_ids.items()
        for row in summary["components"] if row["candidate"] == candidate_id
    }
    if len(component_ids) != 4:
        raise AssertionError("The sequence import did not create the two Fab pairs.")

    coordinate_entries = {}
    structure_ids = {}
    for key, record in ENTRIES.items():
        cif_path, raw, data = fetch_entry(record["pdb"], source_dir, public_data)
        coordinate_entries[key] = {
            "entry": record["pdb"], "url": PDB_URL + record["pdb"] + ".cif",
            "filename": cif_path.name, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest(),
            "method": data.get("_exptl.method", [""])[0],
            "resolution_A": record["resolution_A"],
            "chains": {},
        }
        for component_label, chain_data in CHAIN_INFO.items():
            description = record[chain_data["description"]]
            entity, deposited_sequence = entity_data(data, description)
            candidate = record["candidate"]
            input_sequence = sequence_rows[(candidate, component_label)]
            if deposited_sequence != input_sequence:
                raise AssertionError(f"The example sequence differs from {record['pdb']} entity {entity}.")
            component_id = component_ids[(candidate, component_label)]
            component = project.component_detail(path, component_id)
            coordinate_packet = structures.preview(cif_path, component)
            author = chain_data["author"]
            mapping = coordinate_packet["mappings"].get(author)
            if mapping is None or len(mapping) != len(deposited_sequence):
                raise AssertionError(f"No exact {record['pdb']} author-chain {author} mapping for {description}.")
            scheme = author_scheme(data, author)
            observed = observed_positions(data, entity, author)
            for position, author_position in enumerate(mapping, 1):
                independent = scheme.get(position) if position in observed else None
                if author_position != independent:
                    raise AssertionError((record["pdb"], author, position, author_position, independent))
            if mapping[26] != [27, ""]:
                raise AssertionError(f"{record['pdb']} position 27 did not map to author {author}:27.")
            structures.save(path, coordinate_packet, author, "Experimental")
            structure = project.component_detail(path, component_id)["structures"][-1]
            structure_ids[(key, component_label)] = structure["id"]
            coordinate_entries[key]["chains"][component_label] = {
                "entity": entity, "description": description, "author_chain": author,
                "sequence_length": len(deposited_sequence),
                "observed_positions": len(observed),
                "unobserved_positions": [index for index, value in enumerate(mapping, 1) if value is None],
                "sequence_sha256": hashlib.sha256(deposited_sequence.encode("ascii")).hexdigest(),
                "residue_27": {"sequence_position": 27, "author_residue": mapping[26],
                               "amino_acid": deposited_sequence[26]},
                "structure_id": structure["id"],
            }

    variant = project.component_detail(path, component_ids[(ENTRIES["C099"]["candidate"], "Heavy chain")])
    reference = project.component_detail(path, component_ids[(ENTRIES["C098"]["candidate"], "Heavy chain")])
    aligned = alignment.align_pair(variant["seq"], reference["seq"], "AA")
    if not aligned["unique"] or aligned["paired"] != len(variant["seq"]) or len(aligned["columns"]) != len(reference["seq"]):
        raise AssertionError("The deposited C099/C098 heavy chains did not align uniquely end-to-end.")
    imgt_by_sequence_position = {
        residue["position"]: residue
        for domain in domains(variant["seq"])["domains"]
        for residue in domain["residues"]
    }
    changes = []
    for query, ref in aligned["columns"]:
        if query is None or ref is None:
            continue
        query_aa, ref_aa = variant["seq"][query - 1], reference["seq"][ref - 1]
        if query_aa != ref_aa:
            number = imgt_by_sequence_position.get(query)
            changes.append({"variant_sequence_position": query, "variant_aa": query_aa,
                            "reference_sequence_position": ref, "reference_aa": ref_aa,
                            "imgt": number["label"] if number else None,
                            "imgt_region": number["region"] if number else None})
    expected_changes = [(27, "I", 27, "F"), (51, "M", 51, "I"), (53, "A", 53, "S"),
                        (58, "F", 58, "Y"), (73, "D", 73, "N"), (79, "F", 79, "Y"), (92, "I", 92, "V")]
    actual_changes = [(item["variant_sequence_position"], item["variant_aa"],
                       item["reference_sequence_position"], item["reference_aa"]) for item in changes]
    if actual_changes != expected_changes:
        raise AssertionError(f"Unexpected deposited heavy-chain differences: {actual_changes}")
    f27i = imgt_by_sequence_position[27]
    if (f27i["label"], f27i["region"]) != ("28", "CDR1"):
        raise AssertionError("The F27I site did not map to IMGT 28 / CDR1 / sequence 27.")
    return {
        "example_file": EXAMPLE.name,
        "example_sha256": hashlib.sha256(EXAMPLE.read_bytes()).hexdigest(),
        "pdb_entries": coordinate_entries,
        "candidate_ids": candidate_ids,
        "component_ids": {f"{candidate} / {component}": key
                           for (candidate, component), key in component_ids.items()},
        "structure_ids": {f"{ENTRIES[candidate]['candidate']} / {component}": structure_id
                          for (candidate, component), structure_id in structure_ids.items()},
        "heavy_chain_alignment": {"unique": aligned["unique"], "method": aligned["method"],
                                  "paired_columns": aligned["paired"], "gaps": len(aligned["columns"]) - aligned["paired"],
                                  "identity": aligned["matches"] / aligned["paired"], "differences": changes},
        "selected_mutation": {
            "paper_notation": "F27I_HC", "reference": {"candidate": "C098", "sequence_position": 27,
                "amino_acid": "F", "pdb": "7N3G", "author_chain": "H", "author_residue": 27},
            "variant": {"candidate": "C099", "sequence_position": 27, "amino_acid": "I",
                "pdb": "7N3H", "author_chain": "H", "author_residue": 27},
            "product_numbering": {"scheme": "IMGT", "position": "28", "region": "CDR1",
                                  "sequence_position": 27},
        },
    }


def run_workflow(path, output_dir, executable, setup):
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    c098 = ENTRIES["C098"]["candidate"]
    c099 = ENTRIES["C099"]["candidate"]
    c098_heavy = setup["component_ids"][f"{c098} / Heavy chain"]
    c099_heavy = setup["component_ids"][f"{c099} / Heavy chain"]
    c098_structure = setup["structure_ids"][f"{c098} / Heavy chain"]
    c099_structure = setup["structure_ids"][f"{c099} / Heavy chain"]
    interaction = {}

    def exercise(page, _pid):
        expect(page.locator("#tree .candidate")).to_have_count(2, timeout=30000)
        page.locator(f'#tree .part[data-key="{c099_heavy}"]').click()
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c099_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3H.cif · Experimental · Chain H")
        expect(page.locator("#coordinate")).to_have_text("Chain H · sequence 1 · no observed coordinates")
        page.locator("#pos").fill("27")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        expect(page.locator("#numberingToggle")).to_be_visible(timeout=30000)
        page.locator("#numberingToggle").click()
        region = page.locator('#numberingPanel select[aria-label="Numbered region"]')
        expect(region).to_be_visible(timeout=30000)
        region.select_option("CDR1")
        mutation = page.locator('#sequenceBody .base[data-base="27"]')
        expect(mutation).to_have_text("I", timeout=30000)
        mutation.click()
        expect(page.locator("#numberedPosition")).to_have_text("IMGT 28 · CDR1 · sequence 27")
        expect(page.locator("#activeContext")).to_contain_text("I 27")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        page.locator("#focusResidue").click()
        page.screenshot(path=str(output_dir / "variant-cdr1-7n3h.png"))

        page.locator("#pos").fill("230")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text("Chain H · sequence 230 · no observed coordinates")
        expect(page.locator("#focusResidue")).to_be_disabled()
        page.locator("#pos").fill("27")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")

        page.locator("#reference").select_option(c098_heavy)
        page.get_by_role("button", name="Align sequences", exact=True).click()
        expect(page.locator("#sequenceBody")).to_contain_text("223/230 paired columns · 0 gap columns")
        expect(page.locator("#sequenceBody")).to_contain_text("Query 27 I → reference 27 F")
        page.screenshot(path=str(output_dir / "aligned-f27i.png"))
        page.get_by_role("button", name="Inspect aligned reference", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("C098 · 1.3 months / Heavy chain")
        expect(page.locator("#referenceScope")).to_have_text("Reference coordinates for C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c098_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3G.cif · Experimental · Chain H")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        expect(page.locator("#sequenceBody")).to_contain_text("F")
        expect(page.locator("#activeContext")).to_contain_text("F 27")
        assert page.locator("#molecule canvas").count() > 0
        page.locator("#focusResidue").click()
        page.screenshot(path=str(output_dir / "germline-reference-cdr1-7n3g.png"))
        interaction.update({"variant": "C099", "reference": "C098", "mutation": "F27I_HC",
                            "product_numbering": "IMGT 28 · CDR1 · sequence 27",
                            "reference_structure": "7N3G Chain H", "reference_author_residue": 27,
                            "variant_structure_before_reference": "7N3H Chain H",
                            "unobserved_variant_positions_have_no_coordinates": [1, 230],
                            "reference_context_visible": True, "structure_canvas_rendered": True})

        page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c099_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3H.cif · Experimental · Chain H")
        expect(page.locator("#pos")).to_have_value("27")
        expect(page.locator("#sequenceBody")).to_contain_text("Query 27 I → reference 27 F")
        page.screenshot(path=str(output_dir / "returned-to-c099-7n3h.png"))
        page.get_by_role("button", name="Inspect aligned reference", exact=True).click()
        expect(page.locator("#referenceScope")).to_contain_text("Reference coordinates for C099")
        page.evaluate("async () => { await save(); return true; }")

    source = run(path, output_dir, False, executable, exercise, window_size=(1360, 900))

    def resume(page, _pid):
        expect(page.locator("#identity")).to_contain_text("C098 · 1.3 months / Heavy chain", timeout=30000)
        expect(page.locator("#referenceScope")).to_have_text("Reference coordinates for C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c098_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3G.cif · Experimental · Chain H")
        expect(page.locator("#pos")).to_have_value("27")
        expect(page.locator("#coordinate")).to_have_text("Chain H · 27 · sequence 27")
        expect(page.locator("#activeContext")).to_contain_text("F 27")
        page.screenshot(path=str(output_dir / "reopened-c098-reference-7n3g.png"))
        page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
        expect(page.locator("#identity")).to_contain_text("C099 · 6.2 months / Heavy chain")
        expect(page.locator("#model")).to_have_value(c099_structure)
        expect(page.locator("#model option:checked")).to_contain_text("7N3H.cif · Experimental · Chain H")
        expect(page.locator("#pos")).to_have_value("27")
        page.screenshot(path=str(output_dir / "reopened-return-to-c099.png"))

    restarted = run(path, output_dir, True, executable, resume, window_size=(1360, 900))
    return {"source_gui": source, "restart_gui": restarted, "interactive_checks": interaction,
            "screenshots": ["variant-cdr1-7n3h.png", "aligned-f27i.png", "germline-reference-cdr1-7n3g.png",
                            "returned-to-c099-7n3h.png", "reopened-c098-reference-7n3g.png",
                            "reopened-return-to-c099.png"]}


def verify(output, executable=None, public_data=None):
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    if not output.parent.is_dir():
        raise FileNotFoundError(output.parent)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-maturation-pair-") as temp:
        root = Path(temp)
        source_dir = root / "sources"
        source_dir.mkdir()
        results = {}
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            database = root / f"{name}.ais"
            setup = build_project(database, source_dir, public_data)
            results[name] = run_workflow(database, output.parent / name, binary, setup)
        record = {
            "study": ARTICLE,
            "source_data_license": "CC0 1.0 for PDB archive data",
            "sources": {
                "article": "https://doi.org/10.1016/j.immuni.2021.07.008",
            "PDB": setup["pdb_entries"],
                "example_file": {"path": "examples/public-maturation-pair.csv",
                                 "sha256": setup["example_sha256"]},
            },
            "derived": {"heavy_chain_alignment": setup["heavy_chain_alignment"],
                        "selected_mutation": setup["selected_mutation"]},
            "runs": results,
            "acceptance_boundary": {
                "verified": ["AC-06: C099 CDRH1 difference maps to C098 reference residue and its deposited structure",
                             "R-08: candidate, sequence alignment and structure selection remain linked",
                             "R-09: reference selection and return link survive project reopen",
                             "V-09: deposited sequence to author residue mapping and IMGT mapping",
                             "V-11: source and packaged Windows GUI replay",
                             "V-17: reference and variant identities stay distinct in the visible UI"],
                "not_claimed": ["C099 is a clonally related naturally matured antibody, not an engineered single F27I mutant",
                                "the sequence/structure comparison does not establish a mutation's causal effect",
                                "no assay value or missing experimental condition is supplied by this example",
                                "the software is not complete across all R, AC or V requirements"],
            },
        }
        output.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path, help="Also run the current Windows distribution.")
    parser.add_argument("--public-data", type=Path, help="Use a directory containing 7N3G.cif and 7N3H.cif.")
    args = parser.parse_args()
    verify(args.output, args.executable, args.public_data)
