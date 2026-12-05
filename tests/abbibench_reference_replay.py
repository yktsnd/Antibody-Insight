"""Replay a measured AbBiBench variant through its 1N8Z experimental reference."""
import csv
import hashlib
import io
import json
import math
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
sys.dont_write_bytecode = True

from Bio.PDB.MMCIF2Dict import MMCIF2Dict
from playwright.sync_api import expect

from antibody_insight import alignment, imports, numbering, project, structures
from abbibench_affinity_replay import DATA_SHA256, DATA_URL, PAPER_URL, UNIT, _fetch, _read_rows
from desktop_replay import run
from file_replay import choose_file
from public_measurement_structure_replay import assert_png, free_export_path, select_plot_candidate


PDB_ID = "1N8Z"
PDB_URL = "https://files.rcsb.org/download/1n8z.cif"
METRIC = "Kd-derived binding score"
SOURCE = f"AbBiBench 1n8z CSV (CC BY 4.0); {DATA_URL}; paper: {PAPER_URL}"
CONDITIONS = (
    "Trastuzumab–HER2, 1n8z assay; source binding_score is direct Kd-derived and "
    "standardized as −log10(Kd [M]); assay-specific details not present in this CSV."
)
REFERENCE_LABEL = "1N8Z reference"
VARIANT_ROWS = (37, 134)
MUTATION_POSITION = 100


def _polymer_sequences(data):
    descriptions = dict(zip(data["_entity.id"], data["_entity.pdbx_description"], strict=True))
    sequences = {}
    for entity, raw in zip(data["_entity_poly.entity_id"],
                           data["_entity_poly.pdbx_seq_one_letter_code_can"], strict=True):
        sequences[entity] = raw.replace("\n", "").replace(" ", "").upper()
    return descriptions, sequences


def _author_residue(data, chain, polymer_position):
    columns = [data.get("_pdbx_poly_seq_scheme." + key, []) for key in
               ("pdb_strand_id", "seq_id", "auth_seq_num", "pdb_ins_code")]
    if len({len(column) for column in columns}) != 1:
        raise AssertionError("The 1N8Z polymer-to-author residue table is incomplete.")
    matches = [[int(author), "" if insertion in (".", "?") else insertion]
               for author_chain, position, author, insertion in zip(*columns, strict=True)
               if author_chain == chain and int(position) == polymer_position]
    if len(matches) != 1:
        raise AssertionError(f"Expected one 1N8Z {chain} author residue for polymer position {polymer_position}.")
    return matches[0]


def _records_for_measurement(path, selected, dataset_raw, pdb_raw, pdb_path, data):
    descriptions, sequences = _polymer_sequences(data)
    heavy_reference = next((sequences[entity] for entity, description in descriptions.items()
                            if entity in sequences and description == "Herceptin Fab (antibody) - heavy chain"), None)
    if heavy_reference is None or len(heavy_reference) != 220:
        raise AssertionError("RCSB 1N8Z Heavy chain B differs from the deposited 220-residue entity.")

    reference_segment = heavy_reference[:len(selected[0]["heavy_chain_seq"])]
    direct_differences = [position for position, (left, right) in enumerate(
        zip(selected[0]["heavy_chain_seq"], selected[1]["heavy_chain_seq"], strict=True), 1)
        if left != right]
    if direct_differences != [MUTATION_POSITION]:
        raise AssertionError(f"Selected source rows must differ only at position 100: {direct_differences}")
    if (selected[0]["heavy_chain_seq"][99], selected[1]["heavy_chain_seq"][99],
            reference_segment[99]) != ("Y", "G", "G"):
        raise AssertionError("The 1N8Z source pair no longer gives the expected Y100/G100 reference comparison.")

    reference_domain = next((domain for domain in
                             numbering.domains(selected[0]["heavy_chain_seq"], "imgt")["domains"]
                             if domain["chain"] == "H" and domain["complete"]), None)
    if reference_domain is None:
        raise AssertionError("The first affinity variant has no complete IMGT Heavy domain.")
    region = next((row["region"] for row in reference_domain["residues"]
                   if row["position"] == MUTATION_POSITION), None)
    if region != "CDR3":
        raise AssertionError(f"Sequence position 100 was not assigned to IMGT CDR3: {region}")

    variant_to_reference = alignment.align_pair(selected[0]["heavy_chain_seq"], heavy_reference, "AA")
    if not variant_to_reference["unique"] or variant_to_reference["columns"][99] != [100, 100]:
        raise AssertionError("The measured variant does not map uniquely to 1N8Z polymer position 100.")
    author_position = _author_residue(data, "B", 100)
    if author_position != [100, ""]:
        raise AssertionError(f"Independent mmCIF mapping disagrees with the expected author residue: {author_position}")

    variant_records = []
    scores = {}
    labels = []
    for source_index, row in zip(VARIANT_ROWS, selected, strict=True):
        label = f"1n8z variant {source_index:03d}"
        labels.append(label)
        variant_records.extend((
            imports.record(label, "Heavy chain", "AA", row["heavy_chain_seq"]),
            imports.record(label, "Light chain", "AA", row["light_chain_seq"]),
        ))
        scores[label] = float(row["binding_score"])
    reference_record = imports.record(REFERENCE_LABEL, "Heavy chain", "AA", heavy_reference)

    project.create_project(path)
    project.commit(path, {"mode": "sequence", "records": variant_records, "filename": "1n8z selected variants",
                          "sha": hashlib.sha256(dataset_raw).hexdigest(), "raw": dataset_raw})
    project.commit(path, {"mode": "sequence", "records": [reference_record], "filename": pdb_path.name,
                          "sha": hashlib.sha256(pdb_raw).hexdigest(), "raw": pdb_raw})

    table = io.StringIO(newline="")
    writer = csv.DictWriter(table, imports.MEASUREMENT_COLUMNS, delimiter="\t", lineterminator="\n")
    writer.writeheader()
    for label, value in scores.items():
        writer.writerow({"candidate": label, "metric": METRIC, "value": f"{value:.15g}",
                         "unit": UNIT, "kind": "Reference measured", "sample": "",
                         "conditions": CONDITIONS, "source": SOURCE, "event_time": "",
                         "replicate_set": "", "statistic": "Reported", "error_type": "",
                         "error": "", "n": ""})
    project.commit(path, imports.measurement_input(table.getvalue()))

    summary = project.summary(path)
    candidates = {item["label"]: item["id"] for item in summary["candidates"]}
    if set(candidates) != {*labels, REFERENCE_LABEL}:
        raise AssertionError(f"Unexpected Project candidates: {sorted(candidates)}")
    candidate_labels = {key: label for label, key in candidates.items()}
    component_ids = {(candidate_labels[item["candidate"]], item["label"]): item["id"]
                     for item in summary["components"]}
    expected_observations = [row for row in summary["observations"] if row["metric"] == METRIC]
    if len(expected_observations) != 2 or any(row["candidate"] == candidates[REFERENCE_LABEL]
                                              for row in expected_observations):
        raise AssertionError("The reference structure candidate acquired a fabricated assay value.")
    observed_by_candidate = {row["candidate"]: row["value"] for row in expected_observations}
    expected_by_candidate = {candidates[label]: scores[label] for label in labels}
    if (set(observed_by_candidate) != set(expected_by_candidate)
            or any(not math.isclose(observed_by_candidate[key], value, rel_tol=0.0, abs_tol=1e-12)
                   for key, value in expected_by_candidate.items())):
        raise AssertionError("The selected measured scores do not match their source rows.")

    heavy_component = component_ids[(REFERENCE_LABEL, "Heavy chain")]
    detail = project.component_detail(path, heavy_component)
    packet = structures.preview(pdb_path, detail)
    if set(packet["mappings"]) != {"B"}:
        raise AssertionError(f"Expected only deposited Heavy chain B to map: {sorted(packet['mappings'])}")
    try:
        structures.save(path, packet, "A", "Experimental")
    except ValueError as exc:
        wrong_chain_rejected = str(exc)
    else:
        raise AssertionError("The Light chain was accepted as the Heavy chain reference.")
    structures.save(path, packet, "B", "Experimental")
    structure = project.component_detail(path, heavy_component)["structures"][0]
    with project.connection(path) as database:
        stored = json.loads(database.execute("SELECT mapping FROM structure WHERE id=?",
                                             (structure["id"],)).fetchone()[0])
    if stored["positions"][99] != author_position:
        raise AssertionError("The stored structure mapping differs from independent mmCIF author coordinates.")

    return {
        "dataset": {"url": DATA_URL, "sha256": hashlib.sha256(dataset_raw).hexdigest(),
                    "selected_rows": list(VARIANT_ROWS), "license": "CC-BY-4.0"},
        "structure_source": {"pdb_id": PDB_ID, "url": PDB_URL,
                             "sha256": hashlib.sha256(pdb_raw).hexdigest(), "bytes": len(pdb_raw),
                             "title": "Crystal structure of extracellular domain of human HER2 complexed with Herceptin Fab",
                             "entity": "Herceptin Fab (antibody) - heavy chain", "author_chain": "B",
                             "origin": "Experimental"},
        "candidates": [{"label": label, "candidate_id": candidates[label],
                        "heavy_component_id": component_ids[(label, "Heavy chain")],
                        "binding_score": scores[label], "unit": UNIT} for label in labels],
        "reference_candidate": {"label": REFERENCE_LABEL, "candidate_id": candidates[REFERENCE_LABEL],
                                "heavy_component_id": heavy_component, "structure_id": structure["id"],
                                "measurement_record": None},
        "sequence_difference": {"position": MUTATION_POSITION, "region": "IMGT CDR3",
                                "variant_037": selected[0]["heavy_chain_seq"][99],
                                "variant_134": selected[1]["heavy_chain_seq"][99],
                                "1n8z_reference": reference_segment[99],
                                "source_pair_differences": direct_differences},
        "coordinate_mapping": {"reference_chain": "B", "polymer_position": 100,
                               "author_residue": author_position, "stored_position": stored["positions"][99]},
        "boundary": {"reference_has_no_measurement": True, "wrong_chain_rejected": wrong_chain_rejected},
        "ids": {"candidates": candidates, "components": component_ids,
                "structure_id": structure["id"]},
    }


def _assert_hover(page, expected):
    page.wait_for_function("() => document.querySelector('#plot .hoverlayer .hovertext')?.textContent")
    text = page.locator("#plot .hoverlayer .hovertext").text_content()
    if expected not in text or "Reported value" not in text:
        raise AssertionError(f"Plot hover does not identify the saved assay value: {text}")
    return text


def _exercise(page, pid, output, setup):
    candidate_ids = setup["ids"]["candidates"]
    component_ids = setup["ids"]["components"]
    variant = "1n8z variant 037"
    other = "1n8z variant 134"
    query_component = component_ids[(variant, "Heavy chain")]
    other_component = component_ids[(other, "Heavy chain")]
    reference_component = setup["reference_candidate"]["heavy_component_id"]
    reference_structure = setup["reference_candidate"]["structure_id"]
    plot_path = free_export_path(output, "1n8z-measured-variants", ".png")
    structure_path = free_export_path(output, "1n8z-reference-residue-100", ".png")
    evidence = {"external_http_requests": []}

    def on_request(request):
        parsed = urlsplit(request.url)
        if parsed.scheme in {"http", "https"} and parsed.hostname not in {
                "127.0.0.1", "localhost", "::1"}:
            evidence["external_http_requests"].append(request.url)

    page.on("request", on_request)
    expect(page.locator("#tree .candidate")).to_have_count(3, timeout=30000)
    options = page.locator("#metric option").evaluate_all(
        "items=>items.map(option=>({value:option.value,text:option.textContent}))")
    metric = next((option for option in options
                   if METRIC in option["text"] and UNIT in option["text"]), None)
    if metric is None:
        raise AssertionError(f"The measured AbBiBench series is missing: {options}")
    page.locator("#metric").select_option(metric["value"])
    expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
    expect(page.locator("#axisContext")).to_contain_text(METRIC)
    expect(page.locator("#axisContext")).to_contain_text(UNIT)

    point, marker = select_plot_candidate(page, candidate_ids[variant])
    box = marker.bounding_box()
    if not box:
        raise AssertionError("The selected affinity point is not visible.")
    page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    first_hover = _assert_hover(page, "8.129")
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    expect(page.locator("#identity")).to_contain_text(variant)
    page.locator(f'#tree .part[data-key="{query_component}"]').click()
    page.locator("#pos").fill(str(MUTATION_POSITION))
    page.locator("#pos").press("Enter")

    page.locator("#reference").select_option(other_component)
    page.get_by_role("button", name="Align sequences", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text("Query 100 Y → reference 100 G", timeout=30000)
    page.screenshot(path=str(output / "1n8z-variant-sequence-difference.png"))

    page.locator("#reference").select_option(reference_component)
    page.get_by_role("button", name="Align sequences", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text("Query 100 Y → reference 100 G", timeout=30000)
    page.get_by_role("button", name="Inspect aligned reference", exact=True).click()
    expect(page.locator("#identity")).to_contain_text(REFERENCE_LABEL, timeout=30000)
    expect(page.locator("#referenceScope")).to_have_text(
        f"Reference coordinates for {variant} / Heavy chain")
    expect(page.locator("#model")).to_have_value(reference_structure)
    expect(page.locator("#model option:checked")).to_contain_text("1n8z.cif · Experimental · Chain B")
    expect(page.locator("#pos")).to_have_value(str(MUTATION_POSITION))
    expect(page.locator("#coordinate")).to_have_text("Chain B · 100 · sequence 100")
    expect(page.locator("#activeContext")).to_contain_text("G 100")
    page.locator("#focusResidue").click()
    page.screenshot(path=str(output / "1n8z-reference-residue-inspection.png"))

    page.locator("#exportStructure").click()
    choose_file(pid, structure_path)
    expect(page.locator("#status")).to_contain_text("Structure image saved", timeout=30000)
    page.locator("#exportPlot").click()
    choose_file(pid, plot_path)
    expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
    plot_export = assert_png(plot_path, (1920, 1200))
    structure_export = assert_png(structure_path)
    page.evaluate("async () => { await save(); return true; }")
    page.screenshot(path=str(output / "1n8z-reference-before-reopen.png"))

    evidence.update({"selected_plot_candidate": variant, "selected_plot_point_index": point,
                     "selected_metric": METRIC, "selected_value": 8.129011186239424,
                     "selected_unit": UNIT, "hover": first_hover,
                     "variant_pair_difference": "sequence position 100: Y vs G",
                     "reference_scope": page.locator("#referenceScope").inner_text(),
                     "reference_identity": page.locator("#identity").inner_text(),
                     "selected_reference_coordinate": page.locator("#coordinate").inner_text(),
                     "selected_reference_residue_context": page.locator("#activeContext").inner_text(),
                     "plot_export": plot_export, "structure_export": structure_export,
                     "candidate_points": page.locator("#plot .point").count()})
    if evidence["external_http_requests"]:
        raise AssertionError(f"The local GUI requested external resources: {evidence['external_http_requests']}")
    return evidence


def verify(output, executable=None):
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    dataset_raw = _fetch(DATA_URL)
    dataset_hash = hashlib.sha256(dataset_raw).hexdigest()
    if dataset_hash != DATA_SHA256:
        raise AssertionError(f"Unexpected AbBiBench source checksum: {dataset_hash}")
    rows = _read_rows(dataset_raw)
    selected = [rows[index - 1] for index in VARIANT_ROWS]
    pdb_raw = _fetch(PDB_URL)
    if len(pdb_raw) > imports.LIMIT:
        raise AssertionError("RCSB 1N8Z exceeds the application's coordinate input limit.")
    cif_data = MMCIF2Dict(io.StringIO(pdb_raw.decode("utf-8-sig")))

    with tempfile.TemporaryDirectory(prefix="antibody-insight-1n8z-reference-") as temp:
        root = Path(temp)
        pdb_path = root / "1n8z.cif"
        pdb_path.write_bytes(pdb_raw)
        db = root / "1n8z measured variant reference.ais"
        setup = _records_for_measurement(db, selected, dataset_raw, pdb_raw, pdb_path, cif_data)
        first_interaction = {}

        def exercise(page, pid):
            first_interaction.update(_exercise(page, pid, output, setup))

        first = run(db, output, False, executable, exercise, window_size=(1360, 900))
        reopened_interaction = {}

        def resume(page, _pid):
            variant = "1n8z variant 037"
            expect(page.locator("#identity")).to_contain_text(REFERENCE_LABEL, timeout=30000)
            expect(page.locator("#referenceScope")).to_have_text(
                f"Reference coordinates for {variant} / Heavy chain")
            expect(page.locator("#model")).to_have_value(setup["reference_candidate"]["structure_id"])
            expect(page.locator("#model option:checked")).to_contain_text("1n8z.cif · Experimental · Chain B")
            expect(page.locator("#pos")).to_have_value(str(MUTATION_POSITION))
            expect(page.locator("#coordinate")).to_have_text("Chain B · 100 · sequence 100")
            expect(page.locator("#activeContext")).to_contain_text("G 100")
            expect(page.locator('#sequenceBody .base[data-base="100"]')).to_have_text("G")
            expect(page.locator("#axisContext")).to_contain_text(METRIC)
            expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
            page.screenshot(path=str(output / "1n8z-reference-after-reopen.png"))

            page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
            expect(page.locator("#identity")).to_contain_text(variant)
            expect(page.locator(f'#tree .candidate[data-key="{setup["ids"]["candidates"][variant]}"]'))\
                .to_have_attribute("data-selected", "true")
            expect(page.locator("#model")).to_have_value("")
            expect(page.locator("#coordinate")).to_have_text("No coordinates registered")
            expect(page.locator("#sequenceBody")).to_contain_text("Query 100 Y → reference 100 G")
            expect(page.locator("#axisContext")).to_contain_text(METRIC)
            expect(page.locator("#plot .point")).to_have_count(2, timeout=30000)
            point, marker = select_plot_candidate(page, setup["ids"]["candidates"]["1n8z variant 134"])
            box = marker.bounding_box()
            if not box:
                raise AssertionError("The second measured point is not visible after returning from the reference.")
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            hover = _assert_hover(page, "7.686")
            page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            expect(page.locator("#identity")).to_contain_text("1n8z variant 134")
            page.screenshot(path=str(output / "1n8z-returned-to-second-measurement.png"))
            reopened_interaction.update(restored_reference=True, restored_query=variant,
                                        returned_point_candidate="1n8z variant 134",
                                        returned_point_index=point, returned_value_hover=hover)

        second = run(db, output, False, executable, resume, window_size=(1360, 900))
        summary = project.summary(db)
        values = sorted((next(candidate["label"] for candidate in summary["candidates"]
                              if candidate["id"] == row["candidate"]), row["value"], row["unit"])
                        for row in summary["observations"] if row["metric"] == METRIC)
        expected_values = sorted((label, float(row["binding_score"]), UNIT)
                                 for label, row in zip(
                                     (f"1n8z variant {index:03d}" for index in VARIANT_ROWS),
                                     selected, strict=True))
        if len(values) != 2 or any(value[0] != expected[0] or value[2] != expected[2]
                                   or not math.isclose(value[1], expected[1], rel_tol=0.0, abs_tol=1e-12)
                                   for value, expected in zip(values, expected_values, strict=True)):
            raise AssertionError(f"Project measurements changed after GUI reopen: {values}")
        record = {
            "traceability": {"questions": ["Q5", "Q17", "Q19", "Q20", "Q30", "Q35"],
                             "requirements": ["R-08", "R-09"],
                             "acceptance": ["AC-06 partial", "AC-17 partial", "AC-24 partial", "AC-25 partial"],
                             "technical": ["V-09 partial", "V-11 source GUI only", "V-17 partial"]},
            "sources": setup["dataset"] | {"pdb": setup["structure_source"]},
            "assay": {"metric": METRIC, "unit": UNIT, "conditions": CONDITIONS,
                      "replicate_count": None, "error": None},
            "selected_variants": setup["candidates"],
            "reference_candidate": setup["reference_candidate"],
            "sequence_difference": setup["sequence_difference"],
            "coordinate_mapping": setup["coordinate_mapping"],
            "boundary_checks": setup["boundary"],
            "gui": {"source": {"runtime": first, "interaction": first_interaction},
                    "reopen": {"runtime": second, "interaction": reopened_interaction}},
            "project_values_after_reopen": values,
            "acceptance_boundary": {
                "verified": ["measurement point to candidate", "variant sequence difference",
                             "explicit reference coordinates for the selected variant",
                             "reference residue 100 to author chain B residue 100",
                             "return to measured candidates", "two measured values retained after reopen",
                             "reference candidate remains without a fabricated measurement",
                             "PNG plot and structure export"],
                "not_claimed": ["causal effect of Y100G on affinity", "biological ranking or prediction",
                                "unmeasured wild-type affinity", "AC-06 complete acceptance",
                                "packaged GUI", "AC-23", "researcher acceptance session"],
            },
            "temporary_materials": {"project_database": "TemporaryDirectory",
                                    "raw_dataset": "held only in memory and temporary project",
                                    "raw_mmCIF": "TemporaryDirectory"},
        }
        (output / "summary.json").write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
