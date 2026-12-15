"""Windows WebView2 replay for native pane windows and linked observations.

Change contract: operation = open independent pane windows, select candidates,
drag sequence ranges in both directions, inspect mapped structure residues,
synchronize cameras, close and reopen; input = the synthetic two-candidate
project with synthetic coordinates; output = pane screenshots and a replay
receipt. Normal case = range, active residue, and camera updates across three
windows. Boundary cases = reversed range, single-residue selection, a component
without coordinates, an 820x600 viewport, docking, and process restart.
"""
import argparse
import ctypes
import json
import sys
import time
from ctypes import wintypes
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError, expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))
from antibody_insight import example, project
from camera_replay import create_case, launch as launch_webview
from desktop_replay import open_project_menu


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


def close_native_window(title):
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    user32.FindWindowW.restype = wintypes.HWND
    user32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    user32.PostMessageW.restype = wintypes.BOOL
    hwnd = user32.FindWindowW(None, title)
    assert hwnd, f"Native window not found: {title}"
    assert user32.PostMessageW(hwnd, 0x0010, 0, 0), f"WM_CLOSE was not accepted: {title}"


def resize_native_window(title, width, height):
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    user32.FindWindowW.restype = wintypes.HWND
    user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
    user32.GetWindowRect.restype = wintypes.BOOL
    user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                                    ctypes.c_int, ctypes.c_int, wintypes.UINT]
    user32.SetWindowPos.restype = wintypes.BOOL
    hwnd = user32.FindWindowW(None, title)
    assert hwnd, f"Native window not found: {title}"
    before = wintypes.RECT()
    assert user32.GetWindowRect(hwnd, ctypes.byref(before))
    assert user32.SetWindowPos(hwnd, None, before.left, before.top, width, height, 0x0004 | 0x0010)
    after = wintypes.RECT()
    assert user32.GetWindowRect(hwnd, ctypes.byref(after))
    return {"x": after.left, "y": after.top,
            "width": after.right - after.left, "height": after.bottom - after.top}


def camera(page):
    values = page.evaluate("viewer.getView()")
    assert len(values) == 8 and all(isinstance(value, (int, float)) for value in values), values
    return [float(value) for value in values]


def drag_sequence_range(page, start, end):
    first = page.locator(f'#sequenceBody .base[data-base="{start}"]')
    last = page.locator(f'#sequenceBody .base[data-base="{end}"]')
    first_box, last_box = first.bounding_box(), last.bounding_box()
    assert first_box and last_box, (start, end)
    page.mouse.move(first_box["x"] + first_box["width"] / 2,
                    first_box["y"] + first_box["height"] / 2)
    page.mouse.down()
    page.mouse.move(last_box["x"] + last_box["width"] / 2,
                    last_box["y"] + last_box["height"] / 2, steps=5)
    page.mouse.up()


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
    result = {"requirements": ["Q5", "Q17", "Q19", "Q20", "Q33", "Q35", "R-08", "R-09", "AC-17", "AC-18", "V-11", "V-17"],
              "scope": "native pane windows, sequence range linkage, mapped structure highlighting, and camera synchronization",
              "boundary_cases": {}, "errors": []}
    with launch_webview(path, executable) as (main, browser, pid):
        def collect_errors(page):
            page.on("pageerror", lambda error: result["errors"].append(str(error)))
        collect_errors(main)
        expect(main.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
        result["webview2"] = browser.version

        # Hide and restore a pane from Layout & panes.
        open_project_menu(main, "layoutMenu")
        plots_visibility = main.locator("#paneVisibility label").filter(has_text="Plots").locator("input")
        plots_visibility.uncheck()
        expect(main.locator("#plots")).to_be_hidden()
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            hidden = project.summary(path)["state"].get("presentation", {}).get("hidden", [])
            if "plots" in hidden:
                break
            time.sleep(.1)
        assert "plots" in hidden, hidden
        main.locator("#paneVisibility label").filter(has_text="Plots").locator("input").check()
        expect(main.locator("#plots")).to_be_visible()
        deadline = time.monotonic() + 8
        while time.monotonic() < deadline:
            restored_hidden = project.summary(path)["state"].get("presentation", {}).get("hidden", [])
            if "plots" not in restored_hidden:
                break
            time.sleep(.1)
        assert "plots" not in restored_hidden, restored_hidden
        main.locator("#layoutDialog .close").click()
        result["boundary_cases"]["pane_hidden_and_restored"] = True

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
            "sequence_range_cleared": sequences.evaluate("view.sequenceRange") is None,
        }
        assert result["boundary_cases"]["component_without_coordinates"]["sequence_range_cleared"]

        # Return to B and compare actual 3Dmol camera vectors in both native windows.
        main.locator("#tree .candidate").nth(1).locator(".part").filter(has_text="Peptide").click()
        expect(main.locator("#identity")).to_contain_text("Example B / Peptide")
        expect(structures.locator("#coordinate")).to_contain_text("Chain A")
        drag_sequence_range(sequences, 1, 2)
        expect(main.locator("#pos")).to_have_value("2")
        expect(structures.locator("#pos")).to_have_value("2")
        expect(main.locator('#sequenceBody .base[data-base="1"]')).to_have_attribute("data-range-selected", "true")
        expect(main.locator('#sequenceBody .base[data-base="2"]')).to_have_attribute("data-range-selected", "true")
        expect(structures.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
        expect(main.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
        sequences.locator("#propertiesToggle").click()
        expect(sequences.locator('.property-track button[data-source-position="1"]')).to_have_attribute("data-range-selected", "true")
        expect(sequences.locator('.property-track button[data-source-position="2"]')).to_have_attribute("data-range-selected", "true")
        result["position_dependent_track_range"] = {
            "positions": [1, 2],
            "metric": "Residue hydropathy · Kyte–Doolittle",
            "selection_highlighted": True,
        }
        sequences.locator("#propertiesToggle").click()
        mapped_selection = structures.evaluate("""() => {
          const mapping=coordinates.mapping.slice(0,2);
          const selectors=mapping.filter(Boolean).map(([resi,icode])=>
            ({chain:coordinates.chain,resi,icode:icode||" ",hetflag:false}));
          const atoms=fixedModel.selectedAtoms({or:selectors});
          return {mapping,atomCount:atoms.length,
            residues:[...new Set(atoms.map(atom=>String(atom.resi)+(atom.icode||"").trim()))]};
        }""")
        assert len(mapped_selection["mapping"]) == 2 and all(mapped_selection["mapping"]), mapped_selection
        assert mapped_selection["atomCount"] > 0 and len(mapped_selection["residues"]) == 2, mapped_selection
        drag_sequence_range(sequences, 2, 1)
        expect(main.locator("#pos")).to_have_value("1")
        reversed_range = sequences.evaluate("view.sequenceRange")
        assert reversed_range["component"] == main.evaluate("view.component")
        assert (reversed_range["start"], reversed_range["end"]) == (1, 2), reversed_range
        expect(structures.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
        sequences.locator('#sequenceBody .base[data-base="2"]').click()
        expect(main.locator("#pos")).to_have_value("2")
        assert sequences.evaluate("view.sequenceRange") is None
        drag_sequence_range(sequences, 1, 2)
        expect(main.locator("#pos")).to_have_value("2")
        range_state = sequences.evaluate("view.sequenceRange")
        assert range_state["start"] == 1 and range_state["end"] == 2, range_state
        expect(structures.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
        result["sequence_range_selection"] = {
            "directional_drags": [[1, 2], [2, 1]],
            "normalized_range": {"start": range_state["start"], "end": range_state["end"]},
            "single_position_click_clears_range": True,
            "structure_positions_with_coordinates": "2/2",
            "verified_coordinate_mapping": mapped_selection,
            "synchronized_position": 2,
        }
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

        # Resize the actual native OS window; then record its client WebView viewport.
        native_size = resize_native_window("Structures · Antibody Insight", 820, 600)
        structures.wait_for_timeout(300)
        expect(structures.locator("#structuresTitle")).to_be_visible()
        viewport = structures.evaluate("({width:innerWidth,height:innerHeight})")
        result["boundary_cases"]["native_window_resize"] = native_size
        result["boundary_cases"]["webview_viewport"] = viewport
        structures.screenshot(path=str(out / "detached-structures-native-820x600.png"))
        sequences.screenshot(path=str(out / "detached-sequences.png"))
        assert native_size["width"] == 820 and native_size["height"] == 600, native_size
        assert 0 < viewport["width"] <= 820 and 0 < viewport["height"] <= 600, viewport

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
            "sequence_range": project.summary(path)["state"].get("sequenceRange"),
            "camera": project.summary(path)["state"].get("cameras", {}).get(main.locator("#model").input_value()),
        }
        assert not result["errors"], result["errors"]

    # Project reopen restores independent panes, selected residue, and both camera views.
    with launch_webview(path, executable) as (main, browser, pid):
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
        expect(main.locator('#sequenceBody .base[data-base="1"]')).to_have_attribute("data-range-selected", "true")
        expect(sequences.locator('#sequenceBody .base[data-base="2"]')).to_have_attribute("data-range-selected", "true")
        expect(structures.locator("#coordinate")).to_contain_text("Range 1–2 · 2/2 positions with coordinates")
        restored = camera(structures)
        result["reopened"] = {
            "popped_panes": sorted(project.summary(path)["state"].get("presentation", {}).get("poppedPanes", [])),
            "position": int(main.locator("#pos").input_value()),
            "sequence_range": project.summary(path)["state"].get("sequenceRange"),
            "camera_matches_main": same_camera(restored, camera(main)),
            "camera": restored,
        }
        assert same_camera(restored, camera(main))
        main.screenshot(path=str(out / "workspace-after-reopen.png"))
        structures.screenshot(path=str(out / "structures-after-reopen.png"))

        # Dock from a detached pane; its original main-workspace pane remains available.
        close_native_window("Sequences · Antibody Insight")
        wait_closed(sequences)
        expect(main.locator("#sequences .pane-window")).to_have_attribute("aria-pressed", "false")
        result["boundary_cases"]["native_x_close"] = True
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
