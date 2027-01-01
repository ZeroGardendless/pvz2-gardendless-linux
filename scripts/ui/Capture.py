#!/usr/bin/env python3
"""Capture the actual launcher/overlay in a disposable WebKit context."""
import argparse,os,subprocess,sys,threading
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[2]
p=argparse.ArgumentParser();p.add_argument('--worker',action='store_true');p.add_argument('--url');p.add_argument('--surface',choices=['launcher','launcher-settings','releases','gpnext','gardenest','settings','community','pvp'],default='launcher');p.add_argument('--output',type=Path,required=True);p.add_argument('--width',type=int,default=1280);p.add_argument('--height',type=int,default=900);a=p.parse_args()
if a.worker:
 os.environ["GDK_BACKEND"]="x11"
 import gi
 gi.require_version('Gtk','3.0');gi.require_version('WebKit2','4.1')
 from gi.repository import Gtk,WebKit2,GLib
 Gtk.init([]);context=WebKit2.WebContext.new_ephemeral();view=WebKit2.WebView.new_with_context(context);window=Gtk.Window();window.set_default_size(a.width,a.height);window.add(view)
 def snapshot_done(view,result,*unused):
  try:view.get_snapshot_finish(result).write_to_png(str(a.output));print('CAPTURED',a.output,'TITLE',view.get_title(),flush=True)
  finally:Gtk.main_quit()
 def snapshot():view.get_snapshot(WebKit2.SnapshotRegion.VISIBLE,WebKit2.SnapshotOptions.NONE,None,snapshot_done,None);return False
 def loaded(view,event):
  if event==WebKit2.LoadEvent.FINISHED:GLib.timeout_add(2200,snapshot)
 view.connect('load-changed',loaded);window.show_all();view.load_uri(a.url);GLib.timeout_add_seconds(35,lambda:Gtk.main_quit());Gtk.main();sys.exit(0 if a.output.exists()else 1)
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT/'public'),**kwargs)
 def do_GET(self):
  if self.path.startswith('/__menus.html'):
   data=(ROOT/'scripts/checks/MenuPresentation.html').read_text().replace('tauri://localhost/','/').replace('__MENU_KIND__','auth' if 'view=pvp' in self.path else 'community').encode();self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
  elif self.path=='/__settings.html':
   data=(ROOT/'scripts/checks/ActiveSettingsSmoke.html').read_bytes();self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
  elif self.path=='/__gardenest.html':
   data=(ROOT/'scripts/checks/GardenestSmoke.html').read_bytes();self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
  elif self.path=='/__overlay.html':
   data=(ROOT/'scripts/checks/OverlaySmoke.html').read_bytes();self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
  else:super().do_GET()
 def log_message(self,*args):pass
a.output.parent.mkdir(parents=True,exist_ok=True)
with ThreadingHTTPServer(('127.0.0.1',0),Handler)as server:
 threading.Thread(target=server.serve_forever,daemon=True).start()
 url=f'http://127.0.0.1:{server.server_port}/'+('__menus.html?view='+a.surface if a.surface in ['community','pvp'] else 'launcher/index.html#releases'if a.surface=='releases'else'launcher/index.html#settings'if a.surface=='launcher-settings'else'launcher/index.html'if a.surface=='launcher'else'__settings.html'if a.surface=='settings'else'__gardenest.html'if a.surface=='gardenest'else'__overlay.html')
 subprocess.run(['xvfb-run','-a',sys.executable,__file__,'--worker','--url',url,'--output',str(a.output),'--width',str(a.width),'--height',str(a.height)],env={**os.environ,'GDK_BACKEND':'x11'},check=True)
