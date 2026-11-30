"""Windows WebView2 replay for native pane windows and linked observations.

Change contract: operation = open independent pane windows, select from a
candidate list, sequence, and plot, synchronize structure cameras, close and
reopen; input = the synthetic two-candidate project with synthetic coordinates;
output = pane screenshots and a replay receipt. Normal case = linked candidate,
residue, and camera updates across three windows. Boundary cases = an 820x600
WebView viewport, docking, and process restart.
"""
import argparse
from contextlib import contextmanager
import json
import os
import socket
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import example, project
from camera_replay import create_case


@contextmanager
def launch(path, executable=None):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    code = ("import sys,webview; from antibody_insight.desktop import launch; "
            "webview.settings['REMOTE_DEBUGGING_PORT']=int(sys.argv[1]); launch(sys.argv[2])")
    env = os.environ.copy()
    if executable:
        env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = f"--remote-debugging-port={port}"
    command = ([str(executable.resolve()), str(path)] if executable else
               [sys.executable, "-c", code, str(port), str(path)])
    child = subprocess.Popen(command, cwd=path.parent if executable else ROOT, env=env)
    try:
        with sync_playwright() as pw:
            deadline = time.monotonic() + 40
            while time.monotonic() < deadline and child.poll() is None:
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=.4):
                        break
                except OSError:
                    time.sleep(.2)
            browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
            contexts = browser.contexts
            context = contexts[0]
            page = context.pages[0] if context.pages else context.wait_for_event("page")
            yield page, browser, child.pid
    finally:
        child.terminate()
        child.wait(timeout=15)


def all_pages(browser):
    return [page for context in browser.contexts for page in context.pages if not page.is_closed()]


def wait_pane(browser, pane, timeout=15):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        for page in all_pages(browser):
            try:
                if page.evaluate("typeof nativeWindowId !== 'undefined' && nativeWindowId !== 'main' && detachedPaneId === " + json.dumps(pane)):
                    return page
            except Exception:
                pass
        time.sleep(.1)
    raise AssertionError(f"Native {pane} window did not load")


def wait_closed(page, timeout=10):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if page.is_closed():
            return
        try:
            page.evaluate("1")
        except PlaywrightError as error:
            if "Target page, context or browser has been closed" in str(error):
                return
            raise
        time.sleep(.1)
    details = {"url": page.url, "title": page.title()}
    raise AssertionError(f"Native pane window did not close: {details!r}")


def camera(page):
    values = page.evaluate("viewer.getView()")
    assert len(values) == 8 and all(isinstance(value, (int, float)) for value in values), values
    return [float(value) for value in values]


def same_camera(one, two, tolerance=1e-5):
    return len(one) == len(two) == 8 and all(abs(a - b) <= tolerance for a, b in zip(one, two))


def drag_camera(page, dx, dy):
    canvas = page.locator("#molecule canvas")
    box = canvas.bounding_box()
    assert box and box["width"] > 120 and box["height"] > 120, box
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    for step in range(1, 7):
        page.mouse.move(x + dx * step / 6, y + dy * step / 6)
    page.mouse.up()


def wait_for_camera(page, expected, timeout=8):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        actual = camera(page)
        if same_camera(actual, expected):
            return actual
        time.sleep(.1)
    raise AssertionError(f"Camera did not synchronize: expected {expected}, actual {camera(page)}")


def run(path, out, executable=None):
    result = {"requirements": ["Q5", "Q9", "Q17", "Q19", "Q33", "Q34", "R-08", "R-09", "AC-17", "AC-18", "V-11"],
              "scope": "native pane windows, linked selection, and camera synchronization",
              "boundary_cases": {}, "errors": []}
    with launch(path, executable) as (main, browser, pid):
        def collect_errors(page):
            page.on("pageerror", lambda error: result["errors"].append(str(error)))
        collect_errors(main)
        expect(main.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
        result["webview2"] = browser.version

        main.locator("#sequences .pane-window").click()
        try:
            sequences = wait_pane(browser, "sequences")
        except AssertionError as error:
            main.screenshot(path=str(out / "pane-open-failed.png"))
            targets = [page.url for page in all_pages(browser)]
            target_text = [page.locator("body").inner_text()[:300] for page in all_pages(browser)]
            raise AssertionError(str(error) + "; main status=" + main.locator("#status").inner_text() +
                                 f"; CDP targets={targets!r}; bodies={target_text!r}") from error
        collect_errors(sequences)
        expect(sequences.locator("body")).to_have_class("detached-window")
        expect(sequences.locator("#sequenceBody .base").nth(1)).to_be_visible()

        main.locator("#structures .pane-window").click()
        structures = wait_pane(browser, "structures")
        collect_errors(structures)
        expect(structures.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
        result["independent_native_windows"] = [
            {"pane": pane, "title": pane.capitalize() + " · Antibody Insight"}
            for pane in ("sequences", "structures")]

        # Select the other candidate from the main list and ensure all pane views move together.
        main.locator("#tree .candidate").nth(1).locator(".part").filter(has_text="Peptide").click()
        expect(main.locator("#identity")).to_contain_text("Example B / Peptide")
        expect(sequences.locator("#identity")).to_contain_text("Example B / Peptide")
        expect(structures.locator("#identity")).to_contain_text("Example B / Peptide")

        # Select sequence position 2 in the independent sequence window.
        sequences.locator("#sequenceBody .base").nth(1).click()
        expect(main.locator("#pos")).to_have_value("2")
        expect(structures.locator("#pos")).to_have_value("2")
        result["linked_candidate_and_position"] = True

        # A plot-originated candidate selection must reach sequence and structure windows.
        main.locator("#plots .pane-window").click()
        plots = wait_pane(browser, "plots")
        collect_errors(plots)
        expect(plots.locator("#plot .point").first).to_be_visible(timeout=20000)
        point = plots.locator("#plot .point").first
        box = point.bounding_box()
        assert box and box["width"] > 0 and box["height"] > 0, box
        # Send an actual mouse click to the SVG point's observed position.
        # Plotly's transparent drag layer sits above the SVG marker in the DOM,
        # so locator.click() rejects the intended hit target before dispatch.
        plots.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        expect(main.locator("#identity")).not_to_have_text("Example B / Peptide")
        plot_selection = main.locator("#identity").inner_text()
        expect(sequences.locator("#identity")).to_have_text(plot_selection)
        expect(structures.locator("#identity")).to_have_text(plot_selection)
        expect(structures.locator("#structureEmpty")).to_be_visible()
        result["plot_originated_candidate_selection"] = {"identity": plot_selection}
        result["boundary_cases"]["component_without_coordinates"] = {
            "selected": plot_selection,
            "structure_state": "No structure selected",
        }

        # Return to B and compare actual 3Dmol camera vectors in both native windows.
        main.locator("#tree .candidate").nth(1).locator(".part").filter(has_text="Peptide").click()
        expect(structures.locator("#coordinate")).to_contain_text("Chain A")
        sequences.locator("#sequenceBody .base").nth(1).click()
        expect(main.locator("#pos")).to_have_value("2")
        expect(structures.locator("#pos")).to_have_value("2")
        before = camera(structures)
        drag_camera(structures, 110, 62)
        after_detached_drag = camera(structures)
        assert not same_camera(before, after_detached_drag)
        linked_in_main = wait_for_camera(main, after_detached_drag)
        drag_camera(main, -85, 43)
        after_main_drag = camera(main)
        linked_in_detached = wait_for_camera(structures, after_main_drag)
        result["camera_sync"] = {
            "all_eight_view_values_match": same_camera(after_main_drag, linked_in_detached),
            "detached_drag_reached_main": same_camera(after_detached_drag, linked_in_main),
            "main_drag_reached_detached": same_camera(after_main_drag, linked_in_detached),
            "after_detached_drag": after_detached_drag,
            "after_main_drag": after_main_drag,
        }

        # Constrain the WebView viewport to the narrow acceptance size.
        structures.set_viewport_size({"width": 820, "height": 600})
        expect(structures.locator("#structuresTitle")).to_be_visible()
        result["boundary_cases"]["webview_viewport"] = structures.evaluate(
            "({width:innerWidth,height:innerHeight})")
        structures.screenshot(path=str(out / "detached-structures-820x600.png"))
        sequences.screenshot(path=str(out / "detached-sequences.png"))
        assert result["boundary_cases"]["webview_viewport"] == {"width": 820, "height": 600}

        # Docking from the detached window removes only that pane from the saved window set.
        plots.locator("#plots .pane-window").click()
        expect(main.locator("#plots .pane-window")).to_have_attribute("aria-pressed", "false")
        wait_closed(plots)
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            saved = project.summary(path)["state"].get("presentation", {}).get("poppedPanes", [])
            if "plots" not in saved:
                break
            time.sleep(.1)
        result["boundary_cases"]["dock_saved"] = "plots" not in saved
        assert result["boundary_cases"]["dock_saved"], saved
        result["saved_before_restart"] = {
            "popped_panes": sorted(saved),
            "position": project.summary(path)["state"].get("position"),
            "camera": project.summary(path)["state"].get("cameras", {}).get(main.locator("#model").input_value()),
        }
        assert not result["errors"], result["errors"]

    # Project reopen restores independent panes, selected residue, and both camera views.
    with launch(path, executable) as (main, browser, pid):
        collect = lambda page: page.on("pageerror", lambda error: result["errors"].append(str(error)))
        collect(main)
        expect(main.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
        sequences = wait_pane(browser, "sequences")
        structures = wait_pane(browser, "structures")
        collect(sequences);collect(structures)
        expect(main.locator("#pos")).to_have_value("2")
        expect(sequences.locator("#pos")).to_have_value("2")
        expect(structures.locator("#identity")).to_contain_text("Example B / Peptide")
        expect(main.locator("#identity")).to_contain_text("Example B / Peptide")
        restored = camera(structures)
        result["reopened"] = {
            "popped_panes": sorted(project.summary(path)["state"].get("presentation", {}).get("poppedPanes", [])),
            "position": int(main.locator("#pos").input_value()),
            "camera_matches_main": same_camera(restored, camera(main)),
            "camera": restored,
        }
        assert same_camera(restored, camera(main))
        main.screenshot(path=str(out / "workspace-after-reopen.png"))
        structures.screenshot(path=str(out / "structures-after-reopen.png"))

        # Dock from a detached pane; its original main-workspace pane remains available.
        sequences.locator("#sequences .pane-window").click()
        wait_closed(sequences)
        expect(main.locator("#sequences .pane-window")).to_have_attribute("aria-pressed", "false")
        result["dock_returns_to_workspace"] = not any(
            page.evaluate("nativeWindowId !== 'main' && detachedPaneId === 'sequences'")
            for page in all_pages(browser))
        assert result["dock_returns_to_workspace"]
        assert not result["errors"], result["errors"]

    result["result"] = {"pass": True, "errors": result["errors"]}
    (out / "pane-replay.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    return result


def main_cli():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with __import__("tempfile").TemporaryDirectory(prefix="antibody-pane-") as folder:
        path = Path(folder) / "Synthetic pane workflow.ais"
        create_case(path)
        print(json.dumps(run(path, args.output, args.executable), indent=2))


if __name__ == "__main__":
    main_cli()
