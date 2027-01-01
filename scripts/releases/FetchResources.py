"""Download the same verified game resources on every release runner."""
import os
import re
import shutil
from pathlib import Path
import subprocess
import sys
import urllib.parse
import tempfile

url = os.environ['RESOURCES_URL']
expected = os.environ['RESOURCES_SHA256'].lower()
draft_prefix = 'draft:'
if not url.startswith(draft_prefix) and urllib.parse.urlsplit(url).scheme != 'https':
    raise ValueError('Resources require an HTTPS URL')
if len(expected) != 64 or any(c not in '0123456789abcdef' for c in expected):
    raise ValueError('Provide the SHA-256 printed by assets:bundle')
# The unpacker verifies SHA-256 before writing any file. Avoid hashing twice.
with tempfile.TemporaryDirectory() as directory:
    archive = Path(directory) / 'game-resources.zip'
    if url.startswith(draft_prefix):
        tag = url.removeprefix(draft_prefix)
        if not re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+', tag):
            raise ValueError('Invalid draft release tag')
        subprocess.run(['gh', 'release', 'download', tag, '--repo',
                        os.environ['GITHUB_REPOSITORY'], '--pattern', archive.name + '.part-*',
                        '--dir', directory], check=True)
        parts = sorted(Path(directory).glob(archive.name + '.part-*'))
        if not parts or any(part.name != f'{archive.name}.part-{index:03d}'
                            for index, part in enumerate(parts)):
            raise ValueError('Missing or invalid resource archive part')
        with archive.open('wb') as output:
            for part in parts:
                with part.open('rb') as source:
                    shutil.copyfileobj(source, output, length=1024**2)
                part.unlink()
    else:
        subprocess.run(['curl', '--fail', '--silent', '--show-error', '--location',
                        '--proto', '=https', '--connect-timeout', '30',
                        '--retry', '3', '--retry-all-errors', '--output', str(archive), url],
                       check=True)
    subprocess.run([sys.executable, 'scripts/assets/game-bundle.py', 'unpack',
                    '--archive', str(archive), '--sha256', expected], check=True)
