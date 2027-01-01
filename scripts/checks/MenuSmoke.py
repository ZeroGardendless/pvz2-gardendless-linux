"""Render the real packaged account view with fake account data, never credentials."""
import argparse, re, threading, subprocess, os
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
root=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('--output',required=True);p.add_argument('--width',type=int,default=1280);p.add_argument('--height',type=int,default=900);a=p.parse_args()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(root/'public'),**kwargs)
 def do_GET(self):
  if self.path.startswith('/__account.html'):
   text="""<!doctype html><meta charset=\"utf-8\"><link rel=\"stylesheet\" href=\"/desktop/Menus.css\"><style>body{background:#15263b}</style><script type=\"module\">import{initializeGamePlatform}from'/desktop/Platform.js';window.__TAURI_INTERNALS__={invoke:async(command,args)=>({account:'',hasToken:false,displayName:''})};const api=window.electronAPI={};initializeGamePlatform(api);api.openAuthWindow('en','');</script>"""
   data=text.encode();self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
  else:super().do_GET()
 def log_message(self,*args):pass
with ThreadingHTTPServer(('127.0.0.1',0),Handler)as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 subprocess.run(['xvfb-run','-a','python',str(root/'scripts/ui/Capture.py'),'--worker','--url',f'http://127.0.0.1:{server.server_port}/__account.html?lang=en','--output',a.output,'--width',str(a.width),'--height',str(a.height)],env={**os.environ,'GDK_BACKEND':'x11'},check=True)
