"""Replay the published SnAggR workflow through the GUI's Excel templates."""
import argparse
import csv
import hashlib
import io
import json
import struct
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from openpyxl import load_workbook
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import imports, project
from desktop_replay import run
from file_replay import choose_file
from snaggr_public_replay import CASES, CONDITIONS, METRIC, TABLE, UNIT, chains_from_cif, select_plot_candidate


HEAVY_LABEL = "Fab heavy-chain construct (His-tagged)"
LIGHT_LABEL = "Fab light chain"


def template_rows(public_data):
    sequences, expected_sequences, coordinate_hashes = [], {}, {}
    for case in CASES:
        path = public_data / f"{case['pdb']}.cif"
        raw = path.read_bytes()
        chains = chains_from_cif(raw, path.name)
        coordinate_hashes[case["pdb"]] = hashlib.sha256(raw).hexdigest()
        for author, label in (("H", HEAVY_LABEL), ("L", LIGHT_LABEL)):
            sequence = chains[author]["sequence"]
            sequences.append((case["label"], label, "AA", sequence))
            expected_sequences[(case["label"], label)] = sequence

    comparisons = (
        ("6MXR", "6MXS", "H", 102, "M", "F"),
        ("6MXR", "6MY4", "L", 32, "S", "R"),
    )
    by_pdb = {case["pdb"]: case for case in CASES}
    for left, right, chain, position, left_symbol, right_symbol in comparisons:
        first = expected_sequences[(by_pdb[left]["label"], HEAVY_LABEL if chain == "H" else LIGHT_LABEL)]
        second = expected_sequences[(by_pdb[right]["label"], HEAVY_LABEL if chain == "H" else LIGHT_LABEL)]
        differences = [(index + 1, a, b) for index, (a, b) in enumerate(zip(first, second)) if a != b]
        if (len(first) != len(second) or differences != [(position, left_symbol, right_symbol)]):
            raise AssertionError("The selected published variant pair no longer differs only at its reported residue.")

    measurements = []
    for case in CASES:
        measurements.append((case["label"], METRIC, case["dimer_percent"], UNIT,
                             "Reference measured", "Study variant; preparation ID not reported",
                             CONDITIONS, TABLE, "", "", "Reported", "", "", ""))
    return sequences, expected_sequences, measurements, coordinate_hashes


def write_workbook(path, kind, rows):
    workbook = load_workbook(io.BytesIO(imports.template_workbook(kind)))
    try:
        for row in rows:
            workbook.active.append(row)
        workbook.save(path)
    finally:
        workbook.close()


def check_blank_template(path, expected_columns):
    workbook = load_workbook(path, read_only=True, data_only=False)
    try:
        if len(workbook.worksheets) != 1 or tuple(next(workbook.active.values)) != expected_columns:
            raise AssertionError("The GUI-saved blank workbook does not match the import schema.")
        if workbook.active.max_row != 1:
            raise AssertionError("The downloaded template unexpectedly contains example records.")
    finally:
        workbook.close()


def project_maps(path):
    summary = project.summary(path)
    candidate_ids = {item["label"]: item["id"] for item in summary["candidates"]}
    component_ids = {}
    for item in summary["components"]:
        candidate = next(label for label, identifier in candidate_ids.items() if identifier == item["candidate"])
        component_ids[(candidate, item["label"])] = item["id"]
    return summary, candidate_ids, component_ids


def verify_project(path, expected_sequences, sequence_file, measurement_file, expected_coordinate_hashes,
                   require_structures=True):
    summary, candidate_ids, component_ids = project_maps(path)
    if len(candidate_ids) != len(CASES) or len(component_ids) != len(expected_sequences):
        raise AssertionError("The template import changed the candidate or sequence-component count.")

    sequence_hash = hashlib.sha256(sequence_file.read_bytes()).hexdigest()
    measurement_hash = hashlib.sha256(measurement_file.read_bytes()).hexdigest()
    for (candidate, label), expected in expected_sequences.items():
        detail = project.component_detail(path, component_ids[(candidate, label)])
        if (detail["seq"] != expected or detail["kind"] != "AA" or detail["features"]
                or detail["filename"] != sequence_file.name or detail["hash"] != sequence_hash):
            raise AssertionError("An imported chain differs from the public sequence or source workbook.")

    observations = [row for row in summary["observations"] if row["metric"] == METRIC]
    if len(observations) != len(CASES):
        raise AssertionError("The imported AUC record count changed.")
    for case in CASES:
        candidate_id = candidate_ids[case["label"]]
        record = next(row for row in observations if row["candidate"] == candidate_id)
        if (record["value"], record["unit"], record["kind"], record["sample"], record["conditions"],
                record["source"], record["statistic"], record["error"], record["n"],
                record["filename"], record["hash"]) != (
                case["dimer_percent"], UNIT, "Reference measured", "Study variant; preparation ID not reported",
                CONDITIONS, TABLE, "Reported", None, None, measurement_file.name, measurement_hash):
            raise AssertionError("The measurement, reported provenance, or unknown fields changed.")

    required_structures = ({(case["pdb"], author) for case in CASES for author in ("H", "L")}
                           if require_structures else set())
    structures = {}
    with project.connection(path) as db:
        for case in CASES:
            for author, label in (("H", HEAVY_LABEL), ("L", LIGHT_LABEL)):
                component_id = component_ids[(case["label"], label)]
                rows = db.execute("SELECT filename,hash,chain,origin FROM structure WHERE component=?",
                                  (component_id,)).fetchall()
                if (case["pdb"], author) not in required_structures:
                    continue
                matches = [row for row in rows if row["chain"] == author]
                if len(matches) != 1:
                    raise AssertionError("An explicitly imported variant structure is missing or duplicated.")
                source = matches[0]
                if (source["filename"] != f"{case['pdb']}.cif"
                        or source["hash"] != expected_coordinate_hashes[case["pdb"]]
                        or source["origin"] != "Experimental"):
                    raise AssertionError("The structure source identity or declared origin changed.")
                structures[(case["pdb"], author)] = component_id

    if len(structures) != len(required_structures):
        raise AssertionError("The expected candidate-specific structures were not saved.")
    return {"candidate_count": len(candidate_ids), "component_count": len(component_ids),
            "measurement_count": len(observations), "explicit_structure_count": len(structures),
            "sequence_hash_retained": True, "measurement_hash_retained": True,
            "structure_hashes_retained": True, "unreported_error_n_and_lot_left_unknown": True}, \
        candidate_ids, component_ids


def select_metric_and_bar_indices(page):
    option = page.locator("#metric").evaluate(
        "(select, label) => [...select.options].find(item => item.text.startsWith(label))?.value", METRIC)
    if not option:
        raise AssertionError("The imported reported measurement is unavailable in Plots.")
    page.locator("#metric").select_option(option)
    expect(page.locator("#plot .point")).to_have_count(len(CASES), timeout=30000)
    expect(page.locator("#measureView option:checked")).to_contain_text("SD if reported")
    if page.locator("#plot").evaluate("element => element.data.some(trace => trace.error_y?.visible === true)"):
        raise AssertionError("The Plot displays error bars for values with no reported error or n.")
    if page.locator("#plotBars").get_attribute("aria-pressed") != "true":
        page.locator("#plotBars").click()
    plotted = page.locator("#plot").evaluate("""element => element.data.flatMap(trace =>
      (trace.customdata || []).map((row, index) => ({label:row[2],value:trace.y?.[index]})))""")
    expected = {case["label"]: case["dimer_percent"] for case in CASES}
    if len(plotted) != len(CASES) or {row["label"]: row["value"] for row in plotted} != expected:
        raise AssertionError("The measurement Plot no longer matches the four source records.")
    return option, {row["label"]: index for index, row in enumerate(plotted)}, plotted


def wait_for_structure(page, candidate, label, pdb, chain, coordinate=None):
    expect(page.locator("#structureIdentity")).to_contain_text(candidate + " / " + label)
    expect(page.locator("#fit")).to_be_enabled(timeout=30000)
    expect(page.locator("#model option:checked")).to_contain_text(
        f"{pdb}.cif · Experimental · Chain {chain}")
    if coordinate is not None:
        expect(page.locator("#coordinate")).to_have_text(coordinate, timeout=30000)
    expect(page.locator("#molecule canvas")).to_have_count(1, timeout=30000)


def import_structure(page, pid, candidate, label, component_id, path, chain, coordinate):
    page.locator(f'#tree .part[data-key="{component_id}"]').click()
    expect(page.locator("#identity")).to_contain_text(candidate + " / " + label)
    page.locator("#import").click()
    page.locator("#inputKind").select_option("Structure")
    page.locator("#chooseFile").click()
    choose_file(pid, path)
    expect(page.locator("#assignChain")).to_be_visible(timeout=30000)
    options = page.locator("#assignChain option").all_text_contents()
    if f"Confirm exact sequence · chain {chain}" not in options:
        raise AssertionError("The selected deposited author chain does not exactly map to this component.")
    page.locator("#assignChain").select_option(chain)
    page.locator("#origin").select_option("Experimental")
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible(timeout=30000)
    expect(page.locator("#model option").filter(has_text=f"Chain {chain}")).to_have_count(1, timeout=30000)
    wait_for_structure(page, candidate, label, path.name.removesuffix(".cif"), chain)


def compare_variant_site(page, query_case, reference_case, candidate_ids, component_ids, bar_indices,
                         label, position, query_symbol, reference_symbol,
                         query_coordinate, reference_coordinate, screenshot_path):
    select_plot_candidate(page, query_case, {"candidate_ids": candidate_ids}, bar_indices)
    query_component = component_ids[(query_case["label"], label)]
    reference_component = component_ids[(reference_case["label"], label)]
    page.locator(f'#tree .part[data-key="{query_component}"]').click()
    expect(page.locator("#identity")).to_contain_text(query_case["label"] + " / " + label)
    page.locator("#pos").fill(str(position))
    page.locator("#pos").press("Enter")
    wait_for_structure(page, query_case["label"], label, query_case["pdb"],
                       "H" if label == HEAVY_LABEL else "L", query_coordinate)
    expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_text(query_symbol)

    page.locator("#reference").select_option(reference_component)
    align = page.get_by_role("button", name="Align sequences", exact=True)
    expect(align).to_be_visible(timeout=30000)
    align.click()
    inspect = page.get_by_role("button", name="Inspect aligned reference", exact=True)
    expect(inspect).to_be_visible(timeout=30000)
    differences = page.locator("#sequenceBody .base.diff").evaluate_all(
        "elements => elements.map(element => ({symbol:element.textContent.trim(),title:element.title}))")
    expected_symbols = [query_symbol, reference_symbol]
    expected_mapping = f"query {position} · reference {position}"
    if ([item["symbol"] for item in differences] != expected_symbols
            or len(differences) != 2
            or any(expected_mapping not in item["title"] for item in differences)):
        raise AssertionError("The displayed aligned difference or its sequence-coordinate mapping changed.")
    page.screenshot(path=str(screenshot_path))

    inspect.click()
    wait_for_structure(page, reference_case["label"], label, reference_case["pdb"],
                       "H" if label == HEAVY_LABEL else "L", reference_coordinate)
    expect(page.locator("#pos")).to_have_value(str(position))
    expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_text(reference_symbol)
    page.screenshot(path=str(screenshot_path.with_name(
        screenshot_path.stem + "-inspected-structure.png")))
    return {"query": query_case["label"], "reference": reference_case["label"],
            "component": label, "sequence_position": position,
            "difference": f"{query_symbol}/{reference_symbol}",
            "aligned_reference_coordinate": reference_coordinate}


def initial_gui(page, pid, paths, output, expected_sequences, measurements, coordinate_hashes):
    expect(page.locator("#import")).to_be_enabled(timeout=20000)
    page.locator("#import").click()

    page.locator("#saveSequenceTemplate").click()
    choose_file(pid, paths["blank_sequence"])
    expect(page.locator("#status")).to_contain_text("Sequence import template saved")
    check_blank_template(paths["blank_sequence"], imports.SEQ_COLUMNS)
    write_workbook(paths["sequence"], "sequence", paths["sequence_rows"])
    page.locator("#chooseFile").click()
    choose_file(pid, paths["sequence"])
    expect(page.locator("#preview tr")).to_have_count(len(paths["sequence_rows"]) + 1)
    expect(page.locator("#preview")).to_contain_text("Sequence · 0 features")
    candidates = page.locator('#preview input[data-field="candidate"]').evaluate_all(
        "elements => elements.map(element => element.value)")
    components = page.locator('#preview input[data-field="component"]').evaluate_all(
        "elements => elements.map(element => element.value)")
    if candidates != [row[0] for row in paths["sequence_rows"]] or components != [row[1] for row in paths["sequence_rows"]]:
        raise AssertionError("The reviewed sequence candidates or component labels changed.")
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible()

    page.locator("#import").click()
    page.locator("#saveMeasurementTemplate").click()
    choose_file(pid, paths["blank_measurement"])
    expect(page.locator("#status")).to_contain_text("Measurement import template saved")
    check_blank_template(paths["blank_measurement"], imports.MEASUREMENT_COLUMNS)
    write_workbook(paths["measurement"], "measurement", measurements)
    page.locator("#chooseFile").click()
    choose_file(pid, paths["measurement"])
    expect(page.locator("#preview tr")).to_have_count(len(measurements) + 1)
    expect(page.locator("#preview")).to_contain_text(METRIC)
    expect(page.locator("#preview")).to_contain_text(TABLE)
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible()

    before, candidate_ids, component_ids = verify_project(
        paths["database"], expected_sequences, paths["sequence"], paths["measurement"], coordinate_hashes,
        require_structures=False)
    option, bar_indices, plotted = select_metric_and_bar_indices(page)
    setup = {"candidate_ids": candidate_ids}
    by_pdb = {case["pdb"]: case for case in CASES}
    inspected = []
    for case in CASES:
        select_plot_candidate(page, case, setup, bar_indices)
        for author, label, position, symbol, coordinate in (
                ("H", HEAVY_LABEL, 102, case["h98"], "Chain H · 98 · sequence 102"),
                ("L", LIGHT_LABEL, 32, case["l30b"], "Chain L · 30B · sequence 32")):
            component_id = component_ids[(case["label"], label)]
            import_structure(page, pid, case["label"], label, component_id,
                             paths["public_data"] / f"{case['pdb']}.cif", author, coordinate)
            page.locator("#pos").fill(str(position))
            page.locator("#pos").press("Enter")
            wait_for_structure(page, case["label"], label, case["pdb"], author, coordinate)
            expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_text(symbol)
            expect(page.locator("#focusResidue")).to_be_enabled()
            page.locator("#focusResidue").click()
            inspected.append((case["pdb"], author, position, symbol))

    sequence_comparisons = [
        compare_variant_site(page, by_pdb["6MXR"], by_pdb["6MXS"], candidate_ids,
                             component_ids, bar_indices, HEAVY_LABEL, 102, "M", "F",
                             "Chain H · 98 · sequence 102", "Chain H · 98 · sequence 102",
                             output / "heavy-chain-alignment.png"),
        compare_variant_site(page, by_pdb["6MXR"], by_pdb["6MY4"], candidate_ids,
                             component_ids, bar_indices, LIGHT_LABEL, 32, "S", "R",
                             "Chain L · 30B · sequence 32", "Chain L · 30B · sequence 32",
                             output / "light-chain-alignment.png"),
        compare_variant_site(page, by_pdb["6MXS"], by_pdb["6MY5"], candidate_ids,
                             component_ids, bar_indices, LIGHT_LABEL, 32, "S", "R",
                             "Chain L · 30B · sequence 32", "Chain L · 30B · sequence 32",
                             output / "light-chain-alignment-f-background.png"),
        compare_variant_site(page, by_pdb["6MY4"], by_pdb["6MY5"], candidate_ids,
                             component_ids, bar_indices, HEAVY_LABEL, 102, "M", "F",
                             "Chain H · 98 · sequence 102", "Chain H · 98 · sequence 102",
                             output / "heavy-chain-alignment-r-background.png"),
    ]

    # Select the final point again to make the persisted target explicit.
    case = by_pdb["6MY5"]
    select_plot_candidate(page, case, setup, bar_indices)
    component_id = component_ids[(case["label"], LIGHT_LABEL)]
    page.locator(f'#tree .part[data-key="{component_id}"]').click()
    page.locator("#pos").fill("32")
    page.locator("#pos").press("Enter")
    wait_for_structure(page, case["label"], LIGHT_LABEL, "6MY5", "L",
                       "Chain L · 30B · sequence 32")
    expect(page.locator('#sequenceBody .base[data-base="32"]')).to_have_text("R")
    expect(page.locator("#plot .point")).to_have_count(len(CASES))
    expect(page.locator("#metric option:checked")).to_contain_text(METRIC)
    expect(page.locator(f'#tree .candidate[data-key="{candidate_ids[case["label"]]}"]'))\
        .to_have_attribute("data-selected", "true")

    sequence_svg = paths["sequence_svg"]
    comparison_reference = component_ids[(by_pdb["6MXS"]["label"], LIGHT_LABEL)]
    page.locator("#reference").select_option(comparison_reference)
    align = page.get_by_role("button", name="Align sequences", exact=True)
    expect(align).to_be_visible(timeout=30000)
    align.click()
    differences = page.locator("#sequenceBody .base.diff").evaluate_all(
        "elements => elements.map(element => element.textContent.trim())")
    if differences != ["R", "S"]:
        raise AssertionError("The sequence view did not retain the selected public variant difference.")
    page.screenshot(path=str(output / "restored-research-context.png"))
    expect(page.locator("#exportSequence")).to_be_enabled()
    page.locator("#exportSequence").click()
    choose_file(pid, sequence_svg)
    expect(page.locator("#status")).to_contain_text("Sequence SVG saved", timeout=30000)
    svg_root = ET.parse(sequence_svg).getroot()
    if svg_root.tag != "{http://www.w3.org/2000/svg}svg" or not svg_root.get("viewBox"):
        raise AssertionError("The saved public-data sequence comparison is not a usable SVG.")
    svg_text = " ".join((element.text or "") for element in svg_root.iter())
    if (case["label"] not in svg_text or by_pdb["6MXS"]["label"] not in svg_text
            or "Selected query position" not in svg_text):
        raise AssertionError("The sequence comparison SVG is missing its candidates or selected residue.")

    plot_png = paths["plot_png"]
    page.locator("#exportPlot").click()
    choose_file(pid, plot_png)
    expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
    raw_png = plot_png.read_bytes()
    if not raw_png.startswith(b"\x89PNG\r\n\x1a\n") or struct.unpack(">II", raw_png[16:24]) != (1920, 1200):
        raise AssertionError("The saved public-data Plot image is invalid or has the wrong dimensions.")

    structure_png = paths["structure_png"]
    expect(page.locator("#exportStructure")).to_be_enabled()
    page.locator("#exportStructure").click()
    choose_file(pid, structure_png)
    expect(page.locator("#status")).to_contain_text("Structure image saved", timeout=30000)
    structure_data = structure_png.read_bytes()
    if not structure_data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise AssertionError("The saved public-data structure image is not a PNG.")
    structure_dimensions = struct.unpack(">II", structure_data[16:24])
    if min(structure_dimensions) <= 0:
        raise AssertionError("The saved public-data structure image has invalid dimensions.")

    results_csv = paths["results_csv"]
    expect(page.locator("#exportDataCsv")).to_be_enabled()
    page.locator("#exportDataCsv").click()
    choose_file(pid, results_csv)
    expect(page.locator("#status")).to_contain_text("Project results saved as CSV", timeout=30000)
    raw_csv = results_csv.read_bytes()
    if not raw_csv.startswith(b"\xef\xbb\xbf"):
        raise AssertionError("The results CSV is missing its Excel-compatible UTF-8 signature.")
    with results_csv.open("r", newline="", encoding="utf-8-sig") as handle:
        exported_rows = list(csv.DictReader(handle))
    exported_measurements = [row for row in exported_rows
                             if row["Record type"] == "Observation" and row["Metric"] == METRIC]
    expected_measurements = {case["label"]: case["dimer_percent"] for case in CASES}
    if {row["Candidate"]: float(row["Value"]) for row in exported_measurements} != expected_measurements:
        raise AssertionError("The results CSV does not preserve the four published candidate values.")
    if (len(exported_measurements) != len(CASES)
            or any(row["Data kind"] != "Reference measured" or row["Unit"] != UNIT
                   or row["Conditions"] != CONDITIONS or not row["Source"]
                   or not row["Source file"] or len(row["Source file SHA-256"]) != 64
                   for row in exported_measurements)):
        raise AssertionError("The results CSV lost measured-value provenance or units.")
    if any(row["n"] or row["Error type"] or row["Error"] or row["SD"] or row["SEM"]
           for row in exported_measurements):
        raise AssertionError("The results CSV filled in unreported uncertainty or sample counts.")
    page.evaluate("async () => { await save(); return true; }")
    after, _, _ = verify_project(paths["database"], expected_sequences, paths["sequence"],
                                 paths["measurement"], coordinate_hashes)
    return {"before_reopen": before, "after_save": after, "plotted_candidate_count": len(plotted),
            "plot_metric_restored_target": True, "sequence_to_structure_residues": len(inspected),
            "sequence_comparison_sites": sequence_comparisons,
            "plot_candidate_reselected_after_aligned_reference": True,
            "plot_png_bytes": len(raw_png), "plot_png_dimensions": [1920, 1200],
            "sequence_svg_bytes": sequence_svg.stat().st_size,
            "structure_png_bytes": len(structure_data), "structure_png_dimensions": structure_dimensions,
            "results_csv_bytes": len(raw_csv), "results_csv_rows": len(exported_rows),
            "measurement_export_rows": len(exported_measurements),
            "measurement_values_provenance_and_unknowns_retained": True,
            "unknown_sample_lot_error_and_n_remain_unreported": True}


def reopened_gui(page, paths, expected_sequences, coordinate_hashes):
    expect(page.locator("#count")).to_have_text(str(len(CASES)), timeout=20000)
    verified, candidate_ids, component_ids = verify_project(
        paths["database"], expected_sequences, paths["sequence"], paths["measurement"], coordinate_hashes)
    case = next(item for item in CASES if item["pdb"] == "6MY5")
    component_id = component_ids[(case["label"], LIGHT_LABEL)]
    expect(page.locator(f'#tree .candidate[data-key="{candidate_ids[case["label"]]}"]'))\
        .to_have_attribute("data-selected", "true")
    expect(page.locator(f'#tree .part[data-key="{component_id}"]'))\
        .to_have_attribute("aria-current", "true")
    expect(page.locator("#identity")).to_contain_text(case["label"] + " / " + LIGHT_LABEL)
    expect(page.locator("#pos")).to_have_value("32")
    expect(page.locator("#coordinate")).to_have_text("Chain L · 30B · sequence 32")
    expect(page.locator("#fit")).to_be_enabled(timeout=30000)
    expect(page.locator("#model option:checked")).to_contain_text(
        "6MY5.cif · Experimental · Chain L")
    expect(page.locator("#molecule canvas")).to_have_count(1, timeout=30000)
    reference_case = next(item for item in CASES if item["pdb"] == "6MXS")
    reference_component = component_ids[(reference_case["label"], LIGHT_LABEL)]
    expect(page.locator("#reference")).to_have_value(reference_component)
    differences = page.locator("#sequenceBody .base.diff").evaluate_all(
        "elements => elements.map(element => ({symbol:element.textContent.trim(),title:element.title}))")
    if ([item["symbol"] for item in differences] != ["R", "S"] or len(differences) != 2
            or any("query 32 · reference 32" not in item["title"] for item in differences)):
        raise AssertionError("The reopened sequence comparison or its coordinate mapping changed.")
    expect(page.locator("#metric option:checked")).to_contain_text(METRIC)
    expect(page.locator("#plot .point")).to_have_count(len(CASES), timeout=30000)
    details = page.locator("#plot").evaluate("""element => element.data.flatMap(trace =>
      (trace.customdata || []).map((row, index) => ({label:row[2],value:trace.y?.[index]})))""")
    expected_values = {item["label"]: item["dimer_percent"] for item in CASES}
    if {row["label"]: row["value"] for row in details} != expected_values:
        raise AssertionError("The saved Plot values changed after reopening the project.")
    page.locator("#measurementDetails").click()
    expect(page.locator("#recordRows")).to_contain_text(TABLE)
    expect(page.locator("#recordRows")).to_contain_text(CONDITIONS)
    page.locator("#recordsDialog .close").click()
    return {"new_process_reopened": True, "candidate_count": verified["candidate_count"],
            "plot_value_mapping_restored": True, "selected_sequence_and_author_residue_restored": True,
            "aligned_reference_and_difference_restored": True,
            "source_record_and_conditions_restored": True}


def replay(public_data, output, executable=None):
    public_data = Path(public_data).resolve()
    output = Path(output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    sequence_rows, expected_sequences, measurements, coordinate_hashes = template_rows(public_data)
    paths = {
        "public_data": public_data,
        "database": output / "SnAggR Excel template workflow.ais",
        "blank_sequence": output / "sequence-template-blank.xlsx",
        "blank_measurement": output / "measurement-template-blank.xlsx",
        "sequence": output / "sequence-template-filled.xlsx",
        "measurement": output / "measurement-template-filled.xlsx",
        "sequence_rows": sequence_rows,
        "plot_png": output / "AUC dimer fraction.png",
        "sequence_svg": output / "Sequence comparison.svg",
        "structure_png": output / "Structure view.png",
        "results_csv": output / "Project results.csv",
    }
    project.create_project(paths["database"])
    observed = {}
    first = run(paths["database"], output / "initial", False, executable,
                lambda page, pid: observed.update(initial_gui(page, pid, paths, output,
                                                               expected_sequences, measurements, coordinate_hashes)))
    reopened = run(paths["database"], output / "reopened", False, executable,
                   lambda page, _pid: observed.update(reopened_gui(page, paths, expected_sequences,
                                                                    coordinate_hashes)))
    return {
        "date": "2026-12-04",
        "study": "Public SnAggR variants; source-derived workbooks and images were kept in local Temp.",
        "source_gui": first,
        "reopened_gui": reopened,
        "verified": observed,
        "raw_workbooks_project_and_png_in_repository": False,
        "limitations": [
            "All four candidate-specific experimental Fab structures were navigated in the GUI; this does not establish same-preparation matching between structure and measurement.",
            "The article does not report candidate-specific preparation ID, error, or n in the selected Table 2 rows; these remain unknown.",
            "This is a public-data workflow replay, not same-lot structural validation or predictive SAP validation.",
            "Sequence rows remain unannotated; no CDS or Feature coordinates were inferred."
        ]
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("public_data", type=Path, help="Directory with locally saved 6MXR/6MXS/6MY4/6MY5 CIF files.")
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    summary = replay(args.public_data, args.output, args.executable)
    (args.output / "snaggr-excel-template-summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({"source_gui": summary["source_gui"], "reopened_gui": summary["reopened_gui"],
                      "verified": summary["verified"], "evidence_policy": "raw data remain local"}, ensure_ascii=True))
