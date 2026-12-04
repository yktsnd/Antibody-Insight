import hashlib
import io
import json

import pytest
from openpyxl import Workbook

from antibody_insight import example, imports, project
from antibody_insight.desktop import Desktop


def workbook_bytes(sheets):
    workbook = Workbook()
    first = workbook.active
    first.title, rows = sheets[0]
    for row in rows:
        first.append(row)
    for title, rows in sheets[1:]:
        sheet = workbook.create_sheet(title)
        for row in rows:
            sheet.append(row)
    output = io.BytesIO()
    workbook.save(output)
    workbook.close()
    return output.getvalue()


def test_ai_mapping_reads_a_selected_sheet_and_keeps_exact_source_rows():
    raw = workbook_bytes([
        ("Sequences", [["Study notes"], [], ["Clone", "Chain", "Molecule", "Residues", "Unused"],
                        ["Variant 1", "VHH", "AA", "ACDEFG", "review"],
                        ["Variant 2", "VHH", "AA", "ACDEFA", ""]]),
        ("Other", [["not imported"]]),
    ])
    assert imports.workbook_sheet_names(raw) == ["Sequences", "Other"]
    sample = imports.workbook_sample(raw, "Sequences", limit=12)
    assert [row["row"] for row in sample] == [1, 3, 4, 5]
    assert len(sample[1]["cells"]) == 5
    sha = hashlib.sha256(raw).hexdigest()
    packet = imports.mapped_workbook(raw, "source.xlsx", sha, "Sequences", 3, "sequence", {
        "candidate": "Clone", "component": "Chain", "kind": "Molecule", "sequence": "Residues",
    })
    assert packet["sha"] == sha and packet["raw"] == raw
    assert [(row["candidate"], row["component"], row["sequence"], row["row_no"])
            for row in packet["records"]] == [
        ("Variant 1", "VHH", "ACDEFG", 4), ("Variant 2", "VHH", "ACDEFA", 5),
    ]


def test_ai_mapping_measurements_preserves_units_source_and_row_numbers():
    raw = workbook_bytes([("Results", [
        ["Antibody", "Assay", "Signal", "Units", "Data type", "Sample ID", "Protocol", "Publication"],
        ["Example B", "Binding", "12.5", "nM", "Measured", "sample-7", "25 C", "Fixture source"],
        ["Example B", "Binding", "", "nM", "Measured", "sample-8", "25 C", "Fixture source"],
    ])])
    packet = imports.mapped_workbook(raw, "measurements.xlsx", hashlib.sha256(raw).hexdigest(), "Results", 1,
        "observation", {"candidate": "Antibody", "metric": "Assay", "value": "Signal", "unit": "Units",
                        "kind": "Data type", "sample": "Sample ID", "conditions": "Protocol",
                        "source": "Publication"})
    assert packet["records"][0]["value"] == 12.5
    assert packet["records"][0]["sample"] == "sample-7"
    assert packet["records"][0]["source"] == "Fixture source"
    assert packet["records"][1]["value"] is None
    assert packet["records"][1]["row_no"] == 3


def test_ai_mapping_preserves_reported_measurement_details_and_unknowns():
    raw = workbook_bytes([("Results", [
        ["Candidate", "Metric", "Mean", "Unit", "Class", "Paper", "Statistic", "Error", "Error basis", "Replicates"],
        ["Example B", "Yield", "8.2", "mg/L", "Measured", "Fixture source", "Mean", "0.7", "SEM", "5"],
    ])])
    packet = imports.mapped_workbook(raw, "reported.xlsx", hashlib.sha256(raw).hexdigest(), "Results", 1,
        "observation", {"candidate": "Candidate", "metric": "Metric", "value": "Mean", "unit": "Unit",
                        "kind": "Class", "source": "Paper", "statistic": "Statistic", "error": "Error",
                        "error_type": "Error basis", "n": "Replicates"})
    row = packet["records"][0]
    assert (row["value"], row["unit"], row["source"], row["statistic"], row["error_type"],
            row["error"], row["n"]) == (8.2, "mg/L", "Fixture source", "Mean", "SEM", 0.7, 5)
    assert row["sample"] == "" and row["conditions"] == ""


def test_ai_mapping_requires_explicit_types_and_never_guesses_them():
    raw = workbook_bytes([("Sequence", [["Candidate", "Component", "Sequence"], ["X", "Heavy", "ACDE"]])])
    with pytest.raises(ValueError, match="molecule type or measurement kind explicitly"):
        imports.mapped_workbook(raw, "x.xlsx", "0" * 64, "Sequence", 1, "sequence",
                                {"candidate": "Candidate", "component": "Component", "sequence": "Sequence"})
    packet = imports.mapped_workbook(raw, "x.xlsx", "0" * 64, "Sequence", 1, "sequence",
        {"candidate": "Candidate", "component": "Component", "sequence": "Sequence"}, kind_default="AA")
    assert packet["records"][0]["kind"] == "AA"


def test_ai_mapping_rejects_bad_headers_values_and_formula_cells():
    duplicate = workbook_bytes([("Data", [["Candidate", "Candidate", "Sequence"], ["X", "Y", "ACDE"]])])
    with pytest.raises(ValueError, match="duplicate headings"):
        imports.mapped_workbook(duplicate, "duplicate.xlsx", "0" * 64, "Data", 1, "sequence",
            {"candidate": "Candidate", "component": "Candidate", "sequence": "Sequence"}, kind_default="AA")

    formula = workbook_bytes([("Data", [["Candidate", "Component", "Sequence"], ["X", "H", "=A1"]])])
    with pytest.raises(ValueError, match="formulas and spreadsheet errors"):
        imports.mapped_workbook(formula, "formula.xlsx", "0" * 64, "Data", 1, "sequence",
            {"candidate": "Candidate", "component": "Component", "sequence": "Sequence"}, kind_default="AA")

    bad_kind = workbook_bytes([("Data", [["Candidate", "Component", "Type", "Sequence"],
                                         ["X", "H", "Protein", "ACDE"]])])
    with pytest.raises(ValueError, match="Invalid PROTEIN sequence"):
        imports.mapped_workbook(bad_kind, "type.xlsx", "0" * 64, "Data", 1, "sequence",
            {"candidate": "Candidate", "component": "Component", "kind": "Type", "sequence": "Sequence"})


def test_ai_preview_does_not_write_until_existing_import_confirmation(tmp_path, monkeypatch):
    raw = workbook_bytes([("Results", [
        ["Antibody", "Metric", "Value", "Unit", "Kind", "Sample", "Conditions", "Source"],
        ["Example B", "AI mapping fixture", "5.2", "mg/L", "Measured", "sample-ai-1", "Unknown", "Local fixture"],
    ])])
    path = tmp_path / "local-source.xlsx"
    path.write_bytes(raw)
    project_path = tmp_path / "project.ais"
    project.create_project(project_path)
    example.populate(project_path)
    desktop = Desktop(project_path)
    desktop._ai_mcp_bridge = object()
    session = desktop.current()["session"]
    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: path)

    selected = desktop.ai_open_workbook(session)
    before = project.summary(project_path)
    preview = desktop.ai_preview_workbook(session, selected["token"], "Results", 1, "observation", {
        "candidate": "Antibody", "metric": "Metric", "value": "Value", "unit": "Unit", "kind": "Kind",
        "sample": "Sample", "conditions": "Conditions", "source": "Source",
    })
    after_preview = project.summary(project_path)
    assert after_preview["observations"] == before["observations"]
    assert preview["ai_mapping"]["source_sha256"] == hashlib.sha256(raw).hexdigest()
    assert preview["records"][0]["value"] == 5.2

    desktop.accept(session, preview["token"], {})
    after_save = project.summary(project_path)
    assert len(after_save["observations"]) == len(before["observations"]) + 1
    with project.connection(project_path) as db:
        saved = db.execute("SELECT filename,row_no,hash FROM observation WHERE metric='AI mapping fixture'").fetchone()
        source = db.execute("SELECT bytes FROM source WHERE hash=?", (saved["hash"],)).fetchone()
    assert tuple(saved) == ("local-source.xlsx", 2, hashlib.sha256(raw).hexdigest())
    assert source["bytes"] == raw
