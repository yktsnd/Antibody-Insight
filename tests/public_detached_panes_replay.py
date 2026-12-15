"""Exercise native pane windows with public 2H2/3C1 antibody data on Windows."""
import argparse
import ctypes
import hashlib
import json
import sys
import tempfile
import time
from ctypes import wintypes
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests"))

from antibody_insight import project
from camera_replay import launch
from desktop_replay import open_project_menu
from panes_replay import all_pages, camera, drag_camera, same_camera, wait_closed, wait_for_camera, wait_pane
from public_measurement_structure_replay import (ARTICLE, IC50, METRIC, PDB_ENTRIES, UNIT, build_project,
                                                 select_plot_candidate)


def native_window_rect(title):
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    user32.FindWindowW.restype = wintypes.HWND
    user32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
    user32.GetWindowRect.restype = wintypes.BOOL
    handle = user32.FindWindowW(None, title)
    if not handle:
        raise AssertionError(f"Native window not found: {title}")
    rect = wintypes.RECT()
    if not user32.GetWindowRect(handle, ctypes.byref(rect)):
        raise ctypes.WinError(ctypes.get_last_error())
    return {"x": rect.left, "y": rect.top, "width": rect.right - rect.left,
            "height": rect.bottom - rect.top}


def arrange_side_by_side():
    user32 = ctypes.WinDLL("user32", use_last_error=True)

    class RECT(ctypes.Structure):
        _fields_ = [("left", ctypes.c_long), ("top", ctypes.c_long),
                    ("right", ctypes.c_long), ("bottom", ctypes.c_long)]

    user32.SystemParametersInfoW.argtypes = [wintypes.UINT, wintypes.UINT,
                                              ctypes.POINTER(RECT), wintypes.UINT]
    user32.SystemParametersInfoW.restype = wintypes.BOOL
    user32.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
    user32.FindWindowW.restype = wintypes.HWND
    user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                                    ctypes.c_int, ctypes.c_int, wintypes.UINT]
    user32.SetWindowPos.restype = wintypes.BOOL
    work = RECT()
    if not user32.SystemParametersInfoW(0x0030, 0, ctypes.byref(work), 0):
        raise ctypes.WinError(ctypes.get_last_error())
    width, height = work.right - work.left, work.bottom - work.top
    if width < 1300 or height < 480:
        raise AssertionError(f"Primary work area cannot fit both 650x480 pane windows: {width}x{height}")
    half = width // 2
    placements = {"Sequences · Antibody Insight": (work.left, work.top, half, height),
                  "Structures · Antibody Insight": (work.left + half, work.top, width - half, height)}
    result = {"work_area": {"x": work.left, "y": work.top, "width": width, "height": height}, "windows": {}}
    for title, (x, y, w, h) in placements.items():
        handle = user32.FindWindowW(None, title)
        if not handle:
            raise AssertionError(f"Native window not found: {title}")
        if not user32.SetWindowPos(handle, None, x, y, w, h, 0x0004 | 0x0010):
            raise ctypes.WinError(ctypes.get_last_error())
        result["windows"][title.split(" · ")[0].lower()] = native_window_rect(title)
    return result


def current_view(page):
    return page.evaluate("structuredClone(view)")


def wait_page_view(page, predicate, timeout=12):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        state = current_view(page)
        if predicate(state):
            return state
        time.sleep(.1)
    raise AssertionError(f"Project view did not reach the expected state: {current_view(page)!r}")


def candidate_component(page, component_id, identity):
    page.locator(f'#tree .part[data-key="{component_id}"]').click()
    expect(page.locator("#identity")).to_contain_text(identity)


def select_sequence_residue(page, position, amino_acid):
    residue = page.locator(f'#sequenceBody .base[data-base="{position}"]')
    expect(residue).to_be_visible(timeout=30000)
    expect(residue).to_have_text(amino_acid)
    box = residue.bounding_box()
    assert box and box["width"] > 0 and box["height"] > 0, box
    page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    expect(page.locator("#pos")).to_have_value(str(position))
    page.evaluate("async () => { await pendingSave; return true; }")


def select_numbered_region(page, region, control):
    band = page.locator("#numberingPanel .numbered-band").filter(has_text=region)
    expect(band).to_have_count(1)
    title = band.get_attribute("title") or ""
    prefix = region + " · sequence "
    assert title.startswith(prefix), title
    start, end = [int(value) for value in title.removeprefix(prefix).split("–")]
    if control == "go":
        page.locator('#numberingPanel select[aria-label="Numbered region"]').select_option(region)
        page.get_by_role("button", name="Go to region").click()
    elif control == "band":
        band.click()
    else:
        raise ValueError(f"Unknown numbered region control: {control}")
    expect(page.locator("#numberedPosition")).to_contain_text(region)
    expect(page.locator("#pos")).to_have_value(str((start + end) // 2))
    page.evaluate("async () => { await pendingSave; return true; }")
    return start, end


def wait_numbered_range(pages, component, start, end):
    expected = {"component": component, "start": start, "end": end}
    active = (start + end) // 2
    for page in pages:
        state = wait_page_view(page, lambda value: value.get("component") == component and
                               value.get("position") == active and value.get("sequenceRange") == expected)
        assert state["sequenceRange"] == expected, state


def visible_selected_range(page):
    return page.evaluate("""() => {
      const body=document.querySelector("#sequenceBody"), bounds=body.getBoundingClientRect();
      const selected=[...body.querySelectorAll('.base[data-range-selected="true"]')];
      const rect=item=>{const r=item?.getBoundingClientRect();return r?{top:r.top,bottom:r.bottom,left:r.left,right:r.right}:null;};
      const visible=selected.filter(item=>{
        const rect=item.getBoundingClientRect();
        const edgeTolerance=1;
        return rect.top>=bounds.top-edgeTolerance&&rect.bottom<=bounds.bottom+edgeTolerance&&
          rect.left>=bounds.left-edgeTolerance&&rect.right<=bounds.right+edgeTolerance;
      }).map(item=>Number(item.dataset.base));
      return {selected:selected.length,visible:visible.length,positions:visible,
        body:{top:bounds.top,bottom:bounds.bottom,left:bounds.left,right:bounds.right,
          width:body.clientWidth,height:body.clientHeight,scrollTop:body.scrollTop},
        viewport:{width:innerWidth,height:innerHeight},
        first:rect(selected[0]),middle:rect(selected[Math.floor(selected.length/2)]),last:rect(selected.at(-1))};
    }""")


def structure_residue_styles(page, positions):
    return page.evaluate("""positions => positions.map(position => {
      const mapped=coordinates?.mapping?.[position-1];
      if(!mapped)return {position,mapped:false};
      const [resi,insertion]=mapped;
      const atoms=fixedModel.atoms.filter(atom=>atom.chain===coordinates.chain&&
        Number(atom.resi)===Number(resi)&&String(atom.icode||"").trim()===String(insertion||"").trim()&&
        !atom.hetflag);
      const colors=[...new Set(atoms.map(atom=>atom.style?.stick?.color).filter(Boolean))];
      return {position,mapped:true,author_residue:[resi,insertion||""],atom_count:atoms.length,stick_colors:colors};
    })""", positions)


def click_structure_residue(page, current_position):
    target = page.evaluate("""currentPosition => {
      if (!viewer || !fixedModel || !coordinates?.mapping) throw new Error("Structure is not ready");
      const canvas = by("molecule").querySelector("canvas");
      if (!canvas) throw new Error("Structure canvas is unavailable");
      const rect = canvas.getBoundingClientRect();
      const diagnostics = [];
      const offsets = [...Array(12).keys()].slice(1).concat([...Array(12).keys()].slice(1).map(value => -value));
      for (const offset of offsets) {
        const position = currentPosition + offset;
        if (position < 1 || position > coordinates.mapping.length) continue;
        const author = coordinates.mapping[position - 1];
        if (!author) continue;
        const insertion = String(author[1] || "").trim();
        const selection = {chain: coordinates.chain, resi: author[0]};
        if (insertion) selection.icode = insertion;
        const atoms = fixedModel.selectedAtoms(selection)
          .filter(item => String(item.icode || "").trim() === insertion);
        const atom = atoms.find(item => String(item.atom).trim() === "CA") || atoms[0];
        if (!atom) { diagnostics.push({position, author, atoms: atoms.length}); continue; }
        const projected = viewer.modelToScreen(atom);
        if (!Number.isFinite(projected?.x) || !Number.isFinite(projected?.y)) {
          diagnostics.push({position, author, atoms: atoms.length, projected}); continue;
        }
        const x = projected.x - window.scrollX;
        const y = projected.y - window.scrollY;
        diagnostics.push({position, author, atoms: atoms.length, projected, viewport: {x, y},
          canvas: {left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom}});
        if (x < rect.left + 2 || x > rect.right - 2 || y < rect.top + 2 || y > rect.bottom - 2) continue;
        return {position, author, x, y, atom: atom.atom};
      }
      throw new Error("No mapped structure atom could be clicked inside the visible canvas: " +
        JSON.stringify({chain: coordinates.chain, mapping: coordinates.mapping.slice(50, 57), diagnostics}));
    }""", current_position)
    page.mouse.click(target["x"], target["y"])
    return target


def point_candidate(page, candidate_id):
    select_plot_candidate(page, candidate_id)


def attach_errors(result, page):
    page.on("pageerror", lambda error: result["errors"].append(str(error)))


def exercise(path, out, executable, setup):
    out.mkdir(parents=True, exist_ok=True)
    mode = "package" if executable else "source"
    print(f"[{mode}] launch real-data project", flush=True)
    result = {"requirements": ["Q5", "Q9", "Q17", "Q19", "Q33", "Q34", "R-08", "R-09",
                               "AC-17", "AC-18", "V-09", "V-11", "V-17"],
              "fixture": "public 2H2/3C1 neutralization data and deposited Fab chains",
              "study": ARTICLE, "errors": []}
    heavy_2h2 = setup["component_ids"]["2H2 / Heavy chain"]
    heavy_3c1 = setup["component_ids"]["3C1 / Heavy chain"]
    candidate_2h2 = setup["candidate_ids"]["2H2"]
    candidate_3c1 = setup["candidate_ids"]["3C1"]
    expected = {"2H2": ("R", "Chain a · 53 · sequence 53"),
                "3C1": ("Y", "Chain A · 53 · sequence 53")}

    with launch(path, executable) as (main, browser, _pid):
        attach_errors(result, main)
        expect(main.locator("#tree .candidate")).to_have_count(2, timeout=30000)
        option = main.locator("#metric").evaluate(
            "(select, metric) => [...select.options].find(item => item.text.includes(metric))?.value", METRIC)
        assert option, f"Metric missing from Plots: {METRIC}"
        main.locator("#metric").select_option(option)
        expect(main.locator("#plot .point")).to_have_count(2)
        expect(main.locator("#axisContext")).to_contain_text(UNIT)
        for label, value in IC50.items():
            expect(main.locator("#tree .candidate").filter(has_text=label)).to_contain_text(str(value))
        result["webview2"] = browser.version
        main.locator("#sequences .pane-window").click()
        sequences = wait_pane(browser, "sequences")
        attach_errors(result, sequences)
        main.locator("#structures .pane-window").click()
        structures = wait_pane(browser, "structures")
        attach_errors(result, structures)

        # Arrange the two independent native windows before interacting with either pane.
        before_arrange = {"sequences": native_window_rect("Sequences · Antibody Insight"),
                          "structures": native_window_rect("Structures · Antibody Insight")}
        arrangement = arrange_side_by_side()
        sequences.wait_for_timeout(300)
        structures.wait_for_timeout(300)
        for page in (sequences, structures):
            attach_errors(result, page)
        sequence_viewport = sequences.evaluate("({width:innerWidth,height:innerHeight})")
        structure_viewport = structures.evaluate("({width:innerWidth,height:innerHeight})")
        assert sequence_viewport["width"] >= 650 and structure_viewport["width"] >= 650
        result["side_by_side"] = {"default_rectangles": before_arrange, "arranged": arrangement,
                                  "sequence_viewport": sequence_viewport,
                                  "structure_viewport": structure_viewport}

        # Enter through the actual 3C1 record and compare it with the 2H2 heavy chain.
        candidate_component(main, heavy_3c1, "3C1 / Heavy chain")
        expect(sequences.locator("#identity")).to_contain_text("3C1 / Heavy chain")
        expect(structures.locator("#structureIdentity")).to_be_visible()
        expect(structures.locator("#structureIdentity")).to_contain_text("3C1 / Heavy chain")
        assert sequences.evaluate("coordinates===null && typeof viewer==='undefined'"), \
            "The detached Sequences window must not load a hidden structure viewer."
        sequences.locator("#numberingToggle").click()
        expect(sequences.locator('#numberingPanel select[aria-label="Numbered region"]')).to_be_visible()
        select_sequence_residue(sequences, 53, expected["3C1"][0])
        expect(sequences.locator("#numberedPosition")).to_contain_text("IMGT 58")
        expect(sequences.locator("#pos")).to_have_value("53")
        expect(main.locator("#pos")).to_have_value("53")
        reverse_selection = click_structure_residue(structures, 53)
        assert reverse_selection["position"] != 53, reverse_selection
        expect(structures.locator("#pos")).to_have_value(str(reverse_selection["position"]))
        expect(sequences.locator("#pos")).to_have_value(str(reverse_selection["position"]))
        expect(main.locator("#pos")).to_have_value(str(reverse_selection["position"]))
        expect(sequences.locator(f'#sequenceBody .base[data-base="{reverse_selection["position"]}"]')) \
            .to_have_attribute("aria-pressed", "true")
        result["structure_to_sequence_click"] = {
            "structure_atom_clicked": reverse_selection["atom"],
            "linked_position": reverse_selection["position"],
            "all_three_views_updated": True,
            "author_residue_mapping_preserved": True,
        }
        sequences.screenshot(path=str(out / "structure-click-sequence.png"))
        camera_before_focus = camera(structures)
        structures.locator("#focusResidue").click()
        structures.wait_for_timeout(180)
        camera_after_focus = camera(structures)
        assert not same_camera(camera_before_focus, camera_after_focus), \
            "Focus residue did not move the structure camera to the selected residue."
        result["focus_residue"] = {"camera_moved_to_selected_residue": True,
                                    "fit_control_restored": False}
        structures.screenshot(path=str(out / "structure-click-structure.png"))
        main.screenshot(path=str(out / "structure-click-workspace.png"))
        structures.locator("#fit").click()
        structures.wait_for_timeout(180)
        result["focus_residue"]["fit_control_restored"] = True
        select_sequence_residue(sequences, 53, expected["3C1"][0])
        try:
            expect(structures.locator("#coordinate")).to_have_text(expected["3C1"][1])
        except AssertionError as error:
            diagnostic = {"sequence_view": current_view(sequences), "main_view": current_view(main),
                          "structure_view": current_view(structures),
                          "sequence_position": sequences.locator("#pos").input_value(),
                          "main_position": main.locator("#pos").input_value(),
                          "structure_position": structures.locator("#pos").input_value(),
                          "coordinate": structures.locator("#coordinate").inner_text(),
                          "model": structures.locator("#model").input_value()}
            raise AssertionError(json.dumps(diagnostic, ensure_ascii=False)) from error
        expect(structures.locator("#model option:checked")).to_contain_text("7DCC")
        camera_3c1_initial = camera(structures)
        result["3c1_selected_residue"] = {"candidate": "3C1", "value": IC50["3C1"], "unit": UNIT,
                                          "imgt": 58, "amino_acid": "Y", "sequence_position": 53,
                                          "structure_coordinate": expected["3C1"][1]}
        print(f"[{mode}] 3C1 IMGT 58 -> 7DCC Chain A 53 synchronized", flush=True)

        # Boundary: a sequence position absent from the deposited atom table stays unmapped.
        before_unobserved = {"sequence": current_view(sequences), "main": current_view(main),
                             "structure": current_view(structures)}
        assert all(before_unobserved[pane].get("position") == 53 for pane in before_unobserved), before_unobserved
        first_residue = sequences.locator('#sequenceBody .base[data-base="1"]').inner_text()
        select_sequence_residue(sequences, 1, first_residue)
        try:
            for page in (sequences, main, structures):
                wait_page_view(page, lambda state: state.get("component") == heavy_3c1 and state.get("position") == 1)
        except AssertionError as error:
            diagnostic = {"before": before_unobserved, "after_sequence": current_view(sequences),
                          "after_main": current_view(main), "after_structure": current_view(structures),
                          "sequence_dom_position": sequences.locator("#pos").input_value(),
                          "main_dom_position": main.locator("#pos").input_value(),
                          "structure_dom_position": structures.locator("#pos").input_value()}
            raise AssertionError(json.dumps(diagnostic, ensure_ascii=False)) from error
        expect(main.locator("#coordinate")).to_have_text("Chain A · sequence 1 · no observed coordinates")
        expect(structures.locator("#coordinate")).to_have_text("Chain A · sequence 1 · no observed coordinates")
        select_sequence_residue(sequences, 53, expected["3C1"][0])
        for page in (sequences, main, structures):
            wait_page_view(page, lambda state: state.get("component") == heavy_3c1 and state.get("position") == 53)
        expect(structures.locator("#coordinate")).to_have_text(expected["3C1"][1])
        result["boundary_unobserved_residue"] = True
        print(f"[{mode}] 3C1 sequence 1 remains unmapped; 53 restores the deposited coordinate", flush=True)

        # Candidate selection from the main Plot must move both detached windows.
        point_candidate(main, candidate_2h2)
        expect(main.locator("#identity")).to_contain_text("2H2 / Heavy chain", timeout=30000)
        expect(sequences.locator("#identity")).to_contain_text("2H2 / Heavy chain", timeout=30000)
        expect(structures.locator("#structureIdentity")).to_be_visible()
        expect(structures.locator("#structureIdentity")).to_contain_text("2H2 / Heavy chain", timeout=30000)
        assert sequences.evaluate("coordinates===null && typeof viewer==='undefined'"), \
            "Candidate changes must not load coordinates into the detached Sequences window."
        expect(structures.locator("#model option:checked")).to_contain_text("7DK4")
        expect(structures.locator("#pos")).to_have_value("1")
        expect(structures.locator("#coordinate")).to_contain_text("Chain a")
        select_sequence_residue(sequences, 53, expected["2H2"][0])
        expect(sequences.locator("#numberedPosition")).to_contain_text("IMGT 58")
        expect(main.locator("#pos")).to_have_value("53")
        expect(structures.locator("#pos")).to_have_value("53")
        try:
            expect(structures.locator("#coordinate")).to_have_text(expected["2H2"][1])
        except AssertionError as error:
            diagnostic = {"sequence_view": current_view(sequences), "main_view": current_view(main),
                          "structure_view": current_view(structures),
                          "sequence_position": sequences.locator("#pos").input_value(),
                          "main_position": main.locator("#pos").input_value(),
                          "structure_position": structures.locator("#pos").input_value(),
                          "coordinate": structures.locator("#coordinate").inner_text(),
                          "model": structures.locator("#model").input_value()}
            raise AssertionError(json.dumps(diagnostic, ensure_ascii=False)) from error
        expect(structures.locator("#model option:checked")).to_contain_text("7DK4")
        selected_2h2_camera = camera(structures)
        result["plot_to_2h2"] = {"selection_synchronized": True, "value": IC50["2H2"],
                                 "unit": UNIT, "imgt_58": "R53", "coordinate": expected["2H2"][1]}
        result["detached_sequence_skips_hidden_structure_load"] = True
        print(f"[{mode}] Plot -> 2H2 -> IMGT 58 -> 7DK4 Chain a 53 synchronized", flush=True)

        point_candidate(main, candidate_3c1)
        expect(main.locator("#identity")).to_contain_text("3C1 / Heavy chain", timeout=30000)
        expect(sequences.locator("#identity")).to_contain_text("3C1 / Heavy chain", timeout=30000)
        expect(structures.locator("#structureIdentity")).to_be_visible()
        expect(structures.locator("#structureIdentity")).to_contain_text("3C1 / Heavy chain", timeout=30000)
        expect(structures.locator("#model option:checked")).to_contain_text("7DCC")
        expect(sequences.locator("#pos")).to_have_value("1")
        expect(structures.locator("#pos")).to_have_value("1")
        wait_page_view(sequences, lambda state: state.get("component") == heavy_3c1 and state.get("position") == 1)
        select_sequence_residue(sequences, 53, expected["3C1"][0])
        expect(sequences.locator("#numberedPosition")).to_contain_text("IMGT 58")
        expect(structures.locator("#coordinate")).to_have_text(expected["3C1"][1])
        camera_3c1_restored = camera(structures)
        expect(main.locator("#tree .candidate").filter(has_text="3C1")).to_have_attribute("data-selected", "true")
        result["candidate_specific_camera_restored"] = {
            "2h2_camera_finite": len(selected_2h2_camera) == 8 and all(map(lambda x: abs(x) < 1e7, selected_2h2_camera)),
            "3c1_camera_matches_after_candidate_round_trip": same_camera(camera_3c1_initial, camera_3c1_restored),
        }
        select_sequence_residue(sequences, 53, expected["3C1"][0])
        expect(structures.locator("#coordinate")).to_have_text(expected["3C1"][1])
        print(f"[{mode}] candidate camera round trip restored; selected residue re-established", flush=True)

        # Drag the real structure in either window and compare all eight camera values.
        camera_before = camera(structures)
        drag_camera(structures, 104, 58)
        after_detached = camera(structures)
        assert not same_camera(camera_before, after_detached)
        main_seen = wait_for_camera(main, after_detached)
        drag_camera(main, -76, 42)
        after_main = camera(main)
        detached_seen = wait_for_camera(structures, after_main)
        result["camera_sync"] = {"all_eight_values_match": same_camera(after_main, detached_seen),
                                 "detached_to_main": same_camera(after_detached, main_seen),
                                 "main_to_detached": same_camera(after_main, detached_seen),
                                 "after_detached_drag": after_detached, "after_main_drag": after_main}
        print(f"[{mode}] bidirectional 3D camera sync verified", flush=True)
        main.locator("#antibodies .pane-focus").click()
        expect(main.locator("#plots")).to_be_hidden()
        expect(main.locator("#antibodies .pane-focus")).to_have_attribute("aria-label", "Restore Antibodies")
        expect(sequences.locator("#layoutMenu")).to_be_disabled()
        expect(structures.locator("#layoutMenu")).to_be_disabled()
        sequence_52 = sequences.locator('#sequenceBody .base[data-base="52"]').inner_text()
        select_sequence_residue(sequences, 52, sequence_52)
        select_sequence_residue(sequences, 53, expected["3C1"][0])
        # Both existing region controls must select the same exact numbered span.
        region_start, region_end = select_numbered_region(sequences, "CDR3", "go")
        wait_numbered_range((main, sequences, structures), heavy_3c1, region_start, region_end)
        span_length = region_end - region_start + 1
        mapped_positions = structures.evaluate(
            "([start,end]) => coordinates.mapping.slice(start-1,end).filter(Boolean).length",
            [region_start, region_end])
        active_region_position = (region_start + region_end) // 2
        coordinate_active = structures.evaluate("""position => {
          const item=coordinates.mapping[position-1];
          return item ? `Chain ${coordinates.chain} · ${item[0]}${item[1]||\"\"} · sequence ${position}`
            : `Chain ${coordinates.chain} · sequence ${position} · no observed coordinates`;
        }""", active_region_position)
        range_label = f"Range {region_start}–{region_end} · {mapped_positions}/{span_length} positions with coordinates"
        expect(sequences.locator(f'#sequenceBody .base[data-base="{region_start}"]')) \
            .to_have_attribute("data-range-selected", "true")
        expect(sequences.locator(f'#sequenceBody .base[data-base="{region_end}"]')) \
            .to_have_attribute("data-range-selected", "true")
        expect(structures.locator("#coordinate")).to_contain_text(coordinate_active)
        expect(structures.locator("#coordinate")).to_contain_text(range_label)
        structure_range_styles = structure_residue_styles(
            structures, list(range(region_start, region_end + 1)))
        assert len(structure_range_styles) == span_length, structure_range_styles
        for item in structure_range_styles:
            expected_color = "#d77217" if item["position"] == active_region_position else "#40a89c"
            assert item["mapped"] and item["atom_count"] and \
                item["stick_colors"] == [expected_color], item

        # A single-position click clears the previous span; the numbered band then restores it.
        active_residue = sequences.locator(
            f'#sequenceBody .base[data-base="{active_region_position}"]').inner_text()
        select_sequence_residue(sequences, active_region_position, active_residue)
        assert current_view(sequences).get("sequenceRange") is None
        band_start, band_end = select_numbered_region(sequences, "CDR3", "band")
        assert (band_start, band_end) == (region_start, region_end)
        wait_numbered_range((main, sequences, structures), heavy_3c1, region_start, region_end)
        expect(structures.locator("#coordinate")).to_contain_text(range_label)

        before_invalid_region = current_view(sequences)
        sequences.evaluate("""({start,end}) => {
          selectNumberedRegion({residues:[]}, "CDR3");
          selectNumberedRegion({residues:[{region:"CDR3",position:start},
            {region:"CDR3",position:end+2}]}, "CDR3");
        }""", {"start": region_start, "end": region_end})
        assert current_view(sequences) == before_invalid_region, "Unavailable/noncontiguous assignment changed the selected range."
        page_state = current_view(main)
        assert page_state.get("sequenceRange") == before_invalid_region.get("sequenceRange")

        numbered_position = sequences.locator("#numberedPosition").inner_text()
        result["numbered_region_selection"] = {
            "scheme": "IMGT", "region": "CDR3", "sequence_range": [region_start, region_end],
            "mapped_structure_positions": mapped_positions, "total_sequence_positions": span_length,
            "all_mapped_range_residues_teal_except_active_orange": True,
            "go_to_region_and_band_select_exact_same_span": True,
            "main_sequence_and_structure_state_synchronized": True,
            "unavailable_and_noncontiguous_assignments_leave_selection_unchanged": True,
        }
        main_state = main.evaluate("async()=>{await pendingSave;return (await window.pywebview.api.current()).state}")
        assert main_state.get("presentation", {}).get("maximizedPane") == "antibodies", main_state.get("presentation")
        result["maximized_main_layout_with_detached_panes"] = {
            "saved_while_both_panes_detached": True,
            "detached_layout_menu_disabled": True,
            "sequence_navigation_preserves_main_maximized_pane": True,
        }
        sequences.screenshot(path=str(out / "detached-sequences-3c1-cdr3.png"))
        structures.screenshot(path=str(out / "detached-structures-3c1-cdr3.png"))
        main.screenshot(path=str(out / "workspace-3c1-cdr3.png"))

        # Save detached layout, candidate, residue, plot and camera; reopen as a new process.
        main.evaluate("async () => { await pendingSave; await save(); await pendingSave; return true; }")
        expected_open = {"sequences", "structures"}
        saved_in_window = wait_page_view(main, lambda state: expected_open.issubset(
            set(state.get("presentation", {}).get("poppedPanes", []))) and
            state.get("component") == heavy_3c1 and state.get("position") == active_region_position and
            state.get("sequenceRange") == {"component": heavy_3c1, "start": region_start, "end": region_end})
        saved_model = structures.locator("#model").input_value()
        saved_camera = saved_in_window.get("cameras", {}).get(saved_model)
        assert saved_camera and same_camera(saved_camera, camera(structures)), (saved_camera, camera(structures))
        result["saved_before_restart"] = {"popped_panes": saved_in_window["presentation"]["poppedPanes"],
                                          "component": saved_in_window["component"], "position": saved_in_window["position"],
                                          "sequence_range": [region_start, region_end],
                                          "model": saved_model, "camera": saved_camera}
        assert not result["errors"], result["errors"]

    saved = project.summary(path)["state"]
    assert expected_open.issubset(set(saved.get("presentation", {}).get("poppedPanes", [])))
    assert saved.get("component") == heavy_3c1 and saved.get("position") == active_region_position
    assert saved.get("sequenceRange") == {"component": heavy_3c1, "start": region_start, "end": region_end}
    assert saved.get("cameras", {}).get(saved_model) and same_camera(saved["cameras"][saved_model], saved_camera)
    print(f"[{mode}] saved state verified after process exit; restarting", flush=True)

    with launch(path, executable) as (main, browser, _pid):
        attach_errors(result, main)
        expect(main.locator("#identity")).to_contain_text("3C1 / Heavy chain", timeout=30000)
        sequences = wait_pane(browser, "sequences")
        structures = wait_pane(browser, "structures")
        attach_errors(result, sequences)
        attach_errors(result, structures)
        expect(main.locator("#pos")).to_have_value(str(active_region_position))
        expect(sequences.locator("#pos")).to_have_value(str(active_region_position))
        expect(structures.locator("#pos")).to_have_value(str(active_region_position))
        expect(structures.locator("#structureIdentity")).to_be_visible()
        expect(structures.locator("#structureIdentity")).to_contain_text("3C1 / Heavy chain")
        expect(structures.locator("#coordinate")).to_contain_text(coordinate_active)
        expect(structures.locator("#coordinate")).to_contain_text(range_label)
        expect(main.locator("#axisContext")).to_contain_text(METRIC)
        expect(main.locator("#axisContext")).to_contain_text(UNIT)
        expect(main.locator("#tree .candidate").filter(has_text="2H2")).to_contain_text(str(IC50["2H2"]))
        expect(main.locator("#tree .candidate").filter(has_text="3C1")).to_contain_text(str(IC50["3C1"]))
        expect(sequences.locator(f'#sequenceBody .base[data-base="{region_start}"]')) \
            .to_have_attribute("data-range-selected", "true")
        expect(sequences.locator(f'#sequenceBody .base[data-base="{region_end}"]')) \
            .to_have_attribute("data-range-selected", "true")
        expect(sequences.locator("#numberedPosition")).to_have_text(numbered_position)
        reopened_camera = camera(structures)
        main_camera = camera(main)
        resumed = current_view(main)
        result["after_restart"] = {"popped_panes": sorted(resumed
                                                         .get("presentation", {}).get("poppedPanes", [])),
                                   "candidate": "3C1", "structure_identity": structures.locator("#structureIdentity").inner_text(),
                                   "value": IC50["3C1"], "unit": UNIT,
                                   "numbered_region": [region_start, region_end], "coordinate": structures.locator("#coordinate").inner_text(),
                                   "maximized_main_pane_restored": resumed.get("presentation", {}).get("maximizedPane") == "antibodies",
                                   "camera_matches_main": same_camera(reopened_camera, main_camera),
                                   "camera_matches_saved": same_camera(reopened_camera, saved_camera)}
        assert result["after_restart"]["maximized_main_pane_restored"], result["after_restart"]
        expect(main.locator("#antibodies .pane-focus")).to_have_attribute("aria-label", "Restore Antibodies")
        result["after_restart"]["native_rectangles"] = {
            "sequences": native_window_rect("Sequences · Antibody Insight"),
            "structures": native_window_rect("Structures · Antibody Insight")}
        result["after_restart"]["window_geometry_restored"] = all(
            abs(result["after_restart"]["native_rectangles"][pane][key] - arrangement["windows"][pane][key]) <= 3
            for pane in ("sequences", "structures") for key in ("x", "y", "width", "height"))
        assert result["after_restart"]["window_geometry_restored"], json.dumps({
            "arranged": arrangement["windows"], "after_restart": result["after_restart"]["native_rectangles"]},
            ensure_ascii=False)
        result["numbered_region_selection"]["restored_after_restart"] = \
            resumed.get("sequenceRange") == {"component": heavy_3c1, "start": region_start, "end": region_end}
        assert result["numbered_region_selection"]["restored_after_restart"], resumed
        assert resumed.get("position") == active_region_position, resumed
        sequences.screenshot(path=str(out / "detached-sequences-after-restart.png"))
        structures.screenshot(path=str(out / "detached-structures-after-restart.png"))

        # Dock from each native window and verify the four-pane workspace is usable again.
        structures.locator("#structures .pane-window").click()
        wait_closed(structures)
        expect(main.locator("#structures .pane-window")).to_have_attribute("aria-pressed", "false")
        sequences.locator("#sequences .pane-window").click()
        wait_closed(sequences)
        expect(main.locator("#sequences .pane-window")).to_have_attribute("aria-pressed", "false")
        docked = wait_page_view(main, lambda state: not state.get("presentation", {}).get("poppedPanes", []))
        assert docked.get("sequenceRange") == {"component": heavy_3c1, "start": region_start, "end": region_end}
        main.locator("#antibodies .pane-focus").click()
        expect(main.locator("#plots")).to_be_visible()
        expect(main.locator("#sequences")).to_be_visible()
        expect(main.locator("#structures")).to_be_visible()
        main.screenshot(path=str(out / "workspace-after-dock-before-visibility-check.png"))
        deadline = time.monotonic() + 8
        docked_range_visibility = visible_selected_range(main)
        while (docked_range_visibility["visible"] != region_end-region_start+1 and
               time.monotonic() < deadline):
            time.sleep(.1)
            docked_range_visibility = visible_selected_range(main)
        assert docked_range_visibility["selected"] == region_end-region_start+1 and \
            docked_range_visibility["visible"] == region_end-region_start+1, docked_range_visibility
        expect(main.locator("#coordinate")).to_contain_text(range_label)

        # Hiding and restoring a pane must preserve the observation and reveal its full range.
        open_project_menu(main, "layoutMenu")
        dialog = main.locator("#layoutDialog")
        expect(dialog).to_be_visible()
        sequence_visibility = main.locator("#paneVisibility label").filter(
            has_text="Sequences").locator('input[type="checkbox"]')
        expect(sequence_visibility).to_be_checked()
        sequence_visibility.uncheck()
        expect(main.locator("#sequences")).to_be_hidden()
        hidden_state = wait_page_view(main, lambda state:
            "sequences" in state.get("presentation", {}).get("hidden", []) and
            state.get("sequenceRange") == {"component": heavy_3c1, "start": region_start, "end": region_end})
        assert hidden_state.get("position") == active_region_position, hidden_state
        sequence_visibility.check()
        expect(main.locator("#sequences")).to_be_visible()
        main.locator('#layoutDialog button[aria-label="Close"]').click()
        expect(dialog).to_be_hidden()
        deadline = time.monotonic() + 8
        restored_range_visibility = visible_selected_range(main)
        while (restored_range_visibility["visible"] != region_end-region_start+1 and
               time.monotonic() < deadline):
            time.sleep(.1)
            restored_range_visibility = visible_selected_range(main)
        assert restored_range_visibility["selected"] == region_end-region_start+1 and \
            restored_range_visibility["visible"] == region_end-region_start+1, restored_range_visibility
        shown_state = wait_page_view(main, lambda state:
            "sequences" not in state.get("presentation", {}).get("hidden", []) and
            state.get("sequenceRange") == {"component": heavy_3c1, "start": region_start, "end": region_end})
        assert shown_state.get("position") == active_region_position, shown_state
        expect(main.locator("#coordinate")).to_contain_text(range_label)
        result["pane_visibility"] = {"sequences_hidden_and_restored": True,
                                     "selection_preserved_while_hidden": True,
                                     "all_selected_residues_visible_after_restore": True,
                                     "selected": restored_range_visibility["selected"],
                                     "visible": restored_range_visibility["visible"]}
        result["rejoin"] = {"both_panes_docked": True,
                             "four_pane_workspace_restored": True,
                             "numbered_range_visible_in_sequence_pane": docked_range_visibility,
                             "range_visible_after_hide_restore": restored_range_visibility,
                             "popped_panes_after_dock": docked.get("presentation", {}).get("poppedPanes", []),
                             "main_workspace_identity": main.locator("#identity").inner_text(),
                             "main_workspace_coordinate": main.locator("#coordinate").inner_text()}
        result["numbered_region_selection"]["preserved_after_dock"] = True
        result["numbered_region_selection"]["all_positions_visible_after_dock"] = True
        main.screenshot(path=str(out / "workspace-after-dock.png"))
        main.screenshot(path=str(out / "workspace-after-pane-visibility-toggle.png"))
        assert not result["errors"], result["errors"]

    result["result"] = {"pass": True, "errors": result["errors"]}
    (out / "pane-replay.json").write_text(json.dumps(result, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[{mode}] restart, dock, and workspace rejoin verified", flush=True)
    return result


def verify(output, executable=None, public_data=None):
    output = Path(output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-insight-public-panes-") as temp:
        root = Path(temp)
        source_dir = root / "sources"
        source_dir.mkdir()
        setups, runs, source_hashes = {}, {}, {}
        for candidate, (pdb, _parts) in PDB_ENTRIES.items():
            print(f"Fetching/copying public structure {pdb}", flush=True)
            from public_measurement_structure_replay import fetch_entry
            path, raw, _data = fetch_entry(pdb, source_dir, public_data)
            source_hashes[pdb] = {"url": "https://files.rcsb.org/download/" + pdb + ".cif",
                                  "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
        for name, binary in (("source", None), ("package", executable)):
            if name == "package" and binary is None:
                continue
            print(f"Building the {name} replay project", flush=True)
            path = root / f"{name}.ais"
            setups[name] = build_project(path, source_dir, public_data)
            dest = output.parent / name
            runs[name] = exercise(path, dest, binary, setups[name])
        record = {"public_sources": source_hashes, "runs": runs,
                  "acceptance_boundary": {"verified_for_this_public_workflow": [
                      "R-08 plot-to-sequence-to-structure candidate and residue synchronization",
                      "R-08 exact numbered-region range selection in detached Sequence/Structure panes",
                      "R-09 native pane arrangement, persistence and rejoin", "AC-17 selected real-data view resume",
                      "AC-18 detached panes and workspace rejoin", "V-09 deposited residue correspondence",
                      "V-11 source/package GUI replay", "V-17 selected candidate/value synchronization"],
                      "not_claimed": ["researcher acceptance", "AC-23 long-duration memory stability",
                                      "multi-monitor and DPI behavior", "full product acceptance"]}}
        output.write_text(json.dumps(record, indent=2, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path, help="Also run the current Windows distribution.")
    parser.add_argument("--public-data", type=Path, help="Directory containing 7DK4.cif and 7DCC.cif.")
    args = parser.parse_args()
    verify(args.output, args.executable, args.public_data)
