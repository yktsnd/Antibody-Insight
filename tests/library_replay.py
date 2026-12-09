"""Exercise local Library creation, registration, sequence comparison and reuse in WebView2.

Contract: Q1/Q2/Q6/Q15/Q18/Q19/Q26/Q27/Q34/Q37, R-06/R-09/R-11/R-12/R-14/R-19/R-22/R-33/R-36,
AC-11/12/16/17 and V-07/09/12.
Normal paths compare and reuse a synthetic Library part, recompute annotated
DNA translation, detect a stop and frameshift, and export residue variants,
including the terminal-residue deletion boundary and Project reopen.
The optional SnapGene path uses public parser fixtures; no research inputs are used.
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from Bio import SeqIO
from Bio.Seq import Seq
from Bio.SeqFeature import FeatureLocation, SeqFeature
from Bio.SeqRecord import SeqRecord
from playwright.sync_api import expect

from desktop_replay import ROOT, run
from file_replay import choose_file
from antibody_insight import example, imports, library, project


SNAPGENE_FIXTURE_HASHES = {
    "sample-d.dna": "9f2b69c06c2a49f23bd41d02672fbd4ee037ce8b575e754be79bac9834130fa3",
    "looped_feature.dna": "4812fccc232c3d3b7874e70b92e2bf252d9cb2052d98e7f90348b73c03877e11",
}


def verify(output, executable=None, snapgene_directory=None, snapgene_only=False):
    output.mkdir(parents=True, exist_ok=True)
    snapgene_inputs = None
    if snapgene_directory is not None:
        snapgene_directory = Path(snapgene_directory).resolve()
        snapgene_inputs = {}
        for filename, expected_hash in SNAPGENE_FIXTURE_HASHES.items():
            path = snapgene_directory / filename
            packet = imports.parse_file(path)
            if packet["sha"] != expected_hash:
                raise ValueError(f"Unexpected public SnapGene fixture bytes: {filename}")
            snapgene_inputs[filename] = (path, packet)

    with tempfile.TemporaryDirectory(prefix="antibody-library-replay-") as temporary:
        root = Path(temporary)
        library_path = root / "Reusable parts.ail"
        source_path = root / "Signal peptide.fasta"
        source_path.write_text(">SP test fixture\nMA\n>Linker test fixture\nG\n", encoding="utf-8")
        signal_source = root / "Annotated signal fixture.gb"
        signal_note = "Synthetic fixture only; cleavage position not measured."
        signal_note_values = [signal_note, "Second synthetic source qualifier."]
        signal_record = SeqRecord(Seq("ATGGCTGCTTAA"), id="synthetic-sp", name="synthetic-sp",
                                  description="Synthetic annotation extraction fixture")
        signal_record.annotations["molecule_type"] = "DNA"
        signal_record.annotations["topology"] = "linear"
        signal_record.features = [SeqFeature(FeatureLocation(0, 9, strand=1), type="sig_peptide",
            qualifiers={"label": ["Synthetic signal peptide"], "product": ["Synthetic signal peptide"],
                        "translation": ["MAA"], "note": signal_note_values})]
        SeqIO.write([signal_record], signal_source, "genbank")
        target_signal_source = root / "Target signal region.gb"
        target_signal = SeqRecord(Seq("ATGCCT"), id="synthetic-target-sp", name="synthetic-target-sp",
                                  description="Synthetic target signal region")
        target_signal.annotations["molecule_type"] = "DNA"
        target_signal.annotations["topology"] = "linear"
        target_signal.features = [SeqFeature(FeatureLocation(0, 6, strand=1), type="sig_peptide",
            qualifiers={"label": ["Synthetic target signal peptide"]})]
        SeqIO.write([target_signal], target_signal_source, "genbank")
        signal_precursor_source = root / "Signal precursor.gb"
        signal_precursor = SeqRecord(Seq("ATGCCTATGGCTTAA"), id="synthetic-precursor", name="synthetic-precursor",
                                     description="Synthetic precursor with explicit signal and mature regions")
        signal_precursor.annotations["molecule_type"] = "DNA"
        signal_precursor.annotations["topology"] = "linear"
        signal_precursor.features = [
            SeqFeature(FeatureLocation(0, 15, strand=1), type="CDS",
                       qualifiers={"label": ["Synthetic precursor CDS"], "translation": ["MPMA"]}),
            SeqFeature(FeatureLocation(0, 6, strand=1), type="sig_peptide",
                       qualifiers={"label": ["Synthetic signal peptide"], "translation": ["MP"],
                                   "note": signal_note_values}),
            SeqFeature(FeatureLocation(6, 12, strand=1), type="mat_peptide",
                       qualifiers={"product": ["Synthetic mature region"], "translation": ["MA"]}),
        ]
        SeqIO.write([signal_precursor], signal_precursor_source, "genbank")
        annotated_source = ROOT / "examples" / "processing-example.gb"
        design_fasta = root / "Designed synthetic peptide.faa"
        design_dna_fasta = root / "Designed synthetic DNA.fna"
        signal_design_genbank = root / "Designed signal swap.gb"
        signal_design_fasta = root / "Designed signal swap.fna"
        project_path = root / "Library comparison.ais"
        project.create_project(project_path)
        example.populate(project_path)
        project.commit(project_path, imports.parse_file(target_signal_source),
                       [{"candidate": "Example A", "component": "Signal region target"}])
        project.commit(project_path, imports.parse_file(signal_precursor_source),
                       [{"candidate": "Example A", "component": "Signal precursor"}])
        before = project.summary(project_path)
        component = next(row for row in before["components"] if row["kind"] == "AA")
        candidate = next(row for row in before["candidates"] if row["id"] == component["candidate"])
        precursor = next(row for row in before["components"] if row["label"] == "Annotated precursor")
        target_signal_component = next(row for row in before["components"] if row["label"] == "Signal region target")
        signal_precursor_component = next(row for row in before["components"] if row["label"] == "Signal precursor")
        snapgene_project_path = None
        snapgene_library_path = None
        if snapgene_inputs is not None:
            snapgene_project_path = root / "SnapGene Library workflow.ais"
            snapgene_library_path = root / "SnapGene components.ail"
            project.create_project(snapgene_project_path)
            example.populate(snapgene_project_path)
        receipt = {"requirements": ["Q1", "Q2", "Q6", "Q15", "Q18", "Q19", "Q26", "Q27", "Q34", "Q37",
                                     "R-06", "R-09", "R-11", "R-12", "R-14", "R-19", "R-22", "R-33", "R-36",
                                     "AC-11", "AC-12", "AC-16", "AC-17",
                                     "V-07", "V-09", "V-12"],
                   "fixture": ("synthetic baseline plus public SnapGene parser fixtures"
                               if snapgene_inputs is not None else "synthetic sequences and observations only"),
                   "errors": []}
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

            page.locator("#libraryImport").click()
            page.locator("#libraryFastaKind").select_option("DNA")
            page.locator("#chooseLibraryFile").click()
            choose_file(pid, signal_source)
            expect(page.locator("#libraryRegisterDialog")).to_be_visible()
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("DNA · 12 nt · 1 source annotations")
            expect(page.locator("#libraryFeature option")).to_have_count(2)
            page.locator("#libraryFeature").select_option(index=1)
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("DNA · 9 nt")
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("Synthetic signal peptide (sig_peptide) · 1–9 (+)")
            page.locator("#libraryNewName").fill("Signal peptide annotation")
            page.locator("#libraryNewCategory").fill("Signal Peptide")
            page.locator("#libraryNewOrigin").fill("Synthetic GUI fixture")
            page.locator("#libraryNewNotes").fill("Annotation-only fixture; not a biological signal sequence.")
            page.screenshot(path=str(output / "library-region-registration.png"))
            page.locator("#confirmLibraryPart").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("Signal peptide annotation")
            expect(page.locator("#librarySequence")).to_contain_text("ATGGCTGCT")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("1–9 (+)")
            expect(page.locator("#librarySource")).to_contain_text(
                "Extracted Synthetic signal peptide (sig_peptide) from 1–9 (+)")
            page.locator("#libraryAnnotationRows details summary").click()
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("translation")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("MAA")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text(signal_note)
            expect(page.locator("#libraryAnnotationRows")).to_contain_text(signal_note_values[1])
            page.screenshot(path=str(output / "library-region-registered.png"))
            signal_part_id = next(row["id"] for row in library.summary(library_path)["parts"]
                                  if row["label"] == "Signal peptide annotation")
            signal_part = library.detail(library_path, signal_part_id)
            assert signal_part["seq"] == "ATGGCTGCT"
            assert signal_part["source_bytes"] == signal_source.read_bytes()
            assert signal_part["source_hash"] == hashlib.sha256(signal_source.read_bytes()).hexdigest()
            assert signal_part["metadata"]["source_feature"]["parts"] == [[1, 9, 1]]
            assert signal_part["features"][0]["qualifiers"]["translation"] == ["MAA"]
            assert signal_part["features"][0]["qualifiers"]["note"] == signal_note_values
            receipt["annotated_region"] = {"label": "sig_peptide", "sequence": "ATGGCTGCT",
                "source_hash": signal_part["source_hash"],
                "source_hash_preserved": True, "source_interval": "1–9 (+)",
                "library_annotations": "renumbered 1–9 (+)", "source_note_visible": True,
                "qualifier_values_preserved": True}
            expect(page.locator("#libraryParts .library-row")).to_have_count(4)

            page.locator("#libraryParts .library-row").filter(has_text="Signal peptide annotation").click()
            page.locator("#libraryCompareComponent").select_option(target_signal_component["id"])
            page.locator("#libraryCompare").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#sequenceBody")).to_contain_text("letter identity")
            expect(page.locator("#sequenceBody")).to_contain_text("83.3% letter identity")
            expect(page.locator("#sequenceBody")).to_contain_text("5/6 paired columns")
            expect(page.locator("#sequenceBody")).to_contain_text("CCT")
            expect(page.locator("#sequenceBody")).to_contain_text("ATGGCT")
            expect(page.locator("#reference")).to_contain_text("Library / Signal Peptide · Signal peptide annotation")
            page.screenshot(path=str(output / "library-region-comparison.png"))
            receipt["annotated_region_comparison"] = {"viewer": "Sequences alignment",
                "project_component": target_signal_component["label"], "query_sequence": "ATGCCT",
                "library_sequence": "ATGGCTGCT", "identity": "83.3%", "paired_columns": 6,
                "unique_alignment": False, "residue_transfer_available": False,
                "observed_substitution": "position 4: C→G"}
            page.locator("#libraryTab").click()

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
            target_candidate = next(row for row in before["candidates"] if row["id"] != candidate["id"])
            assert target_candidate["id"] != candidate["id"]
            page.locator("#libraryTargetCandidate").select_option(target_candidate["id"])
            page.locator("#libraryComponentLabel").fill("SP from Library")
            page.locator("#libraryUse").click()
            expect(page.locator("#workspace")).to_be_visible()
            expect(page.locator("#identity")).to_contain_text(target_candidate["label"] + " / SP from Library")
            expect(page.locator("#sequenceBody")).to_contain_text("Library adoption")
            updated = project.summary(project_path)
            assert len(updated["components"]) == len(before["components"]) + 1
            added_row = next(row for row in updated["components"] if row["label"] == "SP from Library")
            assert added_row["candidate"] == target_candidate["id"]
            assert len([row for row in updated["components"] if row["candidate"] == candidate["id"]]) == \
                len([row for row in before["components"] if row["candidate"] == candidate["id"]])
            added = project.component_detail(project_path, added_row["id"])
            with project.connection(project_path) as db:
                raw = bytes(db.execute("SELECT bytes FROM source WHERE hash=?", (added["hash"],)).fetchone()[0])
            assert raw == source_path.read_bytes()
            assert updated["library_imports"][-1]["source_hash"] == added["hash"]
            assert updated["library_imports"][-1]["origin"] == "Synthetic replay fixture"
            page.screenshot(path=str(output / "project-reuse-provenance.png"))
            receipt["reuse"] = {"source_candidate": candidate["label"],
                                "target_candidate": target_candidate["label"],
                                "target_candidate_id": target_candidate["id"],
                                "component_id": added_row["id"],
                                "cross_candidate": target_candidate["id"] != candidate["id"],
                                "component": added["label"],
                                "source_bytes_retained": True, "source_hash_linked": True,
                                "origin_and_notes_retained": True}

            page.locator("#libraryTab").click()
            page.locator("#openLibrary").click()
            choose_file(pid, library_path)
            expect(page.locator("#status")).to_have_text("4 parts in local Library.")
            expect(page.locator("#libraryParts .library-row")).to_have_count(4)
            page.locator("#libraryParts .library-row").filter(has_text="Annotated DNA test").click()
            expect(page.locator("#libraryAnnotationCount")).to_have_text("2")
            signal_part_id = next(row["id"] for row in library.summary(library_path)["parts"]
                                  if row["label"] == "Signal peptide annotation")
            reopened_signal = library.detail(library_path, signal_part_id)
            assert reopened_signal["seq"] == "ATGGCTGCT"
            assert reopened_signal["metadata"]["source_feature"]["parts"] == [[1, 9, 1]]
            assert reopened_signal["features"][0]["qualifiers"]["translation"] == ["MAA"]
            assert reopened_signal["features"][0]["qualifiers"]["note"] == signal_note_values
            receipt["reopen"] = ".ail reopened with part, qualifiers and source intact"

            parts_by_name = {row["label"]: row["id"] for row in library.summary(library_path)["parts"]}
            library_part_id = parts_by_name["SP test fixture"]
            linker_part_id = parts_by_name["Linker test fixture"]
            linker_hash = next(row["source_hash"] for row in library.summary(library_path)["parts"]
                               if row["label"] == "Linker test fixture")
            page.locator("#designTab").click()
            expect(page.locator("#designTab")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#libraryWorkspace")).to_be_hidden()
            expect(page.locator("#designWorkspace")).to_be_visible()

            page.locator("#designBase").select_option(signal_precursor_component["id"])
            expect(page.locator("#loadDesignBase")).to_be_enabled()
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Annotated precursor variant")
            page.locator("#designIntent").fill("Synthetic GUI replay only; test annotated DNA translation.")
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designTranslations summary").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MPMA")
            expect(page.locator("#designWarnings")).to_contain_text("Exact translation match")
            expect(page.locator("#designWarnings")).to_contain_text("Synthetic mature region")

            page.locator("#designLibraryPart").select_option(signal_part_id)
            page.locator("#designStart").fill("1")
            page.locator("#designEnd").fill("6")
            page.locator("#replaceLibraryPart").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MAAMA")
            expect(page.locator("#designTranslationRows")).to_contain_text("Synthetic mature region · residues 4–5 · MA")
            expect(page.locator("#designLedger")).to_contain_text("Signal peptide annotation")
            expect(page.locator("#designLedger")).to_contain_text("SHA-256")
            assert page.locator("#designFinalSequence").evaluate(
                "e=>e.textContent.replace(/[\\s\\d]/g,'')") == "ATGGCTGCTATGGCTTAA"
            page.screenshot(path=str(output / "design-signal-region-reuse.png"))
            receipt["annotated_region_design"] = {"base_component": signal_precursor_component["label"],
                "explicit_source_regions": ["sig_peptide 1–6 (+)", "mat_peptide 7–12 (+)"],
                "replace": "signal peptide positions 1–6",
                "result": "ATGGCTGCTATGGCTTAA", "cds_translation": "MAAMA",
                "signal_peptide_translation": "MAA", "mature_peptide": "MA",
                "in_frame_length_change_nt": 3, "library_hash_in_ledger": True}
            page.locator("#designName").fill("Synthetic signal swap")
            page.locator("#designIntent").fill("Replay-only replacement from an explicitly annotated synthetic Library region.")
            page.locator("#designExport").click()
            choose_file(pid, signal_design_fasta)
            expect(page.locator("#status")).to_contain_text("exported")
            assert signal_design_fasta.read_text(encoding="ascii").splitlines()[-1] == "ATGGCTGCTATGGCTTAA"
            expect(page.locator("#designExportGenbank")).to_be_visible()
            page.locator("#designExportGenbank").click()
            choose_file(pid, signal_design_genbank)
            page.wait_for_timeout(300)
            page.screenshot(path=str(output / "design-signal-region-genbank-attempt.png"))
            if not signal_design_genbank.is_file():
                print("Signal GenBank export diagnostic:", json.dumps({
                    "status": page.locator("#status").inner_text(),
                    "files": sorted(item.name for item in root.iterdir()),
                    "button_disabled": page.locator("#designExportGenbank").is_disabled(),
                }, ensure_ascii=False))
            expect(page.locator("#status")).to_contain_text("GenBank")
            exported_signal = imports.parse_file(signal_design_genbank)["records"][0]
            exported_cds = next(feature for feature in exported_signal["features"] if feature["type"] == "CDS")
            exported_signal_peptide = next(feature for feature in exported_signal["features"]
                                           if feature["type"] == "sig_peptide")
            exported_mature_peptide = next(feature for feature in exported_signal["features"]
                                           if feature["type"] == "mat_peptide")
            assert exported_signal["sequence"] == "ATGGCTGCTATGGCTTAA"
            assert exported_cds["translation"] == "MAAMA"
            assert exported_cds["qualifiers"]["translation"] == ["MAAMA"]
            assert exported_signal_peptide["parts"] == [[1, 9, 1]]
            assert exported_signal_peptide["qualifiers"]["translation"] == ["MAA"]
            assert exported_signal_peptide["qualifiers"]["product"] == ["Synthetic signal peptide"]
            assert exported_mature_peptide["parts"] == [[10, 15, 1]]
            assert exported_mature_peptide["qualifiers"]["translation"] == ["MA"]
            assert exported_signal_peptide["qualifiers"]["note"] == signal_note_values
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text("Example A / Synthetic signal swap")
            signal_history = project.summary(project_path)["design_history"][-1]
            assert signal_history["operations"][0]["type"] == "replace"
            assert signal_history["library_replacements"][0]["source_hash"] == signal_part["source_hash"]
            committed_signal = next(row for row in project.summary(project_path)["components"]
                                    if row["label"] == "Synthetic signal swap")
            committed_detail = project.component_detail(project_path, committed_signal["id"])
            assert committed_detail["seq"] == "ATGGCTGCTATGGCTTAA"
            committed_features = {feature["type"]: feature for feature in committed_detail["features"]}
            assert committed_features["CDS"]["translation"] == "MAAMA"
            assert committed_features["sig_peptide"]["parts"] == [[1, 9, 1]]
            assert committed_features["sig_peptide"]["qualifiers"]["translation"] == ["MAA"]
            assert committed_features["sig_peptide"]["qualifiers"]["product"] == ["Synthetic signal peptide"]
            assert committed_features["sig_peptide"]["qualifiers"]["note"] == signal_note_values
            assert committed_features["mat_peptide"]["parts"] == [[10, 15, 1]]
            assert committed_features["mat_peptide"]["qualifiers"]["translation"] == ["MA"]
            receipt["annotated_region_design"].update({"fasta_export": True,
                "genbank_export": {"sequence_and_cds_translation_match": True,
                                   "signal_peptide_translation_recalculated": True,
                                   "source_qualifiers_retained": True,
                                   "library_feature_transferred": True,
                                   "sha256": hashlib.sha256(signal_design_genbank.read_bytes()).hexdigest()},
                "project_commit": {"component_id": committed_signal["id"],
                                   "cds_translation": committed_features["CDS"]["translation"],
                                   "signal_peptide_translation": committed_features["sig_peptide"]["qualifiers"]["translation"],
                                   "mature_peptide_translation": committed_features["mat_peptide"]["qualifiers"]["translation"],
                                   "translation_matches_cds_coordinates": True},
                "feature_coordinates_preserved": True,
                "history_source_hash": signal_history["library_replacements"][0]["source_hash"]})
            page.screenshot(path=str(output / "design-signal-region-committed.png"))
            page.locator("#designTab").click()
            expect(page.locator("#designWorkspace")).to_be_visible()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option(precursor["id"])
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Annotated precursor variant")
            page.locator("#designIntent").fill("Synthetic GUI replay only; test annotated DNA translation.")
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designTranslations summary").click()
            expect(page.locator("#designTranslationRows")).to_contain_text("MPMA")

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
            expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate")
            dna_history = project.summary(project_path)["design_history"][-1]
            assert dna_history["validation"]["aa_matches"][0]["component"] == "Peptide"
            receipt["dna_design"] = {"base": "ATGCCTATGGCTTAA", "designed": "ATGCATATGGCTTAA",
                "translation": "MHMA", "mature_peptide_match": "MA", "frameshift_warning": True,
                "internal_stop_warning": True, "fasta_export": True}

            page.locator("#designTab").click()
            expect(page.locator("#designTab")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#designWorkspace")).to_be_visible()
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
            expect(page.locator("#designValue")).to_be_empty()
            expect(page.locator("#designReason")).to_be_empty()
            expect(page.locator("#designLedger")).to_contain_text("A → G")
            expect(page.locator("#designLedger .design-diff-before")).to_have_text("A")
            expect(page.locator("#designLedger .design-diff-after")).to_have_text("G")
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            page.evaluate("""() => {
              const bridge = window.pywebview.api;
              window.designPreviewOriginal = bridge.design_preview;
              window.designPreviewCalls = 0;
              bridge.design_preview = async (...args) => {
                window.designPreviewCalls++;
                return window.designPreviewOriginal(...args);
              };
            }""")
            page.locator("#designStart").fill("99")
            page.locator("#designEnd").fill("99")
            page.locator("#designValue").fill("F")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#status")).to_contain_text("valid range within the current sequence")
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            assert page.evaluate("window.designPreviewCalls") == 0
            page.evaluate("""() => {
              window.pywebview.api.design_preview = window.designPreviewOriginal;
              delete window.designPreviewOriginal;
              delete window.designPreviewCalls;
            }""")
            page.locator("#redoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MG")
            expect(page.locator("#redoDesignEdit")).to_be_disabled()
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            expect(page.locator("#redoDesignEdit")).to_be_enabled()
            page.locator("#designLibraryPosition").fill("2")
            page.locator("#insertLibraryPart").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MGA")
            expect(page.locator("#designEnd")).to_be_empty()
            expect(page.locator("#designValue")).to_be_empty()
            expect(page.locator("#designReason")).to_be_empty()
            expect(page.locator("#designLedger")).to_contain_text("SHA-256")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "2")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", "2")
            expect(page.locator("#designLatestEdit .design-edit-context mark")).to_have_text("G")
            expect(page.locator("#redoDesignEdit")).to_be_disabled()
            expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text(
                "Source boundary before position 2")
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            page.locator("#designLibraryPosition").fill("3")
            page.locator("#insertLibraryPart").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MAG")
            expect(page.locator("#designEnd")).to_be_empty()
            expect(page.locator("#designValue")).to_be_empty()
            expect(page.locator("#designReason")).to_be_empty()
            expect(page.locator("#designLedger")).to_contain_text("SHA-256")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "3")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", "3")
            expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text(
                "Source boundary after position 2")
            expect(page.locator("#designLatestEdit .design-edit-context mark")).to_have_text("G")
            page.screenshot(path=str(output / "library-insert-end-boundary.png"))
            receipt["library_insert_boundary"] = {
                "interior_boundary": "before position 2",
                "terminal_boundary": "after position 2",
                "library_source_hash_visible": True,
                "inserted_part_highlight_and_final_sequence_match": True,
            }
            page.locator("#undoDesignEdit").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MA")
            page.locator("#designLibraryPosition").fill("2")
            page.locator("#insertLibraryPart").click()
            expect(page.locator("#designFinalSequence")).to_contain_text("MGA")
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

            deletion_fasta = Path(temporary) / "Mature region deletion.fna"
            page.locator("#designTab").click()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option(precursor["id"])
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Annotated mature region deletion")
            page.locator("#designIntent").fill("Replay-only in-frame deletion within an annotated mature peptide.")
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designOperation").select_option("delete")
            page.locator("#designStart").fill("10")
            page.locator("#designEnd").fill("12")
            page.locator("#designReason").fill("Replay-only deletion of one annotated codon.")
            page.locator("#applyDesignEdit").click()
            page.wait_for_function(
                "() => document.querySelector('#designFinalSequence').textContent.replace(/[\\s\\d]/g,'') === 'ATGCCTATGTAA'",
                timeout=10000)
            deleted_preview = page.locator("#designFinalSequence").evaluate("e=>e.textContent.replace(/[\\s\\d]/g,'')")
            assert deleted_preview == "ATGCCTATGTAA", {
                "sequence": deleted_preview, "operation": page.locator("#designOperation").input_value(),
                "start": page.locator("#designStart").input_value(), "end": page.locator("#designEnd").input_value(),
                "ledger": page.locator("#designLedger").inner_text(),
                "warnings": page.locator("#designWarnings").inner_text(), "status": page.locator("#status").inner_text(),
            }
            expect(page.locator("#designTranslationRows")).to_contain_text("Example precursor · MPM")
            expect(page.locator("#designTranslationRows")).to_contain_text("Example mature peptide · residues 3–3 · M")
            expect(page.locator("#designLedger .design-diff-before")).to_have_text("GCT")
            expect(page.locator("#designLedger .design-diff-after")).to_have_text("∅")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-operation", "delete")
            expect(page.locator("#designLatestEdit .design-deletion-marker")).to_have_text("∅")
            page.screenshot(path=str(output / "design-mature-region-deletion.png"))
            page.locator("#designExport").click()
            choose_file(pid, deletion_fasta)
            expect(page.locator("#status")).to_contain_text("exported")
            exported = "".join(line.strip() for line in deletion_fasta.read_text(encoding="ascii").splitlines()
                                if not line.startswith(">"))
            assert exported == "ATGCCTATGTAA"
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text("Example A / Annotated mature region deletion")
            expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate")
            committed = project.summary(project_path)
            deletion_id = committed["state"]["component"]
            deletion_component = project.component_detail(project_path, deletion_id)
            assert deletion_component["seq"] == exported
            deletion_features = {row["type"]: row for row in deletion_component["features"]}
            assert deletion_features["CDS"]["parts"] == [[1, 12, 1]]
            assert deletion_features["CDS"]["translation"] == "MPM"
            assert deletion_features["mat_peptide"]["parts"] == [[7, 9, 1]]
            deletion_history = next(row for row in committed["design_history"] if row["component"] == deletion_id)
            assert deletion_history["intent"] == "Replay-only in-frame deletion within an annotated mature peptide."
            assert deletion_history["validation"]["frameshift_warnings"] == []
            receipt["mature_peptide_deletion"] = {
                "input": "ATGCCTATGGCTTAA", "deleted_positions": [10, 12],
                "deleted_codon": "GCT", "output": exported, "cds_translation": "MPM",
                "mature_translation": "M", "cds_parts": deletion_features["CDS"]["parts"],
                "mature_parts": deletion_features["mat_peptide"]["parts"],
                "fasta_matches": True, "frameshift_warnings": [], "intent_saved": True}

            terminal_delete_fasta = Path(temporary) / "Terminal residue deletion.faa"
            page.locator("#designTab").click()
            expect(page.locator("#designWorkspace")).to_be_visible()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option(component["id"])
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Terminal residue deletion")
            page.locator("#designIntent").fill("Synthetic replay only; verify last-residue deletion and export.")
            page.locator("#designCandidate").select_option(candidate["id"])
            page.locator("#designOperation").select_option("delete")
            page.locator("#designStart").fill("2")
            page.locator("#designEnd").fill("2")
            page.locator("#designReason").fill("Synthetic deletion of the terminal residue.")
            page.locator("#applyDesignEdit").click()
            page.wait_for_function(
                "() => document.querySelector('#designFinalSequence').textContent.replace(/[\\s\\d]/g,'') === 'M'",
                timeout=10000)
            assert page.locator("#designFinalSequence").evaluate(
                "e=>e.textContent.replace(/[\\s\\d]/g,'')") == "M"
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-operation", "delete")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "2")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", "2")
            expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text("Source position 2")
            expect(page.locator("#designLatestEdit .design-diff-before")).to_have_text("A")
            expect(page.locator("#designLatestEdit .design-diff-after")).to_have_text("∅")
            expect(page.locator("#designLatestEdit .design-edit-context")).to_have_text("M∅")
            page.screenshot(path=str(output / "design-terminal-deletion.png"))
            page.locator("#designExport").click()
            choose_file(pid, terminal_delete_fasta)
            expect(page.locator("#status")).to_contain_text("exported")
            terminal_export = "".join(line.strip() for line in terminal_delete_fasta.read_text(encoding="ascii").splitlines()
                                        if not line.startswith(">"))
            assert terminal_export == "M"
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text("Example A / Terminal residue deletion")
            expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate")
            terminal_saved = project.summary(project_path)
            terminal_component_id = terminal_saved["state"]["component"]
            assert project.component_detail(project_path, terminal_component_id)["seq"] == terminal_export
            terminal_history = terminal_saved["design_history"][-1]
            assert terminal_history["intent"] == "Synthetic replay only; verify last-residue deletion and export."
            receipt["terminal_residue_deletion"] = {
                "source_position": 2, "deletion_marker_visible": True,
                "export_matches_project_component": True, "history_and_intent_retained": True}
            assert not receipt["errors"], receipt["errors"]

        def exercise_snapgene(page, pid):
            page.on("pageerror", lambda error: receipt["errors"].append(str(error)))
            page.wait_for_load_state("load")
            expect(page.locator("#identity")).to_contain_text("Example A / Peptide")
            sample_path, sample_packet = snapgene_inputs["sample-d.dna"]
            circular_path, circular_packet = snapgene_inputs["looped_feature.dna"]
            sample_record = sample_packet["records"][0]
            circular_record = circular_packet["records"][0]
            circular_design_workflow = {}

            page.locator("#libraryTab").click()
            page.locator("#newLibrary").click()
            choose_file(pid, snapgene_library_path)
            expect(page.locator("#libraryWorkspace")).to_have_class("has-library")

            page.locator("#projectTab").click()
            expect(page.locator("#projectTab")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#projectActions")).to_be_visible()
            expect(page.locator("#import")).to_be_visible()
            page.locator("#import").click()
            page.locator("#inputKind").select_option("DNA")
            page.locator("#chooseFile").click()
            choose_file(pid, sample_path)
            expect(page.locator("#preview")).to_contain_text("sample-d.dna")
            page.locator("#preview details summary").click()
            expect(page.locator("#preview")).to_contain_text("FeatureB")
            expect(page.locator("#preview")).to_contain_text("FeatureA")
            page.locator('#preview input[data-field="candidate"]').fill("Biopython SnapGene fixture")
            page.locator("#confirm").click()
            expect(page.locator("#importDialog")).not_to_be_visible()
            project_after_import = project.summary(snapgene_project_path)
            project_component = next(row for row in project_after_import["components"]
                                     if row["label"] == "sample-d" and row["kind"] == "DNA")
            sample_candidate = next(row for row in project_after_import["candidates"]
                                    if row["id"] == project_component["candidate"])
            assert sample_candidate["label"] == "Biopython SnapGene fixture"
            project_sample = project.component_detail(snapgene_project_path, project_component["id"])
            assert project_sample["seq"] == sample_record["sequence"]
            assert project_sample["features"] == sample_record["features"]
            assert project_sample["topology"] == "linear"
            assert project_sample["hash"] == sample_packet["sha"]

            page.locator("#libraryTab").click()
            page.locator("#libraryImport").click()
            page.locator("#libraryFastaKind").select_option("DNA")
            page.locator("#chooseLibraryFile").click()
            choose_file(pid, sample_path)
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("DNA · 1000 nt · 4 source annotations · linear")
            page.locator("#libraryNewName").fill("SnapGene sample-D")
            page.locator("#libraryNewCategory").fill("Annotated DNA")
            page.locator("#libraryNewOrigin").fill("Biopython public test fixture")
            page.locator("#libraryNewNotes").fill("Parser fixture only; no biological interpretation.")
            page.locator("#confirmLibraryPart").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("SnapGene sample-D")
            expect(page.locator("#libraryAnnotationCount")).to_have_text("4")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("FeatureB")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("500–700")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("FeatureA")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("50–150")
            page.screenshot(path=str(output / "snapgene-library-annotated-dna.png"))

            library_parts = {row["label"]: row["id"] for row in library.summary(snapgene_library_path)["parts"]}
            sample_part_id = library_parts["SnapGene sample-D"]
            sample_part = library.detail(snapgene_library_path, sample_part_id)
            assert sample_part["seq"] == sample_record["sequence"]
            assert sample_part["features"] == sample_record["features"]
            assert sample_part["topology"] == "linear"
            assert sample_part["source_bytes"] == sample_path.read_bytes()
            assert sample_part["source_hash"] == sample_packet["sha"]

            page.locator("#libraryImport").click()
            page.locator("#libraryFastaKind").select_option("DNA")
            page.locator("#chooseLibraryFile").click()
            choose_file(pid, circular_path)
            expect(page.locator("#libraryRegisterPreview")).to_contain_text("DNA · 10 nt · 1 source annotations · circular")
            page.locator("#libraryNewName").fill("Circular origin fixture")
            page.locator("#libraryNewCategory").fill("Circular test sequence")
            page.locator("#libraryNewOrigin").fill("Biopython public test fixture")
            page.locator("#libraryNewNotes").fill("Origin-spanning parser boundary only.")
            page.locator("#confirmLibraryPart").click()
            expect(page.locator("#libraryPartTitle")).to_have_text("Circular origin fixture")
            expect(page.locator("#libraryPartKind")).to_contain_text("Circular test sequence")
            expect(page.locator("#libraryFacts")).to_contain_text("circular")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("3–10, 1–2")
            circular_part_id = next(row["id"] for row in library.summary(snapgene_library_path)["parts"]
                                    if row["label"] == "Circular origin fixture")
            circular_part = library.detail(snapgene_library_path, circular_part_id)
            assert circular_part["seq"] == circular_record["sequence"]
            assert circular_part["features"] == circular_record["features"]
            assert circular_part["topology"] == "circular"
            assert circular_part["source_bytes"] == circular_path.read_bytes()
            assert circular_part["source_hash"] == circular_packet["sha"]

            page.locator("#openLibrary").click()
            choose_file(pid, snapgene_library_path)
            expect(page.locator("#libraryParts .library-row")).to_have_count(2)
            page.locator("#libraryParts .library-row").filter(has_text="Circular origin fixture").click()
            expect(page.locator("#libraryFacts")).to_contain_text("circular")
            expect(page.locator("#libraryAnnotationRows")).to_contain_text("3–10, 1–2")
            page.screenshot(path=str(output / "snapgene-library-circular-boundary.png"))

            circular_design_sequence = circular_record["sequence"][:4] + "A" + circular_record["sequence"][4:]
            circular_design_intent = "Replay-only insertion within the first origin-spanning feature part."
            circular_design_genbank = Path(temporary) / "SnapGene circular variant.gb"
            page.locator("#designTab").click()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option("library:" + circular_part_id)
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Circular origin variant")
            page.locator("#designIntent").fill(circular_design_intent)
            page.locator("#designCandidate").select_option(sample_candidate["id"])
            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill("5")
            page.locator("#designValue").fill("A")
            page.locator("#designReason").fill("Replay-only insertion within the first compound-feature part.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLedger")).to_contain_text("∅ → A")
            circular_design_display = page.locator("#designFinalSequence").evaluate(
                "e=>e.textContent.replace(/[\\s\\d]/g,'')")
            assert circular_design_display == circular_design_sequence
            page.screenshot(path=str(output / "snapgene-circular-design-difference.png"))
            page.locator("#designExportGenbank").click()
            choose_file(pid, circular_design_genbank)
            expect(page.locator("#status")).to_contain_text("GenBank")
            circular_design_packet = imports.parse_file(circular_design_genbank)
            circular_design_record = circular_design_packet["records"][0]
            circular_design_feature = circular_design_record["features"][0]
            assert circular_design_record["sequence"] == circular_design_sequence
            assert circular_design_record["topology"] == "circular"
            assert circular_design_feature["parts"] == [[3, 11, None], [1, 2, None]]
            assert circular_design_feature["ordered"] is True
            assert circular_design_feature["snapgene_direction"] == "unspecified"
            assert any("GenBank location syntax cannot express that state exactly" in note
                       for note in circular_design_feature["qualifiers"].get("note", []))
            standard_circular_design = SeqIO.read(circular_design_genbank, "genbank")
            normalized_comment = " ".join(standard_circular_design.annotations["comment"].split())
            assert f"Base source SHA-256: {circular_packet['sha']}" in normalized_comment
            assert f"Design intent: {circular_design_intent}" in normalized_comment

            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text(
                "Biopython SnapGene fixture / Circular origin variant")
            circular_project = project.summary(snapgene_project_path)
            circular_component_id = circular_project["state"]["component"]
            circular_component = project.component_detail(snapgene_project_path, circular_component_id)
            assert circular_component["seq"] == circular_design_sequence
            assert circular_component["features"][0]["parts"] == [[3, 11, None], [1, 2, None]]
            assert circular_component["topology"] == "circular"
            circular_history = next(row for row in circular_project["design_history"]
                                    if row["component"] == circular_component_id)
            assert circular_history["base_hash"] == circular_packet["sha"]
            assert circular_history["intent"] == circular_design_intent
            circular_design_workflow = {
                "source_hash": circular_packet["sha"],
                "operation": {"type": "insert", "before_position": 5, "base": "A"},
                "feature_parts_after_roundtrip": circular_design_feature["parts"],
                "strand": {"source": circular_record["features"][0]["parts"][0][2],
                           "roundtrip": circular_design_feature["parts"][0][2],
                           "direction_warning_visible_in_genbank": True},
                "topology": circular_design_record["topology"],
                "source_hash_and_intent_in_comment": True,
                "genbank_sha256": circular_design_packet["sha"],
                "project_commit": True,
            }
            page.locator("#libraryTab").click()

            page.locator("#libraryParts .library-row").filter(has_text="SnapGene sample-D").click()
            page.locator("#libraryCompareComponent").select_option(project_component["id"])
            expect(page.locator("#libraryCompare")).to_be_enabled()
            page.locator("#libraryCompare").click()
            page.wait_for_timeout(300)
            page.screenshot(path=str(output / "snapgene-library-project-comparison-attempt.png"))
            comparison_text = page.locator("#sequenceBody").inner_text()
            if "100.0% letter identity" not in comparison_text:
                print("SnapGene comparison diagnostic:", json.dumps({
                    "status": page.locator("#status").inner_text(),
                    "identity": page.locator("#identity").inner_text(),
                    "sequence": comparison_text,
                    "reference": page.locator("#reference").input_value(),
                    "view": page.evaluate("({component:view.component, reference:view.reference, alignRecords:view.alignRecords, detail:detail?.id, ref:reference?.id, aligned:Boolean(alignment)})"),
                }, ensure_ascii=False))
            expect(page.locator("#sequenceBody")).to_contain_text("100.0% letter identity")
            expect(page.locator("#reference")).to_contain_text("Library / Annotated DNA · SnapGene sample-D")
            page.screenshot(path=str(output / "snapgene-library-project-comparison.png"))

            page.locator("#libraryTab").click()
            page.locator("#libraryParts .library-row").filter(has_text="SnapGene sample-D").click()
            page.locator("#libraryTargetCandidate").select_option(sample_candidate["id"])
            page.locator("#libraryComponentLabel").fill("SnapGene DNA from Library")
            component_count_before_reuse = len(project.summary(snapgene_project_path)["components"])
            page.locator("#libraryUse").click()
            expect(page.locator("#identity")).to_contain_text("Biopython SnapGene fixture / SnapGene DNA from Library")
            reused_project = project.summary(snapgene_project_path)
            assert len(reused_project["components"]) == component_count_before_reuse + 1
            reused_component_id = reused_project["state"]["component"]
            reused_component = project.component_detail(snapgene_project_path, reused_component_id)
            assert reused_component["seq"] == sample_record["sequence"]
            assert reused_component["features"] == sample_record["features"]
            assert reused_component["topology"] == "linear"
            assert reused_component["hash"] == sample_packet["sha"]
            with project.connection(snapgene_project_path) as db:
                retained = bytes(db.execute("SELECT bytes FROM source WHERE hash=?",
                                            (sample_packet["sha"],)).fetchone()[0])
            assert retained == sample_path.read_bytes()
            assert reused_project["library_imports"][-1]["source_hash"] == sample_packet["sha"]
            page.screenshot(path=str(output / "snapgene-library-reuse.png"))

            insertion_position = 201
            inserted_base = "A"
            designed_sequence = sample_record["sequence"][:200] + inserted_base + sample_record["sequence"][200:]
            design_fasta = Path(temporary) / "SnapGene designed sequence.fna"
            design_genbank = Path(temporary) / "SnapGene designed sequence.gb"
            page.locator("#designTab").click()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option("library:" + sample_part_id)
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("SnapGene sample-D variant")
            page.locator("#designIntent").fill("Replay-only insertion between positions 200 and 201; no biological interpretation.")
            page.locator("#designCandidate").select_option(sample_candidate["id"])
            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill(str(insertion_position))
            page.locator("#designValue").fill(inserted_base)
            page.locator("#designReason").fill("Replay-only one-base insertion before original position 201.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLedger")).to_contain_text(f"∅ → {inserted_base}")
            expect(page.locator("#designLedger .design-diff-before")).to_have_text("∅")
            expect(page.locator("#designLedger .design-diff-after")).to_have_text(inserted_base)
            expect(page.locator("#designLatestEdit")).to_be_visible()
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-operation", "insert")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", str(insertion_position))
            expect(page.locator("#designLatestEdit .design-diff-after")).to_have_text(inserted_base)
            expect(page.locator("#designLatestEdit .design-edit-context mark")).to_have_text(inserted_base)
            actual_design = page.locator("#designFinalSequence").evaluate("e=>e.textContent.replace(/[\\s\\d]/g,'')")
            assert actual_design == designed_sequence
            page.screenshot(path=str(output / "snapgene-design-difference.png"))
            page.locator("#designExport").click()
            choose_file(pid, design_fasta)
            expect(page.locator("#status")).to_contain_text("exported")
            exported_sequence = "".join(line.strip() for line in design_fasta.read_text(encoding="ascii").splitlines()
                                         if not line.startswith(">"))
            assert exported_sequence == designed_sequence
            expect(page.locator("#designExportGenbank")).to_be_visible()
            page.locator("#designExportGenbank").click()
            choose_file(pid, design_genbank)
            expect(page.locator("#status")).to_contain_text("GenBank")
            genbank_packet = imports.parse_file(design_genbank)
            genbank_record = genbank_packet["records"][0]
            assert genbank_record["sequence"] == designed_sequence
            assert genbank_record["topology"] == sample_record["topology"]
            assert len(genbank_record["features"]) == len(sample_record["features"])
            source_features = {row["label"]: row for row in sample_record["features"]}
            exported_features = {row["label"]: row for row in genbank_record["features"]}
            for feature_label, source_feature in source_features.items():
                exported_feature = exported_features[feature_label]
                assert exported_feature["type"] == source_feature["type"]
                for key, values in (source_feature.get("qualifiers") or {}).items():
                    actual_values = exported_feature["qualifiers"][key]
                    direction = source_feature.get("snapgene_direction")
                    if key == "note" and direction in {"both", "unspecified"}:
                        assert actual_values[:len(values)] == values
                        assert any("GenBank location syntax cannot express that state exactly" in note
                                   for note in actual_values)
                    else:
                        assert actual_values == values
                direction = source_feature.get("snapgene_direction")
                if direction:
                    assert exported_feature["snapgene_direction"] == direction
            standard_record = SeqIO.read(design_genbank, "genbank")
            normalized_comment = " ".join(standard_record.annotations["comment"].split())
            assert f"Base source SHA-256: {sample_packet['sha']}" in normalized_comment
            assert ("Design intent: Replay-only insertion between positions 200 and 201; no biological interpretation."
                    in normalized_comment)
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text(
                "Biopython SnapGene fixture / SnapGene sample-D variant")
            expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate")
            committed = project.summary(snapgene_project_path)
            designed_component_id = committed["state"]["component"]
            designed_component = project.component_detail(snapgene_project_path, designed_component_id)
            assert designed_component["seq"] == designed_sequence
            designed_features = {row["label"]: row for row in designed_component["features"]}
            assert designed_features["FeatureA"]["parts"] == [[50, 150, 1]]
            assert designed_features["FeatureB"]["parts"] == [[501, 701, None]]
            assert designed_features["FeatureC"]["parts"] == [[702, 721, None]]
            assert designed_features["SampleFeatureD"]["parts"] == [[722, 741, None]]
            genbank_features = {row["label"]: row for row in genbank_record["features"]}
            assert {key: row["parts"] for key, row in genbank_features.items()} == {
                key: row["parts"] for key, row in designed_features.items()}
            design_history = next(row for row in committed["design_history"]
                                  if row["component"] == designed_component_id)
            assert design_history["base_dataset"] == "Library"
            assert design_history["base_hash"] == sample_packet["sha"]
            assert design_history["intent"] == (
                "Replay-only insertion between positions 200 and 201; no biological interpretation.")
            assert design_history["candidate"] == sample_candidate["label"]
            assert design_history["operations"][0]["start"] == insertion_position
            page.screenshot(path=str(output / "snapgene-design-added-to-project.png"))
            receipt["snapgene_workflow"] = {
                "source": {"filename": sample_path.name, "bytes": len(sample_packet["raw"]),
                           "sha256": sample_packet["sha"], "length": len(sample_record["sequence"]),
                           "topology": sample_record["topology"], "feature_count": len(sample_record["features"])},
                "project_import": {"sequence_features_topology_source_hash_match": True},
                "library_registration": {"annotations_retained": True, "source_bytes_retained": True,
                                          "source_hash": sample_part["source_hash"], "reopened": True},
                "comparison": {"viewer": "existing Sequences alignment", "identity": "100%"},
                "reuse": {"explicit_candidate": sample_candidate["label"], "features_retained": True,
                          "source_hash_linked": True},
                "design": {"base_dataset": "Library", "operation": "insert", "position": insertion_position,
                           "inserted": inserted_base, "feature_coordinates_shifted_and_retained": True,
                           "committed_to_candidate": sample_candidate["label"],
                           "intent_and_base_hash_retained": True},
                "delivery": {"fasta": {"length": len(exported_sequence),
                                         "sequence_sha256": hashlib.sha256(exported_sequence.encode("ascii")).hexdigest(),
                                         "matches_designed_sequence": True},
                             "genbank": {"sequence_features_topology_roundtrip": True,
                                         "source_hash_and_design_intent_in_comment": True,
                                         "sha256": genbank_packet["sha"]}},
                "circular_boundary": {"filename": circular_path.name, "sha256": circular_packet["sha"],
                                      "topology": circular_part["topology"],
                                      "feature_parts": circular_part["features"][0]["parts"],
                                      "source_bytes_retained": True},
                "circular_design": circular_design_workflow,
            }
            origin_insert = next(base for base in "ACGT" if base != circular_record["sequence"][0])
            origin_sequence = origin_insert + circular_record["sequence"]
            origin_intent = "Replay-only insertion before the first base of an origin-spanning circular feature."
            origin_genbank = Path(temporary) / "SnapGene circular origin insertion.gb"
            page.locator("#designTab").click()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option("library:" + circular_part_id)
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Circular origin seam insertion")
            page.locator("#designIntent").fill(origin_intent)
            page.locator("#designCandidate").select_option(sample_candidate["id"])
            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill("1")
            page.locator("#designValue").fill(origin_insert)
            page.locator("#designReason").fill("Replay-only insertion at the circular sequence origin.")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "1")
            assert page.locator("#designFinalSequence").evaluate(
                "e=>e.textContent.replace(/[\\s\\d]/g,'')") == origin_sequence
            page.screenshot(path=str(output / "snapgene-circular-origin-insert-design.png"))
            page.locator("#designExportGenbank").click()
            choose_file(pid, origin_genbank)
            expect(page.locator("#status")).to_contain_text("GenBank")
            origin_packet = imports.parse_file(origin_genbank)
            origin_record = origin_packet["records"][0]
            origin_feature = origin_record["features"][0]
            assert origin_record["sequence"] == origin_sequence
            assert origin_record["topology"] == "circular"
            assert origin_feature["parts"] == [[4, 11, None], [1, 3, None]], {
                "feature": origin_feature,
                "base_topology": page.evaluate("view.designDraft.base.topology"),
                "base_parts": page.evaluate("view.designDraft.base.features[0].parts"),
            }
            assert origin_feature["snapgene_direction"] == "unspecified"
            assert any("GenBank location syntax cannot express that state exactly" in note
                       for note in origin_feature["qualifiers"].get("note", []))
            standard_origin_record = SeqIO.read(origin_genbank, "genbank")
            normalized_origin_comment = " ".join(standard_origin_record.annotations["comment"].split())
            assert f"Base source SHA-256: {circular_packet['sha']}" in normalized_origin_comment
            assert f"Design intent: {origin_intent}" in normalized_origin_comment
            page.locator("#designAdd").click()
            expect(page.locator("#identity")).to_contain_text(
                "Biopython SnapGene fixture / Circular origin seam insertion")
            expect(page.locator("#status")).to_contain_text("Design added to the chosen candidate")
            origin_project = project.summary(snapgene_project_path)
            origin_component_id = origin_project["state"]["component"]
            origin_component = project.component_detail(snapgene_project_path, origin_component_id)
            assert origin_component["seq"] == origin_sequence
            assert origin_component["topology"] == "circular"
            assert origin_component["features"][0]["parts"] == origin_feature["parts"]
            origin_history = next(row for row in origin_project["design_history"]
                                  if row["component"] == origin_component_id)
            assert origin_history["base_hash"] == circular_packet["sha"]
            assert origin_history["intent"] == origin_intent
            receipt["snapgene_workflow"]["circular_seam_design"] = {
                "operation": {"type": "insert", "before_position": 1, "base": origin_insert},
                "sequence_match": True, "feature_parts_after_roundtrip": origin_feature["parts"],
                "unspecified_direction_and_topology_retained": True,
                "source_hash_and_intent_in_comment": True,
                "project_commit": True, "genbank_sha256": origin_packet["sha"],
            }
            page.locator("#designTab").click()
            page.locator("#newDesign").click()
            page.locator("#designBase").select_option("library:" + sample_part_id)
            page.locator("#loadDesignBase").click()
            expect(page.locator("#designForm")).to_be_visible()
            page.locator("#designName").fill("Coordinate mapping boundary check")
            page.locator("#designIntent").fill("Synthetic coordinate mapping verification only.")
            page.locator("#designCandidate").select_option(sample_candidate["id"])
            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill(str(insertion_position))
            page.locator("#designValue").fill(inserted_base)
            page.locator("#applyDesignEdit").click()
            original_base = sample_record["sequence"][insertion_position - 1]
            replacement_base = next(base for base in "ACGT" if base != original_base)
            page.locator("#designOperation").select_option("replace")
            page.locator("#designStart").fill(str(insertion_position + 1))
            page.locator("#designEnd").fill(str(insertion_position + 1))
            page.locator("#designValue").fill(replacement_base)
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", str(insertion_position + 1))
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", str(insertion_position))
            page.screenshot(path=str(output / "latest-edit-coordinate-mapped.png"))
            page.locator("#designStart").fill(str(insertion_position))
            page.locator("#designEnd").fill(str(insertion_position))
            page.locator("#designValue").fill("C")
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", str(insertion_position))
            assert page.locator("#designLatestEdit").get_attribute("data-base-position") is None
            expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text(
                "Source position unavailable after prior edits")
            page.screenshot(path=str(output / "latest-edit-coordinate-unavailable.png"))
            page.locator("#projectTab").click()
            page.locator("#themeToggle").click()
            expect(page.locator("html")).to_have_attribute("data-theme", "dark")
            page.locator("#designTab").click()
            expect(page.locator("#designLatestEdit")).to_contain_text(
                "Source position unavailable after prior edits")
            page.screenshot(path=str(output / "latest-edit-coordinate-dark.png"))
            receipt["latest_edit_coordinate_mapping"] = {
                "post_insertion_original_base_position": insertion_position,
                "inserted_base_has_no_base_position": True,
                "no_coordinate_inference_for_inserted_base": True,
                "dark_theme_displayed": True,
            }

            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#resetDesignEdits").click()
            start_insert = next(base for base in "ACGT" if base != sample_record["sequence"][0])
            page.locator("#designOperation").select_option("insert")
            page.locator("#designStart").fill("1")
            page.locator("#designValue").fill(start_insert)
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "1")
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", "1")
            expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text(
                "Source boundary before position 1")
            expect(page.locator("#designLatestEdit .design-edit-context mark")).to_have_text(start_insert)
            assert page.locator("#designFinalSequence").evaluate(
                "e=>e.textContent.replace(/[\\s\\d]/g,'')") == start_insert + sample_record["sequence"]
            page.screenshot(path=str(output / "latest-edit-start-boundary.png"))

            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#resetDesignEdits").click()
            end_insert = next(base for base in "ACGT" if base != sample_record["sequence"][-1])
            sequence_length = len(sample_record["sequence"])
            page.locator("#designStart").fill(str(sequence_length + 1))
            page.locator("#designValue").fill(end_insert)
            page.locator("#applyDesignEdit").click()
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", str(sequence_length + 1))
            expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", str(sequence_length + 1))
            expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text(
                f"Source boundary after position {sequence_length}")
            expect(page.locator("#designLatestEdit .design-edit-context mark")).to_have_text(end_insert)
            assert page.locator("#designFinalSequence").evaluate(
                "e=>e.textContent.replace(/[\\s\\d]/g,'')") == sample_record["sequence"] + end_insert
            page.screenshot(path=str(output / "latest-edit-end-boundary.png"))
            receipt["latest_edit_coordinate_mapping"].update({
                "start_boundary": "before position 1",
                "end_boundary": f"after position {sequence_length}",
                "inserted_base_highlight_and_result_sequence_match": True,
            })
            assert not receipt["errors"], receipt["errors"]

        if snapgene_only:
            if snapgene_inputs is None:
                raise ValueError("The isolated SnapGene replay requires --snapgene-directory.")
            snapgene_result = run(snapgene_project_path, output, False, executable, exercise_snapgene,
                                  window_size=(820, 600))
            receipt["snapgene_source_replay"] = snapgene_result
            assert not snapgene_result["errors"], snapgene_result["errors"]
            assert "snapgene_workflow" in receipt
            receipt["pass"] = True
            (output / "library-replay.json").write_text(json.dumps(receipt, indent=2), encoding="utf-8")
            return receipt

        try:
            result = run(project_path, output, False, executable, exercise, window_size=(820, 600))
            receipt.update(result)
            assert not receipt["errors"], receipt["errors"]
            def resume(page, pid):
                page.on("pageerror", lambda error: receipt["errors"].append(str(error)))
                expect(page.locator("#identity")).to_contain_text("Example A / Terminal residue deletion")
                signal_commit = receipt["annotated_region_design"]["project_commit"]
                signal_after_restart = project.component_detail(project_path, signal_commit["component_id"])
                signal_features = {feature["type"]: feature for feature in signal_after_restart["features"]}
                assert signal_after_restart["seq"] == "ATGGCTGCTATGGCTTAA"
                assert signal_features["CDS"]["translation"] == "MAAMA"
                assert signal_features["sig_peptide"]["qualifiers"]["translation"] == ["MAA"]
                assert signal_features["sig_peptide"]["qualifiers"]["product"] == ["Synthetic signal peptide"]
                assert signal_features["mat_peptide"]["parts"] == [[10, 15, 1]]
                assert signal_features["mat_peptide"]["qualifiers"]["translation"] == ["MA"]
                receipt["annotated_region_design"]["after_process_restart"] = {
                    "cds_translation": signal_features["CDS"]["translation"],
                    "signal_peptide_translation": signal_features["sig_peptide"]["qualifiers"]["translation"],
                    "mature_peptide_translation": signal_features["mat_peptide"]["qualifiers"]["translation"],
                    "sequence_and_translation_restored": True,
                }
                reuse=receipt["reuse"]
                reused_row=page.locator(
                    f'.candidate[data-key="{reuse["target_candidate_id"]}"] '
                    f'.component-row[data-key="{reuse["component_id"]}"]')
                expect(reused_row).to_be_visible()
                expect(reused_row).to_contain_text("SP from Library")
                page.locator("#designTab").click()
                expect(page.locator("#designForm")).to_be_visible()
                expect(page.locator("#designName")).to_have_value("Terminal residue deletion")
                assert page.locator("#designFinalSequence").evaluate(
                    "e=>e.textContent.replace(/[\\s\\d]/g,'')") == "M"
                expect(page.locator("#designLatestEdit")).to_have_attribute("data-operation", "delete")
                expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "2")
                expect(page.locator("#designLatestEdit")).to_have_attribute("data-base-position", "2")
                expect(page.locator("#designLatestEdit .design-latest-heading")).to_contain_text("Source position 2")
                expect(page.locator("#designLatestEdit .design-deletion-marker")).to_have_text("∅")
                expect(page.locator("#designAdd")).to_be_disabled()
                expect(page.locator("#undoDesignEdit")).to_be_disabled()
                expect(page.locator("#redoDesignEdit")).to_be_disabled()
                page.screenshot(path=str(output / "design-terminal-deletion-after-restart.png"))
                receipt["process_restart"] = "Terminal-residue Design, saved sequence and Library state restored"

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
                expect(page.locator("#designLatestEdit")).to_have_attribute("data-position", "2")
                expect(page.locator("#designLatestEdit .design-edit-context mark")).to_have_text("F")
                assert page.evaluate("view.designDraft.operations[0].before+'→'+view.designDraft.operations[0].after") == "A→F"
                page.screenshot(path=str(output / "redo-after-restart.png"))
                receipt["redo_persisted"] = {"draft_restored": True, "redo_replayed_after_restart": True,
                    "operation": "A→F", "errors": []}
                signal_commit = receipt["annotated_region_design"]["project_commit"]
                page.locator("#projectTab").click()
                expect(page.locator("#projectTab")).to_have_attribute("aria-pressed", "true")
                signal_row = page.locator(
                    f'.component-row[data-key="{signal_commit["component_id"]}"] button.part')
                expect(signal_row).to_be_visible()
                signal_row.click()
                expect(page.locator("#identity")).to_contain_text("Example A / Synthetic signal swap")
                receipt["annotated_region_design"]["gui_after_process_restart"] = {
                    "selected_component": "Synthetic signal swap",
                    "component_reopened": True,
                }

            resumed = run(project_path, output, False, executable, resume, window_size=(820, 600))
            receipt["restart_webview"] = resumed["webview"]
            assert not resumed["errors"], resumed["errors"]
            redo_resumed = run(project_path, output, False, executable, resume_redo, window_size=(820, 600))
            receipt["redo_restart_webview"] = redo_resumed["webview"]
            assert not redo_resumed["errors"], redo_resumed["errors"]
            if snapgene_inputs is not None:
                with tempfile.TemporaryDirectory(prefix="antibody-snapgene-isolated-") as isolated_output:
                    command = [sys.executable, "-B", str(Path(__file__).resolve()), isolated_output,
                               "--snapgene-directory", str(snapgene_directory), "--snapgene-only"]
                    if executable:
                        command.extend(["--executable", str(Path(executable).resolve())])
                    child_env = os.environ.copy()
                    child_env["PYTHONDONTWRITEBYTECODE"] = "1"
                    child = subprocess.run(command, cwd=ROOT, capture_output=True, text=True,
                                           encoding="utf-8", errors="replace", timeout=900, env=child_env)
                    isolated_path = Path(isolated_output)
                    if child.returncode:
                        for image in isolated_path.glob("failure-*.png"):
                            shutil.copy2(image, output / ("snapgene-" + image.name))
                        raise AssertionError(
                            "Isolated SnapGene GUI replay failed.\n"
                            + child.stdout[-1500:] + "\n" + child.stderr[-3500:]
                        )
                    isolated_receipt = json.loads(
                        (isolated_path / "library-replay.json").read_text(encoding="utf-8")
                    )
                    assert isolated_receipt["pass"] is True
                    assert not isolated_receipt["errors"], isolated_receipt["errors"]
                    receipt["snapgene_source_replay"] = isolated_receipt["snapgene_source_replay"]
                    receipt["snapgene_workflow"] = isolated_receipt["snapgene_workflow"]
                    keep = (
                        "snapgene-library-annotated-dna.png",
                        "snapgene-library-circular-boundary.png",
                        "snapgene-library-project-comparison.png",
                        "snapgene-circular-design-difference.png",
                        "snapgene-circular-origin-insert-design.png",
                        "snapgene-design-difference.png",
                        "snapgene-design-added-to-project.png",
                    )
                    for filename in keep:
                        source_image = isolated_path / filename
                        if source_image.is_file():
                            shutil.copy2(source_image, output / filename)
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
    parser.add_argument("--snapgene-directory", type=Path)
    parser.add_argument("--snapgene-only", action="store_true")
    arguments = parser.parse_args()
    result = verify(arguments.output, arguments.executable, arguments.snapgene_directory,
                    snapgene_only=arguments.snapgene_only)
    print(json.dumps(result, indent=2))
