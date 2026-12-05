"""Compiles every Texel source in textures_src/ into the resource pack.

    python3 tools/build_textures.py            # build all textures + flipbooks + art briefs
    python3 tools/build_textures.py --sheets   # also write review sheets to dist/texture_sheets/

Sources (Texel 0.9.2 specs and families, see https://github.com/FlaminFoxxo/texel-mcp):
  textures_src/blocks/  -> RP/textures/blocks/shsky/<name>.png   (+ _top/_side/_bottom parts)
  textures_src/items/   -> RP/textures/items/shsky/<name>.png
  textures_src/armor/   -> RP/textures/models/armor/<name>.png   (shsky_<tier>_1 / _2)

Family member ids use '-' (Texel's rule); output files use '_' to match Bedrock texture names.
Hand-made PNGs placed directly in textures_src/<kind>/ are copied as they are and override a generated
texture of the same name (an optional <name>.png.flipbook.json holds {"ticks_per_frame": n} for strips).
Entity textures (RP/textures/entity/shsky/) are never touched by this script.
Animated textures compile to a vertical strip; their Java .png.mcmeta is converted into an entry in
RP/textures/flipbook_textures.json. The build fails if Texel reports any error.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "textures_src"
RP = ROOT / "ShatteredSky_RP"
TEXEL = ROOT / "node_modules" / "texel-mcp" / "dist" / "texel.mjs"
TARGETS = {
    "blocks": (RP / "textures" / "blocks" / "shsky", "textures/blocks/shsky"),
    "items": (RP / "textures" / "items" / "shsky", "textures/items/shsky"),
    "armor": (RP / "textures" / "models" / "armor", "textures/models/armor"),
}


def texel(args: list[str]) -> tuple[int, str]:
    proc = subprocess.run(["node", str(TEXEL), *args], capture_output=True, text=True,
                          env={"TEXEL_NO_UPDATE_CHECK": "1", "PATH": "/usr/local/bin:/usr/bin:/bin"})
    return proc.returncode, proc.stdout + proc.stderr


def briefs_of(doc: dict) -> list[tuple[str, str, dict, str]]:
    """(member name, brief, palette, layout) for a spec or each family member."""
    if doc.get("kind") == "family":
        base = doc["base"]
        out = []
        for member, patch in {**doc.get("variants", {})}.items():
            palette = {**base.get("palette", {}), **patch.get("palette", {})}
            out.append((member, patch.get("description") or base.get("description") or doc.get("description", ""),
                        palette, base.get("layout", "")))
        return out
    return [(doc.get("name", ""), doc.get("description", ""), doc.get("palette", {}), doc.get("layout", ""))]


def main(argv: list[str]) -> int:
    if not TEXEL.is_file():
        print("texel-mcp is not installed: run `npm install` in the ShatteredSky folder.")
        return 2
    sheets = "--sheets" in argv
    sheet_dir = ROOT / "dist" / "texture_sheets"
    if sheets:
        sheet_dir.mkdir(parents=True, exist_ok=True)

    failures: list[str] = []
    flipbooks: list[dict] = []
    briefs: list[tuple[str, str, str, dict, str]] = []
    written = 0

    for kind, (dest, atlas_prefix) in TARGETS.items():
        src_dir = SRC / kind
        if kind == "armor":
            dest.mkdir(parents=True, exist_ok=True)
            for old in dest.glob("shsky_*.png"):
                old.unlink()
        else:
            if dest.exists():
                shutil.rmtree(dest)
            dest.mkdir(parents=True)
        # Specs only: <name>.png.flipbook.json files are settings for hand-made strips, handled below.
        for source in sorted(f for f in src_dir.glob("*.json") if not f.name.endswith(".flipbook.json")):
            doc = json.loads(source.read_text())
            is_family = doc.get("kind") == "family"
            with tempfile.TemporaryDirectory() as tmp:
                tmp_path = Path(tmp)
                if is_family:
                    args = ["family", str(source), "-o", str(tmp_path)]
                    if sheets:
                        args += ["--lineup", str(sheet_dir / f"{kind}_{source.stem}.png")]
                else:
                    stem = source.name.removesuffix(".json")
                    args = ["build", str(source), "-o", str(tmp_path / f"{stem}.png")]
                    if sheets:
                        args += ["--sheet", str(sheet_dir / f"{kind}_{stem}.png")]
                code, log = texel(args)
                if code != 0:
                    failures.append(f"{source.relative_to(ROOT)} (exit {code})\n{log[-1500:]}")
                    continue
                for png in sorted(tmp_path.glob("*.png")):
                    name = png.stem.replace("-", "_")
                    target = dest / f"{name}.png"
                    shutil.copyfile(png, target)
                    written += 1
                    mcmeta = png.with_name(png.name + ".mcmeta")
                    if mcmeta.is_file():
                        anim = json.loads(mcmeta.read_text()).get("animation", {})
                        flipbooks.append({
                            "flipbook_texture": f"{atlas_prefix}/{name}",
                            "atlas_tile": f"shsky:{name}",
                            "ticks_per_frame": int(anim.get("frametime", 1)),
                        })
            for member, brief, palette, layout in briefs_of(doc):
                briefs.append((kind, member.replace("-", "_"), brief, palette, layout))
        # Hand-made PNGs (e.g. painted in Blockbench) sit next to the specs and win over generated ones.
        for png in sorted(src_dir.glob("*.png")):
            shutil.copyfile(png, dest / png.name)
            written += 1
            mcmeta = png.with_name(png.name + ".flipbook.json")
            if mcmeta.is_file():
                flipbooks.append({"flipbook_texture": f"{atlas_prefix}/{png.stem}", "atlas_tile": f"shsky:{png.stem}",
                                  **json.loads(mcmeta.read_text())})

    (RP / "textures" / "flipbook_textures.json").write_text(json.dumps(flipbooks, indent=2) + "\n")
    write_briefs(briefs)

    if failures:
        print("Texel reported errors:")
        for failure in failures:
            print("-", failure)
        return 1
    print(f"Wrote {written} PNGs, {len(flipbooks)} flipbook entries, {len(briefs)} art briefs.")
    return 0


def write_briefs(briefs: list[tuple[str, str, str, dict, str]]) -> None:
    lines = [
        "# Shattered Sky: Art Briefs",
        "",
        "Generated by `tools/build_textures.py` from the `description` and `palette` of every Texel source in",
        "`textures_src/`. To change a texture, edit its source and rebuild; to hand-paint one, replace the PNG",
        "and keep this brief as the target. Mob, boss and model briefs are added with their phases.",
        "",
    ]
    titles = {"blocks": "Blocks", "items": "Items", "armor": "Worn armor (64×32, Bedrock humanoid armor layout)"}
    for kind in ("blocks", "items", "armor"):
        lines += [f"## {titles[kind]}", "", "| Texture | Layout | Brief | Palette |", "|---|---|---|---|"]
        for k, name, brief, palette, layout in briefs:
            if k != kind:
                continue
            swatches = ", ".join(f"{role} `{value}`" for role, value in palette.items() if str(value).startswith("#"))
            lines.append(f"| `{name}` | {layout} | {brief} | {swatches} |")
        lines.append("")
    (ROOT / "docs" / "ART_BRIEFS.md").write_text("\n".join(lines))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
