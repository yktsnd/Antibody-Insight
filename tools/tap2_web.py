"""Serve an existing Local Web build and the optional TAP model runner on loopback."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
import secrets
import subprocess
import sys
import threading
from urllib.parse import unquote, urlsplit
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
MAX_INPUT = 2 * 1024 * 1024
SLOT = threading.BoundedSemaphore(1)


class LocalWorkspace(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass  # Do not log project links.

    def reply(self, code, data, mime="application/json"):
        if isinstance(data, dict):
            data = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        return self.headers.get("Host") == self.server.host

    def do_GET(self):
        if not self.allowed():
            return self.reply(403, {})
        name = unquote(urlsplit(self.path).path).lstrip("/") or "index.html"
        root = self.server.root
        if any(x in name for x in ('\\', ':', '\0')):
            return self.reply(404, {})
        target = (root / name).resolve()
        if not target.is_relative_to(root) or not target.is_file():
            return self.reply(404, {})
        data = target.read_bytes()
        if target == root / "index.html":
            marker = f'<meta name="tap-model-token" content="{self.server.token}">'
            data = data.replace(b"</head>", marker.encode() + b"</head>", 1)
        mime = {".js": "text/javascript", ".css": "text/css"}.get(target.suffix)
        self.reply(200, data, mime or mimetypes.guess_type(name)[0] or "application/octet-stream")

    def do_POST(self):
        if (not self.allowed() or self.path != "/tap-model" or
                self.headers.get("Origin") != "http://" + self.server.host or
                self.headers.get("X-Model-Token") != self.server.token or
                self.headers.get_content_type() != "application/json"):
            return self.reply(403, {})
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if not 0 < n <= MAX_INPUT:
            return self.reply(413, {"error": "Choose a single Fv model under 2 MiB."})
        if not SLOT.acquire(blocking=False):
            return self.reply(409, {"error": "Another calculation is running."})
        try:
            result = subprocess.run(
                [sys.executable, "-I", "-B", str(ROOT / "tools/tap2_model.py")],
                input=self.rfile.read(n), capture_output=True, timeout=90, cwd=ROOT,
            )
            payload = json.loads(result.stdout)
            self.reply(200 if not result.returncode else 422, payload)
        except (ValueError, OSError, subprocess.TimeoutExpired):
            self.reply(503, {"error": "Calculation failed. Check the local TAP installation."})
        finally:
            SLOT.release()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    root = next((p for p in (ROOT / "build/tap-web", ROOT / "web/dist")
                 if (p / "index.html").is_file() and b"tap-model-token" in b"".join(
                     f.read_bytes() for f in (p / "assets").glob("index-*.js"))), None)
    if root is None:
        parser.error("Build Local Web first (web: npm run build).")
    with ThreadingHTTPServer(("127.0.0.1", 0), LocalWorkspace) as server:
        server.root = root.resolve()
        server.host = f"127.0.0.1:{server.server_port}"
        server.token = secrets.token_urlsafe()
        url = "http://" + server.host + "/"
        print(url, flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
