"""Generates stand-in models for every model in docs/MODEL_BRIEFS.md that the add-on already references.

    python3 tools/placeholders.py

Output goes to ShatteredSky/placeholders/RP/ (never into the pack folders). tools/package.py copies a
placeholder into the built .mcaddon only when the real file (made in Blockbench) is missing, so real
models replace stand-ins automatically and the two never conflict in git.

Each stand-in uses the exact geometry identifier, the required bone names, every listed animation and the
texture path from the brief: shaded, speckled colour cells (one per colour, faces sized per cube, eyes on the
head's front), with glow parts semi-transparent (entity_emissive_alpha) where the brief asks for glow.
"""

from __future__ import annotations

import json
import random
import shutil
import zlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pngkit import Canvas, hex_color  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "placeholders" / "RP"
CELL = 16  # px per colour cell in the placeholder texture
TEX = 128

# bone: (parent, pivot, [cubes as (origin, size)], colour, glow)
Bone = tuple


def B(parent, pivot, cubes, color, glow=False) -> Bone:
    return (parent, pivot, cubes, color, glow)


MODELS: dict[str, dict] = {
    "skywhale": {"bounds": (14, 8), "bones": {
        "root": B(None, [0, 0, 0], [], "#F2E8D0"),
        "body": B("root", [0, 40, 0], [([-32, 16, -80], [64, 56, 160])], "#F2E8D0"),
        "head": B("body", [0, 40, -80], [([-28, 20, -112], [56, 48, 32])], "#E8DCC0"),
        "jaw": B("head", [0, 24, -88], [([-26, 14, -110], [52, 8, 30])], "#8FC8F0", True),
        "tail_base": B("body", [0, 44, 80], [([-20, 28, 80], [40, 32, 32])], "#E8DCC0"),
        "tail_mid": B("tail_base", [0, 44, 112], [([-12, 34, 112], [24, 20, 28])], "#E8DCC0"),
        "tail_fluke": B("tail_mid", [0, 44, 140], [([-36, 40, 140], [72, 6, 20])], "#E3C25A"),
        "fin_left": B("body", [32, 28, -20], [([32, 26, -36], [40, 4, 28])], "#E3C25A"),
        "fin_right": B("body", [-32, 28, -20], [([-72, 26, -36], [40, 4, 28])], "#E3C25A"),
        "back_garden": B("body", [0, 72, 0], [([-20, 72, -24], [40, 6, 40]), ([-2, 78, -6], [4, 18, 4]), ([-10, 92, -14], [20, 12, 20])], "#C3D27A"),
        "harness": B("body", [0, 72, 0], [([-34, 70, -48], [68, 4, 96])], "#8A6A3A"),
    }, "locators": {"seat_0": [0, 74, -26], "seat_1": [0, 74, -6], "seat_2": [0, 74, 14], "seat_3": [0, 74, 34]},
        "anims": {"swim": ("loop", 4.0), "idle": ("loop", 6.0), "bump": ("once", 0.6)}},
    "gale_wisp": {"bounds": (2, 2), "bones": {
        "root": B(None, [0, 0, 0], [], "#E8FBFF"),
        "core": B("root", [0, 6, 0], [([-2, 4, -2], [4, 4, 4])], "#FFD45A"),
        "swirl_1": B("root", [0, 6, 0], [([-5, 5, -5], [10, 1, 10])], "#E8FBFF"),
        "swirl_2": B("root", [0, 6, 0], [([-4, 8, -4], [8, 1, 8])], "#9FE6F5"),
        "swirl_3": B("root", [0, 6, 0], [([-3, 2, -3], [6, 1, 6])], "#9FE6F5"),
        "tail": B("root", [0, 3, 2], [([-1, 0, 2], [2, 4, 2])], "#E8FBFF"),
    }, "anims": {"float": ("loop", 2.0), "attack": ("once", 0.5)}, "alpha": 170},
    "shardling": {"bounds": (2, 2), "bones": {
        "root": B(None, [0, 0, 0], [], "#CFC8B8"),
        "body": B("root", [0, 6, 0], [([-6, 6, -5], [12, 9, 10])], "#CFC8B8"),
        "head": B("body", [0, 15, -2], [([-4, 15, -6], [8, 5, 7])], "#B9B2A2"),
        "crystals": B("body", [0, 15, 2], [([-4, 15, 0], [3, 6, 3]), ([1, 15, 1], [3, 8, 3])], "#F6E7A8"),
        "arm_left": B("body", [7, 14, 0], [([6, 6, -2], [3, 8, 4])], "#B9B2A2"),
        "arm_right": B("body", [-7, 14, 0], [([-9, 6, -2], [3, 8, 4])], "#B9B2A2"),
        "leg_left": B("root", [3, 6, 0], [([1, 0, -2], [4, 6, 4])], "#A39C8C"),
        "leg_right": B("root", [-3, 6, 0], [([-5, 0, -2], [4, 6, 4])], "#A39C8C"),
    }, "anims": {"walk": ("loop", 1.2), "idle": ("loop", 3.0), "curl": ("once", 0.6), "roll": ("loop", 0.5)},
        "variants": {"shardling_storm": {"#CFC8B8": "#4A5268", "#B9B2A2": "#3E4558", "#A39C8C": "#343A4A", "#F6E7A8": "#7FB8FF"}}},
    "lumenari_sentinel": {"bounds": (3, 4), "bones": {
        "root": B(None, [0, 0, 0], [], "#EDE8DC"),
        "body": B("root", [0, 18, 0], [([-6, 18, -4], [12, 18, 8]), ([-5, 8, -3], [10, 10, 6])], "#EDE8DC"),
        "head": B("body", [0, 36, 0], [([-4, 36, -4], [8, 8, 8])], "#EDE8DC"),
        "visor": B("head", [0, 40, -4], [([-3, 39, -5], [6, 2, 1])], "#8FC8F0", True),
        "hand_left": B("body", [11, 24, 0], [([9, 22, -2], [4, 5, 4])], "#E3C25A"),
        "hand_right": B("body", [-11, 24, 0], [([-13, 22, -2], [4, 5, 4])], "#E3C25A"),
        "lance": B("hand_right", [-11, 24, 0], [([-12, 14, -1], [2, 30, 2])], "#E3C25A"),
        "shield": B("hand_left", [11, 24, 0], [([12, 16, -6], [2, 14, 12])], "#E3C25A"),
    }, "anims": {"dormant": ("loop", 4.0), "awaken": ("once", 1.5), "float": ("loop", 3.0), "thrust": ("once", 1.2), "pulse": ("once", 1.0)}},
    "stormhawk": {"bounds": (2, 2), "bones": {
        "root": B(None, [0, 0, 0], [], "#5E6678"),
        "body": B("root", [0, 6, 0], [([-3, 4, -5], [6, 5, 10])], "#5E6678"),
        "head": B("body", [0, 8, -5], [([-2, 8, -8], [4, 4, 4])], "#6E7688"),
        "beak": B("head", [0, 9, -8], [([-1, 8, -10], [2, 2, 2])], "#E3C25A"),
        "wing_left": B("body", [3, 8, 0], [([3, 7, -4], [8, 1, 7])], "#5E6678"),
        "wing_left_tip": B("wing_left", [11, 8, 0], [([11, 7, -3], [5, 1, 5])], "#7FB8FF", True),
        "wing_right": B("body", [-3, 8, 0], [([-11, 7, -4], [8, 1, 7])], "#5E6678"),
        "wing_right_tip": B("wing_right", [-11, 8, 0], [([-16, 7, -3], [5, 1, 5])], "#7FB8FF", True),
        "tail": B("body", [0, 6, 5], [([-2, 5, 5], [4, 1, 6])], "#4E5668"),
        "leg_left": B("body", [1, 4, 0], [([1, 0, -1], [1, 4, 1])], "#E3C25A"),
        "leg_right": B("body", [-2, 4, 0], [([-2, 0, -1], [1, 4, 1])], "#E3C25A"),
    }, "anims": {"fly": ("loop", 0.6), "glide": ("loop", 2.0), "dive": ("loop", 1.0), "perch": ("loop", 3.0)}},
    "sunmoth": {"bounds": (1, 1), "bones": {
        "root": B(None, [0, 0, 0], [], "#F5E6A8"),
        "body": B("root", [0, 3, 0], [([-1, 2, -3], [2, 2, 6])], "#FFF2B0", True),
        "head": B("body", [0, 3, -3], [([-1, 2, -5], [2, 2, 2])], "#F5E6A8"),
        "wing_left_upper": B("body", [1, 4, 0], [([1, 4, -3], [6, 0.1, 4])], "#E3C25A"),
        "wing_left_lower": B("body", [1, 4, 0], [([1, 4, 1], [4, 0.1, 3])], "#E3C25A"),
        "wing_right_upper": B("body", [-1, 4, 0], [([-7, 4, -3], [6, 0.1, 4])], "#E3C25A"),
        "wing_right_lower": B("body", [-1, 4, 0], [([-5, 4, 1], [4, 0.1, 3])], "#E3C25A"),
    }, "anims": {"flutter": ("loop", 0.25)}},
    "tempest_colossus": {"bounds": (8, 11), "bones": {
        "root": B(None, [0, 0, 0], [], "#3A4258"),
        "waist": B("root", [0, 64, 0], [([-16, 56, -10], [32, 16, 20])], "#3A4258"),
        "chest": B("waist", [0, 72, 0], [([-28, 72, -14], [56, 44, 28])], "#3A4258"),
        "head": B("chest", [0, 116, 0], [([-10, 116, -12], [20, 18, 20])], "#4A5268"),
        "eye": B("head", [0, 126, -12], [([-3, 124, -13], [6, 4, 1])], "#E8F4FF", True),
        "core": B("chest", [0, 96, -14], [([-8, 88, -16], [16, 16, 4])], "#7FB8FF", True),
        "shoulder_left": B("chest", [28, 108, 0], [([28, 100, -10], [16, 16, 20])], "#B08A34"),
        "arm_left": B("shoulder_left", [36, 100, 0], [([30, 76, -7], [12, 24, 14])], "#3A4258"),
        "forearm_left": B("arm_left", [36, 76, 0], [([31, 52, -7], [10, 24, 14])], "#3A4258"),
        "fist_left": B("forearm_left", [36, 52, 0], [([29, 40, -9], [14, 12, 18])], "#4A5268"),
        "shoulder_right": B("chest", [-28, 108, 0], [([-44, 100, -10], [16, 16, 20])], "#B08A34"),
        "arm_right": B("shoulder_right", [-36, 100, 0], [([-42, 76, -7], [12, 24, 14])], "#3A4258"),
        "forearm_right": B("arm_right", [-36, 76, 0], [([-41, 52, -7], [10, 24, 14])], "#3A4258"),
        "fist_right": B("forearm_right", [-36, 52, 0], [([-43, 40, -9], [14, 12, 18])], "#4A5268"),
        "crown": B("head", [0, 140, 0], [], "#4A5268"),
        **{f"crown_shard_{i + 1}": B("crown", [0, 140, 0], [([x - 2, 138, z - 2], [4, 8, 4])], "#7FB8FF", True)
           for i, (x, z) in enumerate([(16, 0), (8, 14), (-8, 14), (-16, 0), (-8, -14), (8, -14)])},
        "back_spires": B("chest", [0, 110, 12], [([-20, 110, 10], [6, 24, 6]), ([14, 110, 10], [6, 24, 6])], "#4A5268"),
        "leg_left": B("waist", [10, 56, 0], [([4, 28, -8], [14, 28, 16])], "#3A4258"),
        "shin_left": B("leg_left", [11, 28, 0], [([4, 0, -9], [14, 28, 18])], "#B08A34"),
        "leg_right": B("waist", [-10, 56, 0], [([-18, 28, -8], [14, 28, 16])], "#3A4258"),
        "shin_right": B("leg_right", [-11, 28, 0], [([-18, 0, -9], [14, 28, 18])], "#B08A34"),
    }, "anims": {"idle": ("loop", 4.0), "walk": ("loop", 2.0), "stomp": ("once", 1.6), "gust": ("once", 2.0), "lanes": ("once", 1.5),
                 "hover": ("loop", 3.0), "stagger": ("loop", 1.0), "assemble": ("once", 4.0), "death": ("once", 3.0)}},
    "storm_conduit": {"bounds": (2, 3), "bones": {
        "root": B(None, [0, 0, 0], [], "#4A5268"),
        "base": B("root", [0, 0, 0], [([-6, 0, -6], [12, 14, 12])], "#4A5268"),
        "crystal": B("root", [0, 20, 0], [([-3, 16, -3], [6, 8, 6])], "#7FB8FF", True),
        "ring_1": B("root", [0, 18, 0], [([-7, 18, -7], [14, 1, 14])], "#B08A34"),
        "ring_2": B("root", [0, 22, 0], [([-6, 22, -6], [12, 1, 12])], "#B08A34"),
    }, "anims": {"spin": ("loop", 2.0), "shatter": ("once", 0.8)}},
    "stormcaller_spear_thrown": {"bounds": (2, 1), "bones": {
        "root": B(None, [0, 0, 0], [], "#E3C25A"),
        "spear": B("root", [0, 0, 0], [([-1, -1, -10], [2, 2, 24]), ([-2, -2, -14], [4, 4, 4])], "#E3C25A"),
    }, "anims": {}},
    "gale_gust": {"bounds": (1, 1), "bones": {
        "root": B(None, [0, 0, 0], [], "#E8FBFF"),
        "swirl": B("root", [0, 0, 0], [([-5, -5, -5], [10, 10, 10])], "#E8FBFF"),
    }, "anims": {"spin": ("loop", 0.4)}, "alpha": 150},
    "static_orb": {"bounds": (1, 1), "bones": {
        "root": B(None, [0, 0, 0], [], "#E8F4FF"),
        "orb": B("root", [0, 0, 0], [([-4, -4, -4], [8, 8, 8])], "#E8F4FF", True),
        "spark_1": B("root", [0, 0, 0], [([-1, 4, -1], [2, 2, 2])], "#7FB8FF", True),
        "spark_2": B("root", [0, 0, 0], [([3, -1, -1], [2, 2, 2])], "#7FB8FF", True),
    }, "anims": {"crackle": ("loop", 0.3)}},
}

# Block models (Bedrock Block geometry, 16×16 tile textures from the terrain atlas).
BLOCK_MODELS: dict[str, dict[str, list]] = {
    "wind_chime": {"disc": [([-4, 14, -4], [8, 2, 8])],
                   **{f"tube_{i + 1}": [([x, 14 - h, z], [1, h, 1])] for i, (x, z, h) in
                      enumerate([(-3, -3, 8), (2, -3, 6), (-3, 2, 7), (2, 2, 9), (-1, -1, 10)])}},
    "sky_lantern": {"frame": [([-4, 0, -4], [8, 9, 8])], "cap": [([-2, 9, -2], [4, 2, 4])], "hook": [([-1, 11, -1], [2, 5, 2])]},
    "updraft_vent": {"block": [([-8, 0, -8], [16, 16, 16])]},
    "tempest_altar": {"pedestal": [([-6, 0, -6], [12, 12, 12])], "socket": [([-4, 12, -4], [8, 2, 8])]},
    "storm_infuser": {"base": [([-8, 0, -8], [16, 10, 16])], "crystal": [([-3, 11, -3], [6, 6, 6])]},
}


FACE_BONES = {"skywhale": "head", "shardling": "head", "stormhawk": "head", "sunmoth": "head", "gale_wisp": "core"}
FACE_DIMS = {"north": (0, 1), "south": (0, 1), "east": (2, 1), "west": (2, 1), "up": (0, 2), "down": (0, 2)}


def cell_origin(idx: int) -> tuple[int, int]:
    per_row = TEX // CELL
    return (idx % per_row) * CELL, (idx // per_row) * CELL


def cube_uv(size: list, cell: tuple[int, int], face_cell: tuple[int, int] | None) -> dict:
    """Per-face UVs: each face samples its colour cell at roughly one texel per model unit (up to the
    16 px cell), so small mobs look like vanilla-density pixel art and big ones stay textured. The
    front (north) face of a face bone uses the whole face cell, which has eyes painted on."""
    out = {}
    for face, (a, b) in FACE_DIMS.items():
        if face == "north" and face_cell:
            out[face] = {"uv": list(face_cell), "uv_size": [CELL, CELL]}
            continue
        w = max(1, min(CELL, round(abs(size[a]))))
        h = max(1, min(CELL, round(abs(size[b]))))
        out[face] = {"uv": list(cell), "uv_size": [w, h]}
    return out


def paint_cell(canvas: Canvas, origin: tuple[int, int], rgb: tuple[int, int, int], alpha: int, seed: int,
               face: bool = False) -> None:
    """Fills a cell with a lit-from-above gradient, speckle noise and a darker lower rim; face cells add eyes."""
    rng = random.Random(seed)
    ox, oy = origin
    for y in range(CELL):
        for x in range(CELL):
            light = 14 - y * 2                       # brighter at the top
            n = rng.choice((0, 0, 0, 6, -6, 12, -12, -20))
            if y >= CELL - 2:
                n -= 16                              # underside rim
            px = tuple(max(0, min(255, c + light + n)) for c in rgb)
            canvas.set(ox + x, oy + y, px + (alpha,))
    if face:
        for ex in (4, 10):                           # two 2x2 eyes with a highlight
            for dx in range(2):
                for dy in range(2):
                    canvas.set(ox + ex + dx, oy + 6 + dy, (24, 26, 36, 255))
            canvas.set(ox + ex, oy + 6, (235, 245, 255, 255))


def build_entity(name: str, spec: dict) -> None:
    keys: list[tuple[str, bool, bool]] = []          # (colour, glow, is_face_cell)
    face_bone = FACE_BONES.get(name)

    def key_index(key: tuple[str, bool, bool]) -> int:
        if key not in keys:
            keys.append(key)
        return keys.index(key)

    bones_json = []
    for bone, (parent, pivot, cubes, color, glow) in spec["bones"].items():
        cell = cell_origin(key_index((color, glow, False)))
        face_cell = cell_origin(key_index((color, glow, True))) if bone == face_bone else None
        b = {"name": bone, "pivot": pivot}
        if parent:
            b["parent"] = parent
        if cubes:
            # Only the first cube of a face bone gets the eyes.
            b["cubes"] = [{"origin": o, "size": sz, "uv": cube_uv(sz, cell, face_cell if i == 0 else None)}
                          for i, (o, sz) in enumerate(cubes)]
        if bone == "body" and spec.get("locators"):
            b["locators"] = spec["locators"]
        bones_json.append(b)
    w, h = spec["bounds"]
    geo = {"format_version": "1.12.0", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.shsky.{name}", "texture_width": TEX, "texture_height": TEX,
                        "visible_bounds_width": w, "visible_bounds_height": h, "visible_bounds_offset": [0, h / 2, 0]},
        "bones": bones_json}]}
    write(OUT / "models" / "entity" / "shsky" / f"{name}.geo.json", geo)
    for tex_name, remap in [(name, {}), *spec.get("variants", {}).items()]:
        canvas = Canvas(TEX, TEX, (0, 0, 0, 0))
        for idx, (color, glow, is_face) in enumerate(keys):
            alpha = 100 if glow else spec.get("alpha", 255)
            rgb = hex_color(remap.get(color, color), alpha)[:3]
            paint_cell(canvas, cell_origin(idx), rgb, alpha, seed=zlib.crc32(f"{name}{color}".encode()), face=is_face)
        canvas.save(OUT / "textures" / "entity" / "shsky" / f"{tex_name}.png")
    if spec["anims"]:
        animations = {}
        first_child = next((b for b in spec["bones"] if b != "root"), "root")
        for anim, (mode, length) in spec["anims"].items():
            if mode == "loop":
                bones = {"root": {"position": {"0.0": [0, 0, 0], str(round(length / 2, 3)): [0, 0.6, 0], str(length): [0, 0, 0]}}}
                for bone in spec["bones"]:
                    if bone.startswith(("swirl", "crystal", "ring", "crown")):
                        bones[bone] = {"rotation": {"0.0": [0, 0, 0], str(length): [0, 360 if "ring_2" not in bone else -360, 0]}}
                    if bone.startswith(("wing_", "fin_")):
                        sign = -1 if "right" in bone else 1
                        bones[bone] = {"rotation": {"0.0": [0, 0, 0], str(round(length / 2, 3)): [0, 0, 25 * sign], str(length): [0, 0, 0]}}
                animations[f"animation.shsky.{name}.{anim}"] = {"loop": True, "animation_length": length, "bones": bones}
            else:
                animations[f"animation.shsky.{name}.{anim}"] = {"animation_length": length, "bones": {first_child: {"rotation": {
                    "0.0": [0, 0, 0], str(round(length * 0.4, 3)): [-15, 0, 0], str(length): [0, 0, 0]}}}}
        write(OUT / "animations" / "shsky" / f"{name}.animation.json", {"format_version": "1.8.0", "animations": animations})


def build_block(name: str, bones: dict[str, list]) -> None:
    full = {"uv": [0, 0], "uv_size": [16, 16]}
    geo = {"format_version": "1.26.60", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.shsky.{name}", "texture_width": 16, "texture_height": 16},
        "bones": [{"name": bone, "pivot": [0, 0, 0],
                   "cubes": [{"origin": o, "size": s, "uv": {f: dict(full) for f in ("north", "south", "east", "west", "up", "down")}}
                             for o, s in cubes]} for bone, cubes in bones.items()]}]}
    write(OUT / "models" / "blocks" / "shsky" / f"{name}.geo.json", geo)


def write(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n")


def main() -> int:
    if OUT.exists():
        shutil.rmtree(OUT)
    for name, spec in MODELS.items():
        build_entity(name, spec)
    for name, bones in BLOCK_MODELS.items():
        build_block(name, bones)
    files = sum(1 for p in OUT.rglob("*") if p.is_file())
    print(f"Wrote {files} placeholder files for {len(MODELS)} entity models and {len(BLOCK_MODELS)} block models.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
