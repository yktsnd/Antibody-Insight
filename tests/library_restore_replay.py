"""Restore a Project comparison from a separately backed up Library in Windows."""
import argparse
import hashlib
import json
import os
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import expect

from desktop_replay import ROOT, check_replay_space, run
from file_replay import choose_file, close_project_window
from panes_replay import wait_closed, wait_pane
from antibody_insight import example, imports, library, project


PART = "Annotated backup fixture"
COMPONENT = "DNA from backup Library"
NOTE = "Synthetic fixture for local Library restoration."


def verify(output, executable=None, *, evidence=False):
    check_replay_space(output.parent)
    output.parent.mkdir(parents=True, exist_ok=True)
    source = imports.parse_file(ROOT / "examples" / "processing-example.gb")
    assert len(source["records"]) == 1

    def seed(path):
        library.create(path)
        return library.add_packet(path, source, 0, {"label": PART, "category": "Annotated DNA", "notes": NOTE})

    def open_library(page, pid, path):
        page.locator("#libraryTab").click()
        page.locator("#openLibrary").click()
        choose_file(pid, path)
        expect(page.locator("#projectTitle")).to_have_text(f"{path.stem} · Library")
        expect(page.locator("#status")).to_have_text("1 parts in local Library.")
        expect(page.locator("#libraryPartTitle")).to_have_text(PART)
        expect(page.locator("#libraryAnnotationCount")).to_have_text("2")
        expect(page.locator("#libraryAnnotationRows")).to_contain_text("Example mature peptide")

    with tempfile.TemporaryDirectory(prefix="antibody-insight-library-restore-") as temp:
        root = Path(temp)
        pane_errors = []
        moved_dir = root / "復元"
        moved_dir.mkdir()
        moved_library = moved_dir / "Restored parts.ail"
        moved_project = moved_dir / "Restored project.ais"
        other_library = root / "Other parts.ail"
        other_id = seed(other_library)

        with tempfile.TemporaryDirectory(dir=root, prefix="original-") as original:
            original_library = Path(original) / "Reusable parts.ail"
            original_project = Path(original) / "Original project.ais"
            part_id = seed(original_library)
            assert part_id != other_id
            part = library.detail(original_library, part_id)
            project.create_project(original_project)
            example.populate(original_project)
            candidate_id = project.summary(original_project)["candidates"][0]["id"]
            reference_key = f"library:{part_id}"

            def adopt_and_compare(page, pid):
                open_library(page, pid, original_library)
                page.locator("#libraryTargetCandidate").select_option(candidate_id)
                page.locator("#libraryComponentLabel").fill(COMPONENT)
                page.locator("#libraryUse").click()
                expect(page.locator("#identity")).to_contain_text(COMPONENT)
                expect(page.locator("#sequenceBody")).to_contain_text("Library adoption")
                adopted = project.summary(original_project)["library_imports"][-1]
                page.locator("#libraryTab").click()
                page.locator("#libraryCompareComponent").select_option(adopted["component"])
                page.locator("#libraryCompare").click()
                expect(page.locator("#reference")).to_have_value(reference_key)
                expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
                page.wait_for_function("""async key=>{
                    const {state}=await window.pywebview.api.current();
                    return state.reference===key && state.alignRecords===true;
                }""", arg=reference_key)
                page.locator("#sequences .pane-window").click()
                detached = wait_pane(page.context.browser, "sequences")
                detached.on("pageerror", lambda error: pane_errors.append(str(error)))
                expect(detached.locator("#reference")).to_have_value(reference_key)
                expect(detached.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
                expect(detached.get_by_role("button", name="Open Library part")).to_have_count(0)

            with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(root / "Original profile" / "References")}):
                initial = run(original_project, output.parent, False, executable, adopt_and_compare,
                              close_window=close_project_window)
            for source_path, restored_path in ((original_project, moved_project), (original_library, moved_library)):
                shutil.copy2(source_path, restored_path)
                assert source_path.read_bytes() == restored_path.read_bytes()

        assert not original_project.exists() and not original_library.exists()
        restored_part = library.detail(moved_library, part_id)
        assert restored_part == part
        link = project.summary(moved_project)["library_imports"][-1]
        assert link["library_part"] == part_id and link["source_hash"] == part["source_hash"] and link["notes"] == NOTE
        component = project.component_detail(moved_project, link["component"])
        assert component["features"] == part["features"] and component["seq"] == part["seq"]
        with project.connection(moved_project) as db:
            original_bytes = db.execute("SELECT bytes FROM source WHERE hash=?", (part["source_hash"],)).fetchone()[0]
            assert original_bytes == part["source_bytes"] == source["raw"]

        def restore(page, pid):
            expect(page.locator("#identity")).to_contain_text(COMPONENT)
            expect(page.locator("#reference option:checked")).to_have_text("Open the Library to restore comparison")
            expect(page.locator("#sequenceBody")).to_contain_text("Library adoption")
            detached = wait_pane(page.context.browser, "sequences")
            detached.on("pageerror", lambda error: pane_errors.append(str(error)))
            expect(detached.locator("#reference option:checked")).to_have_text("Open the Library to restore comparison")
            open_library(page, pid, other_library)
            page.locator("#projectTab").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#reference")).to_have_value(reference_key)
            expect(page.locator("#reference option:checked")).to_have_text("Open the Library to restore comparison")
            expect(detached.locator("#reference option:checked")).to_have_text("Open the Library to restore comparison")
            open_library(page, pid, moved_library)
            expect(page.locator("#librarySource")).to_contain_text(part["source_hash"])
            expect(page.locator("#libraryNotes")).to_have_value(NOTE)
            page.locator("#projectTab").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#reference")).to_have_value(reference_key)
            expect(page.locator("#reference option:checked")).to_contain_text(PART)
            expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
            expect(detached.locator("#reference option:checked")).to_contain_text(PART)
            expect(detached.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
            query = detached.locator("#sequenceBody .sequence-line").first
            query.locator('button[title*=" · query 4 ·"]').click()
            expect(page.locator("#pos")).to_have_value("4")
            page.locator("#pos").fill("7")
            page.locator("#pos").press("Enter")
            expect(detached.locator("#pos")).to_have_value("7")
            if evidence:
                detached.locator("#sequences").screenshot(path=str(output.with_name("library-comparison-restored.png")))
            detached.locator("#sequences .pane-window").click()
            wait_closed(detached)
            expect(page.locator("#sequences .pane-window")).to_have_attribute("aria-pressed", "false")
            expect(page.locator("#pos")).to_have_value("7")
            expect(page.locator("#reference")).to_have_value(reference_key)
            expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")

        with patch.dict(os.environ, {"ANTIBODY_INSIGHT_REFERENCE_HOME": str(root / "New profile" / "References")}):
            reopened = run(moved_project, output.parent, True, executable, restore, close_window=close_project_window)
        assert not pane_errors, pane_errors
        docked_state = project.summary(moved_project)["state"]
        assert docked_state["position"] == 7 and docked_state["reference"] == reference_key
        assert "sequences" not in docked_state["presentation"].get("poppedPanes", [])
        output.write_text(json.dumps(dict(initial=initial, reopened=reopened, copied_files_match=True,
                              library_sha256=hashlib.sha256(moved_library.read_bytes()).hexdigest(),
                              annotations=len(part["features"]), original_source_sha256=part["source_hash"],
                              wrong_library_not_substituted=True, provenance_without_library=True,
                              alignment_identity_percent=100, synthetic_fixture=True,
                              detached_restored=True, detached_page_errors=pane_errors,
                              detached_to_main_position=4, main_to_detached_position=7,
                              docked_position=docked_state["position"]), indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--evidence", action="store_true")
    args = parser.parse_args()
    verify(args.output, args.executable, evidence=args.evidence)
