"""Check release version gates and branding in an isolated source fixture."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[2]
script = root/'scripts/releases/PrepareCommunity.mjs'
with tempfile.TemporaryDirectory(prefix='ge-community-release-') as folder:
    work = Path(folder)
    def write(path, value):
        target=work/path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(value)
    write('package.json', '{"version":"0.17.0"}')
    write('src-tauri/tauri.conf.json', json.dumps({'version':'0.17.0', 'productName':'PvZ2 Gardendless',
          'identifier':'com.zero.gardendless','app':{'windows':[{'title':'PvZ2: Gardendless'}]}}))
    write('src-tauri/Cargo.toml', '[package]\nversion = "0.17.0"\n')
    write('public/app-info.json', '{"Version":"0.17.0"}')
    write('packaging/flatpak/com.zero.gardendless.desktop', '[Desktop Entry]\nName=PvZ2 Gardendless\nExec=gardendless\n')
    write('packaging/flatpak/com.zero.gardendless.metainfo.xml','<component><name>PvZ2 Gardendless</name></component>')
    original=(work/'src-tauri/tauri.conf.json').read_text()
    def run(tag):
        return subprocess.run(['node',str(script)],cwd=work,env={**os.environ,'RELEASE_TAG':tag},capture_output=True,text=True)
    write('public/assets/main/index.js', 'window.__pvzBundle.get()')
    for tag in ['', 'v0.17.0']:
        result=run(tag)
        assert result.returncode!=0 and 'standalone Cocos' in result.stderr
        assert (work/'src-tauri/tauri.conf.json').read_text()==original
    write('public/assets/main/index.js', 'System.register("chunks:///_virtual/Game.ts", [], function() {});')
    assert run('').returncode==0
    assert (work/'src-tauri/tauri.conf.json').read_text()==original
    for tag in ['v0.16.44','wrong','v0.17.1','v0.17.0;echo bad']:
        assert run(tag).returncode!=0,tag
        assert (work/'src-tauri/tauri.conf.json').read_text()==original
    result=run('v0.17.0')
    assert result.returncode==0,result.stderr
    config=json.loads((work/'src-tauri/tauri.conf.json').read_text())
    assert config['productName']=='PvZ2 Gardendless Community Edition'
    assert config['app']['windows'][0]['title']==config['productName']
    assert config['identifier']=='com.zero.gardendless'
    assert 'Name=PvZ2 Gardendless Community Edition' in (work/'packaging/flatpak/com.zero.gardendless.desktop').read_text()
print('PASS: release-only Community Edition branding, unchanged identity, intermediate build behavior and version mismatch guards.')
