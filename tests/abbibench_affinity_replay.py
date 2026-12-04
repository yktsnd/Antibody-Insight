"""Replay an antibody affinity feature-space workflow with a small public assay."""
import csv
import hashlib
import io
import json
import math
import os
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "tests")]
sys.dont_write_bytecode = True

from playwright.sync_api import expect

from antibody_insight import feature_space, imports, numbering, project
from antibody_insight.aaindex import parse_source
from desktop_replay import run


DATA_URL = "https://huggingface.co/datasets/AbBibench/Antibody_Binding_Benchmark_Dataset/resolve/main/binding_affinity/1n8z_benchmarking_data.csv"
AAINDEX_URL = "https://www.genome.jp/ftp/db/community/aaindex/aaindex1"
PAPER_URL = "https://arxiv.org/html/2506.04235"
DATA_SHA256 = "2ca138b0c6324b3cfa074dfdaa9fced69d2777e7e90d384d1cfb2fb2bd720348"
ACCESSIONS = ("ARGP820101", "BHAR880101")
UNIT = "−log10(Kd [M])"
AMINO_ACIDS = set("ACDEFGHIKLMNPQRSTVWY")


def _fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Antibody-Insight-local-validation/1.0"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def _read_rows(raw):
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    if len(rows) != 419:
        raise AssertionError(f"Expected 419 rows from the 1n8z assay, got {len(rows)}.")
    pairs = set()
    sequences = set()
    for row in rows:
        heavy, light = row.get("heavy_chain_seq", ""), row.get("light_chain_seq", "")
        if len(heavy) != 121 or len(light) != 109:
            raise AssertionError("The 1n8z chain lengths differ from the published assay records.")
        if not set(heavy) <= AMINO_ACIDS or not set(light) <= AMINO_ACIDS:
            raise AssertionError("A non-standard residue requires explicit handling before feature calculation.")
        score = row.get("binding_score", "")
        if not score:
            raise AssertionError("The source row has no binding_score.")
        float(score)
        pairs.add((heavy, light))
        sequences.add(heavy)
    if len(pairs) != len(rows) or len(sequences) != len(rows):
        raise AssertionError("The selected 1n8z rows are not unique paired variants.")
    return rows


def _design_candidate(rows):
    parent_index = len(rows) // 2
    parent = rows[parent_index]
    parent_sequence = parent["heavy_chain_seq"]
    parent_label = f"1n8z variant {parent_index + 1:03d}"
    parent_domain = next((domain for domain in numbering.domains(parent_sequence, "imgt")["domains"]
                          if domain["chain"] == "H" and domain["complete"]), None)
    if parent_domain is None:
        raise AssertionError("The median source variant has no complete IMGT Heavy domain.")
    cdr = [row["position"] for row in parent_domain["residues"] if row["region"] == "CDR3"]
    if len(cdr) < 3:
        raise AssertionError("The median source variant has no internal HCDR3 position for a design boundary.")

    used = {row["heavy_chain_seq"] for row in rows}
    center = len(cdr) // 2
    positions = sorted(cdr[1:-1], key=lambda position: (abs(cdr.index(position) - center), position))
    for position in positions:
        previous = parent_sequence[position - 1]
        if previous in {"A", "C"}:
            continue
        changed = parent_sequence[:position - 1] + "A" + parent_sequence[position:]
        if changed not in used:
            return changed, parent["light_chain_seq"], {
                "label": "1n8z hypothetical H-CDR3 alanine design",
                "parent": parent_label,
                "sequence_position": position,
                "change": f"{previous}{position}A",
                "status_boundary": "No measurement record in this Project; this does not assert assay absence outside this Project.",
            }
    raise AssertionError("Could not construct a unique HCDR3 alanine design outside the source rows.")


def _build_project(path, rows, raw):
    designed_heavy, designed_light, design = _design_candidate(rows)
    records = []
    candidate_scores = {}
    for index, row in enumerate(rows, start=1):
        label = f"1n8z variant {index:03d}"
        records.extend((imports.record(label, "Heavy chain", "AA", row["heavy_chain_seq"]),
                        imports.record(label, "Light chain", "AA", row["light_chain_seq"])))
        candidate_scores[label] = float(row["binding_score"])
    records.extend((imports.record(design["label"], "Heavy chain", "AA", designed_heavy),
                    imports.record(design["label"], "Light chain", "AA", designed_light)))

    project.create_project(path)
    project.commit(path, {"mode": "sequence", "records": records,
                          "filename": "1n8z_benchmarking_data.csv",
                          "sha": hashlib.sha256(raw).hexdigest(), "raw": raw})

    table = io.StringIO(newline="")
    writer = csv.DictWriter(table, imports.MEASUREMENT_COLUMNS, delimiter="\t", lineterminator="\n")
    writer.writeheader()
    source = f"AbBiBench 1n8z CSV (CC BY 4.0); {DATA_URL}; paper: {PAPER_URL}"
    conditions = ("Trastuzumab–HER2, 1n8z assay; source binding_score is direct Kd-derived and "
                  "standardized as −log10(Kd [M]); assay-specific details not present in this CSV.")
    for label, value in candidate_scores.items():
        writer.writerow({"candidate": label, "metric": "Kd-derived binding score", "value": f"{value:.15g}",
                         "unit": UNIT, "kind": "Reference measured", "sample": "", "conditions": conditions,
                         "source": source, "event_time": "", "replicate_set": "", "statistic": "Reported",
                         "error_type": "", "error": "", "n": ""})
    project.commit(path, imports.measurement_input(table.getvalue()))

    summary = project.summary(path)
    candidates = {candidate["label"]: candidate["id"] for candidate in summary["candidates"]}
    if len(candidates) != 420 or design["label"] not in candidates:
        raise AssertionError("The 419 source variants and one design candidate were not imported as separate candidates.")
    observations = [row for row in summary["observations"] if row["metric"] == "Kd-derived binding score"]
    if len(observations) != 419 or {row["candidate"] for row in observations} != {
            candidates[label] for label in candidate_scores}:
        raise AssertionError("The source Kd-derived scores do not map one-to-one to the 419 measured variants.")
    return candidates, candidate_scores, design, source, conditions


def _direct_aaindex_means(rows, design, entries):
    sequences = {f"1n8z variant {index:03d}": row["heavy_chain_seq"]
                 for index, row in enumerate(rows, start=1)}
    parent = rows[len(rows) // 2]
    parent_sequence = parent["heavy_chain_seq"]
    parent_domain = next(domain for domain in numbering.domains(parent_sequence, "imgt")["domains"]
                         if domain["chain"] == "H" and domain["complete"])
    cdr = [row["position"] for row in parent_domain["residues"] if row["region"] == "CDR3"]
    center = len(cdr) // 2
    design_position = next(position for position in sorted(
        cdr[1:-1], key=lambda value: (abs(cdr.index(value) - center), value))
        if parent_sequence[position - 1] not in {"A", "C"}
        and (parent_sequence[:position - 1] + "A" + parent_sequence[position:]) == design["heavy"])
    sequences[design["label"]] = design["heavy"]

    expected = {}
    position_rows = {}
    for label, sequence in sequences.items():
        domain = next((item for item in numbering.domains(sequence, "imgt")["domains"]
                       if item["chain"] == "H" and item["complete"]), None)
        if domain is None:
            raise AssertionError(f"{label} has no complete IMGT Heavy domain.")
        residues = [row for row in domain["residues"] if row["region"] == "CDR3"]
        if not residues:
            raise AssertionError(f"{label} has no numbered HCDR3 residues.")
        position_rows[label] = [row["position"] for row in residues]
        for accession, entry in entries.items():
            values = [entry["values"].get(row["aa"]) for row in residues]
            if not values or any(value is None for value in values):
                raise AssertionError(f"{label} has a missing {accession} value.")
            expected[(label, accession)] = math.fsum(values) / len(values)
    return expected, position_rows


def _feature_series(page, accession):
    options = page.locator("#featureSpaceFeatures input").evaluate_all(
        "items=>items.map(input=>({value:input.value,series:JSON.parse(input.value)}))")
    metric = f"Mean CDR AAindex · {accession}"
    found = next((row["value"] for row in options if row["series"][0] == metric
                  and row["series"][2] == "Sequence computed" and row["series"][5].endswith("Heavy (H)")), None)
    if found is None:
        raise AssertionError(f"The saved {accession} feature series is unavailable.")
    return found


def _plot_snapshot(page):
    return page.locator("#plot").evaluate("""el=>{
      const points=[];
      for(const trace of el.data||[])for(let i=0;i<(trace.customdata||[]).length;i++){
        const row=trace.customdata[i];
        if(row?.[0])points.push({candidate:row[0],label:row[1],measurement:row[2],outcome:row[3],
          pc1:trace.x[i],pc2:trace.y[i]});
      }
      return points;
    }""")


def _select_point(page, candidate_id):
    points = page.locator("#plot").evaluate("el=>el.data.flatMap(trace=>trace.customdata||[])")
    index = next(i for i, row in enumerate(points) if row[0] == candidate_id)
    box = page.locator("#plot .point").nth(index).bounding_box()
    if not box:
        raise AssertionError("The selected feature-space candidate has no visible point.")
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)


def _verify_feature_storage(path, summary, expected):
    components = {component["id"]: summary["candidates_by_id"][component["candidate"]]
                  for component in summary["components"] if component["label"] == "Heavy chain"}
    with project.connection(path) as connection:
        stored = connection.execute("SELECT component,metric,payload FROM sequence_region_analysis "
                                    "WHERE metric LIKE 'Mean CDR AAindex %'").fetchall()
    observed = {}
    for row in stored:
        label = components.get(row["component"])
        payload = json.loads(row["payload"])
        if label and len(payload.get("domains", [])) == 1:
            accession = row["metric"].rsplit(" ", 1)[-1]
            observed[(label, accession)] = payload["domains"][0]["value"]
    if set(observed) != set(expected):
        raise AssertionError(f"Expected {len(expected)} saved AAindex values, observed {len(observed)}.")
    for key, value in expected.items():
        if not math.isclose(observed[key], value, rel_tol=0.0, abs_tol=1e-12):
            raise AssertionError(f"Saved AAindex mean differs from direct residue averaging for {key}.")


def verify(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
    dataset_bytes, aaindex_bytes = _fetch(DATA_URL), _fetch(AAINDEX_URL)
    data_hash = hashlib.sha256(dataset_bytes).hexdigest()
    if data_hash != DATA_SHA256:
        raise AssertionError(f"Unexpected AbBiBench source checksum: {data_hash}")
    rows = _read_rows(dataset_bytes)
    parsed_aaindex = parse_source(aaindex_bytes, "aaindex1")
    if parsed_aaindex["issues"] or len(parsed_aaindex["entries"]) != 566:
        raise AssertionError("The official AAindex1 source did not parse as the expected 566-entry release.")
    entries_all = {entry["accession"]: entry for entry in parsed_aaindex["entries"]}
    if any(code not in entries_all for code in ACCESSIONS):
        raise AssertionError("A required AAindex1 accession is missing from the official source.")
    entries = {code: entries_all[code] for code in ACCESSIONS}

    evidence = {
        "traceability": {"questions": ["Q30"], "requirements": ["R-28"],
                         "acceptance": ["AC-14 partial"], "technical": ["V-08 partial"]},
        "dataset": {"url": DATA_URL, "paper": PAPER_URL, "license": "CC-BY-4.0",
                    "sha256": data_hash, "source_bytes": len(dataset_bytes), "rows": len(rows),
                    "unique_heavy_sequences": len({row["heavy_chain_seq"] for row in rows}),
                    "unique_pairs": len({(row["heavy_chain_seq"], row["light_chain_seq"]) for row in rows}),
                    "missing_binding_score_rows": sum(not row["binding_score"].strip() for row in rows),
                    "heavy_length": 121, "light_length": 109,
                    "score_range": [min(float(row["binding_score"]) for row in rows),
                                    max(float(row["binding_score"]) for row in rows)],
                    "score_definition": "−log10(Kd [M]) as harmonized by the source paper; not pooled across assays"},
        "AAindex1": {"url": AAINDEX_URL, "release": "9.2", "entries": len(parsed_aaindex["entries"]),
                     "accessions": list(ACCESSIONS), "sha256": hashlib.sha256(aaindex_bytes).hexdigest()},
        "interpretation": ["PCA uses only calculated AAindex CDR3 means.",
                            "The measured affinity score annotates points and does not enter PCA coordinates.",
                            "The added design has no score in this Project; no claim is made about assays outside this Project.",
                            "This replay does not validate affinity prediction, biological clustering, or candidate ranking."],
    }

    with tempfile.TemporaryDirectory(prefix="antibody-insight-abbibench-1n8z-") as temp:
        db = Path(temp) / "1n8z local feature space.ais"
        candidates, scores, design, source, conditions = _build_project(db, rows, dataset_bytes)
        design_context = {"heavy": None}
        parent_index = len(rows) // 2
        parent = rows[parent_index]
        parent_domain = next(domain for domain in numbering.domains(parent["heavy_chain_seq"], "imgt")["domains"]
                             if domain["chain"] == "H" and domain["complete"])
        cdr = [row["position"] for row in parent_domain["residues"] if row["region"] == "CDR3"]
        center = len(cdr) // 2
        position = next(position for position in sorted(
            cdr[1:-1], key=lambda value: (abs(cdr.index(value) - center), value))
            if parent["heavy_chain_seq"][position - 1] not in {"A", "C"}
            and (parent["heavy_chain_seq"][:position - 1] + "A" + parent["heavy_chain_seq"][position:])
                not in {row["heavy_chain_seq"] for row in rows})
        design_context = {"heavy": parent["heavy_chain_seq"][:position - 1] + "A" + parent["heavy_chain_seq"][position:],
                          "light": parent["light_chain_seq"]}
        direct_means, cdr_positions = _direct_aaindex_means(rows, design | design_context, entries)
        evidence["design_candidate"] = design | {"sequence_position": position,
            "parent_score": float(parent["binding_score"]), "measured_rows": len(rows),
            "new_sequence_in_source_rows": design_context["heavy"] in {row["heavy_chain_seq"] for row in rows},
            "numbered_cdr3_positions": cdr_positions[design["label"]]}
        if evidence["design_candidate"]["new_sequence_in_source_rows"]:
            raise AssertionError("The hypothetical design unexpectedly matches a measured source sequence.")

        summary = project.summary(db)
        summary["candidates_by_id"] = {candidate["id"]: candidate["label"] for candidate in summary["candidates"]}
        axis_ids, measurement_axis = {}, {}
        run_details = {}

        def initial(page, _pid):
            page.get_by_role("button", name="Inspect candidate 1n8z variant 001").click()
            page.locator("#featureSpaceToggle").click()
            expect(page.locator("#featureSpaceControls")).to_be_visible()
            page.locator("#aaindexCdrPanel summary").scroll_into_view_if_needed()
            if not page.locator("#aaindexCdrPanel").evaluate("node=>node.open"):
                page.locator("#aaindexCdrPanel summary").click()
            page.locator("#aaindexSourceFile").set_input_files({"name": "aaindex1.dat", "mimeType": "text/plain",
                                                                 "buffer": aaindex_bytes})
            expect(page.locator("#aaindexSourceStatus")).to_contain_text("566 entries loaded")
            for code in ACCESSIONS:
                page.locator("#aaindexAccession").select_option(code)
                page.locator("#aaindexCdrScheme").select_option("imgt")
                page.locator("#aaindexCdrChain").select_option("heavy")
                page.locator("#aaindexCdrRegion").select_option("CDR3")
                page.locator("#aaindexAggregation").select_option("mean")
                page.locator("#calculateAaindexFeature").click()
                expect(page.locator("#aaindexSourceStatus")).to_contain_text(
                    "420 candidates with one usable Mean CDR AAindex", timeout=60000)
                axis_ids[code] = _feature_series(page, code)
            chosen = list(axis_ids.values())
            for axis in chosen:
                page.locator("#featureSpaceFeatures").evaluate("""(root,target)=>{
                  const input=[...root.querySelectorAll('input[type="checkbox"]')].find(item=>item.value===target);
                  if(!input)throw Error('The calculated feature checkbox was replaced or is unavailable.');
                  if(!input.checked)input.click();
                }""", axis)
            selected_axes = page.locator("#featureSpaceFeatures input:checked").evaluate_all(
                "items=>items.map(input=>input.value)")
            if set(selected_axes) != set(chosen):
                raise AssertionError(f"The requested PCA axes were not selected: {selected_axes}")
            page.wait_for_function("""()=>document.querySelector('#featureSpaceStatus')?.textContent
                .includes('420 of 420 candidates plotted')""", timeout=60000)
            expect(page.locator("#plot .point")).to_have_count(420, timeout=60000)
            before = _plot_snapshot(page)
            if len(before) != 420:
                raise AssertionError("The feature-only PCA did not retain all measured variants and the design point.")

            options = page.locator("#featureSpaceMeasurement option").evaluate_all(
                "items=>items.map(option=>({value:option.value,series:option.value.startsWith('[')?JSON.parse(option.value):null}))")
            selected = next((option for option in options if option["series"]
                             and option["series"][0] == "Kd-derived binding score"
                             and option["series"][1] == UNIT and option["series"][2] == "Reference measured"), None)
            if selected is None:
                raise AssertionError("The same-assay Kd-derived measured series is not available in the plot.")
            measurement_axis["selected"] = selected
            page.locator("#featureSpaceMeasurement").select_option(selected["value"])
            expect(page.locator("#featureSpaceStatus")).to_contain_text(
                "419 with measured values · 1 without a measurement record · 0 records without numeric values",
                timeout=30000)
            after = _plot_snapshot(page)
            before_by_id = {point["candidate"]: point for point in before}
            after_by_id = {point["candidate"]: point for point in after}
            if set(before_by_id) != set(after_by_id) or len(after_by_id) != 420:
                raise AssertionError("The measurement overlay changed the candidate set.")
            score_by_id = {candidates[label]: value for label, value in scores.items()}
            design_id = candidates[design["label"]]
            for candidate_id, point in before_by_id.items():
                overlaid = after_by_id[candidate_id]
                if (not math.isclose(point["pc1"], overlaid["pc1"], rel_tol=0.0, abs_tol=1e-12)
                        or not math.isclose(point["pc2"], overlaid["pc2"], rel_tol=0.0, abs_tol=1e-12)):
                    raise AssertionError("A measured-score overlay changed a calculated-feature PCA coordinate.")
                if candidate_id == design_id:
                    if overlaid["measurement"] != "unmeasured" or overlaid["outcome"] != "No measurement record in this Project":
                        raise AssertionError("The design candidate is not visibly marked as lacking a Project measurement.")
                else:
                    value = score_by_id[candidate_id]
                    prefix, suffix = "Measured value · ", " " + UNIT
                    if (overlaid["measurement"] != "measured" or not overlaid["outcome"].startswith(prefix)
                            or not overlaid["outcome"].endswith(suffix)):
                        raise AssertionError(f"The plotted Kd-derived score is not linked to candidate {candidate_id}.")
                    displayed = float(overlaid["outcome"][len(prefix):-len(suffix)])
                    if not math.isclose(displayed, value, rel_tol=0.0, abs_tol=1e-12):
                        raise AssertionError(f"The plotted Kd-derived score differs from its source row for {candidate_id}.")
            _verify_feature_storage(db, summary, direct_means)

            axes = [json.loads(axis_ids[code]) for code in ACCESSIONS]
            measured_axis = json.loads(selected["value"])
            calculated = feature_space.calculate(db, axes, measured_axis)
            if calculated["candidate_count"] != 420 or calculated["included_count"] != 420:
                raise AssertionError("PCA did not include all 420 complete calculated-feature candidates.")
            calculated_by_id = {point["candidate"]: point for point in calculated["scores"]}
            for candidate_id, point in after_by_id.items():
                ref = calculated_by_id[candidate_id]
                if not (math.isclose(point["pc1"], ref["pc1"], rel_tol=0.0, abs_tol=1e-12)
                        and math.isclose(point["pc2"], ref["pc2"], rel_tol=0.0, abs_tol=1e-12)):
                    raise AssertionError("The browser PCA coordinates differ from the saved Project calculation.")

            page.screenshot(path=str(output / "abbibench-1n8z-affinity-overlay.png"))
            _select_point(page, design_id)
            expect(page.locator("#sequencesTitle")).to_contain_text(design["label"])
            page.evaluate("() => window.projectUI.flushAssistantView()")
            run_details["first_open"] = {"status": page.locator("#featureSpaceStatus").inner_text(),
                "points_before_overlay": len(before), "points_after_overlay": len(after),
                "selected_candidate": design["label"], "coordinates_unchanged": True,
                "explained_variance": calculated["explained_variance"],
                "direct_aaindex_means_verified": len(direct_means)}

        first = run(db, output, False, executable, initial)

        def reopened(page, _pid):
            expect(page.locator("#featureSpaceToggle")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#featureSpaceFeatures input:checked")).to_have_count(2)
            selected = page.locator("#featureSpaceFeatures input:checked").evaluate_all(
                "items=>items.map(input=>input.value)")
            if set(selected) != set(axis_ids.values()):
                raise AssertionError("The saved feature axes were not restored.")
            expect(page.locator("#featureSpaceMeasurement")).to_have_value(measurement_axis["selected"]["value"])
            expect(page.locator("#plot .point")).to_have_count(420, timeout=60000)
            expect(page.locator("#featureSpaceStatus")).to_contain_text(
                "419 with measured values · 1 without a measurement record", timeout=30000)
            expect(page.locator("#sequencesTitle")).to_contain_text(design["label"])
            run_details["reopened"] = {"feature_axes_restored": True,
                "measurement_series_restored": True, "plot_points": 420,
                "design_candidate_restored": design["label"],
                "status": page.locator("#featureSpaceStatus").inner_text()}
            page.screenshot(path=str(output / "abbibench-1n8z-reopened.png"))
            page.evaluate("() => window.projectUI.flushAssistantView()")

        second = run(db, output, True, executable, reopened)
        evidence["design_candidate"].update({"parent_score": float(parent["binding_score"]),
                                               "added_sequence_sha256": hashlib.sha256(
                                                   design_context["heavy"].encode("ascii")).hexdigest()})
        evidence["measurement_series"] = {"metric": "Kd-derived binding score", "unit": UNIT,
            "kind": "Reference measured", "source": source, "conditions": conditions,
            "measured_candidates": len(scores), "unrecorded_design_candidates": 1,
            "score_status_counts": {"measured": 419, "without_project_record": 1, "value_missing": 0}}
        evidence["features"] = [{"accession": code, "metric": f"Mean CDR AAindex · {code}",
            "region": "IMGT Heavy CDR3", "aggregation": "arithmetic mean of numbered residue values"}
            for code in ACCESSIONS]
        evidence["PCA"] = {"method": "PCA", "scaling": "mean-centered sample-SD z-scores",
            "measurement_values_used_in_coordinates": False,
            "coordinates_unchanged_after_overlay": True, "candidate_count": 420,
            "feature_values_independently_recomputed": len(direct_means),
            "explained_variance_ratio": run_details["first_open"]["explained_variance"]}
        evidence["GUI"] = {"source_run": {key: first.get(key) for key in ("pass", "webview", "errors")},
            "reopened_run": {key: second.get(key) for key in ("pass", "webview", "errors")},
            "state": run_details, "screenshots": ["abbibench-1n8z-affinity-overlay.png",
                                                       "abbibench-1n8z-reopened.png"]}
        (output / "summary.json").write_text(json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(evidence, ensure_ascii=True))


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
