"""Replay a saved synthetic Library Design across a project move and project switch."""
import argparse
import hashlib
import json
import os
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

from Bio import SeqIO
from playwright.sync_api import expect

from desktop_replay import ROOT, check_replay_space, run
from file_replay import choose_file, close_project_window
from antibody_insight import example, imports, library, project


LABEL = "Restored annotation design"
INTENT = "Synthetic coordinate and translation verification."
BASE = "ATGCCTATGGCTTAA"
INSERTED = "ATGCCTGCCATGGCTTAA"
FINAL = "ATGCCCGCCATGGCTTAA"


def verify(output, executable=None, *, evidence=False):
    check_replay_space(output.parent)
    output.parent.mkdir(parents=True, exist_ok=True)
    def seed_library(path, insert):
        library.create(path)
        base_id = library.add_packet(path, annotated, 0, {"label": "Annotated fixture", "category": "Synthetic"})
        insert_id = library.add_packet(path, insert, 0, {"label": "Coordinate fixture", "category": "Synthetic"})
        return base_id, insert_id

    def open_library(page, pid, path):
        page.locator("#libraryTab").click()
        page.locator("#openLibrary").click()
        choose_file(pid, path)
        expect(page.locator("#projectTitle")).to_have_text(f"{path.stem} · Library")
        expect(page.locator("#status")).to_have_text("2 parts in local Library.")

    def design_sequence(page, expected):
        page.wait_for_function(r"""seq => document.querySelector('#designFinalSequence').textContent
            .replace(/[\s\d]/g, '') === seq""", arg=expected)

    def export_fasta(page, pid, path):
        page.locator("#designExport").click()
        choose_file(pid, path)
        expect(page.locator("#status")).to_contain_text("Designed sequence exported as FASTA")
        assert str(SeqIO.read(path, "fasta").seq) == FINAL

    with tempfile.TemporaryDirectory(prefix="antibody-insight-design-restore-") as temp:
        root = Path(temp)
        base_record = SeqIO.read(ROOT / "examples" / "processing-example.gb", "genbank")
        base_record.annotations["topology"] = "linear"
        base_path = root / "Linear synthetic fixture.gb"
        SeqIO.write(base_record, base_path, "genbank")
        annotated = imports.parse_file(base_path)
        assert annotated["records"][0]["sequence"] == BASE
        insertion_path = root / "Coordinate fixture.csv"
        insertion_path.write_text("candidate,component,kind,sequence\nFixture,Coordinate fragment,DNA,GCC\n", encoding="utf-8")
        insertion = imports.parse_file(insertion_path)
        wrong_library = root / "Other library.ail"
        wrong_base, _ = seed_library(wrong_library, insertion)
        moved_project = root / "Restored project.ais"
        moved_library = root / "Restored library.ail"
        empty_project = root / "Unrelated project.ais"
        project.create_project(empty_project)
        before = root / "Before move.fna"
        after = root / "After move.fna"
        annotated_export = root / "After move.gb"

        with tempfile.TemporaryDirectory(dir=root, prefix="original-") as original:
            original_library = Path(original) / "Original library.ail"
            original_project = Path(original) / "Original project.ais"
            base_id, insert_id = seed_library(original_library, insertion)
            assert wrong_base != base_id
            project.create_project(original_project)
            example.populate(original_project)
            candidate = project.summary(original_project)["candidates"][0]["id"]

            def draft_design(page, pid):
                open_library(page, pid, original_library)
                page.locator("#designTab").click()
                page.locator("#designBase").select_option("library:" + base_id)
                page.locator("#loadDesignBase").click()
                expect(page.locator("#designBaseTitle")).to_have_text("Annotated fixture")
                page.locator("#designCandidate").select_option(candidate)
                page.locator("#designName").fill(LABEL)
                page.locator("#designIntent").fill(INTENT)
                page.locator("#designLibraryPart").select_option(insert_id)
                page.locator("#designLibraryPosition").fill("7")
                page.locator("#insertLibraryPart").click()
                design_sequence(page, INSERTED)
                page.locator("#designOperation").select_option("replace")
                page.locator("#designStart").fill("6")
                page.locator("#designEnd").fill("6")
                page.locator("#designValue").fill("C")
                page.locator("#designReason").fill("Verify a one-base change and the persisted redo state.")
                page.locator("#applyDesignEdit").click()
                design_sequence(page, FINAL)
                export_fasta(page, pid, before)
                page.locator("#undoDesignEdit").click()
                design_sequence(page, INSERTED)
                expect(page.locator("#redoDesignEdit")).to_be_enabled()

            with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(root / "Original profile" / "References")}):
                started = run(original_project, output.parent, False, executable, draft_design,
                              close_window=close_project_window)
            before_move = project.summary(original_project)["state"]["designDraft"]
            assert before_move["operations"][0]["source"]["source_hash"] == insertion["sha"]
            assert len(before_move["operations"]) == len(before_move["redoOperations"]) == 1
            shutil.copy2(original_project, moved_project)
            shutil.copy2(original_library, moved_library)

        assert not original_project.exists() and not original_library.exists()
        assert project.summary(moved_project)["state"]["designDraft"] == before_move
        changed_library = root / "Changed annotations.ail"
        shutil.copy2(moved_library, changed_library)
        with library.connection(changed_library) as db:
            db.execute("UPDATE part SET features='[]' WHERE id=?", (base_id,))
        altered = library.detail(changed_library, base_id)
        assert altered["seq"] == BASE and altered["source_hash"] == annotated["sha"] and altered["features"] == []

        def restore_design(page, pid):
            page.locator("#designTab").click()
            expect(page.locator("#designName")).to_have_value(LABEL)
            expect(page.locator("#designIntent")).to_have_value(INTENT)
            expect(page.locator("#designCandidate")).to_have_value(candidate)
            expect(page.locator("#designBaseSource")).to_contain_text(annotated["sha"])
            expect(page.locator("#designLedger")).to_contain_text(insertion["sha"][:12])
            design_sequence(page, INSERTED)
            page.locator("#redoDesignEdit").click()
            design_sequence(page, FINAL)
            expect(page.locator("#designTranslationRows")).to_contain_text("MPAMA")
            export_fasta(page, pid, after)
            assert before.read_bytes() == after.read_bytes()
            page.locator("#designAdd").click()
            expect(page.locator("#status")).to_contain_text("Open the original Library")
            assert not project.summary(moved_project)["design_history"]
            open_library(page, pid, wrong_library)
            page.locator("#designTab").click()
            page.locator("#designAdd").click()
            expect(page.locator("#status")).to_contain_text("The Library part is unavailable")
            assert not project.summary(moved_project)["design_history"]
            open_library(page, pid, changed_library)
            page.locator("#designTab").click()
            page.locator("#designAdd").click()
            expect(page.locator("#status")).to_contain_text("The Design source changed")
            assert not project.summary(moved_project)["design_history"]
            revision = page.evaluate("statusRevision")
            page.locator("#designExportGenbank").click()
            page.wait_for_function("revision=>statusRevision>revision", arg=revision)
            expect(page.locator("#status")).to_contain_text("The Design source changed")
            assert not annotated_export.exists()
            if evidence:
                page.screenshot(path=str(output.with_name("design-source-guard.png")))
            open_library(page, pid, moved_library)
            page.locator("#designTab").click()
            design_sequence(page, FINAL)
            page.locator("#designExportGenbank").click()
            choose_file(pid, annotated_export)
            expect(page.locator("#status")).to_contain_text("Annotated DNA exported as GenBank")
            record = SeqIO.read(annotated_export, "genbank")
            assert str(record.seq) == FINAL
            cds = next(feature for feature in record.features if feature.type == "CDS")
            mature = next(feature for feature in record.features if feature.type == "mat_peptide")
            assert str(cds.extract(record.seq).translate()) == "MPAMA*"
            assert (int(mature.location.start), int(mature.location.end)) == (9, 15)
            assert str(mature.extract(record.seq).translate()) == "MA"
            page.locator("#designAdd").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#identity")).to_contain_text(LABEL)
            page.locator("#openProject").click()
            choose_file(pid, empty_project)
            expect(page.locator("#projectTitle")).to_have_text(empty_project.stem)
            page.locator("#designTab").click()
            expect(page.locator("#designEmpty")).to_be_visible()
            expect(page.locator("#designBase")).to_be_enabled()
            expect(page.locator("#designExport")).to_be_disabled()

        with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(root / "New profile" / "References")}):
            resumed = run(moved_project, output.parent, True, executable, restore_design,
                          close_window=close_project_window)
        history, = project.summary(moved_project)["design_history"]
        assert history["intent"] == INTENT and history["base_hash"] == annotated["sha"]
        assert history["library_insertions"][0]["source_hash"] == insertion["sha"]
        assert project.component_detail(moved_project, history["component"])["seq"] == FINAL
        assert not project.summary(empty_project)["state"].get("designDraft")
        output.write_text(json.dumps(dict(initial=started, restored=resumed, synthetic_fixture=True,
                              base_sha256=annotated["sha"], inserted_part_sha256=insertion["sha"],
                              fasta_sha256=hashlib.sha256(after.read_bytes()).hexdigest(),
                              fasta_identical_after_move=True, redo_restored=True, intent_retained=True,
                              missing_and_wrong_library_rejected=True, cds_translation="MPAMA",
                              source_annotation_only_mismatch_rejected=True,
                              mature_positions=[10, 15], mature_translation="MA", operations_saved=len(history["operations"]),
                              unrelated_project_cleared_design=True), indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    verify(args.output, args.executable, evidence=args.evidence)
