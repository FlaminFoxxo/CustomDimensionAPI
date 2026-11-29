"""Packages Shattered Sky for installation.

    python3 tools/package.py            # validate, then build dist/
    python3 tools/package.py --no-validate

Outputs (in ShatteredSky/dist/):
  ShatteredSky.mcaddon     both packs; double-click / open with Minecraft to import
  ShatteredSky_BP.mcpack   behavior pack only (for servers that import packs separately)
  ShatteredSky_RP.mcpack   resource pack only
"""

from __future__ import annotations

import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKS = ("ShatteredSky_BP", "ShatteredSky_RP")
DIST = ROOT / "dist"
SKIP_NAMES = {".DS_Store", "Thumbs.db", "desktop.ini"}


def pack_files(pack: Path):
    for path in sorted(pack.rglob("*")):
        if path.is_file() and path.name not in SKIP_NAMES and not any(part.startswith(".") for part in path.parts):
            yield path


PLACEHOLDERS = ROOT / "placeholders"


def placeholder_files(pack_name: str):
    """Stand-in models for files the real pack doesn't have yet (see tools/placeholders.py)."""
    side = {"ShatteredSky_RP": "RP", "ShatteredSky_BP": "BP"}[pack_name]
    base = PLACEHOLDERS / side
    if not base.is_dir():
        return
    for path in sorted(base.rglob("*")):
        if path.is_file():
            rel = path.relative_to(base)
            if not (ROOT / pack_name / rel).exists():
                yield path, rel


def write_zip(target: Path, packs: tuple[str, ...], nest: bool) -> int:
    count = 0
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for name in packs:
            pack = ROOT / name
            for path in pack_files(pack):
                arc = path.relative_to(ROOT if nest else pack)
                zf.write(path, arc.as_posix())
                count += 1
            for path, rel in placeholder_files(name):
                arc = (Path(name) / rel) if nest else rel
                zf.write(path, arc.as_posix())
                count += 1
    return count


def main(argv: list[str]) -> int:
    if "--no-validate" not in argv:
        result = subprocess.run([sys.executable, str(ROOT / "tools" / "validate.py")])
        if result.returncode != 0:
            print("Validation failed; fix the errors above or pass --no-validate.")
            return result.returncode
    version = json.loads((ROOT / "ShatteredSky_BP" / "manifest.json").read_text())["header"]["version"]
    DIST.mkdir(exist_ok=True)
    outputs = [
        (DIST / "ShatteredSky.mcaddon", PACKS, True),
        (DIST / "ShatteredSky_BP.mcpack", (PACKS[0],), False),
        (DIST / "ShatteredSky_RP.mcpack", (PACKS[1],), False),
    ]
    for target, packs, nest in outputs:
        files = write_zip(target, packs, nest)
        print(f"built {target.relative_to(ROOT)} ({files} files, {target.stat().st_size // 1024} KB) v{version}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
