"""Replay TAP2 reference registration, plotting, details, exports and selection in Windows WebView2."""
import argparse
import csv
import json
import os
import shutil
import struct
import tempfile
import time
from pathlib import Path

from openpyxl import load_workbook
from playwright.sync_api import expect

from desktop_replay import ROOT, check_replay_space, run
from file_replay import choose_file
from antibody_insight import example, imports, project, references


def verify_profile_versions(path, output, executable, published, length):
    """A Profile must not change cohorts when a Project or library is reopened."""
    root = path.parent
    profile_path = root / "Profile reference snapshot.ais"
    shutil.copy2(path, profile_path)
    with project.connection(profile_path) as db:
        view = project.saved_view(db)
        view.update(plotStyle="profile", profileScope="tap", referenceDistribution="")
        view.pop("profileReferenceKey", None)
        db.execute("UPDATE meta SET value=? WHERE key='view'", (json.dumps(view),))

    original_key = published["sha"] + ":" + length["id"]
    alternate = json.loads(published["raw"])
    alternate["dataset"]["version"] = "Synthetic alternate Profile cohort"
    distribution = next(d for d in alternate["distributions"] if d["id"] == length["id"])
    distribution["members"] = [{"id": f"Fixture {i}", "value": 80 + i} for i in range(5)]
    alternate["distributions"] = [distribution]
    fixture = root / "Profile alternate.aipref.json"
    fixture.write_text(json.dumps(alternate), encoding="utf-8")
    packet = references.parse_file(fixture)
    alternate_key = packet["sha"] + ":" + length["id"]
    library = root / "profile-references"
    previous = os.environ.get("ANTIBODY_INSIGHT_REFERENCE_HOME")
    os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = str(library)

    def wait_profile(page, percentile=False):
        expected = "TAP-2 percentile" if percentile else "Project range (%)"
        expect(page.locator("#plotStyleProfile")).to_have_attribute("aria-pressed", "true")
        page.wait_for_function(
            f"()=>document.getElementById('plot').layout?.xaxis?.title?.text==={json.dumps(expected)}"
        )

    def hovers(page):
        return page.locator("#plot").evaluate("el=>el.data.flatMap(trace=>trace.text).filter(Boolean)")

    def single_version(page, _pid):
        wait_profile(page, percentile=True)
        expect(page.locator("#referenceDistribution")).to_have_value(original_key)
        assert any("Flag · P99" in text for text in hovers(page))

    def multiple_versions(page, _pid):
        wait_profile(page)
        expect(page.locator("#referenceStatus")).to_contain_text("Choose a TAP-2 reference version")
        assert hovers(page) and all("Project range" in text for text in hovers(page))
        page.locator("#referenceDistribution").select_option(original_key)
        wait_profile(page, percentile=True)
        page.locator("#referenceDistribution").select_option("")
        wait_profile(page)
        assert hovers(page) and all("Project range" in text for text in hovers(page))

    def unchanged_then_choose(page, _pid):
        single_version(page, _pid)
        expect(page.locator("#referenceDistribution option")).to_have_count(3)
        page.locator("#referenceDistribution").select_option(alternate_key)
        expect(page.locator("#referenceStatus")).to_contain_text(alternate["dataset"]["version"])
        page.wait_for_function("()=>document.getElementById('plot').data?.some(t=>t.text.some(x=>x?.includes('Flag · P1<')))")
        page.locator("#profileScopeAll").click()
        page.wait_for_function("()=>document.getElementById('plot').layout?.xaxis?.title?.text==='TAP-2 percentile / Project range (%)'")
        assert sum("Project range" in text and "alternate CDR definition" in text for text in hovers(page)) == 2

    def missing_then_restore(page, pid):
        wait_profile(page)
        expect(page.locator("#referenceDistribution")).to_have_value(alternate_key)
        expect(page.locator("#referenceStatus")).to_contain_text("Import the original reference file")
        assert len(hovers(page)) >= 3 and all("Project range" in text for text in hovers(page))
        page.locator("#addReference").click()
        page.locator("#chooseFile").click()
        choose_file(pid, fixture)
        expect(page.locator("#preview")).to_contain_text("5 / 5")
        page.locator("#confirm").click()
        expect(page.locator("#status")).to_contain_text("registered on this device")
        expect(page.locator("#referenceDistribution")).to_have_value(alternate_key)
        page.wait_for_function("()=>document.getElementById('plot').layout?.xaxis?.title?.text==='TAP-2 percentile / Project range (%)'")
        assert sum("Flag · P1<" in text for text in hovers(page)) == 1
        assert sum("Project range" in text and "alternate CDR definition" in text for text in hovers(page)) == 2

    try:
        ambiguous_path = root / "Ambiguous Profile references.ais"
        shutil.copy2(profile_path, ambiguous_path)
        run(profile_path, output, True, executable, single_version)
        with project.connection(profile_path) as db:
            assert project.saved_view(db)["profileReferenceKey"] == original_key
        references.save(packet, library)
        run(ambiguous_path, output, True, executable, multiple_versions)
        with project.connection(ambiguous_path) as db:
            assert project.saved_view(db)["profileReferenceKey"] == ""
        run(profile_path, output, True, executable, unchanged_then_choose)
        with project.connection(profile_path) as db:
            state = project.saved_view(db)
            assert state["profileReferenceKey"] == alternate_key and state["profileScope"] == "all"
        os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = str(root / "profile-references-reopened")
        run(profile_path, output, True, executable, missing_then_restore)
        assert (root / "profile-references-reopened" / (packet["sha"] + ".aipref.json")).read_bytes() == packet["raw"]
    finally:
        if previous is None:
            del os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"]
        else:
            os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = previous
    return {"single_version_pinned_on_first_open": True, "multiple_versions_require_choice": True, "explicit_none_saved": True,
            "new_version_keeps_saved_percentile": 99, "explicit_alternate_percentile": 1,
            "missing_version_uses_project_range_only": True, "reimport_restores_exact_version": True,
            "all_scope_keeps_mismatched_conditions_unranked": True}


def verify(output, executable=None, *, evidence=False):
    check_replay_space(output)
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
        published = references.parse_file(ROOT / "examples" / "references" / "tap2-clinical-stage.aipref.json")
        test_version = json.loads(published["raw"])
        test_version["dataset"]["version"] = "Test-only local snapshot · " + published["dataset"]["version"]
        fixture = root / "Local TAP 2 fixture.aipref.json"
        fixture.write_text(json.dumps(test_version, ensure_ascii=False), encoding="utf-8")
        packet = references.parse_file(fixture)
        references.save(packet, library)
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
            # Different sample IDs under the same alternate method remain comparable locally.
            writer.writerow(["Example B", "Total CDR Length", "80", "aa", "Computed", "Replay B",
                             alternate_conditions, "Synthetic TAP2 replay fixture", ""])
            writer.writerow(["Example C", "Total CDR Length", "90", "aa", "Computed", "Replay C",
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
        workbook_path = root / "TAP2 reference comparison.xlsx"
        plot_path = root / "TAP2 reference comparison.png"
        saved_reference = root / "Reference backup.aipref.json"
        fasta_path = root / "Grouped candidates.fasta"
        fasta_path.write_text(
            ">Replay antibody | Heavy chain\nEVQLVESGGGLVQPGGSLRLSCAASGFTFSSYAMSWVRQAPGKGLEWVSAISGSGGSTYYADSVKGRFTISRDNSKNTLYLQMNSLRAEDTAVYYCAR\n"
            ">Replay antibody_Light chain\nDIQMTQSPSSLSASVGDRVTITCRASQSVSSSYLAWYQQKPGKAPKLLIYDASSLQSGVPSRFSGSGSGTDFTLTISSLQPEDFATYYCQQYNSYPYTFGQGTKVEIK\n"
            ">Reporter construct\nATGGCTTAA\n", encoding="utf-8"
        )
        receipts = {}

        def exercise(page, pid):
            started = time.perf_counter()
            expect(page.locator("#referenceStatus")).to_contain_text("broken.aipref.json")
            receipts["damaged_reference_reported_without_blocking_project"] = True
            page.wait_for_function("()=>{const d=document.getElementById('plot').data;return d?.[0]?.type==='bar' && d[0].y.reduce((a,b)=>a+b,0)===664}", timeout=30000)
            receipts["initial_plot_ready_ms"] = round((time.perf_counter() - started) * 1000, 1)
            expect(page.locator("#plotInfo")).to_contain_text("664 numeric / 664 reference members · 0 missing")
            expect(page.locator("#axisContext")).to_contain_text("X Total CDR Length · aa")
            expect(page.locator("#axisContext")).to_contain_text("Y Reference members per bin")
            assert page.evaluate("()=>document.getElementById('plot').data[1].x.join(',')==='70'")
            assert page.evaluate("()=>document.getElementById('plot').data[1].yaxis==='y2'")
            assert page.locator("#referenceDistribution").input_value()==reference_key
            assert page.locator("#includeConditionMismatch").is_checked() is False
            expect(page.locator("#tapVerdict")).to_be_visible()
            expect(page.locator("#tapVerdict")).to_contain_text(packet["dataset"]["title"])
            expect(page.locator("#tapVerdict")).to_contain_text("conditions match")

            # Temporary values use the same empirical ranks as the TAP example.
            marker = page.locator("#tempCompareValue")
            for value, rank in [("46", "P35"), ("47", "P44")]:
                marker.fill(value)
                expect(page.locator("#tempCompareLabel")).to_have_text(rank)
                page.wait_for_function("v => document.getElementById('plot').layout.shapes?.some(s => s.x0 === v && s.x1 === v && s.line?.dash === 'dash')", arg=int(value))
            marker.fill("")
            expect(page.locator("#tempCompareLabel")).to_be_hidden()
            marker.fill("46")
            expect(page.locator("#tempCompareLabel")).to_have_text("P35")
            receipts["temporary_rank"] = {"46": "P35", "47": "P44"}
            page.keyboard.press("Control+k")
            expect(page.locator("#commandPalette")).to_be_visible()
            page.locator("#commandInput").fill("library")
            expect(page.locator("#commandResults")).to_contain_text("Library view")
            page.keyboard.press("Escape")
            expect(page.locator("#commandPalette")).to_be_hidden()
            receipts["command_palette_search"] = True

            # A synthetic file must open a review, never commit on drop.
            transfer = page.evaluate_handle("""() => {
                const transfer = new DataTransfer();
                transfer.items.add(new File([">Drop preview only\\nTEST\\n"], "preview.faa"));
                return transfer;
            }""")
            page.locator("#sequences").dispatch_event("drop", {"dataTransfer": transfer})
            expect(page.locator("#importDialog")).to_be_visible()
            expect(page.locator("#preview")).to_contain_text("preview.faa")
            page.keyboard.press("Escape")
            expect(page.locator("#importDialog")).to_be_hidden()
            expect(page.locator("#tree")).not_to_contain_text("Drop preview only")
            receipts["drop_preview_cancel"] = True

            # The saved TAP package is not a reference for measured recovery (%).
            # Keep it available on return without attempting an incompatible calculation.
            recovery = page.locator("#metric option").filter(has_text="Example recovery")
            page.locator("#metric").select_option(recovery.get_attribute("value"))
            expect(marker).to_be_hidden()
            expect(marker).to_have_value("")
            expect(page.locator("#referenceDistribution option:checked")).to_contain_text("Paused")
            expect(page.locator("#referenceDetails")).to_be_disabled()
            expect(page.locator("#exportReference")).to_be_disabled()
            expect(page.locator("#tapVerdict")).to_have_text("")
            expect(page.locator("#axisContext")).to_contain_text("Candidates per bin")
            assert page.locator("#plot").evaluate("el=>el.data[1].x.join(',')==='0,12.5'")
            page.locator("#metric").select_option(axis_key)
            expect(page.locator("#referenceDistribution")).to_have_value(reference_key)
            expect(page.locator("#plotInfo")).to_contain_text("664 numeric")
            expect(page.locator("#tapVerdict")).to_be_visible()
            receipts["reference_paused_across_incompatible_axis"] = True

            stack = page.get_by_role("button", name="Stack 3", exact=True)
            expect(stack).to_be_visible()
            stack.click()
            expect(page.locator("#sequenceBody .stack-sequence-line")).to_have_count(3)
            expect(page.locator("#sequenceBody")).to_contain_text("3 sequences · base-anchored")
            assert page.evaluate("()=>view.stackSequences===true")
            page.get_by_role("button", name="Return to sequence", exact=True).click()
            assert page.evaluate("()=>view.stackSequences!==true")
            receipts["stacked_sequences"]={"tracks":3,"base_anchored":True,"return_to_sequence":True}

            page.locator("#import").click()
            page.locator("#inputKind").select_option("auto")
            page.locator("#chooseFile").click()
            choose_file(pid,fasta_path)
            preview_table=page.locator("#preview table[data-record-preview] tr")
            expect(preview_table).to_have_count(4,timeout=15000)
            preview_records=preview_table.evaluate_all(
                "rows=>rows.slice(1).map(row=>{const cells=row.querySelectorAll('td');return {candidate:cells[0].querySelector('input').value,component:cells[1].querySelector('input').value,kind:cells[2].textContent.trim()};})")
            assert preview_records==[
                {"candidate":"Replay antibody","component":"Heavy chain","kind":"AA"},
                {"candidate":"Replay antibody","component":"Light chain","kind":"AA"},
                {"candidate":"Reporter construct","component":"Reporter construct","kind":"DNA"},
            ],preview_records
            receipts["fasta_auto_preview"]=preview_records
            page.locator("#confirm").click()
            expect(page.locator("#status")).to_contain_text("Reviewed records saved.")
            expect(page.locator("#tree")).to_contain_text("Replay antibody")
            expect(page.locator("#tree")).to_contain_text("Reporter construct")
            receipts["fasta_import_saved"] = True

            page.locator("#plotStyleBox").click()
            page.wait_for_function("()=>view.plotStyle==='box' && document.getElementById('plot').data?.length>0")
            expect(page.locator("#plotInfo")).to_contain_text("1 individual observation")
            page.locator("#plotStyleDist").click()
            page.wait_for_function("()=>view.plotStyle==='dist' && document.getElementById('plot').data?.[0]?.type==='bar' && document.getElementById('plot').data[0].y.reduce((a,b)=>a+b,0)===664")
            page.locator("#referenceDistribution").select_option("")
            page.wait_for_function("()=>view.plotStyle==='dist' && document.getElementById('plot').data?.[0]?.name==='Project candidates' && document.getElementById('plot').data[0].y.reduce((a,b)=>a+b,0)>0")
            receipts["local_distribution"]="project candidates"
            page.get_by_role("button", name="Inspect candidate Example B", exact=True).click()
            page.locator('#tree .candidate[data-selected="true"] button.part').filter(has_text="Peptide").click()
            expect(page.locator("#identity")).to_contain_text("Example B / Peptide")
            markers = page.locator("#plot .scatterlayer .trace .points path")
            expect(markers).to_have_count(1)
            markers.first.click(force=True)
            expect(page.locator("#identity")).to_contain_text("Example A / Peptide")
            expect(page.locator("#plotStyleDist")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#metric")).to_have_value(axis_key)
            receipts["local_dist_selection"] = "Example A / Peptide"
            page.locator("#referenceDistribution").select_option(reference_key)
            page.wait_for_function("()=>document.getElementById('plot').data?.[0]?.type==='bar' && document.getElementById('plot').data[0].y.reduce((a,b)=>a+b,0)===664")
            page.locator("#plotStyleProfile").click()
            page.wait_for_function("()=>view.plotStyle==='profile' && document.getElementById('plot').layout?.xaxis?.title?.text==='TAP-2 percentile'")
            assert page.evaluate("()=>document.getElementById('plot').data.length>0")
            page.locator("#profileScopeAll").click()
            # A and B each have a recovery value with their own sample ID, in addition to the three TAP values.
            expect(markers).to_have_count(5)
            hovers = page.locator("#plot").evaluate("el=>el.data.flatMap(trace=>trace.text).filter(Boolean)")
            assert sum("Flag · P99" in text and length["conditions"] in text for text in hovers)==1
            assert sum("Project range" in text and alternate_conditions in text for text in hovers)==2
            assert sum("Example recovery" in text and "Project range" in text for text in hovers)==2
            markers.nth(3).click(force=True)
            expect(page.locator("#identity")).to_contain_text("Example B / Peptide")
            expect(page.locator("#plotStyleProfile")).to_have_attribute("aria-pressed", "true")
            expect(page.locator("#metric")).to_have_value(axis_key)
            receipts["profile_selection"] = "Example B / Peptide"
            page.locator("#profileScopeTap").click()
            page.locator("#plotStyleBar").click()
            page.wait_for_function("()=>view.plotStyle==='bar' && document.getElementById('plot').data?.[0]?.type==='bar' && document.getElementById('plot').data[0].x.length>0")
            receipts["plot_modes"]=["bar","box","dist","profile"]

            # Register the local fixture through the usual review and confirmation controls.
            page.locator("#addReference").click()
            expect(page.locator("#inputKind")).to_have_value("Reference")
            page.locator("#chooseFile").click()
            choose_file(pid, fixture)
            expect(page.locator("#preview")).to_contain_text("664 / 664")
            expect(page.locator("#preview")).to_contain_text("CC BY 4.0")
            page.locator("#confirm").click()
            expect(page.locator("#status")).to_contain_text("registered on this device")
            page.locator("#plotStyleDist").click()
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

            expect(markers).to_have_count(2)
            markers.nth(1).click(force=True)
            expect(page.locator("#identity")).to_contain_text("Example C")
            verdict = page.locator("#tapVerdict")
            expect(verdict).to_be_hidden()
            expect(verdict).to_have_text("")
            assert verdict.get_attribute("data-zone") is None and verdict.get_attribute("title") is None
            expect(page.locator("#plotInfo")).to_contain_text("values only")
            receipts["mismatched_values_unranked"] = True
            page.locator("#referenceDetails").click()
            expect(page.locator("#referenceDialog")).to_be_visible()
            expect(page.locator("#referenceMetadata")).to_contain_text("10.1038/s42003-023-05744-8")
            expect(page.locator("#referenceMetadata")).to_contain_text("Phase II")
            expect(page.locator("#referenceMetadata")).to_contain_text("ABodyBuilder2")
            expect(page.locator("#referenceMetadata")).to_contain_text("Differ · explicitly included")
            expect(page.locator("#referenceMembers tr")).to_have_count(665)
            expect(page.locator("#referenceCandidates")).to_contain_text("Example C")
            page.locator("#saveReferencePackage").click()
            choose_file(pid, saved_reference)
            expect(page.locator("#referenceSaveStatus")).to_have_text("Reference file saved.")
            assert saved_reference.read_bytes() == packet["raw"]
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
                expect(page.locator("#tapVerdict")).to_be_hidden()
                page.wait_for_function("()=>document.getElementById('plot').data?.[1]?.x.join(',')==='80,90'")

            resumed = run(path, output, True, executable, resume)
            moved = root / "Recovered Project.ais"
            shutil.copy2(path, moved)
            other_library = root / "new-reference-library"
            os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = str(other_library)

            def restore_snapshot(page, pid):
                expect(page.locator("#tree")).to_contain_text("Replay antibody")
                expect(page.locator("#tree")).to_contain_text("Reporter construct")
                expect(page.locator("#referenceDistribution")).to_have_value(reference_key)
                expect(page.locator("#referenceStatus")).to_contain_text("Import the original reference file")
                expect(page.locator("#referenceDistribution").locator("option:checked")).to_contain_text(
                    "Unavailable reference version")
                assert page.locator("#referenceDistribution option").evaluate_all(
                    "(items,key)=>items.some(item=>item.value===key)", published["sha"] + ":" + length["id"])
                expect(page.locator("#referenceDetails")).to_be_disabled()
                page.locator("#projectMenuToggle").click()
                page.locator("#note").click()
                page.locator("#noteText").fill("The original reference file is in the comparison backup.")
                page.locator("#saveNote").click()
                expect(page.locator("#noteDialog")).not_to_be_visible()
                page.locator("#addReference").click()
                page.locator("#chooseFile").click()
                choose_file(pid, saved_reference)
                expect(page.locator("#preview")).to_contain_text("Test-only local snapshot")
                page.locator("#confirm").click()
                expect(page.locator("#referenceStatus")).to_be_hidden()
                expect(page.locator("#referenceDistribution")).to_have_value(reference_key)
                expect(page.locator("#includeConditionMismatch")).to_be_checked()
                expect(page.locator("#axisContext")).to_contain_text("X Total CDR Length · aa")
                page.wait_for_function("""()=>{
                    const traces=document.getElementById('plot').data;
                    return traces?.[0]?.y.reduce((total,value)=>total+value,0)===664 &&
                        traces?.[1]?.x.join(',')==='80,90';
                }""")
                if evidence:
                    page.screenshot(path=str(output / "reference-restored.png"))

            restored = run(moved, output, True, executable, restore_snapshot)
            restored_package = other_library / (packet["sha"] + ".aipref.json")
            assert restored_package.read_bytes() == saved_reference.read_bytes()
        finally:
            if previous is None:
                os.environ.pop("ANTIBODY_INSIGHT_REFERENCE_HOME", None)
            else:
                os.environ["ANTIBODY_INSIGHT_REFERENCE_HOME"] = previous
        assert library.is_dir() and any(library.glob("*.aipref.json"))
        saved_project = project.summary(path)
        grouped_candidate = next(row for row in saved_project["candidates"] if row["label"] == "Replay antibody")
        grouped_components = [row for row in saved_project["components"] if row["candidate"] == grouped_candidate["id"]]
        assert {(row["label"], row["kind"]) for row in grouped_components} == {
            ("Heavy chain", "AA"), ("Light chain", "AA")}
        reporter_candidate = next(row for row in saved_project["candidates"] if row["label"] == "Reporter construct")
        reporter_components = [row for row in saved_project["components"] if row["candidate"] == reporter_candidate["id"]]
        assert [(row["label"], row["kind"]) for row in reporter_components] == [("Reporter construct", "DNA")]
        reopened_project = project.summary(moved)
        reopened_labels = {row["label"] for row in reopened_project["candidates"]}
        assert {"Replay antibody", "Reporter construct"} <= reopened_labels
        receipts["fasta_import_persisted_after_reopen"] = True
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
        assert ("Candidate conditions match", False) in comparisons
        assert ("Different conditions included", True) in comparisons
        candidate_rows = list(book["Candidates"].values)
        assert sum(row[9] is True for row in candidate_rows[1:]) == 2
        book.close()
        png = plot_path.read_bytes()
        assert png[:8] == b"\x89PNG\r\n\x1a\n" and png[12:16] == b"IHDR"
        assert struct.unpack(">II", png[16:24]) == (1920, 1200)
        receipts.update(result=result, resumed=resumed, restored=restored, project_has_reference_payload=False,
                        reference_package_sha256=packet["sha"], selected_distribution="total-cdr-length",
                        backup_package_bytes=saved_reference.stat().st_size, backup_is_byte_identical=True,
                        different_version_remained_available=True, restored_condition_override=True,
                        restored_cohort_members=664, restored_values_aa=[80, 90],
                        synthetic_fixture=True)
        receipts["profile_versions"] = verify_profile_versions(path, output, executable, published, length)
        (output / "reference-replay.json").write_text(json.dumps(receipts, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--evidence", action="store_true", help="Keep the restored comparison screenshot.")
    args = parser.parse_args()
    verify(args.output, args.executable, evidence=args.evidence)
