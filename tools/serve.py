#!/usr/bin/env python3
"""Static server for the whole repo, so the rack (/rack/) can load ../assets/ (the hope-ladder pictures).
'/' redirects to '/rack/'. Sends 'Cache-Control: no-cache', so edited ES modules are re-checked on every reload.
Serves only files under the repo folder (no .env, no data/, no takes/, no .git): see BLOCK.
Usage: python3 tools/serve.py [port]     (default 8000)  ->  http://localhost:8000/"""
import functools, http.server, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLOCK = (".env", ".git", "data", "takes", "out", "tests", "tools", "deploy", ".venv", "node_modules")        # never served

class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.send_response(302); self.send_header("Location", "/rack/"); self.end_headers(); return
        first = self.path.lstrip("/").split("/")[0].split("?")[0]
        if first in BLOCK or first.startswith(".env"):
            self.send_error(404); return
        super().do_GET()
    do_HEAD = do_GET
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
print(f"serving {ROOT} on http://localhost:{port}/  (rack at /rack/)")
http.server.ThreadingHTTPServer(("", port), functools.partial(H, directory=ROOT)).serve_forever()
