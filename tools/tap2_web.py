"""Serve the built workspace on loopback. Computation stays in the browser."""
import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import mimetypes
from pathlib import Path
from urllib.parse import unquote, urlsplit
import webbrowser

ROOT = Path(__file__).resolve().parents[1]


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

    def do_POST(self):
        self.reply(403, {})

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
        mime = {".js": "text/javascript", ".css": "text/css"}.get(target.suffix)
        self.reply(200, data, mime or mimetypes.guess_type(name)[0] or "application/octet-stream")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=4179, help="Keep this port for access to browser storage.")
    args = parser.parse_args()
    root = next((p for p in (ROOT / "build/tap-web", ROOT / "web/dist")
                 if (p / "index.html").is_file() and b'src="/assets/' in (p / "index.html").read_bytes()), None)
    if root is None:
        parser.error("Build Local Web first (web: npm run build).")
    with ThreadingHTTPServer(("127.0.0.1", args.port), LocalWorkspace) as server:
        server.root = root.resolve()
        server.host = f"127.0.0.1:{server.server_port}"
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
