#!/usr/bin/env python3
"""
vuln-labs :: 01-auth :: 10-open-redirect (easy)

Stands in for a real external/attacker-controlled domain. Reaching this
server via the vulnerable app's /login?next= redirect is the proof that
the redirect target is genuinely unrestricted.

Usage:
    python3 external-site.py [port]   # default 9502
"""
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

port = int(sys.argv[1]) if len(sys.argv) > 1 else 9502

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        print(f"\n[EXTERNAL SITE] {self.client_address[0]} arrived via {self.path}\n")
        self.send_response(200)
        self.send_header('Content-Type', 'text/html')
        self.end_headers()
        self.wfile.write(b"""
        <html><body style="font-family: sans-serif; max-width: 600px; margin: 60px auto;">
        <h1>Definitely Not The Real App</h1>
        <p style="color: green;"><b>FLAG{open_redirect_medium_ok}</b><br>
        The app's own /login redirect sent you here \xe2\x80\x94 an entirely different, attacker-controlled server.</p>
        </body></html>
        """)

    def log_message(self, format, *args):
        pass

print(f"[external-site] listening on 0.0.0.0:{port} - waiting to be reached via the open redirect...")
HTTPServer(('0.0.0.0', port), Handler).serve_forever()
