import hashlib
import io

import pytest
from Bio import SeqIO
from Bio.Seq import Seq
from Bio.SeqFeature import CompoundLocation, FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from openpyxl import load_workbook

from antibody_insight import imports, project
from antibody_insight.desktop import Desktop


def read_template(data):
    workbook = load_workbook(io.BytesIO(data), read_only=False, data_only=False)
    try:
        assert len(workbook.worksheets) == 1
        sheet = workbook.active
        headings = tuple(cell.value for cell in sheet[1])
        return workbook, sheet, headings
    except BaseException:
        workbook.close()
        raise


def test_sequence_template_matches_supported_columns_and_parses_rows(tmp_path):
    path = tmp_path / "Sequences.xlsx"
    path.write_bytes(imports.template_workbook("sequence"))
    workbook, sheet, headings = read_template(path.read_bytes())
    assert headings == imports.SEQ_COLUMNS
    assert sheet.freeze_panes == "A2"
    assert sheet[1][0].comment.text.startswith("Candidate name")
    sequences = [
        [f"Candidate {index}", "Heavy chain", "AA", "ACDEFGHIKLMNPQRSTVWY"]
        for index in range(1, 6)
    ]
    for row in sequences:
        sheet.append(row)
    workbook.save(path)
    workbook.close()

    packet = imports.parse_file(path)
    assert packet["mode"] == "sequence"
    assert len(packet["records"]) == 5
    assert [(item["candidate"], item["kind"]) for item in packet["records"]] == [
        (f"Candidate {index}", "AA") for index in range(1, 6)
    ]
    assert all(item["sequence"] == sequences[0][3] for item in packet["records"])
    assert packet["raw"] == path.read_bytes()
    assert packet["sha"] == hashlib.sha256(packet["raw"]).hexdigest()


def test_protein_genbank_retains_feature_coordinates_and_qualifiers(tmp_path):
    path=tmp_path/"annotated-protein.gb"
    record=SeqRecord(Seq("MA"),id="SYNTHETIC.1",name="SYNTHETIC",description="Synthetic protein fixture")
    record.annotations.update({"molecule_type":"protein","data_file_division":"SYN",
                               "date":"01-JAN-2020","organism":"Synthetic fixture"})
    record.features=[
        SeqFeature(FeatureLocation(1,2),type="Site",qualifiers={
            "label":["Synthetic site"],"note":["Fixture only; not a scientific annotation"]}),
        SeqFeature(CompoundLocation([FeatureLocation(0,1),FeatureLocation(1,2)],operator="join"),
                   type="Region",qualifiers={"label":["Synthetic joined region"]}),
        SeqFeature(FeatureLocation(0,2),type="CDS",qualifiers={"label":["Source protein feature"],
                   "translation":["MA"]}),
    ]
    SeqIO.write(record,path,"genbank")

    packet=imports.parse_file(path)
    imported,=packet["records"]
    assert imported["kind"]=="AA" and imported["sequence"]=="MA"
    assert imported["features"][0]["parts"]==[[2,2,None]]
    assert imported["features"][0]["qualifiers"]["note"]==[
        "Fixture only; not a scientific annotation"]
    assert imported["features"][1]["parts"]==[[1,1,None],[2,2,None]]
    assert imported["features"][2]["translation"] is None
    assert imported["features"][2]["qualifiers"]["translation"]==["MA"]
    assert packet["raw"]==path.read_bytes()
    assert packet["filename"]==path.name


def test_measurement_template_matches_columns_and_keeps_unknowns_unknown(tmp_path):
    path = tmp_path / "Measurements.xlsx"
    path.write_bytes(imports.template_workbook("measurement"))
    workbook, sheet, headings = read_template(path.read_bytes())
    assert headings == imports.MEASUREMENT_COLUMNS
    sheet.append([
        "Candidate A", "Titer", "0", "mg/L", "Reference measured", "Sample A",
        "", "Public source", "", "", "Reported", "", "", "",
    ])
    workbook.save(path)
    workbook.close()

    packet = imports.parse_file(path)
    record, = packet["records"]
    assert packet["mode"] == "observation"
    assert record["value"] == 0
    assert record["conditions"] == ""
    assert record["error"] is None and record["n"] is None
    assert record["statistic"] == "Reported"


def test_template_rejects_unknown_kind_and_save_cancel(tmp_path, monkeypatch):
    with pytest.raises(ValueError, match="sequence or measurement"):
        imports.template_workbook("structure")

    database = tmp_path / "Template test.ais"
    project.create_project(database)
    desktop = Desktop(str(database))
    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: None)
    assert desktop.save_import_template(desktop._session, "sequence") is False
    with pytest.raises(ValueError, match="sequence or measurement"):
        desktop.save_import_template(desktop._session, "structure")


def test_save_import_template_uses_atomic_export_and_exact_extension(tmp_path, monkeypatch):
    database = tmp_path / "Template test.ais"
    project.create_project(database)
    desktop = Desktop(str(database))
    destination = tmp_path / "Sequence import template.xlsx"
    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: destination)

    assert desktop.save_import_template(desktop._session, "sequence") is True
    with pytest.raises(ValueError, match="No records found"):
        imports.parse_file(destination)
    workbook, sheet, headings = read_template(destination.read_bytes())
    assert headings == imports.SEQ_COLUMNS
    assert sheet.freeze_panes == "A2"
    workbook.close()

    monkeypatch.setattr(desktop, "_choose", lambda *_args, **_kwargs: tmp_path / "wrong.csv")
    with pytest.raises(ValueError, match="supported export extension"):
        desktop.save_import_template(desktop._session, "measurement")
