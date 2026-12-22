"""Replay the actual WebView2 window using a temporary synthetic project (Windows)."""
import argparse
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import ExitStack, contextmanager
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from antibody_insight import example, project


def open_project_menu(page, action):
    """Use the visible toolbar menu before selecting a project action by ID."""
    menu = page.locator("#projectMenu")
    if not menu.is_visible():
        page.locator("#projectMenuToggle").click()
    menu.locator(f'button[role="menuitem"]#{action}').click()


def check_replay_space(output):
    minimum = 256 * 1024**2
    output = Path(output).resolve()
    existing_output_parent = next(path for path in (output, *output.parents) if path.is_dir())
    for location in (Path(tempfile.gettempdir()), existing_output_parent):
        if shutil.disk_usage(location).free < minimum:
            raise OSError(f"GUI replay requires at least 256 MiB free at {location}.")


@contextmanager
def capture_replay_failure(page, output, restart):
    try:
        yield
    except Exception:
        try:
            output = Path(output)
            output.mkdir(parents=True, exist_ok=True)
            name = "failure-reopen.png" if restart else "failure-start.png"
            page.screenshot(path=str(output / name), timeout=3000)
        except Exception as screenshot_error:
            print(f"Could not capture the failed GUI: {screenshot_error}", file=sys.stderr)
        raise


def drag_sequence_range(page,start,end):
    first=page.locator(f'#sequenceBody .base[data-base="{start}"]')
    last=page.locator(f'#sequenceBody .base[data-base="{end}"]')
    first.scroll_into_view_if_needed()
    last.scroll_into_view_if_needed()
    first_box,last_box=first.bounding_box(),last.bounding_box()
    assert first_box and last_box,(start,end)
    page.mouse.move(first_box["x"]+first_box["width"]/2,first_box["y"]+first_box["height"]/2)
    page.mouse.down()
    page.mouse.move(last_box["x"]+last_box["width"]/2,last_box["y"]+last_box["height"]/2,steps=5)
    page.mouse.up()


def assert_visible_sequence_range(page,positions):
    body=page.locator("#sequenceBody").bounding_box()
    section=page.locator("#sequences").bounding_box()
    heading=page.locator("#sequences .pane-heading").bounding_box()
    assert body and section and heading
    assert section["y"]<=heading["y"] and heading["y"]+heading["height"]<=section["y"]+section["height"]
    for position in positions:
        base=page.locator(f'#sequenceBody .base[data-base="{position}"]')
        box=base.bounding_box()
        assert box and body["y"]-1<=box["y"] and box["y"]+box["height"]<=body["y"]+body["height"]+1,(position,body,box)


def run(path, out, restart, executable=None, exercise=None, window_size=None, *,
        evidence=False, close_window=None, observation_exports=False):
    check_replay_space(out)
    replay_details={}
    temp_root=Path(tempfile.gettempdir()).resolve()
    artifacts_before={item.resolve() for item in temp_root.glob("playwright-artifacts-*")}
    for _ in range(40):
        port=49152+secrets.randbelow(16384)
        try:
            with socket.socket() as sock:
                sock.bind(("127.0.0.1",port))
            break
        except OSError:
            continue
    else:
        raise OSError("Could not reserve a loopback replay port in the dynamic range.")
    code=("import os, sys; sys.dont_write_bytecode=True; from pathlib import Path; "
          "Path(sys.argv[3]).write_text(str(os.getpid()), encoding='ascii'); import webview; "
          "from antibody_insight.desktop import launch; "
          "webview.settings['REMOTE_DEBUGGING_PORT']=int(sys.argv[1]); launch(sys.argv[2])")
    if observation_exports:
        if executable:
            raise ValueError("The test file picker requires source mode.")
        code = code.replace("launch(sys.argv[2])", (
            "from antibody_insight.desktop import Desktop; "
            "Desktop._choose=lambda self,save,types,name='': "
            "Path(sys.argv[2]).with_suffix('.png' if 'png' in types[0] else '.aisnap'); "
            "launch(sys.argv[2])"))
    env=os.environ.copy()
    env["PYTHONDONTWRITEBYTECODE"]="1"
    webview_storage=tempfile.TemporaryDirectory(prefix="antibody-insight-webview-replay-")
    env["ANTIBODY_INSIGHT_WEBVIEW_STORAGE_PATH"]=webview_storage.name
    if executable:
        env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"]=f"--remote-debugging-port={port}"
    # On Windows the venv executable can be a launcher for the process owning the window.
    pid_file = Path(webview_storage.name) / "application.pid"
    command = ([str(executable.resolve()), str(path)] if executable else
               [sys.executable, "-c", code, str(port), str(path), str(pid_file)])
    try:
        child=subprocess.Popen(command,cwd=path.parent if executable else ROOT,env=env)
    except BaseException:
        webview_storage.cleanup()
        raise
    browser=None
    try:
        with sync_playwright() as pw, ExitStack() as diagnostics:
            deadline=time.monotonic()+40
            while time.monotonic()<deadline and child.poll() is None:
                try:
                    with socket.create_connection(("127.0.0.1",port),timeout=.4): break
                except OSError:time.sleep(.2)
            browser=pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
            context=browser.contexts[0]
            page=context.pages[0] if context.pages else context.wait_for_event("page")
            native_pid = child.pid if executable else int(pid_file.read_text(encoding="ascii"))
            diagnostics.enter_context(capture_replay_failure(page, out, restart))
            if window_size:
                cdp=context.new_cdp_session(page)
                target=cdp.send("Browser.getWindowForTarget")
                cdp.send("Browser.setWindowBounds",{"windowId":target["windowId"],
                    "bounds":{"left":30,"top":30,"width":window_size[0],"height":window_size[1],"windowState":"normal"}})
                page.wait_for_timeout(250)
            errors=[]
            page.on("pageerror",lambda err:errors.append(str(err)))
            if exercise is None and not restart:
                expect(page.locator("#coordinate")).to_contain_text("Chain A",timeout=20000)
            if exercise is not None:
                exercise(page,native_pid)
            elif restart:
                expect(page.locator("#identity")).to_contain_text("Example plasmid")
                expect(page.locator("#pos")).to_have_value("9")
                expect(page.locator("#translationRange")).to_contain_text("DNA 8–9 · translated residues 2–2")
                expect(page.locator("#rnaMetricResult")).to_contain_text("RNA structure · 2 nt")
                assert page.evaluate("view.positionMetric.startsWith('rna:')")
                assert page.evaluate("view.rnaAnalysisId")
                assert page.evaluate("view.sequenceRange") == {
                    "component": page.evaluate("view.component"),"start":8,"end":9,
                }
                for position in (8,9):
                    expect(page.locator(f'#sequenceBody .base[data-base="{position}"]')).to_have_attribute(
                        "data-range-selected","true")
                replay_details["dna_range_reopened"]={"source_bases":[8,9],"active_position":9,"restored":True}
                open_project_menu(page, "note")
                assert page.locator("#noteText").input_value()=="Retain original sample A."
            else:
                page.locator(".base").nth(1).click()
                assert "10A" in page.locator("#coordinate").inner_text()
                assert page.locator("#molecule canvas").count()>0
                if evidence:
                    page.screenshot(path=str(out/"workspace.png"))
                page.get_by_role("button",name="Example plasmid",exact=False).click()
                expect(page.locator("#codonIdentity")).to_contain_text("Stop codon")
                page.locator('[data-base="8"]').click()
                expect(page.locator("#codonIdentity")).to_have_text("Translation 2 · A · GCT · DNA 9, 8, 4")
                assert page.locator(".in-codon").count()==3
                if evidence:
                    page.screenshot(path=str(out/"cds-coordinates.png"))
                page.get_by_role("button",name="Inspect Peptide").click()
                expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
                page.get_by_role("button",name="Go to source codon").click()
                expect(page.locator("#pos")).to_have_value("8")
                drag_sequence_range(page,12,1)
                expect(page.locator("#translationRange")).to_contain_text("DNA 1–12 · translated residues 1–2")
                expect(page.locator("#translationRange")).to_have_attribute("data-outside-bases","3")
                assert_visible_sequence_range(page,(1,12))
                assert page.locator("#sequenceBody").evaluate("element=>element.scrollTop>0")
                for index in (1,2,3):
                    expect(page.locator(f'.codons button[data-codon="{index}"]')).to_have_attribute(
                        "data-range-selected","true")
                if evidence:
                    page.screenshot(path=str(out/"dna-range-codons.png"))
                page.get_by_role("button",name="Inspect Peptide · residues 1–2",exact=True).click()
                expect(page.locator("#identity")).to_contain_text("Peptide")
                expect(page.locator('#sequenceBody .base[data-base="1"]')).to_have_attribute("data-range-selected","true")
                expect(page.locator('#sequenceBody .base[data-base="2"]')).to_have_attribute("data-range-selected","true")
                expect(page.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
                mapped=page.evaluate("""() => {
                  const selectors=coordinates.mapping.slice(0,2).map(([resi,icode])=>
                    ({chain:coordinates.chain,resi,icode:icode||" ",hetflag:false}));
                  const atoms=fixedModel.selectedAtoms({or:selectors});
                  return {mapping:coordinates.mapping.slice(0,2),atom_count:atoms.length,
                    residues:[...new Set(atoms.map(atom=>String(atom.resi)+(atom.icode||"").trim()))]};
                }""")
                assert mapped["residues"]==["10","10A"] and mapped["atom_count"]==8,mapped
                replay_details["dna_range_to_structure"]={
                    "source_dna_range":[1,12],"outside_translated_codon_bases":3,
                    "translated_protein_range":[1,2],"coordinate_mapping":mapped,
                }
                if evidence:
                    page.screenshot(path=str(out/"dna-range-mapped-structure.png"))
                page.get_by_role("button",name="Go to source DNA selection",exact=True).click()
                expect(page.locator("#identity")).to_contain_text("Example plasmid")
                expect(page.locator("#pos")).to_have_value("1")
                expect(page.locator('#sequenceBody .base[data-base="1"]')).to_have_attribute("data-range-selected","true")
                expect(page.locator('#sequenceBody .base[data-base="12"]')).to_have_attribute("data-range-selected","true")
                replay_details["source_range_restored"]=True
                drag_sequence_range(page,8,9)
                expect(page.locator("#translationRange")).to_contain_text("DNA 8–9 · translated residues 2–2")
                expect(page.locator("#translationRange")).to_have_attribute("data-outside-bases","0")
                expect(page.locator('.codons button[data-codon="2"]')).to_have_attribute("data-range-complete","false")
                expect(page.locator('.codons button[data-codon="1"]')).to_have_attribute("data-range-selected","false")
                page.get_by_role("button",name="Inspect Peptide · residues 2–2",exact=True).click()
                expect(page.locator("#pos")).to_have_value("2")
                assert page.evaluate("view.sequenceRange") is None
                page.get_by_role("button",name="Go to source DNA selection",exact=True).click()
                expect(page.locator('#sequenceBody .base[data-base="8"]')).to_have_attribute("data-range-selected","true")
                expect(page.locator('#sequenceBody .base[data-base="9"]')).to_have_attribute("data-range-selected","true")
                expect(page.locator("#pos")).to_have_value("9")
                replay_details["partial_split_codon_round_trip"]={
                    "source_bases":[8,9],"translation_residue":2,"single_residue_range_collapses_to_position":True,
                    "restored":True,
                }
                page.locator('[data-base="6"]').click()
                expect(page.locator("#codonIdentity")).to_contain_text("outside")
                assert page.get_by_role("button",name="Inspect Peptide").count()==0
                page.locator("#translationPosition").fill("3")
                page.locator("#translationPosition").press("Enter")
                expect(page.locator("#codonIdentity")).to_contain_text("Stop codon")
                assert page.get_by_role("button",name="Inspect Peptide").count()==0
                page.get_by_role("button",name="Annotated precursor",exact=False).click()
                expect(page.locator("#translationPosition")).to_be_visible()
                assert page.locator(".mature-region").count()==0
                page.locator('[data-base="10"]').click()
                expect(page.locator(".mature-region")).to_contain_text("position 2")
                expect(page.locator("#codonIdentity")).to_contain_text("Translation 4 · A")
                page.get_by_role("button",name="Inspect Peptide · mature 2",exact=True).click()
                expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
                page.locator('[data-base="1"]').click()
                page.get_by_role("button",name="Go to source codon").click()
                expect(page.locator("#pos")).to_have_value("7")
                expect(page.locator(".mature-region")).to_contain_text("position 1")
                if evidence:
                    page.screenshot(path=str(out/"mature-coordinates.png"))
                page.locator("#tree .part").first.click()
                expect(page.locator("#identity")).to_contain_text("Reporter")
                assert "No coordinates" in page.locator("#coordinate").inner_text()
                select_ref=page.locator("#reference")
                select_ref.select_option(index=1)
                page.wait_for_selector(".base.diff")
                assert page.locator(".base.diff").count()==2
                page.locator("#tree .part").nth(1).click()
                expect(page.locator("#coordinate")).to_contain_text("Chain A")
                page.locator(".base").nth(1).click()
                open_project_menu(page, "note")
                page.locator("#noteText").fill("Retain original sample A.")
                page.locator("#saveNote").click()
                page.locator("#noteDialog").wait_for(state="hidden")
                page.locator("#plot .point").first.wait_for()
                page.get_by_role("button",name="Example plasmid",exact=False).click()
                drag_sequence_range(page,8,9)
                expect(page.locator("#translationRange")).to_contain_text("DNA 8–9 · translated residues 2–2")
                page.locator("#propertiesToggle").click()
                expect(page.locator("#rnaMetricControls")).to_be_visible()
                page.locator("#rnaMetricScope").select_option("selection")
                page.get_by_role("button",name="Calculate RNA structure").click()
                expect(page.locator("#rnaMetricResult")).to_contain_text("DNA 8–9 · 2 CDS bases",timeout=20000)
                expect(page.locator("#rnaMetricResult")).to_contain_text("RNA structure · 2 nt")
                assert page.evaluate("view.positionMetric.startsWith('rna:')")
                assert any("RNA MFE" in label for label in page.locator("#metric option").all_text_contents())
                method=page.locator("#rnaMetricResult details").nth(1)
                method.locator("summary").click()
                expect(method).to_contain_text("ViennaRNA 2.8.0")
                expect(method).to_contain_text("37 °C")
                expect(method).to_contain_text("u=1 nt")
                assert "probability" in page.locator(
                    '#propertiesResult .property-track button[data-source-position="8"]'
                ).get_attribute("title")
                page.locator('#propertiesResult .property-track button[data-source-position="8"]').click()
                expect(page.locator("#pos")).to_have_value("8")
                expect(page.locator("#propertyReadout")).to_contain_text("Local unpaired probability")
                assert "1 probability" in page.locator(
                    '#propertiesResult .property-track button[data-source-position="8"]'
                ).get_attribute("title")
                page.get_by_role("button",name="Inspect Peptide",exact=True).click()
                expect(page.locator("#coordinate")).to_contain_text("10A · sequence 2")
                assert page.locator("#molecule canvas").count()>0
                if evidence:
                    page.screenshot(path=str(out/"rna-base-to-structure.png"))
                page.get_by_role("button",name="Go to source codon",exact=True).click()
                expect(page.locator("#identity")).to_contain_text("Example plasmid")
                expect(page.locator("#pos")).to_have_value("8")
                assert page.evaluate("view.positionMetric.startsWith('rna:')")
                page.locator("#propertiesResult .property-track button[data-source-position=\"8\"]").wait_for()
                replay_details["rna_base_to_structure"]={"dna_position":8,"translated_residue":2,
                    "structure_coordinate":"10A","return_position":8}
                original_analysis=page.evaluate("view.rnaAnalysisId")
                page.get_by_role("button",name="Annotated precursor",exact=False).click()
                expect(page.locator("#identity")).to_contain_text("Annotated precursor")
                assert not page.evaluate("view.rnaAnalysisId")
                page.locator("#rnaMetricScope").select_option("whole")
                page.get_by_role("button",name="Calculate RNA structure").click()
                expect(page.locator("#rnaMetricResult")).to_contain_text("RNA structure ·",timeout=20000)
                assert page.evaluate("view.rnaAnalysisId")!=original_analysis
                page.get_by_role("button",name="Example plasmid",exact=False).click()
                expect(page.locator("#identity")).to_contain_text("Example plasmid")
                drag_sequence_range(page,8,9)
                page.locator("#rnaMetricScope").select_option("selection")
                expect(page.locator("#rnaMetricResult")).to_contain_text("RNA structure · 2 nt")
                assert page.evaluate("view.rnaAnalysisId") == original_analysis
                assert page.evaluate("view.positionMetric.startsWith('rna:')")
                replay_details["rna_analysis_by_component"]={"separate_dna_analysis":True,
                    "return_to_original_analysis":True,"position_track_restored":True}
                drag_sequence_range(page,8,9)
                rna_axis=page.locator("#metric option").evaluate_all(
                    "options=>options.find(option=>option.textContent.startsWith('RNA MFE')).value")
                page.locator("#metric").select_option(rna_axis)
                point=page.locator("#plot .point").first
                point.wait_for(timeout=20000)
                page.locator("#tree .part").filter(has_text="Reporter").last.click()
                expect(page.locator("#identity")).to_contain_text("Reporter")
                box=point.bounding_box()
                assert box
                page.mouse.click(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
                expect(page.locator("#identity")).to_contain_text("Example A / Example plasmid")
                expect(page.locator("#codonMetricFeature")).to_have_value("0")
                drag_sequence_range(page,8,9)
                page.locator("#rnaMetricScope").select_option("selection")
                page.get_by_role("button",name="Calculate RNA structure").click()
                try:
                    expect(page.locator("#rnaMetricResult")).to_contain_text(
                        "DNA 8–9 · 2 CDS bases",timeout=20000)
                except AssertionError as error:
                    state=page.evaluate("""() => ({component:view.component,scope:view.rnaScope,
                      range:view.sequenceRange,feature:view.codonFeature,analysis:view.rnaAnalysisId,
                      positionMetric:view.positionMetric,scopeControl:document.querySelector('#rnaMetricScope').value,
                      panel:document.querySelector('#rnaMetricResult').textContent,
                      status:document.querySelector('#rnaMetricStatus').textContent})""")
                    raise AssertionError({"rna_replay_state":state,"cause":str(error)}) from error
                assert page.evaluate("view.positionMetric.startsWith('rna:')")
                if evidence:
                    page.screenshot(path=str(out/"rna-folding-and-local-track.png"))
                expect(page.locator("#translationRange")).to_contain_text("DNA 8–9 · translated residues 2–2")
                assert page.evaluate("save()") is None
                replay_details["dna_range_saved_for_restart"]={"source_bases":[8,9],"active_position":9}
                replay_details["rnafold"]={"region":"Selected DNA bases 8–9","source_cds":0,
                    "position_track":"RNAplfold u=1","plot_metric":"RNA MFE","reopen":"verified"}
            assert not errors,errors
            webview_version=browser.version
            if close_window is not None:
                close_window(native_pid)
                exit_code = child.wait(timeout=15)
                assert exit_code == 0, f"The application exited with code {exit_code} after closing its window."
                replay_details["closed_normally"] = True
            # Release Playwright's temporary artifacts after the GUI checks.
            browser.close()
            browser=None
            return {"pass":True,"webview":webview_version,"errors":errors,"observations":replay_details}
    finally:
        try:
            if browser is not None:
                try:
                    browser.close()
                except Exception:
                    pass
            if child.poll() is None and os.name == "nt":
                # Stop the full WebView2 process tree before cleaning its isolated profile.
                subprocess.run(["taskkill", "/PID", str(child.pid), "/T", "/F"],
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                               check=False, timeout=15)
            elif child.poll() is None:
                child.terminate()
            try:
                child.wait(timeout=15)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait(timeout=5)
        finally:
            for attempt in range(12):
                try:
                    webview_storage.cleanup()
                    break
                except PermissionError:
                    if attempt == 11:
                        raise
                    time.sleep(.25)
            # Failed GUI assertions can bypass Playwright's normal empty-dir cleanup.
            # Remove only empty artifact directories created during this replay.
            for item in temp_root.glob("playwright-artifacts-*"):
                resolved=item.resolve()
                if resolved.parent!=temp_root or resolved in artifacts_before:
                    continue
                try:
                    if not any(resolved.iterdir()):
                        resolved.rmdir()
                except OSError:
                    pass

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("output",type=Path)
    parser.add_argument("--executable",type=Path)
    parser.add_argument("--evidence", action="store_true", help="Keep GUI evidence screenshots on success.")
    args=parser.parse_args()
    check_replay_space(args.output)
    args.output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"Synthetic comparison.ais"
        project.create_project(path);example.populate(path)
        result=[run(path,args.output,r,args.executable,evidence=args.evidence) for r in (False,True)]
        (args.output/"desktop.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
        print(json.dumps(result,ensure_ascii=True))
