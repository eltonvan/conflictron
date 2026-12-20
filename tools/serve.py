#!/usr/bin/env python3
"""Static server for the rack with 'Cache-Control: no-cache', so edited ES modules are re-checked on every reload.
Usage: python3 tools/serve.py [port] [folder]   (defaults: 8000, rack)"""
import functools, http.server, sys

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
folder = sys.argv[2] if len(sys.argv) > 2 else "rack"
print(f"serving {folder}/ on http://localhost:{port}/")
http.server.ThreadingHTTPServer(("", port), functools.partial(H, directory=folder)).serve_forever()
