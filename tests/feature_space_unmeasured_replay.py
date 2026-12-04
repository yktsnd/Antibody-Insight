"""Replay PCA with a measured public antibody and genuinely unmeasured in-silico recodes."""
import argparse
import csv
import json
import struct
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import codon_metrics, feature_space, imports, project
from codon_design_replay import CANDIDATES, COMPONENTS, DATASET, DATASET_URL, ROW_ID, SOURCE, HUMAN, MOUSE, build_project
from desktop_replay import run
from file_replay import choose_file
from gdpa1_real_data_replay import MEASUREMENT_CONDITIONS, METHOD_URL


def _read_source_measurement(data_dir):
    source_path = data_dir / DATASET
    with source_path.open("r", encoding="utf-8-sig", newline="") as handle:
        row = next((item for item in csv.DictReader(handle) if item["antibody_id"] == ROW_ID), None)
    if row is None or not row.get("Titer"):
        raise ValueError(f"The public {DATASET} source does not contain the expected measured {ROW_ID} parent.")
    return row


def _build_project(path, data_dir):
    setup = build_project(path, data_dir)
    source_row = _read_source_measurement(data_dir)
    measurement_path = path.with_name("GDPa1 parent Titer.csv")
    with measurement_path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(imports.MEASUREMENT_COLUMNS)
        writer.writerow((SOURCE, "Titer", source_row["Titer"], "mg/L", "Reference measured", "",
            MEASUREMENT_CONDITIONS["Titer"], f"{DATASET_URL}; methods: {METHOD_URL}", "", "", "Reported", "", "", ""))
    project.commit(path, imports.parse_file(measurement_path))

    for candidate in CANDIDATES:
        component = setup["component_ids"][f"{candidate} / {COMPONENTS[1]}"]
        detail = project.component_detail(path, component)
        calculation = codon_metrics.calculate(detail, setup["feature_indices"][candidate], "human")
        project.commit_codon_analysis(path, component, calculation)

    summary = project.summary(path)
    states = {candidate["label"]: candidate["id"] for candidate in summary["candidates"]}
    if set(states) != set(CANDIDATES) or len(summary["observations"]) < 7:
        raise AssertionError("The three candidates, measured parent, and computed features were not saved.")
    if sum(row["kind"] == "Reference measured" and row["metric"] == "Titer"
           for row in summary["observations"]) != 1:
        raise AssertionError("Only the published GDPa1 parent may have a Titer measurement.")
    return setup | {"candidate_ids_by_label": states,
                    "source_measurement": {"metric": "Titer", "value": float(source_row["Titer"]),
                                           "unit": "mg/L", "source_row": ROW_ID}}


def _feature_key(page, metric):
    options = page.locator("#featureSpaceFeatures input").evaluate_all("""items=>items.map(input=>({
      value:input.value,series:JSON.parse(input.value)}))""")
    match = next((item["value"] for item in options
                  if item["series"][0] == metric and item["series"][2] == "Sequence computed"
                  and "Host: Human" in item["series"][3]), None)
    if match is None:
        raise AssertionError({"missing_feature": metric, "available": options})
    return match


def _measurement_key(page):
    options = page.locator("#featureSpaceMeasurement option").evaluate_all("""items=>items.map(option=>({
      value:option.value,series:option.value.startsWith('[')?JSON.parse(option.value):null}))""")
    match = next((item["value"] for item in options
                  if item["series"] and item["series"][0] == "Titer"), None)
    if match is None:
        raise AssertionError({"missing_measurement_series": "Titer", "available": options})
    return match


def _select_feature(page, key):
    index = page.locator("#featureSpaceFeatures input").evaluate_all(
        "(items,target)=>items.findIndex(input=>input.value===target)", key)
    if index < 0:
        raise AssertionError("The selected calculated feature is no longer available.")
    page.locator("#featureSpaceFeatures input").nth(index).check()


def _exercise_first(page, pid, output, setup, selected_keys, details):
    page.wait_for_function("""() => document.querySelector('#count')?.textContent==='3'
      && !document.querySelector('#featureSpaceToggle')?.disabled""", timeout=20000)
    page.locator("#featureSpaceToggle").click()
    page.wait_for_function("()=>document.querySelectorAll('#featureSpaceFeatures input').length>=2", timeout=10000)
    selected_keys["cai"] = _feature_key(page, "CAI")
    selected_keys["tai"] = _feature_key(page, "tAI")
    _select_feature(page, selected_keys["cai"])
    _select_feature(page, selected_keys["tai"])
    selected_keys["measurement"] = _measurement_key(page)
    page.locator("#featureSpaceMeasurement").select_option(selected_keys["measurement"])
    page.wait_for_function("()=>document.querySelectorAll('#plot .point').length===3", timeout=60000)
    cluster_input = page.locator("#featureSpaceClusterCount")
    cluster_input.fill("2")
    cluster_input.press("Tab")
    page.wait_for_function("() => (document.querySelector('#featureSpaceStatus')?.textContent||'').includes('2 exploratory Ward groups')", timeout=60000)

    trace = page.locator("#plot").evaluate("element=>element.data[0].customdata")
    labels = {row[1]: row[2] for row in trace}
    expected = {SOURCE: "measured", HUMAN: "unmeasured", MOUSE: "unmeasured"}
    if labels != expected:
        raise AssertionError({"expected_measurement_states": expected, "observed": labels})
    cluster_labels = {row[1]: row[10] for row in trace}
    if len(set(cluster_labels.values())) != 2 or any(not value.startswith("Exploratory Ward group ")
                                                     for value in cluster_labels.values()):
        raise AssertionError({"invalid_ward_group_labels": cluster_labels})
    details["cluster_assignments"] = cluster_labels
    expect(page.locator("#featureSpaceStatus")).to_contain_text("1 with measured values")
    expect(page.locator("#featureSpaceStatus")).to_contain_text("2 without a measurement record")
    expect(page.locator("#featureSpaceLoadings tr")).to_have_count(3)
    hover_values = trace[0][4]
    if "CAI" not in hover_values or "tAI" not in hover_values:
        raise AssertionError({"missing_feature_values_in_hover": hover_values})
    details["hover_feature_values"] = hover_values
    marker = page.locator("#plot .point").first.bounding_box()
    assert marker
    page.mouse.move(marker["x"] + marker["width"] / 2, marker["y"] + marker["height"] / 2)
    expect(page.locator("#plot .hoverlayer .hovertext")).to_contain_text("CAI", timeout=5000)
    expect(page.locator("#plot .hoverlayer .hovertext")).to_contain_text("tAI", timeout=5000)
    page.screenshot(path=str(output / "pca-unmeasured-design-hover.png"))
    page.mouse.move(2, 2)
    page.screenshot(path=str(output / "pca-unmeasured-design.png"))

    plot_path = output / "pca-unmeasured-design-export.png"
    page.locator("#exportPlot").click()
    choose_file(pid, plot_path)
    expect(page.locator("#status")).to_contain_text("Plot image saved")
    raw = plot_path.read_bytes()
    dimensions = struct.unpack(">II", raw[16:24])
    if raw[:8] != b"\x89PNG\r\n\x1a\n" or dimensions != (1920, 1200):
        raise AssertionError({"png_dimensions": dimensions})

    human_id = setup["candidate_ids_by_label"][HUMAN]
    point_index = next(index for index, row in enumerate(trace) if row[0] == human_id)
    target = page.locator("#plot .point").nth(point_index).bounding_box()
    assert target
    page.mouse.click(target["x"] + target["width"] / 2, target["y"] + target["height"] / 2)
    expect(page.locator("#identity")).to_contain_text(HUMAN)
    page.evaluate("() => window.projectUI.flushAssistantView()")
    details["candidate_click_linked_to_sequence"] = HUMAN
    details["plot_png_dimensions"] = list(dimensions)


def _exercise_reopen(page, pid, output, setup, selected_keys):
    expect(page.locator("#featureSpaceToggle")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#featureSpaceFeatures input:checked")).to_have_count(2)
    checked = set(page.locator("#featureSpaceFeatures input:checked").evaluate_all("items=>items.map(item=>item.value)"))
    assert checked == {selected_keys["cai"], selected_keys["tai"]}
    expect(page.locator("#featureSpaceMeasurement")).to_have_value(selected_keys["measurement"])
    expect(page.locator("#featureSpaceClusterCount")).to_have_value("2")
    page.wait_for_function("()=>document.querySelectorAll('#plot .point').length===3", timeout=60000)
    expect(page.locator("#featureSpaceStatus")).to_contain_text("2 exploratory Ward groups")
    assert page.locator("#plot").evaluate("element=>new Set(element.data[0].customdata.map(row=>row[10])).size") == 2
    expect(page.locator("#featureSpaceStatus")).to_contain_text("1 with measured values")
    expect(page.locator("#featureSpaceStatus")).to_contain_text("2 without a measurement record")
    expect(page.locator("#identity")).to_contain_text(HUMAN)
    page.screenshot(path=str(output / "pca-unmeasured-design-reopened.png"))


def verify(output, data_dir, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-unmeasured-pca-") as temp:
        path = Path(temp) / "GDPa1 in-silico recodes.ais"
        setup = _build_project(path, data_dir)
        selected_keys, details = {}, {}
        source_run = run(path, output, False, executable,
                         lambda page, pid: _exercise_first(page, pid, output, setup, selected_keys, details))
        feature_axes = [json.loads(selected_keys["cai"]), json.loads(selected_keys["tai"])]
        result = feature_space.calculate(path, feature_axes, json.loads(selected_keys["measurement"]), 2)
        if result["included_count"] != 3 or result["explained_variance"][1] <= 0:
            raise AssertionError("The measured parent and both unmeasured recodes must define a two-axis PCA.")
        reopen_run = run(path, output, True, executable,
                         lambda page, pid: _exercise_reopen(page, pid, output, setup, selected_keys))

        evidence = {
            "traceability": {"questions": ["Q30"], "requirements": ["R-28"],
                "acceptance": ["AC-14 partial", "AC-17 partial", "AC-24 partial"],
                "technical": ["V-07 partial", "V-08 partial", "V-12 partial", "V-17 partial"]},
            "source": {"dataset": DATASET, "url": DATASET_URL, "sha256": setup["dataset_sha256"],
                "parent_row": ROW_ID, "parent_measurement": setup["source_measurement"],
                "measurement_source": f"{DATASET_URL}; methods: {METHOD_URL}"},
            "candidates": [{"name": label, "candidate_id": setup["candidate_ids"][label],
                "protein_sha256": setup["sequences"][label]["protein_sha256"],
                "dna_sha256": setup["sequences"][label]["dna_sha256"],
                "measurement": "measured" if label == SOURCE else "unmeasured in silico design",
                "design_differs_from_parent": label != SOURCE,
                "synonymous_changes": setup["differences"].get(label)} for label in CANDIDATES],
            "features": [{"metric": metric, "host": "Human", "value_by_candidate": {
                label: setup["expected_metrics"][label]["human"]["cai" if metric == "CAI" else "tai"]
                for label in CANDIDATES}} for metric in ("CAI", "tAI")],
            "method": {"method": result["method"], "scaling": result["scaling"],
                "missing": result["missing"], "explained_variance": result["explained_variance"],
                "loadings": result["loadings"], "experimental_values_used_in_coordinates": False,
                "clustering": result["clustering"], "experimental_values_used_in_groups": False,
                "group_assignments": {row["label"]: row["cluster"] for row in result["scores"]},
                "measurement_statuses": {label: result["measurement_statuses"][setup["candidate_ids"][label]]
                                          for label in CANDIDATES}},
            "gui": {"source_run": {key: source_run.get(key) for key in ("pass", "webview", "errors", "observations")},
                "reopened_run": {key: reopen_run.get(key) for key in ("pass", "webview", "errors", "observations")},
                "candidate_click_linked_to_sequence": details["candidate_click_linked_to_sequence"],
                "feature_and_measurement_choices_restored": True,
                "cluster_count_restored": True,
                "cluster_assignments": details["cluster_assignments"],
                "hover_feature_values": details["hover_feature_values"],
                "plot_png_dimensions": details["plot_png_dimensions"],
                "screenshots_visually_inspected": False},
            "limits": ["The two unmeasured candidates are synonymous in-silico recodes of the public trastuzumab heavy-chain CDS.",
                "All three candidates encode the same protein; this does not test antigen-binding differences.",
                "Codon-frequency indices are calculated descriptors, not expression measurements or predictions.",
                "This acceptance path does not validate a biologically meaningful candidate-selection rule or complete R-28/V-08."]}
        (output / "replay.json").write_text(json.dumps(evidence, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.data_dir, args.executable)
