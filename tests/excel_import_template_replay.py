"""Verify the blank Excel templates and the five-candidate intake in Windows GUI."""
import argparse
import csv
import hashlib
import io
import json
import tempfile
from pathlib import Path

from openpyxl import load_workbook
from playwright.sync_api import expect

from desktop_replay import run
from file_replay import choose_file
from gdpa1_real_data_replay import CASES, DATASET, DATA_URL, METHOD_URL
from antibody_insight import imports, project


def load_candidates(data_dir):
    with (data_dir / DATASET).open(encoding="utf-8-sig", newline="") as handle:
        rows = {row["antibody_name"].casefold(): row for row in csv.DictReader(handle)}
    candidates = {}
    for name, (row_id, _pdb) in list(CASES.items())[:5]:
        row = rows.get(name)
        if row is None or row["antibody_id"] != row_id:
            raise AssertionError(f"The public GDPa1 source is missing {name} / {row_id}.")
        candidates[name] = row
    return candidates


def write_template(path, kind, rows):
    workbook = load_workbook(io.BytesIO(imports.template_workbook(kind)))
    try:
        sheet = workbook.active
        for row in rows:
            sheet.append(row)
        workbook.save(path)
    finally:
        workbook.close()


def sequence_records(candidates):
    records = []
    expected = {}
    for name, row in candidates.items():
        for label, protein_field, dna_field in (
            ("Heavy chain", "hc_protein_sequence", "hc_dna_sequence"),
            ("Light chain", "lc_protein_sequence", "lc_dna_sequence"),
        ):
            protein = row[protein_field].rstrip("*")
            dna = row[dna_field].upper()
            records.extend(((name, label, "AA", protein),
                            (name, label + " DNA", "DNA", dna)))
            expected[(name, label)] = ("AA", protein)
            expected[(name, label + " DNA")] = ("DNA", dna)
    return records, expected


def measurement_records(candidates):
    records = []
    expected = {}
    for name, row in candidates.items():
        value = float(row["Titer"])
        records.append((name, "Titer", value, "mg/L", "Reference measured", row["antibody_id"],
                        "", f"{DATA_URL}; methods: {METHOD_URL}", "", "", "Reported", "", "", ""))
        expected[name] = value
    return records, expected


def verify_project(path, candidates, expected_sequences, expected_titer, sequence_file, measurement_file):
    overview = project.summary(path)
    candidate_ids = {item["label"]: item["id"] for item in overview["candidates"]}
    if set(candidate_ids) != set(candidates):
        raise AssertionError("The imported candidate names do not match the public source rows.")
    if len(overview["components"]) != len(expected_sequences):
        raise AssertionError("The imported component count changed.")
    sequence_hash = hashlib.sha256(sequence_file.read_bytes()).hexdigest()
    measurement_hash = hashlib.sha256(measurement_file.read_bytes()).hexdigest()
    for item in overview["components"]:
        name = next(label for label, identifier in candidate_ids.items() if identifier == item["candidate"])
        detail = project.component_detail(path, item["id"])
        expected_kind, expected_sequence = expected_sequences[(name, item["label"])]
        if detail["kind"] != expected_kind or detail["seq"] != expected_sequence:
            raise AssertionError(f"Excel sequence mismatch for {name} / {item['label']}.")
        if detail["features"] or detail["filename"] != sequence_file.name or detail["hash"] != sequence_hash:
            raise AssertionError("The template's unannotated sequence identity or source provenance changed.")

    observations = overview["observations"]
    if len(observations) != len(candidates):
        raise AssertionError("The imported Titer row count changed.")
    for item in observations:
        name = next(label for label, identifier in candidate_ids.items() if identifier == item["candidate"])
        if (item["metric"] != "Titer" or item["value"] != expected_titer[name]
                or item["conditions"] != "" or item["statistic"] != "Reported"
                or item["error"] is not None or item["n"] is not None
                or item["filename"] != measurement_file.name or item["hash"] != measurement_hash):
            raise AssertionError(f"The measurement or unreported fields changed for {name}.")
    return dict(candidate_count=len(candidate_ids), component_count=len(overview["components"]),
                measurement_count=len(observations), exact_source_sequence_match=True,
                source_hashes_retained=True, unknown_conditions_error_and_n_left_unreported=True)


def replay(data_dir, output, executable=None):
    candidates = load_candidates(data_dir)
    seq_rows, expected_sequences = sequence_records(candidates)
    obs_rows, expected_titer = measurement_records(candidates)
    sequence_file = output / "sequence-template-filled.xlsx"
    measurement_file = output / "measurement-template-filled.xlsx"
    database = output / "Excel import.ais"
    project.create_project(database)
    results = {}

    def import_workbooks(page, pid):
        expect(page.locator("#import")).to_be_enabled(timeout=20000)
        page.locator("#import").click()
        sequence_template = output / "sequence-template-blank.xlsx"
        page.locator("#saveSequenceTemplate").click()
        choose_file(pid, sequence_template)
        expect(page.locator("#status")).to_contain_text("Sequence import template saved")
        workbook = load_workbook(sequence_template, read_only=True, data_only=False)
        try:
            if len(workbook.worksheets) != 1 or tuple(next(workbook.active.values)) != imports.SEQ_COLUMNS:
                raise AssertionError("The GUI sequence template does not match the importer headings.")
        finally:
            workbook.close()
        write_template(sequence_file, "sequence", seq_rows)

        page.locator("#chooseFile").click()
        choose_file(pid, sequence_file)
        expect(page.locator("#preview tr")).to_have_count(len(seq_rows) + 1)
        expect(page.locator("#preview")).to_contain_text("Sequence · 0 features")
        candidate_inputs = page.locator('#preview input[data-field="candidate"]').evaluate_all(
            "elements => elements.map(element => element.value)"
        )
        component_inputs = page.locator('#preview input[data-field="component"]').evaluate_all(
            "elements => elements.map(element => element.value)"
        )
        if candidate_inputs != [row[0] for row in seq_rows] or component_inputs != [row[1] for row in seq_rows]:
            raise AssertionError("The reviewed sequence candidate or component names changed.")
        page.screenshot(path=str(output / "sequence-import-preview.png"))
        page.locator("#confirm").click()
        expect(page.locator("#importDialog")).not_to_be_visible()

        measurement_template = output / "measurement-template-blank.xlsx"
        page.locator("#import").click()
        page.locator("#saveMeasurementTemplate").click()
        choose_file(pid, measurement_template)
        expect(page.locator("#status")).to_contain_text("Measurement import template saved")
        workbook = load_workbook(measurement_template, read_only=True, data_only=False)
        try:
            if len(workbook.worksheets) != 1 or tuple(next(workbook.active.values)) != imports.MEASUREMENT_COLUMNS:
                raise AssertionError("The GUI measurement template does not match the importer headings.")
        finally:
            workbook.close()
        write_template(measurement_file, "measurement", obs_rows)

        page.locator("#chooseFile").click()
        choose_file(pid, measurement_file)
        expect(page.locator("#preview tr")).to_have_count(len(obs_rows) + 1)
        for name in candidates:
            expect(page.locator("#preview")).to_contain_text(name)
        page.screenshot(path=str(output / "measurement-import-preview.png"))
        page.locator("#confirm").click()
        expect(page.locator("#importDialog")).not_to_be_visible()

        results["project"] = verify_project(database, candidates, expected_sequences, expected_titer,
                                            sequence_file, measurement_file)
        expect(page.locator("#count")).to_have_text(str(len(candidates)))
        for name in candidates:
            expect(page.locator("#tree")).to_contain_text(name)
        page.screenshot(path=str(output / "five-candidates-after-import.png"))

    def verify_reopened(page, _pid):
        expect(page.locator("#count")).to_have_text(str(len(candidates)), timeout=20000)
        for name in candidates:
            expect(page.locator("#tree")).to_contain_text(name)
        result = verify_project(database, candidates, expected_sequences, expected_titer,
                                sequence_file, measurement_file)
        result["new_process_reopened"] = True
        results["reopened"] = result
        page.screenshot(path=str(output / "five-candidates-after-reopen.png"))

    results["source_gui"] = run(database, output, False, executable, import_workbooks)
    results["restart_gui"] = run(database, output, True, executable, verify_reopened)
    results["evidence_policy"] = {
        "dataset": "Public GDPa1 v1.2 read from the supplied local file",
        "sequence_and_measurement_workbooks": "local output directory only",
        "exact_values_sequences_screenshots_and_project_in_repository": False,
        "conditions_errors_and_sample_counts": "blank when not reported by the selected source",
    }
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("data_dir", type=Path, help="Directory containing the locally saved GDPa1 CSV")
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    summary = replay(args.data_dir, args.output, args.executable)
    (args.output / "excel-import-template-summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=True))
