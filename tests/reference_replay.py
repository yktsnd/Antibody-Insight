"""Replay TAP2 reference registration, plotting, details, exports and selection in Windows WebView2."""
import argparse
import csv
import json
import os
import struct
import tempfile
import time
from pathlib import Path

from openpyxl import load_workbook
from playwright.sync_api import expect

from desktop_replay import ROOT, run
from file_replay import choose_file
from antibody_insight import example, imports, project, references


def verify(output, executable=None):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        output.mkdir(parents=True, exist_ok=True)
        library = root / "reference-library"
        previous = os.environ.get("ANTIBODY_INSIGHT_REFERENCE_HOME")
        os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = str(library)
        library.mkdir(parents=True)
        (library / "broken.aipref.json").write_text("{not valid JSON", encoding="utf-8")
        path = root / "Reference comparison.ais"
        project.create_project(path)
        example.populate(path)
        packet = references.parse_file(ROOT / "examples" / "references" / "tap2-clinical-stage.aipref.json")
        length = next(dist for dist in packet["distributions"] if dist["id"] == "total-cdr-length")
        alternate_conditions = "TAP 2; alternate CDR definition"
        sequences = root / "Synthetic candidates.csv"
        with sequences.open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(imports.SEQ_COLUMNS)
            writer.writerow(["Example C", "Reporter", "DNA", "ATGGTTTAA"])
        project.commit(path, imports.parse_file(sequences))
        source = root / "Synthetic candidate metrics.csv"
        with source.open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(imports.OBS_COLUMNS)
            writer.writerow(["Example A", "Total CDR Length", "70", "aa", "Computed", "Replay candidate A",
                             length["conditions"], "Synthetic TAP2 replay fixture", ""])
            writer.writerow(["Example B", "Total CDR Length", "80", "aa", "Computed", "Replay candidate B",
                             alternate_conditions, "Synthetic TAP2 replay fixture", ""])
            writer.writerow(["Example C", "Total CDR Length", "90", "aa", "Computed", "Replay candidate C",
                             alternate_conditions, "Synthetic TAP2 replay fixture", ""])
        project.commit(path, imports.parse_file(source))
        data = project.summary(path)
        component = next(row for row in data["components"] if data["candidates"][0]["id"] == row["candidate"])
        metric = next(row for row in data["observations"] if row["metric"] == length["metric"])
        axis_key = json.dumps([metric[k] for k in ("metric", "unit", "kind", "conditions", "source")],
                              ensure_ascii=False, separators=(",", ":"))
        alternate = next(row for row in data["observations"] if row["conditions"] == alternate_conditions)
        alternate_axis_key = json.dumps([alternate[k] for k in ("metric", "unit", "kind", "conditions", "source")],
                                        ensure_ascii=False, separators=(",", ":"))
        reference_key = packet["sha"] + ":" + length["id"]
        with project.connection(path) as db:
            view = project.saved_view(db)
            view.update(component=component["id"], position=2, metric=axis_key, xMetric="",
                        referenceDistribution=reference_key, includeConditionMismatch=False)
            db.execute("INSERT OR REPLACE INTO meta VALUES('view',?)", (json.dumps(view, allow_nan=False),))
        workbook_path = output / "TAP2 reference comparison.xlsx"
        plot_path = output / "TAP2 reference comparison.png"
        receipts = {}

        def exercise(page, pid):
            started = time.perf_counter()
            expect(page.locator("#referenceStatus")).to_contain_text("broken.aipref.json")
            receipts["damaged_reference_reported_without_blocking_project"] = True
            page.wait_for_function("()=>{const d=document.getElementById('plot').data;return d?.[0]?.type==='bar' && d[0].y.reduce((a,b)=>a+b,0)===664}", timeout=30000)
            receipts["initial_plot_ready_ms"] = round((time.perf_counter() - started) * 1000, 1)
            expect(page.locator("#plotInfo")).to_contain_text("664 numeric / 664 reference members · 0 missing")
            expect(page.locator("#axisContext")).to_contain_text("X Total CDR Length (aa)")
            expect(page.locator("#axisContext")).to_contain_text("Y Reference members per bin")
            assert page.evaluate("()=>document.getElementById('plot').data[1].x.join(',')==='70'")
            assert page.evaluate("()=>document.getElementById('plot').data[1].yaxis==='y2'")
            assert page.locator("#referenceDistribution").input_value()==reference_key
            assert page.locator("#includeConditionMismatch").is_checked() is False
            page.screenshot(path=str(output / "tap2-reference-plot.png"))

            # Register the bundled file through the same review/confirm UI used for a custom dataset.
            page.locator("#addReference").click()
            expect(page.locator("#inputKind")).to_have_value("Reference")
            page.locator("#chooseFile").click()
            choose_file(pid, ROOT / "examples" / "references" / "tap2-clinical-stage.aipref.json")
            expect(page.locator("#preview")).to_contain_text("664 / 664")
            expect(page.locator("#preview")).to_contain_text("CC BY 4.0")
            page.locator("#confirm").click()
            expect(page.locator("#status")).to_contain_text("registered on this device")
            page.wait_for_function("()=>{const d=document.getElementById('plot').data;return d?.[0]?.type==='bar' && d[0].y.reduce((a,b)=>a+b,0)===664}", timeout=30000)

            started = time.perf_counter()
            page.locator("#metric").select_option(alternate_axis_key)
            expect(page.locator("#referenceMismatchWrap")).to_be_visible()
            expect(page.locator("#includeConditionMismatch")).not_to_be_checked()
            page.wait_for_function("()=>document.getElementById('plot').data?.length===1")
            receipts["condition_mismatch_default_filter_ms"] = round((time.perf_counter() - started) * 1000, 1)
            started = time.perf_counter()
            page.locator("#includeConditionMismatch").check()
            page.wait_for_function("()=>document.getElementById('plot').data?.[1]?.x.join(',')==='80,90'")
            receipts["explicit_override_plot_update_ms"] = round((time.perf_counter() - started) * 1000, 1)
            expect(page.locator("#plotInfo")).to_contain_text("differing conditions included")
            page.screenshot(path=str(output / "tap2-condition-override.png"))

            markers=page.locator("#plot .scatterlayer .trace .points path")
            expect(markers).to_have_count(2)
            markers.nth(1).click(force=True)
            expect(page.locator("#identity")).to_contain_text("Example C")
            page.locator("#referenceDetails").click()
            expect(page.locator("#referenceDialog")).to_be_visible()
            expect(page.locator("#referenceMetadata")).to_contain_text("10.1038/s42003-023-05744-8")
            expect(page.locator("#referenceMetadata")).to_contain_text("Phase II")
            expect(page.locator("#referenceMetadata")).to_contain_text("ABodyBuilder2")
            expect(page.locator("#referenceMetadata")).to_contain_text("Differ · explicitly included")
            expect(page.locator("#referenceMembers tr")).to_have_count(665)
            expect(page.locator("#referenceCandidates")).to_contain_text("Example C")
            page.locator("#referenceDialog .close").click()

            page.locator("#exportReference").click()
            choose_file(pid, workbook_path)
            expect(page.locator("#status")).to_contain_text("Reference comparison workbook exported", timeout=30000)
            page.locator("#exportPlot").click()
            choose_file(pid, plot_path)
            expect(page.locator("#status")).to_contain_text("Plot image saved")
            assert page.locator("#tree .candidate").filter(has=page.get_by_role("button",name="Inspect candidate Example C",exact=True)).get_attribute("data-selected")=="true"
            receipts.update(reference_count=664, displayed_candidate_values=[80,90], selected_from_plot="Example C",
                            mismatched_conditions_excluded_by_default=True, condition_override_explicit=True,
                            detail_member_rows=664, registered_from_native_picker=True,
                            workbook=workbook_path.name, png=plot_path.name)

        try:
            result = run(path, output, False, executable, exercise)

            def resume(page, _pid):
                expect(page.locator("#referenceDistribution")).to_have_value(reference_key)
                expect(page.locator("#metric")).to_have_value(alternate_axis_key)
                expect(page.locator("#includeConditionMismatch")).to_be_checked()
                expect(page.locator("#referenceStatus")).to_contain_text("broken.aipref.json")
                expect(page.locator("#identity")).to_contain_text("Example C")
                page.wait_for_function("()=>document.getElementById('plot').data?.[1]?.x.join(',')==='80,90'")
                page.screenshot(path=str(output / "tap2-reference-resumed.png"))

            resumed = run(path, output, True, executable, resume)
        finally:
            if previous is None:
                os.environ.pop("ANTIBODY_INSIGHT_REFERENCE_HOME", None)
            else:
                os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = previous
        assert library.is_dir() and any(library.glob("*.aipref.json"))
        with project.connection(path) as db:
            source_hashes = {row[0] for row in db.execute("SELECT hash FROM source")}
            assert packet["sha"] not in source_hashes
            assert not project.has_table(db, "reference_distribution")
            state = project.saved_view(db)
            assert state["referenceDistribution"] == reference_key
            assert state["metric"] == alternate_axis_key and state["includeConditionMismatch"] is True
        book = load_workbook(workbook_path, read_only=True, data_only=True)
        assert book.sheetnames == ["Comparison", "Reference members", "Candidates"]
        assert len(list(book["Reference members"].values)) == 665
        comparisons = list(book["Comparison"].values)
        assert ("Different conditions included", True) in comparisons
        candidate_rows = list(book["Candidates"].values)
        assert sum(row[9] is True for row in candidate_rows[1:]) == 2
        book.close()
        png = plot_path.read_bytes()
        assert png[:8] == b"\x89PNG\r\n\x1a\n" and png[12:16] == b"IHDR"
        assert struct.unpack(">II", png[16:24]) == (1920, 1200)
        receipts.update(result=result, resumed=resumed, project_has_reference_payload=False,
                        reference_package_sha256=packet["sha"], selected_distribution="total-cdr-length",
                        synthetic_fixture=True)
        (output / "reference-replay.json").write_text(json.dumps(receipts, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    verify(args.output, args.executable)
