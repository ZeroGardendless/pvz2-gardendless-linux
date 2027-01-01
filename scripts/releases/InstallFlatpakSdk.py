"""Install the exact SDK/runtime and matching SDK extensions from the recipe."""
import configparser
import json
from pathlib import Path
import subprocess

recipe = json.loads(Path('packaging/flatpak/com.zero.gardendless.json').read_text())
def run(*args):
    subprocess.run(['flatpak', *args], check=True)
run('remote-add', '--user', '--if-not-exists', 'flathub',
    'https://dl.flathub.org/repo/flathub.flatpakrepo')
for item in ['sdk', 'runtime']:
    run('install', '--user', '--assumeyes', 'flathub',
        f"{recipe[item]}//{recipe['runtime-version']}")
metadata = configparser.ConfigParser(interpolation=None, strict=False)
metadata.read_string(subprocess.check_output(['flatpak', 'info', '--show-metadata',
                    f"{recipe['sdk']}//{recipe['runtime-version']}"], text=True))
for extension in recipe['sdk-extensions']:
    section = 'Extension ' + extension.rsplit('.', 1)[0]
    branch = metadata.get(section, 'version')
    run('install', '--user', '--assumeyes', 'flathub', f'{extension}//{branch}')
