"""Replay the paired bevacizumab aggregation/SAP records in the Windows app.

The caller supplies the public WT 1BJ1 mmCIF. Workbooks and project databases
are generated in a temporary directory; screenshots are written only to the
requested local output directory and must not be committed.
"""
import argparse
import csv
import hashlib
import json
import math
import sys
import tempfile
from pathlib import Path

from openpyxl import Workbook, load_workbook
from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import imports, project, structures
from desktop_replay import run
from file_replay import choose_file
from snaggr_public_replay import chains_from_cif


ARTICLE = "Courtois et al., mAbs 8(1):99–112 (2016), doi:10.1080/19420862.2015.1112477"
ARTICLE_URL = "https://pmc.ncbi.nlm.nih.gov/articles/PMC4966521/"
PDB_ID = "1BJ1"
PDB_URL = "https://files.rcsb.org/download/1BJ1.cif"
RATE_METRIC = "Aggregation rate (second-order fit)"
RATE_UNIT = "10^-2 mol^-1·L·min^-1"
SAP_METRIC = "Published MD total positive SAP"
SAP_UNIT = "reported score (unit not stated)"
RATE_CONDITIONS = (
    "Full-length bevacizumab variants; 50 mg/mL in 10 mM histidine, pH 6.0; "
    "heat stress at 52 °C; monomer loss measured by SEC-HPLC over 48 h; "
    "second-order fit to the kinetic data."
)
SAP_CONDITIONS = (
    "External published calculation; average per-residue SAP at R=5 Å over MD production trajectories; "
    "sum of positive SAP values as reported in Table 3. The article describes 80 ns production runs; "
    "the reported uncertainty is SE and the SAP sample count is not stated."
)
PROJECT_NOTE = (
    "Public descriptive example from Courtois et al. (2016), Table 3. Aggregation rates are reported "
    "for full-length bevacizumab variants. SAP is the authors’ external MD-derived sum of positive "
    "residue SAP values, not Antibody Insight’s static SAP calculation. Source-reported SAP SE is "
    "stored with each reference-computed record as SEM; no SAP sample count is inferred and the "
    "reported uncertainty is not treated as assay SD. The source article uses "
    "the WT bevacizumab Fab crystal structure 1BJ1 only as the reference coordinates here. 1BJ1 is "
    "not a mutant structure, does not establish variant conformations or glycan occupancy, and covers "
    "Fab chains rather than the full-length assay molecule. Five points are descriptive and do not "
    "validate causality, prediction, statistical significance, or SAP performance. DOI: " + ARTICLE_URL
)

CASES = (
    {"name": "Bevacizumab · WT", "mutation": None, "rate": 31.3, "rate_sd": 5.6,
     "sap": 164.0, "sap_se": 1.04, "n": 3},
    {"name": "Bevacizumab · L118N", "mutation": ("H", 118, "L", "N"), "rate": 9.4,
     "rate_sd": 5.5, "sap": 149.0, "sap_se": 0.41, "n": 3},
    {"name": "Bevacizumab · Q160N*", "mutation": ("L", 160, "Q", "N"), "rate": 14.8,
     "rate_sd": 8.7, "sap": 156.0, "sap_se": 1.21, "n": 2},
    {"name": "Bevacizumab · Q160S*", "mutation": ("L", 160, "Q", "S"), "rate": 4.2,
     "rate_sd": 0.9, "sap": 159.0, "sap_se": 1.05, "n": 2},
    {"name": "Bevacizumab · E195N", "mutation": ("L", 195, "E", "N"), "rate": 5.5,
     "rate_sd": 2.9, "sap": 155.0, "sap_se": 0.66, "n": 3},
)


def write_workbook(path, columns, rows):
    book = Workbook()
    sheet = book.active
    sheet.title = "Reviewed data"
    sheet.append(list(columns))
    for row in rows:
        sheet.append([row.get(column, "") for column in columns])
    book.save(path)
    book.close()


def prepare_workbooks(directory, cif_path):
    raw = cif_path.read_bytes()
    chains = chains_from_cif(raw, cif_path.name)
    wt = {chain: item["sequence"] for chain, item in chains.items()}
    expected_wt = {"H": {118: "L"}, "L": {160: "Q", 195: "E"}}
    for chain, positions in expected_wt.items():
        for position, residue in positions.items():
            if wt[chain][position - 1] != residue:
                raise AssertionError(f"PDB 1BJ1 {chain}:{position} did not match expected WT {residue}.")

    sequence_rows = []
    generated_sequences = {}
    for case in CASES:
        sequences = {chain: wt[chain] for chain in ("H", "L")}
        mutation = case["mutation"]
        if mutation:
            chain, position, old, new = mutation
            if sequences[chain][position - 1] != old:
                raise AssertionError(f"{case['name']} expects {old}{position} but WT has another residue.")
            sequences[chain] = sequences[chain][:position - 1] + new + sequences[chain][position:]
        generated_sequences[case["name"]] = sequences
        for chain, component in (("H", "Heavy chain"), ("L", "Light chain")):
            sequence_rows.append({"candidate": case["name"], "component": component,
                                  "kind": "AA", "sequence": sequences[chain]})
    sequence_path = directory / "bevacizumab-variants.xlsx"
    write_workbook(sequence_path, imports.SEQ_COLUMNS, sequence_rows)

    rate_rows, sap_rows = [], []
    for case in CASES:
        rate_rows.append({
            "candidate": case["name"], "metric": RATE_METRIC, "value": case["rate"],
            "unit": RATE_UNIT, "kind": "Reference measured", "sample": "",
            "conditions": RATE_CONDITIONS, "source": ARTICLE + " · Table 3 · " + ARTICLE_URL,
            "event_time": "", "replicate_set": "Independent protein batches (Table 3)",
            "statistic": "Mean", "error_type": "SD", "error": case["rate_sd"], "n": case["n"],
        })
        sap_rows.append({
            "candidate": case["name"], "metric": SAP_METRIC, "value": case["sap"],
            "unit": SAP_UNIT, "kind": "Reference computed", "sample": "",
            "conditions": SAP_CONDITIONS,
            "source": ARTICLE + " · Table 3 · " + ARTICLE_URL,
            "event_time": "", "replicate_set": "", "statistic": "Mean",
            "error_type": "SEM", "error": case["sap_se"], "n": "",
        })
    rate_path = directory / "bevacizumab-table3-aggregation.xlsx"
    write_workbook(rate_path, imports.MEASUREMENT_COLUMNS, rate_rows)
    sap_path = directory / "bevacizumab-table3-sap.xlsx"
    write_workbook(sap_path, imports.MEASUREMENT_COLUMNS, sap_rows)
    return {
        "pdb_sha256": hashlib.sha256(raw).hexdigest(), "pdb_bytes": len(raw),
        "sequence_path": sequence_path, "rate_path": rate_path, "sap_path": sap_path,
    }


def import_file(page, pid, kind, path, expect_mode):
    page.locator("#import").click()
    page.locator("#inputKind").select_option(kind)
    page.locator("#chooseFile").click()
    choose_file(pid, path)
    expect(page.locator("#preview")).to_contain_text(path.name, timeout=30000)
    if expect_mode == "sequence":
        expect(page.locator("#preview")).to_contain_text("Candidate key")
    elif expect_mode == "observation":
        expect(page.locator("#preview")).to_contain_text("Candidate")
        expect(page.locator("#preview")).to_contain_text("Source")
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible(timeout=30000)


def import_structure(page, pid, component_id, cif_path, chain):
    page.locator(f'#tree .part[data-key="{component_id}"]').click()
    expect(page.locator("#identity")).to_contain_text("Bevacizumab · WT")
    page.locator("#import").click()
    page.locator("#inputKind").select_option("Structure")
    page.locator("#chooseFile").click()
    choose_file(pid, cif_path)
    expect(page.locator("#assignChain")).to_be_visible(timeout=30000)
    options = page.locator("#assignChain option").all_text_contents()
    if not any(option == f"Confirm exact sequence · chain {chain}" for option in options):
        raise AssertionError(f"1BJ1 chain {chain} did not map exactly to the WT {chain} component: {options}")
    page.locator("#assignChain").select_option(chain)
    page.locator("#origin").select_option("Experimental")
    page.locator("#confirm").click()
    expect(page.locator("#importDialog")).not_to_be_visible(timeout=30000)
    expect(page.locator("#model option").filter(has_text=f"Chain {chain}")).to_have_count(1, timeout=30000)


def metric_option(page, selector, label):
    options = page.locator(selector).evaluate(
        "element => [...element.options].map(option => ({value:option.value,text:option.textContent.trim()}))")
    matches = [option for option in options if label in option["text"]]
    if len(matches) != 1:
        raise AssertionError(f"Expected one {label!r} option in {selector}; found {matches}")
    return matches[0]["value"]


def select_plot_candidate(page, candidate_id):
    custom = page.locator("#plot").evaluate("element => element.data[0].customdata")
    index = next(i for i, values in enumerate(custom) if values[0] == candidate_id)
    marker = page.locator("#plot .point").nth(index)
    box = marker.bounding_box()
    if not box:
        raise AssertionError("The candidate marker is not visible in the Plot pane.")
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    return marker


def verify_comparison_export(path, candidate_ids):
    book = load_workbook(path, read_only=True, data_only=True)
    try:
        pairs_sheet = book["Candidates"]
        pair_rows = pairs_sheet.values
        pair_header = next(pair_rows)
        pairs = [dict(zip(pair_header, row)) for row in pair_rows]
        by_name = {row["Candidate"]: row for row in pairs}
        if set(by_name) != {case["name"] for case in CASES} or len(pairs) != len(CASES):
            raise AssertionError("The exported candidate sheet did not contain exactly the five paired candidates.")
        for case in CASES:
            row = by_name[case["name"]]
            if (not row["Included"] or row["X"] != case["sap"] or row["Y"] != case["rate"]
                    or row["X basis"] != "Reported mean" or row["Y basis"] != "Reported mean"
                    or row["X error type"] != "SEM" or row["X error"] != case["sap_se"]
                    or row["X n"] is not None or row["Y error type"] != "SD"
                    or row["Y error"] != case["rate_sd"] or row["Y n"] != case["n"]):
                raise AssertionError(f"The exported pair changed for {case['name']}: {row}")

        source_sheet = book["Source records"]
        source_rows = source_sheet.values
        source_header = next(source_rows)
        sources = [dict(zip(source_header, row)) for row in source_rows]
        labels = {candidate_id: label for label, candidate_id in candidate_ids.items()}
        rate_records = [row for row in sources if row["Axis"] == "Y" and labels.get(row["Candidate ID"])]
        if len(rate_records) != len(CASES):
            raise AssertionError(f"Expected five Y-axis source records in the workbook, found {len(rate_records)}.")
        for row in rate_records:
            case = next(case for case in CASES if case["name"] == labels[row["Candidate ID"]])
            if (row["Value"] != case["rate"] or row["Error type"] != "SD"
                    or row["Error"] != case["rate_sd"] or row["n"] != case["n"]
                    or row["Conditions"] != RATE_CONDITIONS
                    or row["Source"] != ARTICLE + " · Table 3 · " + ARTICLE_URL):
                raise AssertionError(f"The exported source record lost its SD or n: {row}")
        sap_records = [row for row in sources if row["Axis"] == "X" and labels.get(row["Candidate ID"])]
        if len(sap_records) != len(CASES):
            raise AssertionError(f"Expected five X-axis source records in the workbook, found {len(sap_records)}.")
        for row in sap_records:
            case = next(case for case in CASES if case["name"] == labels[row["Candidate ID"]])
            if (row["Value"] != case["sap"] or row["Error type"] != "SEM"
                    or row["Error"] != case["sap_se"] or row["n"] is not None
                    or row["Conditions"] != SAP_CONDITIONS
                    or row["Source"] != ARTICLE + " · Table 3 · " + ARTICLE_URL):
                raise AssertionError(f"The exported source record changed reported SAP uncertainty or unknown n: {row}")
        return {"candidate_pairs": len(pairs), "measured_records_with_sd_n": len(rate_records),
                "computed_records_with_sem_and_unknown_n": len(sap_records),
                "all_values_uncertainties_and_full_provenance_match": True}
    finally:
        book.close()


def verify_results_export(path, candidate_ids):
    raw = path.read_bytes()
    if not raw.startswith(b"\xef\xbb\xbf"):
        raise AssertionError("The results CSV is missing its Excel-compatible UTF-8 signature.")
    with path.open("r", newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    expected = {}
    for case in CASES:
        for metric, value, error_type, error, n, kind, conditions in (
            (RATE_METRIC, case["rate"], "SD", case["rate_sd"], case["n"], "Reference measured", RATE_CONDITIONS),
            (SAP_METRIC, case["sap"], "SEM", case["sap_se"], None, "Reference computed", SAP_CONDITIONS),
        ):
            expected[(case["name"], metric)] = {
                "value": value, "error_type": error_type, "error": error, "n": n,
                "kind": kind, "conditions": conditions,
                "source": ARTICLE + " · Table 3 · " + ARTICLE_URL,
                "sd": error if error_type == "SD" else None,
                "sem": error if error_type == "SEM" else None,
                "candidate_id": candidate_ids[case["name"]],
            }
    selected = [row for row in rows if (row["Candidate"], row["Metric"]) in expected]
    if len(selected) != 20:
        raise AssertionError(f"Expected 20 observation/summary CSV rows for the paired records, found {len(selected)}.")
    seen = set()
    for row in selected:
        key = (row["Candidate"], row["Metric"])
        item = expected[key]
        if (row["Candidate ID"] != item["candidate_id"] or row["Value"] == ""
                or float(row["Value"]) != item["value"] or row["Unit"] != (RATE_UNIT if key[1] == RATE_METRIC else SAP_UNIT)
                or row["Data kind"] != item["kind"] or row["Conditions"] != item["conditions"]
                or row["Source"] != item["source"] or row["n"] != ("" if item["n"] is None else str(item["n"]))):
            raise AssertionError(f"The results CSV changed value, identity, units, or provenance: {row}")
        identity = (row["Record type"], *key)
        if identity in seen or row["Statistic"] != "Mean":
            raise AssertionError(f"The results CSV has a duplicate or unexpected record: {identity}")
        seen.add(identity)
        if row["Record type"] == "Observation":
            if (row["Summary origin"] or row["Error type"] != item["error_type"]
                    or float(row["Error"]) != item["error"] or row["SD"] or row["SEM"]):
                raise AssertionError(f"The observation lost its reported uncertainty details: {row}")
            if not row["Source file"] or len(row["Source file SHA-256"]) != 64:
                raise AssertionError(f"The observation lost its imported-file provenance: {row}")
        elif row["Record type"] == "Summary":
            if (row["Summary origin"] != "Reported" or row["Error type"] or row["Error"]
                    or (float(row["SD"]) if row["SD"] else None) != item["sd"]
                    or (float(row["SEM"]) if row["SEM"] else None) != item["sem"]):
                raise AssertionError(f"The reported summary lost its SD/SEM distinction: {row}")
            if not row["Reading IDs"]:
                raise AssertionError(f"The reported summary lost its links to source records: {row}")
        else:
            raise AssertionError(f"Unexpected results CSV record type: {row['Record type']}")
    if len([key for key in seen if key[0] == "Observation"]) != 10 or len(seen) != 20:
        raise AssertionError("The results CSV did not include one observation and reported summary for each record.")
    return {"rows": len(selected), "observations": 10, "reported_summaries": 10,
            "values_uncertainties_conditions_sources_and_unknown_n_match": True,
            "excel_utf8_bom": True}


def inspect_reference_site(page, candidate_name, component_id, wt_component_id, position, mutant, reference, chain,
                           return_to_candidate=True):
    page.locator(f'#tree .part[data-key="{component_id}"]').click()
    expect(page.locator("#identity")).to_contain_text(candidate_name)
    page.locator("#pos").fill(str(position))
    page.locator("#pos").press("Enter")
    page.locator("#reference").select_option(wt_component_id)
    page.get_by_role("button", name="Align sequences", exact=True).click()
    expect(page.locator("#sequenceBody")).to_contain_text(
        f"Query {position} {mutant} → reference {position} {reference}", timeout=30000)
    page.get_by_role("button", name="Inspect aligned reference", exact=True).click()
    expect(page.locator("#identity")).to_contain_text("Bevacizumab · WT", timeout=30000)
    expect(page.locator("#referenceScope")).to_contain_text(candidate_name)
    expect(page.locator("#coordinate")).to_have_text(f"Chain {chain} · {position} · sequence {position}")
    expect(page.locator("#molecule canvas")).to_have_count(1)
    if return_to_candidate:
        page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
        expect(page.locator("#identity")).to_contain_text(candidate_name)
        expect(page.locator("#pos")).to_have_value(str(position))
    expect(page.locator("#plot .point")).to_have_count(len(CASES))


def run_workflow(db_path, output_dir, executable, data, cif_path):
    output_dir = Path(output_dir).resolve()
    output_dir.mkdir(parents=True, exist_ok=True)
    state = {}
    plot_export = output_dir / "bevacizumab-rate-vs-md-sap.png"
    comparison_export = output_dir / "bevacizumab-rate-vs-md-sap.xlsx"
    results_csv = output_dir / "bevacizumab-results.csv"

    def exercise(page, pid):
        import_file(page, pid, "AA", data["sequence_path"], "sequence")
        expect(page.locator("#tree .candidate")).to_have_count(len(CASES), timeout=30000)
        expect(page.locator("#tree .part")).to_have_count(len(CASES) * 2)
        import_file(page, pid, "AA", data["rate_path"], "observation")
        import_file(page, pid, "AA", data["sap_path"], "observation")

        overview = project.summary(db_path)
        candidate_ids = {row["label"]: row["id"] for row in overview["candidates"]}
        component_ids = {(next(c["label"] for c in overview["candidates"] if c["id"] == row["candidate"]),
                          row["label"]): row["id"] for row in overview["components"]}
        if len(overview["observations"]) != 10 or len(overview["summaries"]) != 10:
            raise AssertionError("Expected ten imported records and ten reported summaries.")
        for case in CASES:
            match = [row for row in overview["summaries"]
                     if row["candidate"] == candidate_ids[case["name"]] and row["metric"] == RATE_METRIC]
            if len(match) != 1 or (match[0]["value"], match[0]["sd"], match[0]["n"]) != (
                    case["rate"], case["rate_sd"], case["n"]):
                raise AssertionError(f"Published aggregation summary did not round-trip for {case['name']}: {match}")
            sap = [row for row in overview["observations"]
                   if row["candidate"] == candidate_ids[case["name"]] and row["metric"] == SAP_METRIC]
            sap_summary = [row for row in overview["summaries"]
                           if row["candidate"] == candidate_ids[case["name"]] and row["metric"] == SAP_METRIC]
            if (len(sap) != 1 or sap[0]["value"] != case["sap"] or sap[0]["kind"] != "Reference computed"
                    or sap[0]["error_type"] != "SEM" or sap[0]["error"] != case["sap_se"] or sap[0]["n"] is not None
                    or len(sap_summary) != 1 or sap_summary[0]["statistic"] != "Mean"
                    or sap_summary[0]["sem"] != case["sap_se"]
                    or sap_summary[0]["sd"] is not None or sap_summary[0]["n"] is not None):
                raise AssertionError(f"Published MD-SAP record and source SE did not round-trip for {case['name']}: {sap}, {sap_summary}")

        import_structure(page, pid, component_ids[(CASES[0]["name"], "Heavy chain")], cif_path, "H")
        import_structure(page, pid, component_ids[(CASES[0]["name"], "Light chain")], cif_path, "L")
        for chain, component_name in (("H", "Heavy chain"), ("L", "Light chain")):
            component = component_ids[(CASES[0]["name"], component_name)]
            structures_on_component = project.component_detail(db_path, component)["structures"]
            if len(structures_on_component) != 1 or structures_on_component[0]["chain"] != chain:
                raise AssertionError(f"The WT 1BJ1 {chain} coordinate record was not saved on the exact chain.")

        page.locator("#note").click()
        page.locator("#noteText").fill(PROJECT_NOTE)
        page.locator("#saveNote").click()
        expect(page.locator("#status")).to_contain_text("Project note saved")

        rate_axis = metric_option(page, "#metric", RATE_METRIC)
        page.locator("#metric").select_option(rate_axis)
        sap_axis = metric_option(page, "#xMetric", SAP_METRIC)
        page.locator("#xMetric").select_option(sap_axis)
        page.wait_for_function("() => document.querySelector('#plot').data?.[0]?.customdata?.length === 5",
                               timeout=30000)
        expect(page.locator("#plot .point")).to_have_count(5)
        expect(page.locator("#axisContext")).to_contain_text(RATE_METRIC)
        expect(page.locator("#axisContext")).to_contain_text(SAP_METRIC)
        expect(page.locator("#axisContext")).to_contain_text(RATE_UNIT)
        expect(page.locator("#axisContext")).to_contain_text(SAP_UNIT)
        expect(page.locator("#plotInfo")).to_contain_text("Pearson r (descriptive)")
        expect(page.locator("#plotInfo")).to_contain_text("5 paired candidates · 0 excluded")
        expect(page.locator("#plotInfo")).to_contain_text("error bars X SEM (5), Y SD (5)")
        descriptive_r = page.locator("#plotInfo").inner_text()
        traces = page.locator("#plot").evaluate(
            "element => ({x:element.data[0].x,y:element.data[0].y,custom:element.data[0].customdata})")
        error_bars = page.locator("#plot").evaluate(
            "element => element.data.map(trace => ({x:trace.error_x,y:trace.error_y}))")
        x_errors = [trace["x"] for trace in error_bars if trace["x"] and trace["x"].get("visible")]
        y_errors = [trace["y"] for trace in error_bars if trace["y"] and trace["y"].get("visible")]
        if len(x_errors) != 1 or len(y_errors) != 1 or len(x_errors[0]["array"]) != 5 or len(y_errors[0]["array"]) != 5:
            raise AssertionError(f"Expected five source-reported X and Y error bars: {error_bars}")
        by_candidate = {point[0]: {"sap": float(traces["x"][index]), "rate": float(traces["y"][index])}
                        for index, point in enumerate(traces["custom"])}
        for case in CASES:
            actual = by_candidate[candidate_ids[case["name"]]]
            if not math.isclose(actual["sap"], case["sap"], rel_tol=0, abs_tol=1e-10):
                raise AssertionError((case["name"], "SAP", actual["sap"], case["sap"]))
            if not math.isclose(actual["rate"], case["rate"], rel_tol=0, abs_tol=1e-10):
                raise AssertionError((case["name"], "rate", actual["rate"], case["rate"]))

        mutation_evidence = []
        for case in CASES:
            select_plot_candidate(page, candidate_ids[case["name"]])
            expect(page.locator(f'#tree .candidate[data-key="{candidate_ids[case["name"]]}"]'))\
                .to_have_attribute("data-selected", "true")
            expect(page.locator("#plot .point")).to_have_count(5)
            page.locator("#measurementDetails").click()
            expect(page.locator("#recordsDialog")).to_contain_text(case["name"])
            expect(page.locator("#recordsDialog")).to_contain_text(str(case["rate"]))
            expect(page.locator("#recordsDialog")).to_contain_text(f"{case['sap']:g}")
            expect(page.locator("#recordsDialog")).to_contain_text(ARTICLE_URL)
            expect(page.locator("#recordsDialog")).to_contain_text(RATE_CONDITIONS)
            expect(page.locator("#recordsDialog")).to_contain_text(SAP_CONDITIONS)
            source_tables = page.locator("#recordsDialog table")
            x_record = source_tables.nth(1).locator("tr").nth(1)
            y_record = source_tables.nth(2).locator("tr").nth(1)
            expect(x_record.locator("td").nth(5)).to_have_text(
                f"SEM {case['sap_se']:g} · n not reported")
            expect(y_record.locator("td").nth(5)).to_have_text(
                f"SD {case['rate_sd']:g} · n={case['n']}")
            pair_record = source_tables.nth(0).locator("tr").filter(has_text=case["name"]).first
            expect(pair_record.locator("td").nth(3)).to_have_text(
                f"SEM {case['sap_se']:g} · n not reported")
            expect(pair_record.locator("td").nth(6)).to_have_text(
                f"SD {case['rate_sd']:g} · n={case['n']}")
            if case["name"] == "Bevacizumab · Q160N*":
                page.screenshot(path=str(output_dir / "bevacizumab-reported-error-and-n.png"))
            page.locator("#recordsDialog .close").click()

            mutation = case["mutation"]
            if mutation:
                chain, position, reference, mutant = mutation
                component_name = "Heavy chain" if chain == "H" else "Light chain"
                query_id = component_ids[(case["name"], component_name)]
                wt_id = component_ids[(CASES[0]["name"], component_name)]
                inspect_reference_site(page, case["name"], query_id, wt_id,
                                       position, mutant, reference, chain)
                mutation_evidence.append({
                    "candidate": case["name"], "component": component_name,
                    "variant_position": position, "substitution": reference + str(position) + mutant,
                    "reference_component": "Bevacizumab · WT / " + component_name,
                    "reference_author_chain": chain, "reference_author_residue": position,
                    "returned_to_plot": True,
                })
            else:
                for chain, component_name, position in (("H", "Heavy chain", 118), ("L", "Light chain", 160)):
                    component_id = component_ids[(case["name"], component_name)]
                    page.locator(f'#tree .part[data-key="{component_id}"]').click()
                    page.locator("#pos").fill(str(position))
                    page.locator("#pos").press("Enter")
                    expect(page.locator("#coordinate")).to_have_text(
                        f"Chain {chain} · {position} · sequence {position}")

        query_id = component_ids[("Bevacizumab · Q160N*", "Light chain")]
        wt_light_id = component_ids[(CASES[0]["name"], "Light chain")]
        inspect_reference_site(page, "Bevacizumab · Q160N*", query_id, wt_light_id,
                               160, "N", "Q", "L", return_to_candidate=False)
        page.screenshot(path=str(output_dir / "bevacizumab-five-paired-points.png"))
        page.evaluate("""() => {
          const original = Plotly.toImage.bind(Plotly);
          window.__plotExportAudit = null;
          Plotly.toImage = async (figure, options) => {
            const data = figure.data.find(trace => trace.mode === "markers+text");
            window.__plotExportAudit = {
              annotations: (figure.layout.annotations || []).map(item => item.text),
              marginTop: figure.layout.margin.t,
              xTitle: figure.layout.xaxis.title.text,
              yTitle: figure.layout.yaxis.title.text,
              candidateLabels: data?.text || [],
              width: options.width, height: options.height, scale: options.scale
            };
            return original(figure, options);
          };
          return true;
        }""")
        page.locator("#exportPlot").click()
        choose_file(pid, plot_export)
        expect(page.locator("#status")).to_contain_text("Plot image saved", timeout=30000)
        plot_audit = page.evaluate("() => window.__plotExportAudit")
        if not plot_audit:
            raise AssertionError("Plot export did not expose its rendered labels for verification.")
        annotation_text = " ".join(plot_audit["annotations"])
        expected_labels = ["WT", "L118N", "Q160N*", "Q160S*", "E195N"]
        if (plot_audit["width"] != 960 or plot_audit["height"] != 600 or plot_audit["scale"] != 2
                or plot_audit["marginTop"] > 120 or len(plot_audit["annotations"]) > 5
                or plot_audit["candidateLabels"] != expected_labels
                or RATE_UNIT not in plot_audit["yTitle"] or SAP_UNIT not in plot_audit["xTitle"]
                or "Full source records and conditions" not in annotation_text
                or ARTICLE_URL in annotation_text or RATE_CONDITIONS in annotation_text
                or SAP_CONDITIONS in annotation_text):
            raise AssertionError(f"The exported plot is crowded, ambiguous, or missing context: {plot_audit}")
        state["plot_export_audit"] = plot_audit
        page.locator("#exportComparison").click()
        choose_file(pid, comparison_export)
        expect(page.locator("#status")).to_contain_text("Comparison workbook exported", timeout=30000)
        comparison_validation = verify_comparison_export(comparison_export, candidate_ids)
        expect(page.locator("#exportDataCsv")).to_be_enabled()
        page.locator("#exportDataCsv").click()
        choose_file(pid, results_csv)
        expect(page.locator("#status")).to_contain_text("Project results saved as CSV", timeout=30000)
        results_validation = verify_results_export(results_csv, candidate_ids)
        results_sha256 = hashlib.sha256(results_csv.read_bytes()).hexdigest()
        page.evaluate("async () => { await save(); return true; }")

        state.update({
            "candidate_ids": candidate_ids, "component_ids": component_ids,
            "rate_axis": rate_axis, "sap_axis": sap_axis, "mutations": mutation_evidence,
            "descriptive_r": descriptive_r, "comparison_validation": comparison_validation,
            "results_validation": results_validation, "results_sha256": results_sha256,
            "selected_resume_candidate": "Bevacizumab · Q160N*",
            "selected_resume_component": "Light chain", "selected_resume_position": 160,
        })

    source_run = run(db_path, output_dir, False, executable, exercise, window_size=(1440, 930))

    def resume(page, _pid):
        expect(page.locator("#identity")).to_contain_text("Bevacizumab · WT", timeout=30000)
        expect(page.locator("#referenceScope")).to_contain_text(state["selected_resume_candidate"])
        expect(page.locator("#coordinate")).to_have_text("Chain L · 160 · sequence 160")
        expect(page.locator("#metric")).to_have_value(state["rate_axis"])
        expect(page.locator("#xMetric")).to_have_value(state["sap_axis"])
        expect(page.locator("#plot .point")).to_have_count(5)
        expect(page.locator("#plotInfo")).to_contain_text("Pearson r (descriptive)")
        page.screenshot(path=str(output_dir / "bevacizumab-after-restart-reference.png"))
        page.get_by_role("button", name="Return to aligned candidate", exact=True).click()
        expect(page.locator("#identity")).to_contain_text(state["selected_resume_candidate"])
        expect(page.locator("#pos")).to_have_value("160")
        expect(page.locator("#plot .point")).to_have_count(5)
        page.screenshot(path=str(output_dir / "bevacizumab-after-restart-return.png"))
        page.locator("#measurementDetails").click()
        expect(page.locator("#recordsDialog")).to_contain_text("14.8")
        expect(page.locator("#recordsDialog")).to_contain_text("156")
        page.locator("#recordsDialog .close").click()
        csv_after_restart = output_dir / "bevacizumab-results-after-restart.csv"
        page.locator("#exportDataCsv").click()
        choose_file(_pid, csv_after_restart)
        expect(page.locator("#status")).to_contain_text("Project results saved as CSV", timeout=30000)
        csv_validation = verify_results_export(csv_after_restart, state["candidate_ids"])
        if hashlib.sha256(csv_after_restart.read_bytes()).hexdigest() != state["results_sha256"]:
            raise AssertionError("The re-exported results CSV changed after fresh-process project reopen.")
        state["results_after_restart_validation"] = csv_validation
        page.evaluate("async () => { await save(); return true; }")

    restart_run = run(db_path, output_dir, True, executable, resume, window_size=(1440, 930))
    current = project.summary(db_path)
    if current["state"].get("note") != PROJECT_NOTE:
        raise AssertionError("The provenance/interpretation project note did not survive process restart.")
    return {
        "source_gui": source_run, "restart_gui": restart_run,
        "candidate_count": len(current["candidates"]), "component_count": len(current["components"]),
        "observation_count": len(current["observations"]),
        "rate_summaries": [
            {"candidate": case["name"], "mean": case["rate"], "sd": case["rate_sd"], "n": case["n"]}
            for case in CASES
        ],
        "external_sap_records": [
            {"candidate": case["name"], "reported_value": case["sap"], "reported_se": case["sap_se"]}
            for case in CASES
        ],
        "mutation_reference_checks": state["mutations"],
        "axes_restored": {"y": RATE_METRIC, "x": SAP_METRIC},
        "descriptive_r": state["descriptive_r"],
        "error_bars": {"x_type": "SEM", "x_points": 5, "y_type": "SD", "y_points": 5,
                       "unknown_x_n_preserved": True},
        "comparison_export_validation": state["comparison_validation"],
        "results_csv_validation": state["results_validation"],
        "results_csv_after_restart_matches": state["results_after_restart_validation"],
        "selected_target_restored": True,
        "plot_export": {"bytes": plot_export.stat().st_size,
                        "sha256": hashlib.sha256(plot_export.read_bytes()).hexdigest()},
        "comparison_export": {"bytes": comparison_export.stat().st_size,
                              "sha256": hashlib.sha256(comparison_export.read_bytes()).hexdigest()},
        "plot_export_audit": state["plot_export_audit"],
        "executable_sha256": hashlib.sha256(Path(executable).read_bytes()).hexdigest() if executable else None,
    }


def verify(output, cif_path, executable=None):
    output = Path(output).resolve()
    cif_path = Path(cif_path).resolve()
    output.mkdir(parents=True, exist_ok=True)
    if cif_path.name.lower() != "1bj1.cif":
        raise ValueError("Supply the RCSB 1BJ1.cif coordinate file.")
    prepared = prepare_workbooks(output, cif_path)
    runs = {}
    with tempfile.TemporaryDirectory(prefix="antibody-insight-bevacizumab-sap-") as temporary:
        root = Path(temporary)
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            db = root / f"{name}.ais"
            project.create_project(db)
            runs[name] = run_workflow(db, output / name, binary, prepared, cif_path)
    record = {
        "study": ARTICLE, "study_url": ARTICLE_URL, "table": "Table 3",
        "pdb": {"id": PDB_ID, "url": PDB_URL, "bytes": prepared["pdb_bytes"],
                "sha256": prepared["pdb_sha256"], "use": "WT Fab reference coordinates only"},
        "sequence_source": "1BJ1 deposited WT Fab H/L polymer sequences plus only the four substitutions listed in Table 3.",
        "assay": {"scope": "Full-length bevacizumab variant measurements", "conditions": RATE_CONDITIONS,
                  "errors": "Aggregation-rate ± values entered as reported SD; n=3, starred Q160 variants n=2."},
        "sap": {"scope": "Externally reported MD calculation, not the application's static SAP",
                "conditions": SAP_CONDITIONS,
                "reported_uncertainty": "Source-reported SE is stored as SEM on each reference-computed observation; SAP n remains unknown and no assay SD is inferred."},
        "runs": runs,
        "verified": [
            "five-point rate × external MD-SAP chart via GUI",
            "all four mutation-to-WT-chain alignment paths",
            "WT author chain/residue correspondence",
            "source records and SD/n values",
            "project note, axes, selected target and aligned reference restored after restart",
            "plot, comparison workbook and Results CSV export",
            "source and packaged Windows GUI",
        ],
        "not_claimed": [
            "variant experimental structures", "variant glycan occupancy or conformations",
            "causal or predictive validity", "statistical significance or SAP validation", "AC-08 full acceptance",
        ],
        "runs_local_only": True,
    }
    summary = output / "summary.json"
    summary.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"summary": str(summary), "runs": list(runs), "pdb_sha256": prepared["pdb_sha256"]},
                     ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Local-only output directory; screenshots are written here.")
    parser.add_argument("--structure", type=Path, required=True, help="RCSB 1BJ1.cif kept on this computer.")
    parser.add_argument("--executable", type=Path, help="Also replay the current Windows distribution.")
    args = parser.parse_args()
    verify(args.output, args.structure, args.executable)
