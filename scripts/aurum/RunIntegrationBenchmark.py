#!/usr/bin/env python3
"""Measure in the actual Linux WebKit runtime with an ephemeral profile."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import shlex
import subprocess
import threading

root = Path(__file__).resolve().parents[2]
work = root / 'src-tauri/target/aurum'


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        content = (work / 'integration-benchmark.html').read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(content)

    def do_POST(self):
        if self.path != '/__result':
            return self.send_error(404)
        length = int(self.headers.get('Content-Length', 0))
        if not 0 < length < 100000:
            return self.send_error(400)
        (root / 'docs/aurum/IntegrationBenchmark.json').write_bytes(self.rfile.read(length))
        self.send_response(200)
        self.end_headers()

    def log_message(self, *_args):
        pass


subprocess.run(['node', 'scripts/aurum/PrepareIntegrationBenchmark.mjs'], cwd=root, check=True)
helper = work / 'webkit-render-probe'
flags = subprocess.check_output(['pkg-config', '--cflags', '--libs', 'webkit2gtk-4.1'], text=True)
subprocess.run(['cc', str(root / 'scripts/launcher/RenderWebKitSmoke.c'), '-o', str(helper), *shlex.split(flags)], check=True)
with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        subprocess.run(['xvfb-run', '-a', str(helper), f'http://127.0.0.1:{server.server_port}/', '100'],
                       env={**os.environ, 'GDK_BACKEND': 'x11'}, check=True, timeout=110)
    finally:
        server.shutdown()
