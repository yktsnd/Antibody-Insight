"""Capture high-resolution screenshots of all 8+ design states for visual critique and iteration."""
import functools
import http.server
import pathlib
import socketserver
import threading
import time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]  # repo root
OUT_DIR = ROOT / "docs" / "design" / "renders"
OUT_DIR.mkdir(parents=True, exist_ok=True)

STATES = [
    ("01", "01-project-4pane-overview.png"),
    ("01b", "01b-project-4pane-dark.png"),
    ("02", "02-sequences-zoomed-cdr-tracks.png"),
    ("03", "03-plasmid-to-sequence-detail.png"),
    ("04", "04-structures-compare-overlay.png"),
    ("05", "05-antibodies-plots-quantitative.png"),
    ("06", "06-library-parts-browser.png"),
    ("07", "07-design-before-after.png"),
    ("08", "08-ai-side-panel-open.png"),
]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def main():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()

        with sync_playwright() as p:
            browser = p.chromium.launch(
                channel="msedge",
                headless=True,
                args=[
                    "--use-gl=angle",
                    "--use-angle=swiftshader",
                    "--enable-webgl",
                    "--ignore-gpu-blocklist",
                ],
            )
            page = browser.new_page(viewport={"width": 1680, "height": 1020}, device_scale_factor=1.5)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

            for state_id, filename in STATES:
                url = f"http://127.0.0.1:{port}/docs/design/prototype/index.html?state={state_id}"
                page.goto(url, wait_until="networkidle")
                time.sleep(0.9)  # allow WebGL 3Dmol & Plotly render settle
                out_path = OUT_DIR / filename
                page.screenshot(path=str(out_path))
                print(f"Captured {out_path.name}")

            if errors:
                print("Console/Page errors:", errors)
            browser.close()
        httpd.shutdown()


if __name__ == "__main__":
    main()
