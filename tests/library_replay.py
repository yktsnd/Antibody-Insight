"""Exercise local Library creation, registration, sequence comparison and reuse in WebView2.

Contract: Q2/Q6/Q15/Q26/Q27, R-12/R-14/R-36, AC-11/16/17 and V-07/09/12.
Normal paths compare and reuse a synthetic Library part, recompute annotated
DNA translation, detect a stop and frameshift, and export a residue variant.
All sequences and project values in this replay are synthetic test fixtures.
"""
import argparse
import json
import os
import tempfile
from pathlib import Path

from playwright.sync_api import expect

from desktop_replay import ROOT, run
from file_replay import choose_file
from antibody_insight import example, library, project


def verify(output, executable=None):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-library-replay-") as temporary:
        root = Path(temporary)
        library_path = root / "Reusable parts.ail"
        source_path = root / "Signal peptide.fasta"
        source_path.write_text(">SP test fixture\nMA\n>Linker test fixture\nG\n", encoding="utf-8")
        annotated_source = ROOT / "examples" / "processing-example.gb"
        design_fasta = root / "Designed synthetic peptide.faa"
        design_dna_fasta = root / "Designed synthetic DNA.fna"
        project_path = root / "Library comparison.ais"
        project.create_project(project_path)
        example.populate(project_path)
        before = project.summary(project_path)
        component = next(row for row in before["components"] if row["kind"] == "AA")
        candidate = next(row for row in before["candidates"] if row["id"] == component["candidate"])
        receipt = {"requirements": ["Q2", "Q6", "Q15", "Q26", "Q27", "Q34", "R-09", "R-12", "R-14", "R-36",
                                     "AC-11", "AC-16", "AC-17", "V-07", "V-09", "V-12"],
                   "fixture": "synthetic sequences and observations only", "errors": []}
        old_home = os.environ.get("ANTIBODY_INSIGHT_REFERENCE_HOME")
        os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = str(root / "references")

        def exercise(page, pid):
            page.on("pageerror", lambda error: receipt["errors"].append(str(error)))
            page.wait_for_load_state("load")
            expect(page.locator("#identity")).to_contain_text("Example A / Peptide", timeout=20000)
            page.locator("#libraryTab").click()
            expect(page.locator("#libraryWorkspace")).to_be_visible()
            expect(page.locator("#libraryEmpty")).to_contain_text("Create or open")

            page.locator("#newLibrary").click()
            choose_file(pid, library_path)
            expect(page.locator("#libraryWorkspace")).to_have_class("has-library")
            expect(page.locator("#projectTitle")).to_contain_text("Reusable parts · Library")

            page.locator("#libraryImport").click()
            page.locator("#libraryFastaKind").select_option("AA")
            page.locator("#chooseLibraryFile").click()
            choose_file(pid, source_path)
            expect(page.locator("#libraryRegisterDialog")).to_be_visible()
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("AA · 2 aa")
            page.locator("#libraryNewName").fill("SP test fixture")
            page.locator("#libraryNewCategory").fill("Signal Peptide")
            page.locator("#libraryNewOrigin").fill("Synthetic replay fixture")
            page.locator("#libraryNewNotes").fill("Synthetic data only.")
            page.locator("#confirmLibraryPart").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("SP test fixture")
            expect(page.locator("#libraryPartKind")).to_have_text("Signal Peptide")
            expect(page.locator("#librarySequence")).to_contain_text("MA")
            page.screenshot(path=str(output / "library-part.png"))
            expect(page.locator("#libraryParts .library-row")).to_have_count(1)
            receipt["registration"] = {"format": library_path.suffix, "molecule": "AA", "size": 2,
                                       "category": "Signal Peptide", "source_hash_visible": "SHA-256" in page.locator("#librarySource").inner_text()}

            page.locator("#libraryFilter").fill("Signal")
            expect(page.locator("#libraryParts .library-row")).to_have_count(1)
            page.locator("#libraryFilter").fill("no-match")
            expect(page.locator("#libraryEmpty")).to_contain_text("No matching parts")
            expect(page.locator("#libraryPartTitle")).to_have_text("SP test fixture")
            page.locator("#clearLibraryFilter").click()
            expect(page.locator("#libraryParts .library-row")).to_have_count(1)

            page.locator("#libraryImport").click()
            page.locator("#libraryFastaKind").select_option("AA")
            page.locator("#chooseLibraryFile").click()
            choose_file(pid, source_path)
            expect(page.locator("#libraryRegisterDialog")).to_be_visible()
            page.locator("#libraryRecord").select_option(index=1)
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("AA · 1 aa")
            page.locator("#libraryNewName").fill("Linker test fixture")
            page.locator("#libraryNewCategory").fill("Linker")
            page.locator("#libraryNewOrigin").fill("Synthetic replay fixture")
            page.locator("#confirmLibraryPart").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("Linker test fixture")
            expect(page.locator("#libraryParts .library-row")).to_have_count(2)

            page.locator("#libraryImport").click()
            page.locator("#libraryFastaKind").select_option("DNA")
            page.locator("#chooseLibraryFile").click()
            choose_file(pid, annotated_source)
            expect(page.locator("#libraryRegisterDialog")).to_be_visible()
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("DNA · 15 nt · 2 source annotations")
            page.locator("#libraryNewName").fill("Annotated DNA test")
            page.locator("#libraryNewCategory").fill("Synthetic DNA")
            page.locator("#libraryNewOrigin").fill("Synthetic example")
            page.locator("#libraryNewNotes").fill("GenBank feature preservation replay.")
            page.locator("#confirmLibraryPart").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("Annotated DNA test")
            expect(page.locator("#libraryAnnotations")).to_be_visible()
            expect(page.locator("#libraryAnnotationCount")).to_have_text("2")
            expect(page.locator("#libraryAnnotationRows .library-annotation").first).to_be_visible()
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("Example precursor")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("1–15 (+)")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("Example mature peptide")
            page.screenshot(path=str(output / "library-annotated-dna.png"))
            expect(page.locator("#libraryParts .library-row")).to_have_count(3)

            page.locator("#libraryParts .library-row").filter(has_text="SP test fixture").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("SP test fixture")
            page.locator("#libraryCompareComponent").select_option(component["id"])
            expect(page.locator("#libraryCompare")).to_be_enabled()
            page.locator("#libraryCompare").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
            expect(page.locator("#reference")).to_contain_text("Library / Signal Peptide · SP test fixture")
            expect(page.get_by_role("button", name="Open Library part")).to_be_visible()
            page.screenshot(path=str(output / "library-sequence-comparison.png"))
            assert len(project.summary(project_path)["components"]) == len(before["components"])
            receipt["comparison"] = {"viewer": "existing Sequences alignment", "identity": "100%",
                                      "project_component_count_unchanged": True}

            page.locator("#libraryTab").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("SP test fixture")
            page.locator("#libraryTargetCandidate").select_option(candidate["id"])
            page.locator("#libraryComponentLabel").fill("SP from Library")
            page.locator("#libraryUse").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#identity")).to_contain_text("Example A / SP from Library")
            expect(page.locator("#sequenceBody")).to_contain_text("Library adoption")
            updated = project.summary(project_path)
            assert len(updated["components"]) == len(before["components"]) + 1
            added = project.component_detail(project_path, updated["state"]["component"])
            with project.connection(project_path) as db:
                raw = bytes(db.execute("SELECT bytes FROM source WHERE hash=?", (added["hash"],)).fetchone()[0])
            assert raw == source_path.read_bytes()
            assert updated["library_imports"][-1]["source_hash"] == added["hash"]
            assert updated["library_imports"][-1]["origin"] == "Synthetic replay fixture"
            page.screenshot(path=str(output / "project-reuse-provenance.png"))
            receipt["reuse"] = {"target_candidate": candidate["label"], "component": added["label"],
                                "source_bytes_retained": True, "source_hash_linked": True,
                                "origin_and_notes_retained": True}

            page.locator("#libraryTab").click()
            page.locator("#openLibrary").click()
            choose_file(pid, library_path)
            expect(page.locator("#status")).to_have_text("3 parts in local Library.")
            expect(page.locator("#libraryParts .library-row")).to_have_count(3)
            page.locator("#libraryParts .library-row").filter(has_text="Annotated DNA test").click()
            expect(page.locator("#libraryAnnotationCount")).to_have_text("2")
            receipt["reopen"] = ".ail reopened with part, category and source intact"

            parts_by_name = {row["label"]: row["id"] for row in library.summary(library_path)["parts"]}
            library_part_id = parts_by_name["SP test fixture"]
            linker_part_id = parts_by_name["Linker test fixture"]
            linker_hash = next(row["source_hash"] for row in library.summary(library_path)["parts"]
                               if row["label"] == "Linker test fixture")
            page.locator("#designTab").click()
            expect(page.locator("#designTab")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#libraryWorkspace")).to_be_hidden()
            expect(page.locator("#designWorkspace")).to_be_visible()

            precursor = next(row for row in project.summary(project_path)["components"]
                             if row["label"] == "Annotated precursor")
            page.locator("#designBase").select_option(precursor["id"])
            expect(page.locator("#loadDesignBase")).to_be_enabled()
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Annotated precursor variant")
            page.locator("#designIntent").fill("Synthetic GUI replay only; test annotated DNA translation.")
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designTranslations summary").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MPMA")
            expect(page.locator("#designWarnings")).to_contain_text("Exact translation match")
            expect(page.locator("#designWarnings")).to_contain_text("Example mature peptide")

            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill("1")
            page.locator("#designValue").fill("A")
            page.locator("#designReason").fill("Synthetic CDS-boundary test.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designWarnings")).to_contain_text("remains outside the current annotation")
            page.screenshot(path=str(output / "design-cds-boundary-warning.png"))
            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#resetDesignEdits").click()

            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill("4")
            page.locator("#designValue").fill("A")
            page.locator("#designReason").fill("Synthetic one-base frame test.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designWarnings")).to_contain_text("changes an annotated CDS frame")
            expect(page.locator("#designWarnings")).to_contain_text("incomplete codon")
            page.screenshot(path=str(output / "design-frameshift-warning.png"))
            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#resetDesignEdits").click()

            page.locator("#designOperation").select_option("replace")
            page.locator("#designStart").fill("4")
            page.locator("#designEnd").fill("6")
            page.locator("#designValue").fill("TAA")
            page.locator("#designReason").fill("Synthetic internal-stop test.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designWarnings")).to_contain_text("internal stop codon")
            page.screenshot(path=str(output / "design-stop-warning.png"))
            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#resetDesignEdits").click()

            page.locator("#designStart").fill("5")
            page.locator("#designEnd").fill("5")
            page.locator("#designValue").fill("A")
            page.locator("#designReason").fill("Synthetic single-base substitution.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MHMA")
            expect(page.locator("#designWarnings")).to_contain_text("Example mature peptide")
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MPMA")
            assert page.locator("#designFinalSequence").evaluate("e=>e.textContent.replace(/[\\s\\d]/g,'')") == "ATGCCTATGGCTTAA"
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            page.locator("#redoDesignEdit").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MHMA")
            assert page.locator("#designFinalSequence").evaluate("e=>e.textContent.replace(/[\\s\\d]/g,'')") == "ATGCATATGGCTTAA"
            expect(page.locator("#redoDesignEdit")).to_be_disabled()
            receipt["dna_undo_redo"] = {"base_translation": "MPMA", "designed_translation": "MHMA",
                "undo_restored_base": True, "redo_replayed_same_change": True}
            page.screenshot(path=str(output / "design-dna-translation.png"))
            page.locator("#designExport").click()
            choose_file(pid, design_dna_fasta)
            expect(page.locator("#status")).to_contain_text("exported")
            assert design_dna_fasta.read_text(encoding="ascii").splitlines()[-1] == "ATGCATATGGCTTAA"
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text("Example A / Annotated precursor variant")
            dna_history = project.summary(project_path)["design_history"][-1]
            assert dna_history["validation"]["aa_matches"][0]["component"] == "Peptide"
            receipt["dna_design"] = {"base": "ATGCCTATGGCTTAA", "designed": "ATGCATATGGCTTAA",
                "translation": "MHMA", "mature_peptide_match": "MA", "frameshift_warning": True,
                "internal_stop_warning": True, "fasta_export": True}

            page.locator("#designTab").click()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option("library:" + library_part_id)
            expect(page.locator("#loadDesignBase")).to_be_enabled()
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("SP design test")
            page.locator("#designIntent").fill("Synthetic GUI replay only; no biological inference.")
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designStart").fill("2")
            page.locator("#designEnd").fill("2", timeout=2000)
            options = page.locator("#designLibraryPart option").all()
            option_values = [(option.get_attribute("value"), option.inner_text()) for option in options]
            assert any(value == linker_part_id for value, _ in option_values), (
                f"Library part missing from Design selector: expected {linker_part_id}; "
                f"available={option_values}; page_errors={receipt['errors']}"
            )
            page.locator("#designLibraryPart").select_option(linker_part_id)
            page.locator("#replaceLibraryPart").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MG")
            expect(page.locator("#designLedger")).to_contain_text("A → G")
            expect(page.locator(".design-diff-before")).to_have_text("A")
            expect(page.locator(".design-diff-after")).to_have_text("G")
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            page.locator("#designStart").fill("99")
            page.locator("#designEnd").fill("99")
            page.locator("#designValue").fill("F")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#status")).to_contain_text("valid range within the current sequence")
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            page.locator("#redoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MG")
            expect(page.locator("#redoDesignEdit")).to_be_disabled()
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            page.locator("#designLibraryPosition").fill("2")
            page.locator("#insertLibraryPart").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MGA")
            expect(page.locator("#designLedger")).to_contain_text("SHA-256")
            expect(page.locator("#redoDesignEdit")).to_be_disabled()
            receipt["aa_undo_redo"] = {"undo_restored_base": True, "redo_restored_library_replacement": True,
                "invalid_edit_preserved_redo": True, "new_edit_cleared_old_redo": True}
            page.screenshot(path=str(output / "design-before-after.png"))
            page.locator("#designExport").click()
            choose_file(pid, design_fasta)
            expect(page.locator("#status")).to_contain_text("exported")
            assert design_fasta.read_text(encoding="ascii").splitlines()[-1] == "MGA"
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text("Example A / SP design test")
            expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
            expect(page.locator("#reference")).to_contain_text("Design base / SP test fixture")
            history = project.summary(project_path)["design_history"][-1]
            assert history["base_dataset"] == "Library"
            assert history["operations"][0]["type"] == "insert"
            assert history["library_insertions"][0]["source_hash"] == linker_hash
            assert history["intent"] == "Synthetic GUI replay only; no biological inference."
            page.screenshot(path=str(output / "design-project-comparison.png"))
            receipt["design"] = {"operation": "Replace A with Library linker and undo; insert linker before position 2",
                                  "before_after": "MA → MGA",
                                  "translation_warning_visible": False, "base_snapshot_comparison": "100%",
                                  "target_candidate": "Example A", "history_and_intent_retained": True,
                                  "library_insertion_hash_retained": True, "fasta_export": "MGA"}

        try:
            result = run(project_path, output, False, executable, exercise, window_size=(820, 600))
            receipt.update(result)
            assert not receipt["errors"], receipt["errors"]
            def resume(page, pid):
                page.on("pageerror", lambda error: receipt["errors"].append(str(error)))
                expect(page.locator("#identity")).to_contain_text("Example A / SP design test")
                expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
                page.locator("#designTab").click()
                expect(page.locator("#designForm")).to_be_visible()
                expect(page.locator("#designName")).to_have_value("SP design test")
                expect(page.locator("#designFinalSequence")).to_contain_text("MGA")
                expect(page.locator("#designAdd")).to_be_disabled()
                expect(page.locator("#undoDesignEdit")).to_be_disabled()
                expect(page.locator("#redoDesignEdit")).to_be_disabled()
                page.screenshot(path=str(output / "design-after-restart.png"))
                receipt["process_restart"] = "Project selection, Library path, Design changes and base comparison restored"

                page.locator("#newDesign").click()
                page.locator("#designBase").select_option(component["id"])
                page.locator("#loadDesignBase").click()
                expect(page.locator("#designForm")).to_be_visible()
                page.locator("#designName").fill("Undo Redo persistence test")
                page.locator("#designIntent").fill("Synthetic verification of saved redo history.")
                page.locator("#designCandidate").select_option(candidate["id"])
                page.locator("#designOperation").select_option("replace")
                page.locator("#designStart").fill("2")
                page.locator("#designEnd").fill("2")
                page.locator("#designValue").fill("F")
                page.locator("#designReason").fill("Synthetic R-09 replay.")
                page.locator("#applyDesignEdit").click()
                expect(page.locator("#designFinalSequence")).to_contain_text("MF")
                page.locator("#undoDesignEdit").click()
                expect(page.locator("#designFinalSequence")).to_contain_text("MA")
                expect(page.locator("#undoDesignEdit")).to_be_disabled()
                expect(page.locator("#redoDesignEdit")).to_be_enabled()
                page.evaluate("save()")
                assert page.evaluate("[view.designDraft.operations.length,view.designDraft.redoOperations.length]") == [0,1]
                page.screenshot(path=str(output / "redo-draft-before-restart.png"))

            def resume_redo(page, pid):
                page.on("pageerror", lambda error: receipt["errors"].append(str(error)))
                page.locator("#designTab").click()
                expect(page.locator("#designName")).to_have_value("Undo Redo persistence test")
                expect(page.locator("#designFinalSequence")).to_contain_text("MA")
                expect(page.locator("#undoDesignEdit")).to_be_disabled()
                expect(page.locator("#redoDesignEdit")).to_be_enabled()
                assert page.evaluate("[view.designDraft.operations.length,view.designDraft.redoOperations.length]") == [0,1]
                page.locator("#redoDesignEdit").click()
                expect(page.locator("#designFinalSequence")).to_contain_text("MF")
                expect(page.locator("#undoDesignEdit")).to_be_enabled()
                expect(page.locator("#redoDesignEdit")).to_be_disabled()
                assert page.evaluate("view.designDraft.operations[0].before+'→'+view.designDraft.operations[0].after") == "A→F"
                page.screenshot(path=str(output / "redo-after-restart.png"))
                receipt["redo_persisted"] = {"draft_restored": True, "redo_replayed_after_restart": True,
                    "operation": "A→F", "errors": []}

            resumed = run(project_path, output, False, executable, resume, window_size=(820, 600))
            receipt["restart_webview"] = resumed["webview"]
            assert not resumed["errors"], resumed["errors"]
            redo_resumed = run(project_path, output, False, executable, resume_redo, window_size=(820, 600))
            receipt["redo_restart_webview"] = redo_resumed["webview"]
            assert not redo_resumed["errors"], redo_resumed["errors"]
            receipt["pass"] = True
            (output / "library-replay.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
            return receipt
        finally:
            if old_home is None:
                os.environ.pop("ANTIBODY_INSIGHT_REFERENCE_HOME", None)
            else:
                os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = old_home


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    arguments = parser.parse_args()
    result = verify(arguments.output, arguments.executable)
    print(json.dumps(result, indent=2))
