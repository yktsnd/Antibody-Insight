"""Replay explicit Design variant batches in the Windows WebView2 application."""
import argparse
import json
import os
import tempfile
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import expect

from desktop_replay import check_replay_space, run
from file_replay import choose_file, close_project_window
from antibody_insight import example, imports, project


def verify(output, executable=None, *, evidence=False):
    output = Path(output)
    check_replay_space(output.parent)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-variant-batch-") as temporary:
        root = Path(temporary)
        project_path = root / "Synthetic variant batch.ais"
        project.create_project(project_path)
        example.populate(project_path)
        before = project.summary(project_path)
        source = next(row for row in before["components"] if row["kind"] == "AA")
        source_detail = project.component_detail(project_path, source["id"])
        assert source_detail["seq"] == "MA"
        candidate = next(row for row in before["candidates"] if row["id"] == source["candidate"])
        preview_fasta = root / "Previewed variants.faa"
        saved_fasta = root / "Saved variants.faa"
        receipt = {"source_candidate": candidate["label"], "variants": [], "saved_state_restored": False}

        def design(page, pid):
            page.locator("#designTab").click()
            page.locator("#designBase").select_option(source["id"])
            page.locator("#loadDesignBase").click()
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designName").fill("Variant series")
            page.locator("#designIntent").fill("Compare explicit synthetic substitutions from one shared Design.")
            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill("2")
            page.locator("#designValue").fill("G")
            page.locator("#applyDesignEdit").click()
            page.wait_for_function("document.querySelector('#designFinalSequence').textContent.replace(/[\\s\\d]/g,'')==='MGA'")
            page.locator("#designVariantDefinitions").fill("Serine | A3S\nThreonine | A3T")
            page.locator("#previewDesignVariants").click()
            expect(page.locator("#designVariantStatus")).to_contain_text("2 independent variant(s)")
            expect(page.locator("#designVariantRows")).to_contain_text("Serine")
            expect(page.locator("#designVariantRows")).to_contain_text("MGS")
            expect(page.locator("#designVariantRows")).to_contain_text("MGT")
            assert page.locator("#addDesignVariants").is_enabled()
            summaries = page.locator("#designVariantRows details summary")
            assert summaries.count() == 2
            summaries.nth(0).click()
            summaries.nth(1).click()
            expect(page.locator("#designVariantRows pre").nth(0)).to_contain_text("MGS")
            expect(page.locator("#designVariantRows pre").nth(1)).to_contain_text("MGT")
            page.locator("#designExportVariants").click()
            choose_file(pid, preview_fasta)
            expect(page.locator("#status")).to_contain_text("All named variants saved together")
            receipt["preview_fasta_sequences"] = [row["sequence"]
                for row in imports.parse_file(preview_fasta, "AA")["records"]]
            assert receipt["preview_fasta_sequences"] == ["MGS", "MGT"]
            if evidence:
                page.locator("#designVariantTools").screenshot(path=str(output / "variant-batch-controls.png"))
                page.locator("#designVariantReview").screenshot(path=str(output / "variant-batch-review.png"))
            page.locator("#addDesignVariants").click()
            expect(page.locator("#identity")).to_contain_text("Variant series · Serine")
            expect(page.locator("#identity")).to_contain_text(candidate["label"])
            receipt["variants"] = ["MGS", "MGT"]

        with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(root / "References")}):
            first = run(project_path, output, False, executable, design, close_window=close_project_window)

            def restore(page, _pid):
                page.locator("#designTab").click()
                expect(page.locator("#designName")).to_have_value("Variant series")
                expect(page.locator("#designIntent")).to_have_value(
                    "Compare explicit synthetic substitutions from one shared Design.")
                expect(page.locator("#designVariantDefinitions")).to_have_value("Serine | A3S\nThreonine | A3T")
                expect(page.locator("#designVariantDefinitions")).to_be_disabled()
                page.wait_for_function("document.querySelector('#designFinalSequence').textContent.replace(/[\\s\\d]/g,'')==='MGA'")
                expect(page.locator("#designExportVariants")).to_be_enabled()
                page.locator("#designExportVariants").click()
                choose_file(_pid, saved_fasta)
                expect(page.locator("#status")).to_contain_text("All named variants saved together")
                receipt["reopened_fasta_sequences"] = [row["sequence"]
                    for row in imports.parse_file(saved_fasta, "AA")["records"]]
                assert receipt["reopened_fasta_sequences"] == ["MGS", "MGT"]
                receipt["saved_state_restored"] = True

            second = run(project_path, output, True, executable, restore, close_window=close_project_window)

        saved = project.summary(project_path)
        batch_history = [row for row in saved["design_history"] if row.get("variant_batch", {}).get("id")]
        assert len(batch_history) == 2
        assert len({row["variant_batch"]["id"] for row in batch_history}) == 1
        output_records = [project.component_detail(project_path, row["component"]) for row in batch_history]
        assert {row["seq"] for row in output_records} == {"MGS", "MGT"}
        assert all(row["candidate"] == source["candidate"] for row in output_records)
        batch_fasta = root / "Saved variants.fasta"
        batch_fasta.write_text(project.fasta(project_path, [row["id"] for row in output_records]), encoding="ascii")
        parsed = imports.parse_file(batch_fasta, "AA")["records"]
        assert {row["sequence"] for row in parsed} == {"MGS", "MGT"}
        receipt.update(first=first, reopened=second, history_records=len(batch_history),
                       independent_candidates=all(row["candidate"] == source["candidate"] for row in output_records),
                       multi_record_fasta_sequences=sorted(row["sequence"] for row in parsed),
                       synthetic_fixture_only=True)
        (output / "variant-batch-replay.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
        return receipt


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    print(json.dumps(verify(args.output, args.executable, evidence=args.evidence), ensure_ascii=True))
