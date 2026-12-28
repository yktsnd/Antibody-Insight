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
