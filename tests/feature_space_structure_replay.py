"""Replay a structure-and-sequence feature space with public GDPa1 data on Windows."""
import argparse
import hashlib
import json
import struct
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from playwright.sync_api import expect

from antibody_insight import codon_metrics, feature_space, project
from antibody_insight.desktop import Desktop
from desktop_replay import run
from file_replay import choose_file
from gdpa1_real_data_replay import CASES, DATASET, DATA_URL, MEASUREMENT_CONDITIONS, METHOD_URL, build_project


STRUCTURAL_CANDIDATES = ("adalimumab", "bevacizumab", "trastuzumab")
COMPONENT = "Light chain"
FEATURES = ("SAP positive atom-score sum", "CAI")


def _series_key(page, metric, kind, region):
    options = page.locator("#featureSpaceFeatures input").evaluate_all("""elements=>elements.map(input=>({
      value:input.value,series:JSON.parse(input.value)}))""")
    match = next((item["value"] for item in options
                  if item["series"][0] == metric and item["series"][2] == kind
                  and len(item["series"]) == 6 and item["series"][5] == region), None)
    if match is None:
        raise AssertionError({"missing_series": (metric, kind, region), "available": options})
    return match


def _measurement_key(page, metric):
    options = page.locator("#featureSpaceMeasurement option").evaluate_all("""elements=>elements.map(option=>({
      value:option.value,series:option.value.startsWith('[')?JSON.parse(option.value):null}))""")
    match = next((item["value"] for item in options
                  if item["series"] and item["series"][0] == metric
                  and item["series"][2] in ("Measured", "Reference measured")), None)
    if match is None:
        raise AssertionError({"missing_measured_series": metric, "available": options})
    return match


def _build_project(path, data_dir):
    setup = build_project(path, data_dir)
    desktop = Desktop(path)
    session = desktop.current()["session"]
    entries = {row["candidate"]: row for row in setup["structures"]
               if row["component"] == COMPONENT and row["candidate"] in STRUCTURAL_CANDIDATES}
    if set(entries) != set(STRUCTURAL_CANDIDATES):
        raise AssertionError(f"Exact {COMPONENT} structure mappings are incomplete: {sorted(entries)}")

    structural_results = {}
    sequence_results = {}
    for candidate in STRUCTURAL_CANDIDATES:
        entry = entries[candidate]
        component = setup["component_ids"][f"{candidate} / {COMPONENT}"]
        project.set_representative(path, component, entry["structure_id"])
        sap = desktop.calculate_sap(session, component, entry["structure_id"])

        dna_component = setup["component_ids"][f"{candidate} / {COMPONENT} DNA"]
        detail = project.component_detail(path, dna_component)
        feature_index = next(index for index, feature in enumerate(detail["features"])
                             if feature["type"] == "CDS" and feature.get("label") == COMPONENT)
        cai = project.commit_codon_analysis(
            path, dna_component, codon_metrics.calculate(detail, feature_index, "human"))
        if sap["metric"] != FEATURES[0] or sap["unit"] != "SAP score" or cai["cai"] is None:
            raise AssertionError(f"Expected comparable static SAP and whole-CDS CAI values for {candidate}.")
        structural_results[candidate] = {
            "pdb": entry["pdb"], "coordinate_sha256": entry["coordinate_sha256"],
            "author_chain": entry["author_chain"], "mapped_positions": sap["mapped_positions"],
            "scored_positions": sap["scored_positions"], "conditions": sap["conditions"],
            "source": sap["source"], "region": sap["region"], "structure_id": entry["structure_id"],
            "component_id": component,
        }
        sequence_results[candidate] = {
            "cai": cai["cai"], "conditions": cai["conditions"],
            "source": cai["source"], "region": f"{COMPONENT} DNA · Whole CDS", "component_id": dna_component,
        }

    with project.connection(path) as connection:
        observations, _summaries = project.measurements(connection)
    chosen_ids = {setup["candidate_ids"][name] for name in STRUCTURAL_CANDIDATES}
    light_dna_ids = {setup["component_ids"][f"{name} / {COMPONENT} DNA"]
                     for name in STRUCTURAL_CANDIDATES}
    relevant = [row for row in observations if row["candidate"] in chosen_ids
                and row["kind"] in ("Structure computed", "Sequence computed")
                and (row["metric"] == FEATURES[0]
                     or row["metric"] == FEATURES[1] and row.get("component") in light_dna_ids)]

    def identity(row):
        return (row["metric"], row["unit"], row["kind"], row["conditions"], row["source"], row.get("region", ""))

    sap_series = {identity(row) for row in relevant if row["metric"] == FEATURES[0]}
    cai_series = {identity(row) for row in relevant if row["metric"] == FEATURES[1]}
    if len(sap_series) != 1 or len(cai_series) != 1:
        raise AssertionError("Chosen candidates do not share one identical feature series for each PCA axis.")
    return dict(setup=setup, structural=structural_results, sequence=sequence_results,
                axes=[list(next(iter(sap_series))), list(next(iter(cai_series)))])


def _exercise_first(page, pid, output, setup, feature_axes, evidence):
    page.wait_for_function("""() => document.querySelector('#count')?.textContent==='9'
      && !document.querySelector('#featureSpaceToggle')?.disabled""", timeout=30000)
    page.locator("#featureSpaceToggle").click()
    expect(page.locator("#featureSpaceToggle")).to_have_attribute("aria-pressed", "true")
    page.wait_for_function("() => document.querySelectorAll('#featureSpaceFeatures input').length >= 2", timeout=10000)

    sap = _series_key(page, FEATURES[0], "Structure computed", "Mapped registered Light chain")
    cai = _series_key(page, FEATURES[1], "Sequence computed", f"{COMPONENT} DNA · Whole CDS")
    selected_axes = [json.loads(sap), json.loads(cai)]
    if selected_axes != feature_axes:
        raise AssertionError({"GUI_feature_axes": selected_axes, "calculated_feature_axes": feature_axes})
    for key in (sap, cai):
        page.locator("#featureSpaceFeatures input").nth(
            page.locator("#featureSpaceFeatures input").evaluate_all(
                "(elements,key)=>elements.findIndex(input=>input.value===key)", key)).check()
    measured = _measurement_key(page, "Titer")
    page.locator("#featureSpaceMeasurement").select_option(measured)
    page.wait_for_function("() => document.querySelectorAll('#plot .point').length === 3", timeout=60000)
    cluster_input = page.locator("#featureSpaceClusterCount")
    cluster_input.fill("2")
    cluster_input.press("Tab")
    page.wait_for_function("() => view.featureSpaceClusterCount === 2", timeout=10000)
    page.wait_for_function("""() => document.querySelector('#featureSpaceClusterCount')?.value === '2'
      && document.querySelector('#plot')?.data?.flatMap(trace=>trace.customdata||[])
        .filter(row=>String(row[10]||'').startsWith('Exploratory Ward group ')).length === 3""", timeout=60000)
    expect(page.locator("#featureSpaceLegend")).to_contain_text("Group 1")
    expect(page.locator("#featureSpaceLegend")).to_contain_text("Group 2")

    points = page.locator("#plot").evaluate("element => element.data.flatMap(trace=>trace.customdata||[])")
    expected_labels = set(STRUCTURAL_CANDIDATES)
    actual_labels = {row[1] for row in points}
    groups = {row[1]: row[10] for row in points}
    if (actual_labels != expected_labels or any(row[2] != "measured" for row in points)
            or set(groups.values()) != {"Exploratory Ward group 1", "Exploratory Ward group 2"}):
        raise AssertionError({"plotted_candidates": actual_labels, "points": points})
    feature_label_text = page.locator("#featureSpaceFeatures").inner_text()
    if any(metric not in feature_label_text for metric in FEATURES):
        raise AssertionError("The selected calculated feature names are not visible in the actual GUI.")

    evidence.update(selected_feature_regions=["Mapped registered Light chain", f"{COMPONENT} DNA · Whole CDS"],
                    measurement_series=measured, plotted_labels=sorted(actual_labels),
                    plotted_statuses={row[1]: row[2] for row in points},
                    ward_group_count=2, group_assignments=groups)
    page.screenshot(path=str(output / "pca-structure-cai.png"))

    hover_index = next(index for index, row in enumerate(points) if row[1] == "bevacizumab")
    marker = page.locator("#plot .point").nth(hover_index).bounding_box()
    if not marker:
        raise AssertionError("The structural PCA point is not visible in the plot.")
    page.mouse.move(marker["x"] + marker["width"] / 2, marker["y"] + marker["height"] / 2)
    hover = page.locator("#plot .hoverlayer .hovertext")
    expect(hover).to_contain_text(FEATURES[0], timeout=5000)
    expect(hover).to_contain_text(FEATURES[1], timeout=5000)
    page.screenshot(path=str(output / "pca-structure-cai-hover.png"))

    point_index = next(index for index, row in enumerate(points) if row[1] == "bevacizumab")
    marker = page.locator("#plot .point").nth(point_index).bounding_box()
    page.mouse.click(marker["x"] + marker["width"] / 2, marker["y"] + marker["height"] / 2)
    expect(page.locator("#identity")).to_contain_text("bevacizumab")
    light = setup["component_ids"]["bevacizumab / Light chain"]
    page.locator(f'#tree .part[data-key="{light}"]').click()
    expect(page.locator("#identity")).to_contain_text("bevacizumab")
    page.wait_for_function("() => coordinates?.filename?.includes('7V5N') && coordinates?.chain === 'A'", timeout=20000)
    if page.locator("#sequenceBody .base").count() < 50:
        raise AssertionError("The selected mapped light-chain sequence did not render.")
    component_candidate = page.evaluate("""() => project.components.find(item=>item.id===view.component)?.candidate""")
    if component_candidate != setup["candidate_ids"]["bevacizumab"]:
        raise AssertionError(f"Plot selection opened the wrong candidate component: {component_candidate}")
    target = page.evaluate("""() => ({component:view.component,structure:coordinates.filename,
      author_chain:coordinates.chain,sequence_positions:coordinates.mapping?.length})""")
    evidence["plot_point_to_structure"] = dict(candidate="bevacizumab", candidate_id=component_candidate, **target)
    page.screenshot(path=str(output / "pca-selected-sequence-structure.png"))

    page.locator("#exportPlot").click()
    png = output / "pca-structure-cai-export.png"
    choose_file(pid, png)
    expect(page.locator("#status")).to_contain_text("Plot image saved")
    data = png.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n" or struct.unpack(">II", data[16:24]) != (1920, 1200):
        raise AssertionError("PCA PNG export is not the expected full-resolution image.")
    evidence["export_png_dimensions"] = [1920, 1200]
    page.evaluate("() => window.projectUI.flushAssistantView()")


def _exercise_reopen(page, _pid, output, setup, evidence):
    expect(page.locator("#featureSpaceToggle")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#featureSpaceFeatures input:checked")).to_have_count(2)
    expect(page.locator("#featureSpaceClusterCount")).to_have_value("2")
    if set(page.locator("#featureSpaceFeatures input:checked").evaluate_all(
            "items=>items.map(item=>JSON.parse(item.value)[5])")) != set(evidence["selected_feature_regions"]):
        raise AssertionError("The chain-scoped feature axes did not restore after reopening.")
    expect(page.locator("#featureSpaceMeasurement")).to_have_value(evidence["measurement_series"])
    page.wait_for_function("() => document.querySelectorAll('#plot .point').length === 3", timeout=60000)
    restored_points = page.locator("#plot").evaluate("element => element.data.flatMap(trace=>trace.customdata||[])")
    restored_assignments = {row[1]: row[10] for row in restored_points}
    if restored_assignments != evidence["group_assignments"]:
        raise AssertionError({"restored_groups": restored_assignments,
                              "expected_groups": evidence["group_assignments"]})
    light = setup["component_ids"]["bevacizumab / Light chain"]
    if page.evaluate("() => view.component") != light:
        raise AssertionError("The selected light-chain component did not restore after reopening.")
    candidate_id = page.evaluate("""() => project.components.find(item=>item.id===view.component)?.candidate""")
    if candidate_id != setup["candidate_ids"]["bevacizumab"]:
        raise AssertionError(f"The reopened component belongs to the wrong candidate: {candidate_id}")
    expect(page.locator("#identity")).to_contain_text("bevacizumab")
    page.wait_for_function("() => coordinates?.filename?.includes('7V5N') && coordinates?.chain === 'A'", timeout=20000)
    page.screenshot(path=str(output / "pca-structure-cai-reopened.png"))
    evidence["reopened_component"] = dict(candidate="bevacizumab", candidate_id=candidate_id,
        **page.evaluate("""() => ({component:view.component,structure:coordinates.filename,
          author_chain:coordinates.chain})"""))


def verify(output, data_dir, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    evidence = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-structure-pca-") as temp:
        db = Path(temp) / "GDPa1 structure feature space.ais"
        build = _build_project(db, data_dir)
        setup = build["setup"]
        source_run = run(db, output, False, executable,
                         lambda page, pid: _exercise_first(page, pid, output, setup, build["axes"], evidence))
        measured_axis = evidence["measurement_series"]
        calculation = feature_space.calculate(db, build["axes"], json.loads(measured_axis), 2)
        expected_ids = {setup["candidate_ids"][name] for name in STRUCTURAL_CANDIDATES}
        included_ids = {row["candidate"] for row in calculation["scores"]}
        excluded_labels = {row["label"] for row in calculation["excluded_candidates"]}
        if (calculation["included_count"] != 3 or included_ids != expected_ids
                or len(calculation["excluded_candidates"]) != 6
                or any("Missing calculated value: " + FEATURES[0] not in row["reason"]
                       for row in calculation["excluded_candidates"])):
            raise AssertionError({"included": included_ids, "excluded": calculation["excluded_candidates"]})
        calculated_groups = {row["label"]: f"Exploratory Ward group {row['cluster']}"
                             for row in calculation["scores"]}
        if (calculation["clustering"] is None or calculation["clustering"]["group_count"] != 2
                or calculated_groups != evidence["group_assignments"]):
            raise AssertionError({"calculated_groups": calculated_groups,
                                  "gui_groups": evidence["group_assignments"],
                                  "clustering": calculation["clustering"]})
        reopen_run = run(db, output, True, executable,
                         lambda page, pid: _exercise_reopen(page, pid, output, setup, evidence))

        results = {
            "recorded_on": "2026-12-05",
            "runtime_scope": "Windows source application only; reopened in a second process. The Windows distribution was not rebuilt or tested.",
            "traceability": {"questions": ["Q30"], "requirements": ["R-28"],
                "acceptance": ["AC-14 partial", "AC-17 partial"],
                "technical": ["V-08 partial", "V-12 partial", "V-17 partial"]},
            "dataset": {"file": DATASET, "url": DATA_URL,
                "sha256": hashlib.sha256((data_dir / DATASET).read_bytes()).hexdigest(),
                "study_method": METHOD_URL, "reported_measurement_conditions": MEASUREMENT_CONDITIONS["Titer"],
                "source_files_remain_local": True},
            "structural_samples": {name: {key: value for key, value in row.items()
                if key in ("pdb", "coordinate_sha256", "author_chain", "mapped_positions", "scored_positions", "region")}
                for name, row in build["structural"].items()},
            "features": [{key: feature[key] for key in ("metric", "unit", "kind", "conditions", "source", "region")}
                for feature in calculation["features"]],
            "method": {"method": calculation["method"], "scaling": calculation["scaling"],
                "missing": calculation["missing"], "component_sign": calculation["component_sign"],
                "experimental_values_used_in_coordinates": False, "candidate_count": calculation["candidate_count"],
                "included_count": calculation["included_count"], "excluded_count": len(excluded_labels),
                "excluded_candidates": sorted(excluded_labels),
                "excluded_reason": "No representative Light chain SAP value; no imputation.",
                "measurement_status_counts": {state: sum(1 for item in calculation["measurement_statuses"].values()
                    if item["state"] == state) for state in ("measured", "unmeasured", "value_missing")},
                "explained_variance": calculation["explained_variance"], "loadings": calculation["loadings"],
                "clustering": calculation["clustering"], "group_assignments": calculated_groups,
                "experimental_values_used_in_groups": False},
            "gui": {"source": {key: source_run.get(key) for key in ("pass", "webview", "errors", "observations")},
                "reopened": {key: reopen_run.get(key) for key in ("pass", "webview", "errors", "observations")},
                "selected_features": evidence["selected_feature_regions"],
                "ward_group_count": evidence["ward_group_count"],
                "group_assignments": evidence["group_assignments"],
                "plot_to_candidate_sequence_and_structure": evidence["plot_point_to_structure"],
                "reopened_component_and_structure": evidence["reopened_component"],
                "export_png_dimensions": evidence["export_png_dimensions"],
                "screenshots_visually_inspected": False},
            "screenshots": ["pca-structure-cai.png", "pca-structure-cai-hover.png",
                "pca-selected-sequence-structure.png", "pca-structure-cai-reopened.png",
                "pca-structure-cai-export.png"],
            "limits": ["Ward groups use only selected static SAP and CAI values; measured Titer does not affect membership.",
                "The groups are exploratory and do not establish biological classes, binding, activity, expression, or aggregation outcomes.",
                "The three selected light-chain structures are public deposited constructs; static SAP is not an experimental aggregation measurement.",
                "The six excluded candidates have no representative light-chain SAP in this Project; they are not imputed or ranked.",
                "PCA is exploratory and does not establish antigen-binding similarity, developability, or experimental outcomes.",
                "This focused structural feature path supplements the separate unmeasured-design PCA replay; it does not complete AC-14, AC-17, V-08, or product acceptance."],
        }
        (output / "summary.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.data_dir, args.executable)
