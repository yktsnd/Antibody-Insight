"""Measure repeated local structure switching and zoom in the real WebView2 UI.

This diagnostic uses explicitly synthetic 400-residue coordinates. It is not a
scientific structure benchmark and defines no acceptance threshold that the
requirements do not provide.
"""
import argparse
import hashlib
import json
import math
import os
import platform
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import expect

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from antibody_insight import example, imports, project, structures
from camera_replay import launch

RESIDUES = 400
CANDIDATE = "Synthetic structure stress"
COMPONENT = "400-aa synthetic backbone"


def make_pdb(phase, z_shift):
    """Generate a traceable, fictional alpha-helix-like rendering workload."""
    lines = ["HEADER    SYNTHETIC STRUCTURE SWITCH STRESS FIXTURE",
             "REMARK   1 INVENTED COORDINATES; NOT EXPERIMENTAL OR PREDICTIVE DATA"]
    serial = 1
    for index in range(RESIDUES):
        t = 0.08 * index + math.radians(phase)
        x = 16.0 * math.sin(t)
        y = 16.0 * math.sin(math.sqrt(2.0) * t)
        z = 16.0 * math.sin(math.sqrt(3.0) * t) + z_shift
        atoms = (
            ("N", x - 0.8, y - 0.4, z - 0.5, "N"),
            ("CA", x, y, z, "C"),
            ("C", x + 0.8, y - 0.4, z + 0.5, "C"),
            ("O", x + 1.0, y - 1.5, z + 0.7, "O"),
            ("CB", x, y + 1.5, z - 0.2, "C"),
        )
        residue = index + 1
        for name, ax, ay, az, element in atoms:
            lines.append(
                f"ATOM  {serial:5d} {name:4s} ALA A{residue:4d}    "
                f"{ax:8.3f}{ay:8.3f}{az:8.3f}{1.0:6.2f}{0.0:6.2f}          {element:>2s}  "
            )
            serial += 1
    lines.extend(("TER   ", "END   ", ""))
    return "\n".join(lines).encode("ascii")


def create_case(path):
    project.create_project(path)
    example.populate(path)
    fasta = path.parent / "synthetic-400-aa.fasta"
    fasta.write_text(">synthetic\n" + "A" * RESIDUES + "\n", encoding="ascii")
    packet = imports.parse_file(fasta)
    component_id = project.commit(
        path, packet, [{"candidate": CANDIDATE, "component": COMPONENT}]
    )[0]
    component = project.component_detail(path, component_id)
    fixtures = []
    for label, phase, z_shift in (("A", 0, 0), ("B", 37, 8)):
        raw = make_pdb(phase, z_shift)
        source = path.parent / f"synthetic-400-{label}.pdb"
        source.write_bytes(raw)
        coordinate = structures.preview(source, component)
        assert len(coordinate["mappings"]["A"]) == RESIDUES
        structures.save(path, coordinate, "A", "Unknown")
        fixtures.append({
            "filename": source.name,
            "sha256": hashlib.sha256(raw).hexdigest(),
            "bytes": len(raw),
            "atoms": RESIDUES * 5,
            "mapped_residues": len(coordinate["mappings"]["A"]),
            "source": "synthetic; no experimental measurements",
        })
    component = project.component_detail(path, component_id)
    assert len(component["structures"]) == 2, component["structures"]
    return component_id, component["structures"], fixtures


def process_sample(root_pid):
    """Sample the launched process tree and available Windows GPU counters."""
    script = r'''
$root = __ROOT_PID__
$all = @(Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,WorkingSetSize,PrivatePageCount,Name)
$ids = New-Object System.Collections.ArrayList
[void]$ids.Add([int]$root)
for ($i=0; $i -lt $ids.Count; $i++) {
  $parent = [int]$ids[$i]
  foreach ($child in $all | Where-Object { [int]$_.ParentProcessId -eq $parent }) {
    if (-not $ids.Contains([int]$child.ProcessId)) { [void]$ids.Add([int]$child.ProcessId) }
  }
}
$rows = @($all | Where-Object { $ids.Contains([int]$_.ProcessId) } | ForEach-Object {
  [pscustomobject]@{pid=[int]$_.ProcessId; parent_pid=[int]$_.ParentProcessId; name=$_.Name;
    working_set_bytes=[int64]($_.WorkingSetSize -as [long]); private_bytes=[int64]($_.PrivatePageCount -as [long])}
})
$gpu = @()
$gpuError = $null
try {
  $samples = Get-Counter -Counter '\GPU Process Memory(*)\Dedicated Usage','\GPU Process Memory(*)\Shared Usage' -ErrorAction Stop
  foreach ($sample in $samples.CounterSamples) {
    if ($sample.InstanceName -match 'pid_(\d+)' -and $ids.Contains([int]$Matches[1])) {
      $gpu += [pscustomobject]@{pid=[int]$Matches[1]; counter=$sample.Path; bytes=[double]$sample.CookedValue}
    }
  }
} catch { $gpuError = $_.Exception.Message }
[pscustomobject]@{processes=$rows; gpu=$gpu; gpu_error=$gpuError} | ConvertTo-Json -Compress -Depth 4
'''.replace("__ROOT_PID__", str(int(root_pid)))
    try:
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-Command", script],
            capture_output=True, text=True, timeout=20, check=True,
        )
        payload = json.loads(result.stdout)
        processes = payload.get("processes") or []
        if isinstance(processes, dict):
            processes = [processes]
        gpu = payload.get("gpu") or []
        if isinstance(gpu, dict):
            gpu = [gpu]
        return {
            "process_count": len(processes),
            "processes": processes,
            "working_set_bytes": sum(item.get("working_set_bytes", 0) or 0 for item in processes),
            "private_bytes": sum(item.get("private_bytes", 0) or 0 for item in processes),
            "gpu_counters": gpu,
            "gpu_error": payload.get("gpu_error"),
            "scope": "launched process and descendants reported by Win32_Process",
        }
    except Exception as error:  # Keep the GUI replay useful if Windows counters are unavailable.
        return {"available": False, "error": f"{type(error).__name__}: {error}"}


def browser_sample(page):
    return page.evaluate("""() => {
      const canvas = document.querySelector('#molecule canvas');
      const activeViewer = typeof viewer === 'undefined' ? null : viewer;
      const activeView = typeof view === 'undefined' ? null : view;
      const activeCoordinates = typeof coordinates === 'undefined' ? null : coordinates;
      const models = activeViewer?.getModels?.() ?? null;
      const context = activeViewer?.renderer?.getContext?.() ?? null;
      const memory = performance.memory;
      const rendererMemory = activeViewer?.renderer?.info?.memory;
        const rendererPrograms = activeViewer?.renderer?.info?.programs;
      return {
        used_js_heap_bytes: memory?.usedJSHeapSize ?? null,
        js_heap_limit_bytes: memory?.jsHeapSizeLimit ?? null,
        canvas_count: document.querySelectorAll('#molecule canvas').length,
        canvas_size: canvas ? [canvas.width, canvas.height] : null,
        model_count: models?.length ?? null,
        scene_children: activeViewer?.modelGroup?.children?.length ?? null,
        renderer_memory: rendererMemory ? {
          geometries: rendererMemory.geometries ?? null,
          textures: rendererMemory.textures ?? null
        } : null,
        renderer_program_count: rendererPrograms?.length ?? null,
        webgl_context_available: Boolean(context),
        webgl_context_lost: context?.isContextLost?.() ?? null,
        context_loss_events: window.__structureStressContextLosses ?? null,
        active_model_id: activeView?.model ?? null,
        mapped_residues: activeCoordinates?.mapping?.length ?? null,
        camera_view: activeViewer?.getView?.() ?? null
      };
    }""")


def canvas_listener_sample(cdp):
    group = "structure-stress-listeners"
    try:
        remote = cdp.send("Runtime.evaluate", {
            "expression": "document.querySelector('#molecule canvas')",
            "objectGroup": group,
            "returnByValue": False,
        }).get("result", {})
        object_id = remote.get("objectId")
        if not object_id:
            return {"available": False, "reason": "canvas did not expose a remote object"}
        listeners = cdp.send("DOMDebugger.getEventListeners", {
            "objectId": object_id, "depth": 1, "pierce": True,
        }).get("listeners", [])
        counts = {}
        for listener in listeners:
            name = listener.get("type", "unknown")
            counts[name] = counts.get(name, 0) + 1
        return {"available": True, "total": len(listeners), "by_type": counts}
    except Exception as error:
        return {"available": False, "reason": f"{type(error).__name__}: {error}"}
    finally:
        try:
            cdp.send("Runtime.releaseObjectGroup", {"objectGroup": group})
        except Exception:
            pass


def linear_slope(samples, key):
    usable = [(item["cycle"], item.get(key)) for item in samples
              if isinstance(item.get(key), (int, float))]
    if len(usable) < 2:
        return None
    xs = [float(item[0]) for item in usable]
    ys = [float(item[1]) for item in usable]
    xbar, ybar = statistics.mean(xs), statistics.mean(ys)
    denominator = sum((x - xbar) ** 2 for x in xs)
    return None if not denominator else sum((x - xbar) * (y - ybar) for x, y in zip(xs, ys)) / denominator


def same_camera(actual, expected, tolerance=1e-6):
    return (isinstance(actual, list) and isinstance(expected, list) and
            len(actual) == len(expected) == 8 and
            all(abs(a - b) <= tolerance for a, b in zip(actual, expected)))


def run(path, output, component_id, models, fixtures, executable=None, cycles=50):
    errors = []
    result = {
        "requirements": ["Q35", "R-42", "AC-23", "V-11", "V-16"],
        "scope": "synthetic long-duration structure switching and zoom diagnostic",
        "acceptance_threshold": "Not specified in PRD; measurements are reported without inventing one.",
        "synthetic_fixture": {"residues_per_model": RESIDUES, "fixtures": fixtures},
        "cycles": cycles,
        "system": {"platform": platform.platform(), "python": sys.version},
        "boundary_cases": {},
    }
    with launch(path, executable) as (page, browser, root_pid):
        cdp = page.context.new_cdp_session(page)
        page.on("pageerror", lambda error: errors.append(str(error)))
        expect(page.locator("#identity")).to_contain_text("Example A / Peptide", timeout=20000)
        candidate = page.get_by_role("button", name=f"Inspect candidate {CANDIDATE}", exact=True)
        part = page.locator("#tree .candidate").filter(has=candidate).locator(".part").filter(has_text=COMPONENT)
        expect(part).to_have_count(1)
        part.click()
        expect(page.locator("#identity")).to_contain_text(f"{CANDIDATE} / {COMPONENT}", timeout=20000)
        expect(page.locator("#coordinate")).to_contain_text("Chain A", timeout=20000)
        page.wait_for_function("() => viewer?.getModels?.().length === 1 && coordinates?.mapping?.length === 400")
        expect(page.locator("#model option")).to_have_count(2)
        model_ids = [page.locator("#model option").nth(i).get_attribute("value") for i in range(2)]
        assert set(model_ids) == {item["id"] for item in models}, (model_ids, models)
        result["webview2_runtime"] = browser.version
        result["application_pid"] = root_pid
        result["structure_ids"] = model_ids
        result["startup_sample"] = browser_sample(page)
        result["startup_canvas_listeners"] = canvas_listener_sample(cdp)
        page.evaluate("""() => {
          window.__structureStressContextLosses = 0;
          document.addEventListener('webglcontextlost', () => window.__structureStressContextLosses++, true);
        }""")

        # Warm both parsed/rendered model paths before measuring steady-state behavior.
        active_id = page.locator("#model").input_value()
        active_index = model_ids.index(active_id)
        for _ in range(4):
            active_index = 1 - active_index
            target = model_ids[active_index]
            page.locator("#model").select_option(target)
            page.wait_for_function(
                "expected => view.model === expected && coordinates?.mapping?.length === 400 && viewer.getModels().length === 1",
                arg=target, timeout=20000,
            )
        result["samples"] = []
        result["switch_ms"] = []
        result["zoom_ms"] = []
        result["zoom_pair_calibration"] = {}
        canvas = page.locator("#molecule canvas")
        box = canvas.bounding_box()
        assert box and box["width"] > 160 and box["height"] > 140, box
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        for target in model_ids:
            target_index = model_ids.index(target)
            if active_index != target_index:
                page.locator("#model").select_option(target)
                page.wait_for_function(
                    "expected => view.model === expected && coordinates?.mapping?.length === 400 && viewer.getModels().length === 1",
                    arg=target, timeout=20000,
                )
                active_index = target_index
            before_pair = page.evaluate("viewer.getView()")
            for delta_y in (-120, 120):
                page.mouse.wheel(0, delta_y)
                page.wait_for_function(
                    "before => Math.abs(viewer.getView()[3] - before[3]) > 1e-6",
                    arg=before_pair if delta_y < 0 else after_in,
                    timeout=5000,
                )
                if delta_y < 0:
                    after_in = page.evaluate("viewer.getView()")
                else:
                    after_out = page.evaluate("viewer.getView()")
            assert same_camera(after_out, before_pair), (target, before_pair, after_out)
            page.wait_for_function(
                "expected => view.cameras[expected] && Math.abs(view.cameras[expected][3] - viewer.getView()[3]) <= 1e-6",
                arg=target, timeout=5000,
            )
            result["zoom_pair_calibration"][target] = {
                "before": before_pair,
                "after_in": after_in,
                "after_out": after_out,
                "restored": same_camera(after_out, before_pair),
            }
        result["camera_before_stress"] = page.evaluate(
            "ids => Object.fromEntries(ids.map(id => [id, view.cameras[id] ?? null]))", model_ids
        )
        assert all(result["camera_before_stress"].get(key) for key in model_ids), result["camera_before_stress"]
        assert (await_pending := page.evaluate("async () => { await pendingSave; return true; }"))
        baseline_js = browser_sample(page)
        baseline_process = process_sample(root_pid)
        result["samples"].append({"cycle": 0, "javascript": baseline_js, "process": baseline_process,
                                  "canvas_listeners": canvas_listener_sample(cdp),
                                  "private_bytes": baseline_process.get("private_bytes"),
                                  "working_set_bytes": baseline_process.get("working_set_bytes")})
        page.screenshot(path=str(output / "before-stress.png"))

        for cycle in range(1, cycles + 1):
            for half in range(2):
                active_index = 1 - active_index
                target = model_ids[active_index]
                started = time.perf_counter()
                page.locator("#model").select_option(target)
                page.wait_for_function(
                    "expected => view.model === expected && coordinates?.mapping?.length === 400 && viewer.getModels().length === 1",
                    arg=target, timeout=20000,
                )
                result["switch_ms"].append((time.perf_counter() - started) * 1000)

                before_zoom = page.evaluate("viewer.getView()")
                started = time.perf_counter()
                page.mouse.wheel(0, -120 if (cycle + half) % 2 else 120)
                page.wait_for_function(
                    "before => Math.abs(viewer.getView()[3] - before[3]) > 1e-6",
                    arg=before_zoom, timeout=5000,
                )
                result["zoom_ms"].append((time.perf_counter() - started) * 1000)

                ui = browser_sample(page)
                assert ui["canvas_count"] == 1, ui
                assert ui["model_count"] == 1, ui
                assert ui["webgl_context_lost"] is not True, ui
                if ui["mapped_residues"] != RESIDUES:
                    raise AssertionError(f"Stale coordinate model after switching: {ui}")

            if cycle % 5 == 0 or cycle == cycles:
                page.wait_for_timeout(120)
                ui = browser_sample(page)
                proc = process_sample(root_pid)
                result["samples"].append({"cycle": cycle, "javascript": ui, "process": proc,
                                          "canvas_listeners": canvas_listener_sample(cdp),
                                          "private_bytes": proc.get("private_bytes"),
                                          "working_set_bytes": proc.get("working_set_bytes")})

        result["camera_after_stress"] = page.evaluate(
            "ids => Object.fromEntries(ids.map(id => [id, view.cameras[id] ?? null]))", model_ids
        )
        result["camera_zoom_round_trip"] = {
            key: {
                "before": result["camera_before_stress"][key],
                "after": result["camera_after_stress"][key],
                "max_abs_delta": max(abs(a - b) for a, b in zip(
                    result["camera_before_stress"][key], result["camera_after_stress"][key]
                )),
                "restored": same_camera(
                    result["camera_after_stress"][key], result["camera_before_stress"][key]
                ),
            }
            for key in model_ids
        }
        assert all(value["restored"] for value in result["camera_zoom_round_trip"].values()), result["camera_zoom_round_trip"]
        result["used_js_heap_before_forced_gc_bytes"] = browser_sample(page)["used_js_heap_bytes"]
        try:
            cdp.send("HeapProfiler.enable")
            cdp.send("HeapProfiler.collectGarbage")
            result["forced_gc_available"] = True
        except Exception as error:
            result["forced_gc_available"] = False
            result["forced_gc_error"] = f"{type(error).__name__}: {error}"
        result["after_forced_gc"] = browser_sample(page)
        result["process_after_forced_gc"] = process_sample(root_pid)
        try:
            cdp.send("HeapProfiler.disable")
        except Exception:
            pass
        result["steady_state_after_stress"] = browser_sample(page)
        page.screenshot(path=str(output / "after-stress.png"))
        page.locator("#fit").click()
        page.wait_for_timeout(180)
        result["after_fit"] = browser_sample(page)
        assert result["after_fit"]["model_count"] == 1, result["after_fit"]
        page.screenshot(path=str(output / "after-fit.png"))

        # Boundary: leave the large coordinate component, select one without coordinates, then return.
        example_a = page.get_by_role("button", name="Inspect candidate Example A", exact=True)
        reporter = page.locator("#tree .candidate").filter(has=example_a).locator(".part").filter(has_text="Reporter")
        expect(reporter).to_have_count(1)
        reporter.click()
        expect(page.locator("#coordinate")).to_have_text("No coordinates registered", timeout=20000)
        expect(page.locator("#model option")).to_have_count(0)
        result["boundary_cases"]["coordinate_free_component"] = {
            "status": page.locator("#coordinate").inner_text(),
            "visible_models": 0,
        }
        part = page.locator("#tree .candidate").filter(has=candidate).locator(".part").filter(has_text=COMPONENT)
        part.click()
        page.wait_for_function("() => coordinates?.mapping?.length === 400 && viewer.getModels().length === 1", timeout=20000)
        after_return = browser_sample(page)
        assert after_return["canvas_count"] == 1 and after_return["model_count"] == 1, after_return
        result["boundary_cases"]["return_to_large_component"] = after_return
        page.screenshot(path=str(output / "after-coordinate-free-round-trip.png"))
        assert not errors, errors
        result["page_errors"] = errors
        result["context_loss_events"] = result["steady_state_after_stress"]["context_loss_events"]

    switches = result["switch_ms"]
    zooms = result["zoom_ms"]
    result["interaction_summary"] = {
        "successful_switches": len(switches),
        "successful_zooms": len(zooms),
        "switch_median_ms": statistics.median(switches),
        "switch_p95_ms": sorted(switches)[max(0, math.ceil(.95 * len(switches)) - 1)],
        "switch_max_ms": max(switches),
        "zoom_median_ms": statistics.median(zooms),
        "zoom_p95_ms": sorted(zooms)[max(0, math.ceil(.95 * len(zooms)) - 1)],
        "zoom_max_ms": max(zooms),
        "first_10_switch_median_ms": statistics.median(switches[:10]),
        "last_10_switch_median_ms": statistics.median(switches[-10:]),
        "first_10_zoom_median_ms": statistics.median(zooms[:10]),
        "last_10_zoom_median_ms": statistics.median(zooms[-10:]),
    }
    samples = result["samples"]
    late_samples = [sample for sample in samples if sample["cycle"] >= 15]
    gpu_values = []
    gpu_invalid = 0
    for sample in samples:
        counters = sample.get("process", {}).get("gpu_counters", [])
        if sample.get("process", {}).get("gpu_error"):
            gpu_invalid += 1
        if counters:
            gpu_values.append((sample["cycle"], sum(counter.get("bytes", 0) for counter in counters)))
    listener_values = [
        sample["canvas_listeners"]["total"] for sample in samples
        if sample.get("canvas_listeners", {}).get("available")
    ]
    result["resource_trends"] = {
        "private_bytes_slope_per_cycle": linear_slope(samples, "private_bytes"),
        "working_set_bytes_slope_per_cycle": linear_slope(samples, "working_set_bytes"),
        "post_cycle_15_private_bytes_slope_per_cycle": linear_slope(late_samples, "private_bytes"),
        "post_cycle_15_working_set_bytes_slope_per_cycle": linear_slope(late_samples, "working_set_bytes"),
        "post_cycle_15_private_bytes_range": (
            max(sample["private_bytes"] for sample in late_samples) -
            min(sample["private_bytes"] for sample in late_samples)
        ) if late_samples else None,
        "post_cycle_15_working_set_bytes_range": (
            max(sample["working_set_bytes"] for sample in late_samples) -
            min(sample["working_set_bytes"] for sample in late_samples)
        ) if late_samples else None,
        "private_bytes_first": samples[0].get("private_bytes"),
        "private_bytes_last": samples[-1].get("private_bytes"),
        "private_bytes_high_water": max((sample["private_bytes"] or 0 for sample in samples), default=None),
        "working_set_bytes_first": samples[0].get("working_set_bytes"),
        "working_set_bytes_last": samples[-1].get("working_set_bytes"),
        "working_set_bytes_high_water": max((sample["working_set_bytes"] or 0 for sample in samples), default=None),
        "gpu_counter_valid_sample_count": len(gpu_values),
        "gpu_counter_invalid_sample_count": gpu_invalid,
        "gpu_counter_total_first_bytes": gpu_values[0][1] if gpu_values else None,
        "gpu_counter_total_last_bytes": gpu_values[-1][1] if gpu_values else None,
        "gpu_counter_total_high_water_bytes": max((value for _, value in gpu_values), default=None),
        "gpu_counter_samples_available": any(
            sample.get("process", {}).get("gpu_counters") for sample in samples
        ),
        "javascript_heap_samples_available": any(
            sample["javascript"].get("used_js_heap_bytes") is not None for sample in samples
        ),
        "canvas_listener_counts_available": all(
            sample.get("canvas_listeners", {}).get("available") for sample in samples
        ),
        "canvas_listener_count_values": [
            sample["canvas_listeners"].get("total") for sample in samples
            if sample.get("canvas_listeners", {}).get("available")
        ],
        "canvas_listener_counts_stable": len(set(listener_values)) <= 1 if listener_values else None,
        "forced_gc_heap_before_bytes": result.get("used_js_heap_before_forced_gc_bytes"),
        "forced_gc_heap_after_bytes": result.get("after_forced_gc", {}).get("used_js_heap_bytes"),
        "limits": "Short synthetic run; process-tree scope and Windows counters may omit GPU broker allocations. No numeric acceptance threshold is specified.",
    }
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--executable", type=Path)
    parser.add_argument("--cycles", type=int, default=50)
    args = parser.parse_args()
    if args.cycles < 10:
        parser.error("--cycles must be at least 10 to provide repeated trend samples")
    args.output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="antibody-structure-stress-") as tmp:
        root = Path(tmp)
        path = root / "Synthetic structure stress.ais"
        component_id, models, fixtures = create_case(path)
        result = run(path, args.output, component_id, models, fixtures, args.executable, args.cycles)
    (args.output / "structure-stress.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    summary = {key: result[key] for key in ("requirements", "webview2_runtime", "cycles", "interaction_summary", "resource_trends", "page_errors", "context_loss_events")}
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
