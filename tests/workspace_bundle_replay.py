"""Exercise the packaged four-pane WebView2 using a disposable profile."""
import argparse
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time

from playwright.sync_api import sync_playwright
from desktop_replay import check_replay_space

FIXTURES = {
    "Abagovomab": [46, 139.066, 0, .2534, 8.61],
    "Abrilumab": [45, 112.4051, 0, .7359, -6],
    "Cinrebafusp": [47, 112.5333, .2487, .0687, 9.3],
}


def verify(executable, fixtures, output):
    check_replay_space(output)
    origin = "https://antibody-insight.invalid/index.html"
    with tempfile.TemporaryDirectory(prefix="ai-bundle-") as profile:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        env = dict(os.environ, ANTIBODY_INSIGHT_WEBVIEW_STORAGE_PATH=profile,
                   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=f"--remote-debugging-port={port}")
        child = subprocess.Popen([str(executable.resolve())], env=env, cwd=profile,
                                 creationflags=subprocess.CREATE_NO_WINDOW)
        errors, checks = [], []
        try:
            with sync_playwright() as pw:
                for _ in range(150):
                    try:
                        with socket.create_connection(("127.0.0.1", port), timeout=.4):
                            break
                    except OSError:
                        time.sleep(.2)
                browser = pw.chromium.connect_over_cdp(f"http://127.0.0.1:{port}")
                context = browser.contexts[0]
                page = context.pages[0] if context.pages else context.wait_for_event("page")
                page.set_default_timeout(18000)
                page.on("pageerror", lambda err: errors.append(str(err)))
                page.on("request", lambda req: errors.append("unexpected POST") if req.method == "POST" else None)
                page.locator("#archive-id").wait_for()
                page.goto(origin+"?pdb=1IGT&chain=B")
                partner = page.get_by_label("Partner chain", exact=True)
                partner.select_option(index=1)
                page.get_by_text("B+A · Coordinate results", exact=True).wait_for()
                cells = page.locator(".tap-five strong")
                values = cells.evaluate_all("nodes=>nodes.map(n=>Number(n.dataset.value))")
                assert values == [45, 128.9658, .1174, .1111, 6.82], values
                cells.nth(1).click()
                page.get_by_text("Input Fv · No model-based rank", exact=True).wait_for()
                partner.select_option(index=2)
                page.get_by_text("No VH–VL contact", exact=False).first.wait_for()
                assert cells.nth(1).inner_text() == "—"
                checks.append("1IGT B+A five scores, B+C clears structure values")
                page.goto(origin+"?example=compare")
                page.locator('.component-btn').filter(has_text="pTT5 HC construct").last.click()
                page.locator('[data-sequence-cell="403"]').first.click()
                projection = page.locator("#structureContext")
                projection.filter(has_text="nt 403 · PDB H:108 · Seq M113").wait_for()
                assert "A403" in page.locator("#activeContext").text_content()
                page.locator('[data-sequence-cell="1"]').first.click()
                projection.filter(has_text="nt 1 · No mapped residue").wait_for()
                assert page.locator("#structureViewport canvas").count() > 0
                checks.append("C099 DNA 403 to M113 and H:108, unmapped base keeps structure")
                translated = page.locator('.translation-cell[data-track="0"][data-aa="27"]').first
                translated.click()
                assert "ATC → I27" in translated.get_attribute("title")
                assert translated.get_attribute("data-change") == "Missense"
                assert page.locator('[data-triplet=true]').count() == 3
                checks.append("DNA translation and triplet selection")
                field = page.get_by_role("group", name="Profile metric", exact=True)
                field.wait_for()
                assert field.get_by_text("GC%", exact=True).get_attribute("aria-pressed") == "true"
                assert page.get_by_label("Window", exact=True).input_value() == "25"
                field.get_by_text("%MinMax", exact=True).click()
                region = page.locator('.profile-regions button[aria-pressed=true]')
                assert region.inner_text() == 'CDR1'
                checks.append("CDR1 assignment on DNA profile")
                width = page.get_by_label("Window", exact=True)
                assert width.input_value() == "18"
                page.get_by_label("Codon reference").select_option("Chinese hamster")
                page.locator(".profile-graph .main-svg").first.wait_for()
                page.locator(".plot-controls").get_by_role("button", name="Summary", exact=True).click()
                page.locator(".dna-quick button").filter(has_text="CAI").click()
                page.get_by_text("Chart ▾", exact=True).click()
                assert page.get_by_label("Y-axis metric", exact=True).input_value() == "CAI"
                page.get_by_role("group", name="Plot source").get_by_text("Structure", exact=True).click()
                page.get_by_text("Coordinate results", exact=False).first.wait_for()
                checks.append("DNA GC, hamster %MinMax and CAI, linked protein TAP-2")
                for name, expected in FIXTURES.items():
                    page.goto(origin)
                    page.locator('input[accept*="pdb"]').first.set_input_files(fixtures / (name+".pdb"))
                    page.get_by_text("Calculate TAP-2 from this model", exact=True).click()
                    page.get_by_label("ABodyBuilder2 version").fill("Oxford regression fixture ecd57bf")
                    page.get_by_role("button", name="Calculate TAP-2", exact=True).click()
                    page.locator(".tap-five span").filter(has_text="TAP 2.0.1").first.wait_for()
                    values = page.locator(".tap-five strong").evaluate_all("nodes=>nodes.map(n=>Number(n.dataset.value))")
                    assert values == expected, (name, values)
                    checks.append(name)
                page.goto(origin+"?example=compare")
                page.locator("button.provenance.REF").first.click()
                assert "Immunity" in page.locator(".metric-context").inner_text()
                page.get_by_role("button", name="Next difference").click()
                page.locator("#activeContext").filter(has_text="M51").wait_for()
                page.get_by_role("button", name="Edit copy").click()
                page.get_by_text("Saved in browser", exact=False).first.wait_for()
                page.reload()
                page.locator("#activeContext").filter(has_text="M51").wait_for()
                checks.append("Reference, M51 and saved copy")
                page.get_by_role("button", name="Menu", exact=True).click()
                page.get_by_role("menuitem", name="Review decisions…").click()
                page.get_by_label("Reason", exact=True).fill("Check source revision")
                page.get_by_role("button", name="Record decision").click()
                page.get_by_text("Reopen selection", exact=True).wait_for()
                page.get_by_text("Saved in browser", exact=False).first.wait_for()
                page.reload()
                page.get_by_role("button", name="Menu", exact=True).click()
                page.get_by_role("menuitem", name="Review decisions…").click()
                page.get_by_text("Check source revision", exact=True).wait_for()
                status = page.get_by_label("Filter decisions")
                status.select_option("Reviewed")
                page.get_by_text("No matches", exact=True).wait_for()
                status.select_option("Hold")
                search = page.get_by_label("Search decisions")
                search.fill("revision")
                page.get_by_text("Reopen selection", exact=True).click()
                checks.append("Review queue by state and reason")
                page.locator("#activeContext").filter(has_text="M51").wait_for()
                checks.append("Decision retained after reload and selection restored")
                page.locator('.component-btn').filter(has_text="pTT5 HC construct").last.click()
                page.get_by_role("group", name="Plot source").get_by_text("DNA", exact=True).click()
                field.get_by_text("%MinMax", exact=True).click()
                width.select_option("17")
                width.select_option("18")
                page.get_by_label("Codon reference").select_option("Chinese hamster")
                page.wait_for_timeout(1400)
                page.reload()
                field.wait_for()
                assert field.get_by_text("%MinMax", exact=True).get_attribute("aria-pressed") == "true"
                assert width.input_value() == "18"
                assert page.get_by_label("Codon reference").input_value() == "Chinese hamster"
                checks.append("18 codons and reference restored after reload")
                assert not errors, errors
                output.write_text(json.dumps(dict(checks=checks,errors=errors)), encoding="utf-8")
                browser.close()
        finally:
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.terminate()
                child.wait(timeout=10)
            time.sleep(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--executable", type=Path, required=True)
    parser.add_argument("fixtures", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    verify(args.executable, args.fixtures, args.output)
