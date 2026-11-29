"""Generates Shattered Sky placeholder art.

Usage (from the ShatteredSky folder):
    python3 tools/make_textures.py            # generate everything
    python3 tools/make_textures.py pack_icon  # generate one group

Phase 1 only ships the pack icon. Phase 2+ registers 16x16 block/item placeholders here, each
generated from the same palette and shape notes as its texture brief in docs/ART_BRIEFS.md, so
artists can replace files one by one without touching any JSON.
"""

from __future__ import annotations

import random
import sys
from pathlib import Path
from typing import Callable

from pngkit import Canvas, hex_color

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "ShatteredSky_BP"
RP = ROOT / "ShatteredSky_RP"

# Signature palette (see docs/DESIGN.md, "Palette").
PALETTE = {
    "sky_gold": hex_color("#F3DFA2"),
    "sky_blue": hex_color("#8FC8F0"),
    "deep_violet": hex_color("#2A1450"),
    "void_black": hex_color("#0B0716"),
    "glow_teal": hex_color("#3FE0D0"),
    "star_white": hex_color("#FFF8E6"),
}


def pack_icon() -> list[Path]:
    """256x256: a sky fading from gold haze to void, split by a glowing crack, shards falling."""
    size = 256
    c = Canvas(size, size)
    c.vertical_gradient(
        [
            (0.0, PALETTE["void_black"]),
            (0.30, PALETTE["deep_violet"]),
            (0.62, PALETTE["sky_blue"]),
            (1.0, PALETTE["sky_gold"]),
        ]
    )
    rng = random.Random(1337)
    # Stars in the upper (void) half.
    for _ in range(70):
        x, y = rng.uniform(0, size), rng.uniform(0, size * 0.45)
        c.disc(x, y, rng.choice([0.6, 0.8, 1.2]), PALETTE["star_white"], soft=1.2)
    # The crack: a jagged polyline with a warm glow.
    crack = [(-4, 96), (40, 84), (70, 104), (104, 78), (128, 96), (150, 70), (184, 92), (214, 66), (260, 80)]
    for (x0, y0), (x1, y1) in zip(crack, crack[1:]):
        c.line(x0, y0, x1, y1, hex_color("#FFE9A8"), width=4, glow=10)
    for (x0, y0), (x1, y1) in zip(crack, crack[1:]):
        c.line(x0, y0, x1, y1, PALETTE["star_white"], width=1.5)
    # Branch cracks.
    for x0, y0, x1, y1 in [(104, 78, 96, 52), (150, 70, 160, 44), (70, 104, 60, 128), (184, 92, 196, 118)]:
        c.line(x0, y0, x1, y1, hex_color("#FFE9A8"), width=2, glow=5)
    # Three falling shards (sky-glass diamonds) with trails.
    for cx, cy, s in [(84, 160, 16), (150, 186, 22), (204, 150, 12)]:
        c.line(cx - s * 1.6, cy - s * 3.2, cx, cy, hex_color("#FFFFFF", 110), width=s * 0.35, glow=s * 0.4)
        c.polygon([(cx, cy - s), (cx + s * 0.6, cy), (cx, cy + s), (cx - s * 0.6, cy)], hex_color("#BFE6FF"))
        c.polygon([(cx, cy - s), (cx + s * 0.6, cy), (cx, cy)], hex_color("#FFFFFF", 200))
        c.disc(cx, cy, s * 0.25, PALETTE["glow_teal"], soft=s * 0.3)
    # Floating island silhouette.
    c.polygon([(18, 232), (92, 226), (80, 244), (56, 256), (34, 246)], hex_color("#3B3150"))
    c.polygon([(18, 232), (92, 226), (90, 232), (20, 236)], hex_color("#7DBE6A"))
    return [c.save(BP / "pack_icon.png"), c.save(RP / "pack_icon.png")]


GENERATORS: dict[str, Callable[[], list[Path]]] = {
    "pack_icon": pack_icon,
}


def main(argv: list[str]) -> int:
    targets = argv or list(GENERATORS)
    unknown = [t for t in targets if t not in GENERATORS]
    if unknown:
        print(f"Unknown group(s): {', '.join(unknown)}. Known: {', '.join(GENERATORS)}")
        return 1
    for name in targets:
        for path in GENERATORS[name]():
            print(f"wrote {path.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
