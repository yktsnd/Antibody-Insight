"""Replay one published measurement-to-sequence-to-structure workflow in WebView2."""
import argparse
import csv
import hashlib
import json
import struct
import tempfile
from collections import defaultdict
from pathlib import Path
from urllib.request import Request, urlopen

from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from Bio.SeqUtils import seq1
from playwright.sync_api import expect

from desktop_replay import ROOT, run
from file_replay import choose_file
from antibody_insight import imports, numbering, project, structures


PDB_ENTRIES = {
    "2H2": ("7DK4", {"Heavy chain": "The heavy chain of 2H2 Fab",
                       "Light chain": "The light chain of 2H2 Fab"}),
    "3C1": ("7DCC", {"Heavy chain": "The heavy chain of 3C1 fab",
                       "Light chain": "The light chain of 3C1 fab"}),
}
IC50 = {"2H2": 0.025, "3C1": 0.508}
METRIC = "Pseudovirus neutralization IC50"
UNIT = "µg/mL"
CONDITIONS = "SARS-CoV-2 spike MLV pseudovirus; HEK 293T-hACE2; luciferase at 48 h"
ARTICLE = "Zhang et al., Nature Communications 12:264 (2021), Fig. 1d; DOI 10.1038/s41467-020-20465-w"
RCSB = "https://files.rcsb.org/download/"


def fetch_entry(pdb, directory, public_data=None):
    path = Path(public_data) / f"{pdb}.cif" if public_data else directory / f"{pdb}.cif"
    if not path.exists():
        request = Request(RCSB + path.name, headers={"User-Agent": "Antibody Insight public workflow replay"})
        with urlopen(request, timeout=60) as response:
            raw = response.read(24 * 1024 * 1024 + 1)
        if len(raw) > 24 * 1024 * 1024:
            raise ValueError(f"RCSB entry {pdb} exceeds the application's coordinate size limit.")
        path.write_bytes(raw)
    raw = path.read_bytes()
    if not raw or len(raw) > 24 * 1024 * 1024:
        raise ValueError(f"RCSB entry {pdb} is empty or exceeds the application's coordinate size limit.")
    data = MMCIF2Dict(str(path))
    return path, raw, data


def entity_data(data, description):
    descriptions = dict(zip(data["_entity.id"], data["_entity.pdbx_description"], strict=True))
    entity = next((key for key, value in descriptions.items() if value.casefold() == description.casefold()), None)
    if entity is None:
        raise ValueError(f"PDB entry does not contain the expected antibody entity: {description}")
    positions = defaultdict(dict)
    for key, index, residue in zip(data["_entity_poly_seq.entity_id"], data["_entity_poly_seq.num"],
                                   data["_entity_poly_seq.mon_id"], strict=True):
        if key == entity:
            number = int(index)
            if number in positions[entity]:
                raise ValueError(f"PDB entity has duplicate polymer position {number}.")
            positions[entity][number] = seq1(residue, custom_map={"UNK": "X"})
    sequence = "".join(positions[entity].get(i, "?") for i in range(1, len(positions[entity]) + 1))
    if not sequence or "?" in sequence:
        raise ValueError(f"PDB entity sequence is incomplete: {description}")
    return entity, description, sequence


def author_scheme(data):
    names = ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")
    fields = [data.get("_pdbx_poly_seq_scheme." + name, []) for name in names]
    if len({len(field) for field in fields}) != 1:
        raise ValueError("The PDB polymer-to-author residue table is incomplete.")
    result = {}
    for chain, position, author_number, insertion in zip(*fields, strict=True):
        if author_number in (".", "?"):
            continue
        result[(chain, int(position))] = [int(author_number), "" if insertion in (".", "?") else insertion]
    return result


def observed_polymer_positions(data, chain, entity):
    fields = ("group_PDB", "auth_asym_id", "label_entity_id", "label_seq_id")
    columns = [data.get("_atom_site." + field, []) for field in fields]
    if len({len(column) for column in columns}) != 1:
        raise ValueError("The PDB atom table is incomplete.")
    return {int(position) for group, author, owner, position in zip(*columns, strict=True)
            if group == "ATOM" and author == chain and owner == entity and position.isdigit()}


def build_project(path, source_dir, public_data=None):
    entries, sequences, pdbcif = {}, {}, {}
    for candidate, (pdb, parts) in PDB_ENTRIES.items():
        cif_path, raw, data = fetch_entry(pdb, source_dir, public_data)
        entries[pdb] = {"url": RCSB + pdb + ".cif", "sha256": hashlib.sha256(raw).hexdigest(),
                        "bytes": len(raw), "path": cif_path.name}
        pdbcif[pdb] = (cif_path, raw, data, author_scheme(data))
        for label, description in parts.items():
            entity, _, sequence = entity_data(data, description)
            sequences[(candidate, label)] = {"pdb": pdb, "entity": entity, "description": description,
                                               "sequence": sequence,
                                               "sha256": hashlib.sha256(sequence.encode("ascii")).hexdigest()}

    fasta = source_dir / "published-antibody-chains.faa"
    binding_rows = []
    with fasta.open("w", encoding="ascii", newline="\n") as handle:
        for candidate in PDB_ENTRIES:
            for label in ("Heavy chain", "Light chain"):
                record = sequences[(candidate, label)]
                handle.write(f">{candidate}_{label.replace(' ', '_')}|PDB_{record['pdb']}_entity_{record['entity']}\n")
                handle.write(record["sequence"] + "\n")
                binding_rows.append({"candidate": candidate, "component": label})

    project.create_project(path)
    sequence_packet = imports.parse_file(fasta)
    if len(sequence_packet["records"]) != 4:
        raise AssertionError("The PDB-derived antibody FASTA did not contain four chains.")
    component_ids = project.commit(path, sequence_packet, binding_rows)
    summary = project.summary(path)
    candidates = {row["label"]: row["id"] for row in summary["candidates"]}
    candidate_labels = {key: label for label, key in candidates.items()}
    component_by_label = {(candidate_labels[item["candidate"]], item["label"]): item["id"]
                          for item in summary["components"]}

    structures_report = []
    missing_3c1_heavy = None
    imgt = {}
    for candidate in PDB_ENTRIES:
        for label in ("Heavy chain", "Light chain"):
            record = sequences[(candidate, label)]
            pdb = record["pdb"]
            cif_path, raw, data, scheme = pdbcif[pdb]
            component = project.component_detail(path, component_by_label[(candidate, label)])
            packet = structures.preview(cif_path, component)
            if not packet["mappings"]:
                raise AssertionError(f"No exact deposited chain maps to {candidate} {label}.")
            chain = min(packet["mappings"], key=lambda key:(-sum(value is not None for value in packet["mappings"][key]), key))
            mapping = packet["mappings"][chain]
            for position, author_position in enumerate(mapping, 1):
                independent = scheme.get((chain, position))
                if author_position is not None and independent != author_position:
                    raise AssertionError((pdb, chain, position, author_position, independent))
            observed = observed_polymer_positions(data, chain, record["entity"])
            absent = [position for position, author_position in enumerate(mapping, 1) if author_position is None]
            if any(position in observed for position in absent):
                raise AssertionError(f"The product marked an observed polymer position absent in {pdb} {chain}.")
            structures.save(path, packet, chain, "Experimental")
            with project.connection(path) as db:
                saved = db.execute("SELECT id,hash FROM structure WHERE component=? ORDER BY rowid DESC LIMIT 1",
                                   (component["id"],)).fetchone()
            structures_report.append({"candidate": candidate, "component": label, "pdb": pdb,
                                      "entity": record["entity"], "author_chain": chain,
                                      "sequence_length": len(record["sequence"]),
                                      "observed_positions": sum(value is not None for value in mapping),
                                      "unobserved_positions": absent,
                                      "coordinate_sha256": saved["hash"], "structure_id": saved["id"]})
            if candidate == "3C1" and label == "Heavy chain":
                missing_3c1_heavy = {"component": component["id"], "chain": chain,
                                     "sequence_position": 1, "observed": mapping[0] is not None,
                                     "atom_site_position_present": 1 in observed}
                if mapping[0] is not None or 1 in observed:
                    raise AssertionError("The selected 3C1 heavy-chain boundary is expected to be unobserved.")
            if label == "Heavy chain":
                domain = numbering.domains(record["sequence"])["domains"]
                if len(domain) != 1 or not domain[0]["complete"] or domain[0]["chain"] != "H":
                    raise AssertionError(f"The deposited {candidate} heavy chain did not yield one complete IMGT domain.")
                imgt[candidate] = domain[0]

    comparison = numbering.comparison([imgt["2H2"], imgt["3C1"]])
    row_58 = next(row for row in comparison if row["label"] == "58")
    residue_pair = row_58["residues"]
    if [(item["aa"], item["position"]) for item in residue_pair] != [("R", 53), ("Y", 53)]:
        raise AssertionError("The published antibody sequences did not reproduce the expected IMGT 58 difference.")
    structures_by_key = {(item["candidate"], item["component"]): item for item in structures_report}
    coordinate = next(value for value in project.component_detail(path, component_by_label[("3C1", "Heavy chain")])["structures"]
                      if value["id"] == structures_by_key[("3C1", "Heavy chain")]["structure_id"])
    with project.connection(path) as db:
        mapping = json.loads(db.execute("SELECT mapping FROM structure WHERE id=?",
                                        (coordinate["id"],)).fetchone()[0])
    sequence_position = residue_pair[1]["position"]
    author_position = mapping["positions"][sequence_position - 1]
    if author_position is None:
        raise AssertionError("The IMGT 58 substitution lacks coordinates in the 3C1 deposited model.")
    selected_coordinate = {"candidate": "3C1", "component": "Heavy chain", "imgt": "58",
                           "aa": "Y", "sequence_position": sequence_position,
                           "author_chain": structures_by_key[("3C1", "Heavy chain")]["author_chain"],
                           "author_residue": author_position}

    observation_path = source_dir / "published-neutralization.csv"
    with observation_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(imports.OBS_COLUMNS)
        for candidate in PDB_ENTRIES:
            writer.writerow([candidate, METRIC, IC50[candidate], UNIT, "Measured",
                             f"Purified MAb {candidate}", CONDITIONS, ARTICLE, ""])
    observation_packet = imports.parse_file(observation_path)
    project.commit(path, observation_packet)

    return {"pdb_entries": entries, "sequence_source_sha256": hashlib.sha256(fasta.read_bytes()).hexdigest(),
            "measurement_source_sha256": observation_packet["sha"], "measurement_file": observation_path.name,
            "values": [{"candidate": candidate, "metric": METRIC, "value": IC50[candidate], "unit": UNIT,
                        "conditions": CONDITIONS, "source": ARTICLE, "sample": f"Purified MAb {candidate}",
                        "replicate_count": None}
                       for candidate in PDB_ENTRIES],
            "pdb_chains": structures_report, "imgt_58": [{"candidate": label, "aa": residue[0],
                         "sequence_position": residue[1]} for label, residue in zip(("2H2", "3C1"),
                                                                                  [("R", 53), ("Y", 53)], strict=True)],
            "selected_coordinate": selected_coordinate, "unobserved_boundary": missing_3c1_heavy,
            "component_ids": {f"{candidate} / {label}": key for (candidate, label), key in component_by_label.items()},
            "candidate_ids": candidates}


def assert_png(path, expected_size=None):
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError(f"Invalid PNG output: {path}")
    size = struct.unpack(">II", data[16:24])
    if expected_size and size != expected_size:
        raise AssertionError((path, size, expected_size))
    return {"file": path.name, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "pixels": size}


def free_export_path(directory, stem, suffix):
    path = directory / (stem + suffix)
    index = 2
    while path.exists():
        path = directory / (stem + f"-{index}" + suffix)
        index += 1
    return path


def select_plot_candidate(page, candidate_id):
    custom = page.locator("#plot").evaluate("element => element.data[0].customdata")
    index = next(i for i, values in enumerate(custom) if values[0] == candidate_id)
    marker = page.locator("#plot .point").nth(index)
    box = marker.bounding_box()
    if not box:
        raise AssertionError("The candidate marker is not visible in the Plot pane.")
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    return index, marker


def run_workflow(path, output_dir, executable, setup):
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    measurement_png = free_export_path(output_dir, "pseudovirus-ic50", ".png")
    structure_png = free_export_path(output_dir, "3c1-imgt-58-structure", ".png")
    fasta_path = free_export_path(output_dir, "3c1-heavy-chain", ".fasta")
    evidence = dict(setup)

    def exercise(page, pid):
        expect(page.locator("#tree .candidate")).to_have_count(2, timeout=30000)
        expect(page.locator("#metric option").filter(has_text=METRIC)).to_have_count(1, timeout=30000)
        metric_option = page.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(option => option.text.includes(metric))?.value", METRIC)
        if not metric_option:
            raise AssertionError("The published neutralization measurement is missing from Plots.")
        page.locator("#metric").select_option(metric_option)
        expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
        expect(page.locator("#axisContext")).to_contain_text(METRIC)
        expect(page.locator("#axisContext")).to_contain_text(UNIT)
        two_h2_id, three_c1_id = setup["candidate_ids"]["2H2"], setup["candidate_ids"]["3C1"]
        rows = {"2H2": page.locator(f'#tree .candidate[data-key="{two_h2_id}"]'),
                "3C1": page.locator(f'#tree .candidate[data-key="{three_c1_id}"]')}
        metric_header=page.locator(".metric-column").filter(has_text=METRIC)
        expect(metric_header).to_have_count(1)
        expect(metric_header.locator(".metric-context")).to_have_text(UNIT)
        expect(metric_header.locator(".provenance")).to_have_text("EXP")
        expect(rows["2H2"]).to_contain_text("2H2")
        expect(rows["2H2"]).to_contain_text("0.025")
        expect(rows["3C1"]).to_contain_text("3C1")
        expect(rows["3C1"]).to_contain_text("0.508")
        _, marker = select_plot_candidate(page, three_c1_id)
        expect(rows["3C1"]).to_have_attribute("data-selected", "true")
        expect(page.locator("#identity")).to_contain_text("3C1")
        box = marker.bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        expect(page.locator("#plot .hovertext")).to_contain_text("0.508")
        page.screenshot(path=str(output_dir / "measurement-plot-hover.png"))
        page.mouse.move(5, 5)

        page.locator("#measurementDetails").click()
        expect(page.locator("#recordRows")).to_contain_text("0.508")
        expect(page.locator("#recordRows")).to_contain_text(ARTICLE)
        expect(page.locator("#recordRows")).to_contain_text(CONDITIONS)
        page.screenshot(path=str(output_dir / "measurement-source-record.png"))
        page.locator("#recordsDialog .close").click()

        heavy_3c1 = setup["component_ids"]["3C1 / Heavy chain"]
        heavy_2h2 = setup["component_ids"]["2H2 / Heavy chain"]
        page.locator(f'#tree .part[data-key="{heavy_3c1}"]').click()
        expect(page.locator("#identity")).to_contain_text("3C1 / Heavy chain")
        expect(page.locator("#coordinate")).to_contain_text("Chain ")
        expect(page.locator("#numberingToggle")).to_be_visible(timeout=30000)
        page.locator("#numberingToggle").click()
        expect(page.get_by_role("button", name="Add to comparison", exact=True)).to_be_enabled(timeout=30000)
        page.get_by_role("button", name="Add to comparison", exact=True).click()
        page.locator(f'#tree .part[data-key="{heavy_2h2}"]').click()
        expect(page.locator("#identity")).to_contain_text("2H2 / Heavy chain")
        page.get_by_role("button", name="Add to comparison", exact=True).click()
        page.locator('#numberingPanel select[aria-label="Numbered region"]').select_option(label="CDR2")
        target = page.locator(f'button[data-imgt="58"][data-component="{heavy_3c1}"]')
        expect(target).to_have_text("Y")
        target.click()
        selected = setup["selected_coordinate"]
        coordinate = selected["author_residue"]
        expected = f"Chain {selected['author_chain']} · {coordinate[0]}{coordinate[1]} · sequence {selected['sequence_position']}"
        expect(page.locator("#identity")).to_contain_text("3C1 / Heavy chain")
        expect(page.locator("#numberedPosition")).to_contain_text("IMGT 58")
        expect(page.locator("#numberedPosition")).to_contain_text("sequence 53")
        expect(page.locator("#coordinate")).to_have_text(expected)
        camera_before_focus = page.evaluate("viewer.getView().slice()")
        page.locator("#focusResidue").click()
        page.wait_for_function("before => viewer.getView().some((value, i) => Math.abs(value - before[i]) > 0.01)",
                               arg=camera_before_focus, timeout=10000)
        page.wait_for_timeout(750)
        page.screenshot(path=str(output_dir / "sequence-difference-structure-residue.png"))

        page.locator("#pos").fill("1")
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text(
            f"Chain {selected['author_chain']} · sequence 1 · no observed coordinates")
        page.screenshot(path=str(output_dir / "unobserved-3c1-residue.png"))
        page.locator("#pos").fill(str(selected["sequence_position"]))
        page.locator("#pos").press("Enter")
        expect(page.locator("#coordinate")).to_have_text(expected)
        page.locator("#focusResidue").click()
        page.locator("#exportStructure").click()
        choose_file(pid, structure_png)
        expect(page.locator("#status")).to_contain_text("Structure image saved", timeout=30000)
        page.screenshot(path=str(output_dir / "workspace-3c1-residue.png"))

        page.locator("#exportPlot").click()
        choose_file(pid, measurement_png)
        expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
        assert_png(measurement_png, (1920, 1200))
        assert_png(structure_png)
        page.locator("#export").click()
        choose_file(pid, fasta_path)
        expect(page.locator("#status")).to_contain_text("exported as FASTA", timeout=30000)
        from Bio import SeqIO
        exported = list(SeqIO.parse(fasta_path, "fasta"))
        expected_sequence = project.component_detail(path, heavy_3c1)["seq"]
        if len(exported) != 1 or str(exported[0].seq) != expected_sequence:
            raise AssertionError("The exported FASTA did not match the selected deposited 3C1 chain.")
        page.evaluate("async () => { await save(); return true; }")
        page.screenshot(path=str(output_dir / "workspace-before-restart.png"))
        evidence.update({"interactive_checks": {"plot_points": 2, "selected_candidate": "3C1",
                             "selected_component": "Heavy chain", "selected_metric": METRIC,
                             "selected_value": IC50["3C1"], "selected_imgt_position": "IMGT 58",
                             "selected_sequence_residue": "Y53", "selected_coordinate": expected,
                             "unobserved_sequence_position_1_reported_without_coordinates": True,
                             "source_records_visible": True},
                         "exports": {"plot": assert_png(measurement_png, (1920, 1200)),
                                     "structure": assert_png(structure_png),
                                     "fasta": {"file": fasta_path.name, "sequence_length": len(expected_sequence),
                                               "sha256": hashlib.sha256(fasta_path.read_bytes()).hexdigest(),
                                               "matches_deposited_chain": True}}})

    result = run(path, output_dir, False, executable, exercise, window_size=(1360, 900))

    def resume(page, _pid):
        selected = setup["selected_coordinate"]
        coordinate = selected["author_residue"]
        expected = f"Chain {selected['author_chain']} · {coordinate[0]}{coordinate[1]} · sequence {selected['sequence_position']}"
        expect(page.locator("#identity")).to_contain_text("3C1 / Heavy chain", timeout=30000)
        expect(page.locator("#pos")).to_have_value("53")
        expect(page.locator("#coordinate")).to_have_text(expected)
        expect(page.locator("#axisContext")).to_contain_text(METRIC)
        expect(page.locator("#axisContext")).to_contain_text(UNIT)
        expect(page.locator("#tree .candidate").filter(has_text="2H2")).to_contain_text("0.025")
        expect(page.locator("#tree .candidate").filter(has_text="3C1")).to_contain_text("0.508")
        expect(page.locator(f'#tree .candidate[data-key="{setup["candidate_ids"]["3C1"]}"]'))\
            .to_have_attribute("data-selected", "true")
        expect(page.locator(f'button[data-imgt="58"][data-component="{setup["component_ids"]["3C1 / Heavy chain"]}"]'))\
            .to_have_text("Y")
        expect(page.locator("#plot .point")).to_have_count(2)
        page.screenshot(path=str(output_dir / "workspace-after-restart.png"))

    resumed = run(path, output_dir, False, executable, resume, window_size=(1360, 900))
    current = project.summary(path)
    values = sorted((next(c["label"] for c in current["candidates"] if c["id"] == row["candidate"]),
                     row["metric"], row["value"], row["unit"], row["conditions"], row["source"])
                    for row in current["observations"])
    if [(row[0], row[2], row[3]) for row in values] != [
            ("2H2", 0.025, UNIT), ("3C1", 0.508, UNIT)]:
        raise AssertionError(f"The saved project changed published measurement values: {values}")
    evidence.update({"project_values_after_restart": [list(row) for row in values],
                     "saved_observations": len(current["observations"]), "component_count": len(current["components"]),
                     "source_gui": result, "restart_gui": resumed,
                     "executable_sha256": hashlib.sha256(Path(executable).read_bytes()).hexdigest() if executable else None})
    return evidence


def verify(output, executable=None, public_data=None):
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-published-pair-") as temp:
        root = Path(temp)
        source_dir = root / "sources"
        source_dir.mkdir()
        raw_entries = {}
        # Fetch once and reuse the same source bytes for the source and packaged GUI runs.
        for pdb, _parts in PDB_ENTRIES.values():
            path, raw, _data = fetch_entry(pdb, source_dir, public_data)
            raw_entries[pdb] = {"url": RCSB + pdb + ".cif", "sha256": hashlib.sha256(raw).hexdigest(),
                                "bytes": len(raw)}
        results = {}
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            db = root / f"{name}.ais"
            setup = build_project(db, source_dir, public_data)
            for pdb in setup["pdb_entries"]:
                if setup["pdb_entries"][pdb]["sha256"] != raw_entries[pdb]["sha256"]:
                    raise AssertionError(f"Source bytes changed during preparation: {pdb}")
            destination = output.parent / name
            results[name] = run_workflow(db, destination, binary, setup)
        record = {"study": ARTICLE, "public_sources": raw_entries, "assay": {"metric": METRIC, "unit": UNIT,
                   "conditions": CONDITIONS, "replicate_count": None, "error": None},
                  "runs": results, "acceptance_boundary": {
                    "verified": ["R-08 candidate/sequence/structure selection", "R-09 local project resume",
                                 "AC-17 selected target and values resume", "AC-24 plot/structure/FASTA outputs",
                                 "AC-25 basic project workflow", "V-09 PDB residue correspondence", "V-11 source/package GUI",
                                 "V-17 selected candidate and value synchronization"],
                    "not_claimed": ["AC-06 variant-to-wild-type structural interpretation", "AC-07 expression workflow",
                                    "AC-08 aggregation/SAP workflow", "AC-23 long-duration memory stability",
                                    "researcher acceptance of this neutralization example"]}}
        output.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path, help="Also run the current Windows distribution.")
    parser.add_argument("--public-data", type=Path, help="Directory with downloaded 7DK4.cif and 7DCC.cif.")
    args = parser.parse_args()
    verify(args.output, args.executable, args.public_data)
