#!/usr/bin/env python3
"""Remove allowlisted reproducible build caches; retain source, exports and backups."""
import argparse
import fcntl
import json
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / 'src-tauri/target'
DISPOSABLE = ('debug', 'release', 'x86_64-pc-windows-gnu', 'png-optimization', 'flatpak-membrane-live', 'aurum/render-full-quality')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='Delete listed caches and prune old local Flatpak history')
    args = parser.parse_args()
    lock_path = TARGET / 'flatpak/independent-release.lock'
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit('A Flatpak job is active. Cleanup left all files unchanged.')
        for process in ('cargo', 'rustc', 'flatpak', 'flatpak-builder'):
            if subprocess.run(['pgrep', '-x', process], stdout=subprocess.DEVNULL).returncode == 0:
                raise SystemExit(f'{process} is running. Cleanup left all files unchanged.')
        for relative in DISPOSABLE:
            directory = TARGET / relative
            if directory.is_symlink():
                raise SystemExit(f'Refusing symlink: {directory}')
            if not directory.exists():
                continue
            size = subprocess.check_output(['du', '-sh', str(directory)], text=True).split()[0]
            print(f'{"Removing" if args.apply else "Would remove"}: {relative} ({size})', flush=True)
            if args.apply:
                shutil.rmtree(directory)
        # Asset-embedded project outputs multiply across feature/profile hashes.
        # Drop only our crate's outputs; SDK dependencies remain cached.
        release = TARGET / 'flatpak/cargo-target/release'
        generated = []
        for area in ('build', 'deps', '.fingerprint'):
            generated.extend((release / area).glob('gardendless-*'))
        generated.extend(release / name for name in ('gardendless', 'gardendless.d'))
        for artifact in generated:
            if artifact.is_symlink():
                raise SystemExit(f'Refusing symlink: {artifact}')
            if not artifact.exists():
                continue
            print(f'{"Removing" if args.apply else "Would remove"}: {artifact.relative_to(TARGET)}', flush=True)
            if args.apply:
                if artifact.is_dir():
                    shutil.rmtree(artifact)
                else:
                    artifact.unlink()
        repo = TARGET / 'flatpak/repo'
        if repo.exists():
            command = ['ostree', f'--repo={repo}', 'prune', '--refs-only', '--depth=1']
            if not args.apply:
                command.append('--no-prune')
            subprocess.run(command, check=True)
        print(json.dumps({'applied': args.apply, 'preserved': ['source', 'public', 'exports', 'backups', 'current Flatpak bundle', 'current and previous Flatpak commits']}))


if __name__ == '__main__':
    main()
