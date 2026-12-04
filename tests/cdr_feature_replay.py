"""Replay selectable CDR feature calculation and PCA with the local GDPa1 dataset."""
import argparse
import hashlib
import json
import math
import os
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from playwright.sync_api import expect

from antibody_insight import cdr_features, feature_space, project
from desktop_replay import run
from gdpa1_real_data_replay import CASES, DATASET, DATA_URL, build_project


REGION = "CDR3"
METRIC = cdr_features.METRIC
EXPECTED_CANDIDATES = ("adalimumab", "bevacizumab", "cetuximab", "omalizumab",
                       "ranibizumab", "rituximab", "tocilizumab", "trastuzumab", "ustekinumab")


def _series_key(page, chain_label, metric=METRIC):
    options = page.locator("#featureSpaceFeatures input").evaluate_all("""elements=>elements.map(input=>({
      value:input.value,series:JSON.parse(input.value)}))""")
    match = next((item["value"] for item in options
                  if item["series"][0] == metric and item["series"][2] == "Sequence computed"
                  and len(item["series"]) == 6 and item["series"][5] == chain_label), None)
    if match is None:
        raise AssertionError({"missing_cdr_series": chain_label, "available": options})
    return match


def _calculate_in_gui(page, chain, expected_label, feature="hydropathy", pH=None, residue=None):
    page.locator("#cdrFeatureChain").select_option(chain)
    page.locator("#cdrFeatureRegion").select_option(REGION)
    page.locator("#cdrFeatureMetric").select_option(feature)
    if pH is not None:
        page.locator("#cdrFeaturePH").fill(str(pH))
    if residue is not None:
        page.locator("#cdrFeatureResidue").select_option(residue)
    page.locator("#calculateCdrFeature").click()
    expect(page.locator("#cdrFeatureStatus")).to_contain_text("calculated")
    expect(page.locator("#cdrFeatureStatus")).to_contain_text("reused")
    expect(page.locator("#cdrFeatureStatus")).to_contain_text("candidates with one usable ")
    metric = cdr_features.feature_definition(feature, 7.0 if pH is None else pH,
                                               "A" if residue is None else residue)["metric"]
    key = _series_key(page, expected_label, metric)
    return key, page.locator("#cdrFeatureStatus").inner_text()


def _measurement_key(page, metric):
    options = page.locator("#featureSpaceMeasurement option").evaluate_all("""elements=>elements.map(option=>({
      value:option.value,series:option.value.startsWith('[')?JSON.parse(option.value):null}))""")
    match = next((item["value"] for item in options
                  if item["series"] and item["series"][0] == metric
                  and item["series"][2] in ("Measured", "Reference measured")), None)
    if match is None:
        raise AssertionError({"missing_measured_series": metric, "available": options})
    return match


def _exercise_first(page, _pid, output, expected, evidence):
    page.get_by_role("button", name="Inspect candidate adalimumab").click()
    expect(page.locator("#identity")).to_contain_text("adalimumab")
    page.locator("#featureSpaceToggle").click()
    expect(page.locator("#featureSpaceControls")).to_be_visible()
    page.locator("#cdrFeatureControls summary").click()

    heavy, heavy_status = _calculate_in_gui(page, "heavy", "IMGT CDR3 · Heavy (H)")
    light, light_status = _calculate_in_gui(page, "light", "IMGT CDR3 · Light (K/L)")
    charge, charge_status = _calculate_in_gui(page, "heavy", "IMGT CDR3 · Heavy (H)", "charge", 7.4)
    length, length_status = _calculate_in_gui(page, "heavy", "IMGT CDR3 · Heavy (H)", "length")
    composition, composition_status = _calculate_in_gui(
        page, "heavy", "IMGT CDR3 · Heavy (H)", "composition", residue="W")
    for key in (heavy, light):
        values = page.locator("#featureSpaceFeatures input").evaluate_all("items=>items.map(i=>i.value)")
        page.locator("#featureSpaceFeatures input").nth(values.index(key)).check()

    measured = _measurement_key(page, "Titer")
    page.locator("#featureSpaceMeasurement").select_option(measured)
    page.wait_for_function("() => document.querySelectorAll('#plot .point').length >= 3", timeout=60000)
    expect(page.locator("#featureSpaceStatus")).to_contain_text(
        f"{len(expected)} of {len(expected)} candidates plotted")

    rows = page.locator("#plot").evaluate("element => element.data.flatMap(trace=>trace.customdata||[])")
    expected_labels = set(expected)
    actual_labels = {row[1] for row in rows}
    if actual_labels != expected_labels:
        raise AssertionError({"plotted_candidates": sorted(actual_labels), "expected": sorted(expected_labels),
                              "rows": rows})
    if any(row[2] != "measured" or "Measured value" not in row[3] for row in rows):
        raise AssertionError({"experimental_statuses": [(row[1], row[2], row[3]) for row in rows]})
    if any("Kyte-Doolittle index" not in row[4] or row[4].count("CDR3") != 2
           or "Heavy (H)" not in row[4] or "Light (K/L)" not in row[4] for row in rows):
        raise AssertionError("PCA hover data did not expose both saved feature series and units.")
    page.screenshot(path=str(output / "cdr-feature-pca.png"))

    plot = page.locator("#plot")
    traces = plot.evaluate("element => element.data.map(trace=>({x:trace.x,y:trace.y,customdata:trace.customdata}))")
    bevacizumab = next((index, row) for trace in traces for index, row in enumerate(trace["customdata"])
                       if row[1] == "bevacizumab")
    point_index, selected_row = bevacizumab
    marker = page.locator("#plot .point").nth(point_index).bounding_box()
    if not marker:
        raise AssertionError("The GDPa1 PCA point is not visible.")
    page.mouse.move(marker["x"] + marker["width"] / 2, marker["y"] + marker["height"] / 2)
    hover = page.locator("#plot .hoverlayer .hovertext")
    expect(hover).to_contain_text("bevacizumab", timeout=5000)
    expect(hover).to_contain_text("Kyte-Doolittle index", timeout=5000)
    expect(hover).to_contain_text("CDR3", timeout=5000)
    hover_text = hover.evaluate("element => element.textContent || ''")
    if len(hover_text) > 320 or "CDS" in hover_text:
        raise AssertionError(f"PCA hover text is too long or duplicates source lineage: {hover_text!r}")
    page.screenshot(path=str(output / "cdr-feature-pca-hover.png"))
    page.mouse.click(marker["x"] + marker["width"] / 2, marker["y"] + marker["height"] / 2)
    expect(page.locator("#identity")).to_contain_text("bevacizumab")
    page.wait_for_function("() => coordinates?.filename?.includes('7V5N') && coordinates?.chain === 'B'",
                           timeout=20000)
    if page.locator("#sequenceBody .base").count() < 1:
        raise AssertionError("Selecting a PCA point did not return to the antibody chain sequence view.")
    target = page.evaluate("""() => ({component:view.component, candidate:project.components.find(item=>
      item.id===view.component)?.candidate, label:project.components.find(item=>item.id===view.component)?.label,
      structure:coordinates?.filename, author_chain:coordinates?.chain, position:view.position,
      sequence_range:view.sequenceRange && ({start:view.sequenceRange.start,end:view.sequenceRange.end})})""")
    if target["candidate"] != selected_row[0] or target["label"] not in ("Heavy chain", "Light chain"):
        raise AssertionError({"plot_source_target": target, "customdata": selected_row})
    start, end, position = selected_row[7:10]
    if not all(isinstance(value, int) for value in (start, end, position)) or end < start:
        raise AssertionError({"missing_cdr_sequence_coordinates": selected_row})
    page.wait_for_function("([start,end]) => view.sequenceRange?.start === start && view.sequenceRange?.end === end",
                           arg=[start, end], timeout=10000)
    target["sequence_range"] = page.evaluate("() => view.sequenceRange && ({start:view.sequenceRange.start,end:view.sequenceRange.end})")
    target["position"] = page.evaluate("() => view.position")
    if target["sequence_range"] != {"start": start, "end": end} or target["position"] != position:
        raise AssertionError({"selected_sequence_region": target, "feature_target": selected_row[7:10]})
    for residue in range(start, end + 1):
        expect(page.locator(f'#sequenceBody .base[data-base="{residue}"]')).to_have_attribute(
            "data-range-selected", "true")
    structure_selection = page.evaluate("""([start,end]) => {
      const mapped=Array.from({length:end-start+1},(_,i)=>start+i)
        .map(position=>({position,key:coordinates.mapping[position-1]})).filter(item=>item.key);
      const selectors=mapped.map(item=>({chain:coordinates.chain,resi:item.key[0],
        icode:item.key[1]||" ",hetflag:false}));
      return {sequence_positions:mapped.map(item=>item.position),
        selected_atom_count:fixedModel.selectedAtoms({or:selectors}).length};
    }""", [start, end])
    if not structure_selection["sequence_positions"] or structure_selection["selected_atom_count"] < 1:
        raise AssertionError({"CDR sequence range has no mapped structure residues": structure_selection})
    expect(page.locator("#pos")).to_have_value(str(position))
    expect(page.locator("#visibleRange")).to_be_visible()
    expect(page.locator("#coordinate")).to_contain_text(
        f"Range {start}–{end} · {len(structure_selection['sequence_positions'])}/{end - start + 1} positions with coordinates")
    source_layout = page.evaluate("""() => ({
      viewport:{width:innerWidth,height:innerHeight,scrollX,scrollY},
      panes:Object.fromEntries(["antibodies","sequences","plots","structures","sequenceBody","coordinate","model"]
        .map(id=>{const element=document.getElementById(id),rect=element.getBoundingClientRect(),style=getComputedStyle(element);
          return [id,{x:rect.x,y:rect.y,width:rect.width,height:rect.height,display:style.display,visibility:style.visibility}];}))
    })""")
    evidence["source_view_layout"] = source_layout
    page.evaluate("() => window.projectUI.flushAssistantView()")

    evidence.update(
        selected_axes=[json.loads(heavy), json.loads(light)],
        property_series=[json.loads(key) for key in (heavy, light, charge, length, composition)],
        measurement_series=measured,
        calculation_status={"heavy": heavy_status, "light": light_status,
            "charge_pH_7_4": charge_status, "residue_count": length_status},
        composition_status=composition_status,
        plotted_labels=sorted(actual_labels),
        plotted_measurement_states={row[1]: row[2] for row in rows},
        plot_return_target=target,
        structure_selection=structure_selection,
        source_feature_axis=selected_row[4],
        hover_text_length=len(hover_text),
    )


def _exercise_reopen(page, _pid, output, expected, evidence):
    expect(page.locator("#featureSpaceToggle")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#featureSpaceFeatures input:checked")).to_have_count(2)
    restored_axes = page.locator("#featureSpaceFeatures input:checked").evaluate_all(
        "items=>items.map(item=>JSON.parse(item.value))")
    if {item[5] for item in restored_axes} != {item[5] for item in evidence["selected_axes"]}:
        raise AssertionError({"restored_axes": restored_axes, "expected": evidence["selected_axes"]})
    expect(page.locator("#featureSpaceMeasurement")).to_have_value(evidence["measurement_series"])
    restored_series = page.locator("#featureSpaceFeatures input").evaluate_all(
        "items=>items.map(item=>JSON.parse(item.value))")
    if any(key not in restored_series for key in evidence["property_series"]):
        raise AssertionError({"restored_property_series": restored_series,
                              "expected": evidence["property_series"]})
    page.locator("#cdrFeatureControls summary").click()
    expect(page.locator("#cdrFeatureMetric")).to_have_value("composition")
    expect(page.locator("#cdrFeatureResidue")).to_have_value("W")
    page.locator("#cdrFeatureMetric").select_option("charge")
    expect(page.locator("#cdrFeaturePH")).to_have_value("7.4")
    evidence["cdr_controls_after_reopen"] = {"property_restored": "composition", "residue_restored": "W",
        "charge_pH_restored": page.locator("#cdrFeaturePH").input_value()}
    page.wait_for_function("() => document.querySelectorAll('#plot .point').length >= 3", timeout=60000)
    page.wait_for_function(
        "() => coordinates?.filename?.includes('7V5N') && coordinates?.chain === 'B'",
        timeout=20000,
    )
    expected_range = evidence["plot_return_target"]["sequence_range"]
    page.wait_for_function("([start,end]) => view.sequenceRange?.start === start && view.sequenceRange?.end === end",
                           arg=[expected_range["start"], expected_range["end"]], timeout=10000)
    rows = page.locator("#plot").evaluate("element => element.data.flatMap(trace=>trace.customdata||[])")
    if {row[1] for row in rows} != set(expected):
        raise AssertionError({"restored_candidates": sorted({row[1] for row in rows})})
    target = page.evaluate("""() => ({component:view.component, candidate:project.components.find(item=>
      item.id===view.component)?.candidate, label:project.components.find(item=>item.id===view.component)?.label,
      structure:coordinates?.filename, author_chain:coordinates?.chain, position:view.position,
      sequence_range:view.sequenceRange && ({start:view.sequenceRange.start,end:view.sequenceRange.end})})""")
    if target != evidence["plot_return_target"]:
        raise AssertionError({"reopened_target": target, "expected": evidence["plot_return_target"]})
    expect(page.locator("#pos")).to_have_value(str(target["position"]))
    selected_count = page.locator('#sequenceBody .base[data-range-selected="true"]').count()
    expected_count = expected_range["end"] - expected_range["start"] + 1
    if selected_count != expected_count:
        raise AssertionError({"restored_range_dom_count": selected_count, "expected": expected_count,
                              "position_input": page.locator("#pos").input_value(),
                              "view": target})
    for residue in range(expected_range["start"], expected_range["end"] + 1):
        expect(page.locator(f'#sequenceBody .base[data-base="{residue}"]')).to_have_attribute(
            "data-range-selected", "true")
    evidence["reopened_sequence_view"] = {
        "position": target["position"], "visible_range": page.locator("#visibleRange").inner_text(),
        "selected_residue_count": selected_count,
    }
    evidence["reopened_view_layout"] = page.evaluate("""() => ({
      viewport:{width:innerWidth,height:innerHeight,scrollX,scrollY},
      panes:Object.fromEntries(["antibodies","sequences","plots","structures","sequenceBody","coordinate","model"]
        .map(id=>{const element=document.getElementById(id),rect=element.getBoundingClientRect(),style=getComputedStyle(element);
          return [id,{x:rect.x,y:rect.y,width:rect.width,height:rect.height,display:style.display,visibility:style.visibility}];}))
    })""")
    expect(page.locator("#identity")).to_contain_text("bevacizumab")
    page.wait_for_timeout(300)
    page.screenshot(path=str(output / "cdr-feature-reopened.png"))


def verify(output, data_dir, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    evidence = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-cdr-gdpa1-") as temp:
        db = Path(temp) / "GDPa1 CDR feature.ais"
        setup = build_project(db, data_dir)
        initial_run = run(db, output, False, executable,
                          lambda page, pid: _exercise_first(page, pid, output, EXPECTED_CANDIDATES, evidence))
        with project.connection(db) as connection:
            observations, _ = project.measurements(connection)
        candidate_labels = {row["id"]: row["label"] for row in project.summary(db)["candidates"]}
        cdr_rows = [row for row in observations if row["metric"] == METRIC]
        charge_rows = [row for row in observations if row["metric"] == "Estimated CDR side-chain charge at pH 7.4"]
        length_rows = [row for row in observations if row["metric"] == "CDR residue count"]
        composition_rows = [row for row in observations if row["metric"] == "CDR composition: W"]
        axes = evidence["selected_axes"]
        calculation = feature_space.calculate(db, axes, json.loads(evidence["measurement_series"]))
        unlabelled_calculation = feature_space.calculate(db, axes)
        labels = {row["label"] for row in calculation["scores"]}
        if labels != set(EXPECTED_CANDIDATES):
            raise AssertionError({"pca_included": sorted(labels), "excluded": calculation["excluded_candidates"]})
        unlabelled_coordinates = {row["candidate"]: (row["pc1"], row["pc2"])
                                  for row in unlabelled_calculation["scores"]}
        coordinates_invariant = all(
            all(math.isclose(value, expected_value, rel_tol=0, abs_tol=1e-12)
                for value, expected_value in zip((row["pc1"], row["pc2"]),
                    unlabelled_coordinates[row["candidate"]], strict=True))
            for row in calculation["scores"])
        if not coordinates_invariant:
            raise AssertionError("Adding experimental measurement labels changed calculated-feature PCA coordinates.")
        if len(cdr_rows) != 18:
            raise AssertionError(f"Expected one merged heavy and light observation per candidate, got {len(cdr_rows)}.")
        if any(row["kind"] != "Sequence computed" or row["unit"] != "Kyte-Doolittle index"
               or not row.get("source_lineage") for row in cdr_rows):
            raise AssertionError("A saved CDR observation lost its calculated kind, unit, or source lineage.")
        if any(len(row["source_lineage"]) != 2 for row in cdr_rows):
            raise AssertionError("A protein sequence and matching verified CDS translation were not both traced.")
        for rows, expected_metric, expected_unit in ((charge_rows, "Estimated CDR side-chain charge at pH 7.4", "e"),
                                                      (length_rows, "CDR residue count", "aa"),
                                                      (composition_rows, "CDR composition: W", "%")):
            if len(rows) != 9 or any(row["metric"] != expected_metric or row["unit"] != expected_unit
                                     or len(row.get("source_lineage", [])) != 2 for row in rows):
                raise AssertionError({"invalid_saved_CDR_feature_series": expected_metric, "rows": len(rows)})
        reopen_run = run(db, output, True, executable,
                          lambda page, pid: _exercise_reopen(page, pid, output, EXPECTED_CANDIDATES, evidence))

        raw = (data_dir / DATASET).read_bytes()
        results = {
            "recorded_on": "2026-12-05",
            "traceability": {"questions": ["Q30"], "requirements": ["R-28"],
                "acceptance": ["AC-14 partial", "AC-17 partial"],
                "technical": ["V-08 partial", "V-12 partial", "V-17 partial"]},
            "dataset": {"file": DATASET, "url": DATA_URL, "sha256": hashlib.sha256(raw).hexdigest(),
                "source_files_remain_local": True, "candidate_count": len(setup["candidate_ids"])},
            "numbering_and_feature": {"scheme": "IMGT", "region": REGION, "features": [
                {"metric": METRIC, "unit": "Kyte-Doolittle index",
                 "method": "Arithmetic mean over numbered CDR residue values"},
                {"metric": "CDR residue count", "unit": "aa", "method": "Count of numbered CDR residues"},
                {"metric": "CDR composition: W", "unit": "%",
                 "method": "Selected residue count divided by all numbered CDR residues"},
                {"metric": "Estimated CDR side-chain charge at pH 7.4", "unit": "e",
                 "method": "Biopython ProtParam charge_at_pH with free N/C-terminal contributions removed"}],
                "source_sequence_lineages_per_value": 2,
                "method_and_software_versions_saved": True},
            "pca": {"method": calculation["method"], "scaling": calculation["scaling"],
                "missing": calculation["missing"], "coordinates_use_experimental_values": False,
                "measurement_status_is_annotation_only": True,
                "measurement_labeled_coordinates_equal_unlabelled": coordinates_invariant,
                "candidate_count": calculation["candidate_count"],
                "included_count": calculation["included_count"], "excluded_candidates": calculation["excluded_candidates"],
                "explained_variance": calculation["explained_variance"]},
            "candidate_feature_values": [{"candidate": row["label"], "features":[
                {"region": feature["region"], "value": row["feature_values"][index], "unit": feature["unit"],
                 "source_forms": ["registered amino acid sequence", "verified CDS translation"]}
                for index, feature in enumerate(calculation["features"])]}
                for row in calculation["scores"]],
            "candidate_calculated_property_values": [{"candidate": candidate_labels[row["candidate"]],
                "metric": row["metric"], "region": row["region"], "value": row["value"],
                "unit": row["unit"], "source_lineage_count": len(row.get("source_lineage", []))}
                for row in charge_rows + length_rows + composition_rows],
            "gui": {"first_run": {key: initial_run.get(key) for key in ("pass", "webview", "errors", "observations")},
                "reopened": {key: reopen_run.get(key) for key in ("pass", "webview", "errors", "observations")},
                **evidence, "screenshots_visually_inspected": False},
            "limits": ["GDPa1 is a public benchmark dataset, not a researcher-accepted study for this software.",
                "Kyte-Doolittle hydropathy is a descriptive sequence feature, not an aggregation or developability measurement.",
                "ProtParam charge is a sequence-based estimate at the displayed pH, not an experimental charge measurement.",
                "PCA is exploratory, uses listwise-complete calculated features, and is not a prediction or candidate ranking.",
                "This CDR feature workflow is partial evidence for R-28, AC-14/17 and V-08/12/17; it does not complete product acceptance."],
        }
        (output / "summary.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--data-dir", type=Path, required=True)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.data_dir, args.executable)
