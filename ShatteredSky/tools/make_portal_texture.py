"""Paints the Skyshards portal: a seamless, looping swirl of sky blue with drifting Lumenari-gold motes.

    python3 tools/make_portal_texture.py

Writes textures_src/blocks/skyshards_portal.png (a 16×16 × 16-frame strip) and its .flipbook.json.
build_textures.py then copies it into the pack like any hand-made texture. Every wave has a whole number
of periods per tile and per loop, so the portal tiles across its 2×3 blocks without seams and the
animation loops without a jump. Pixels are translucent (the block uses render_method "blend").
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pngkit import Canvas  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "textures_src" / "blocks" / "skyshards_portal.png"
SIZE = 16
FRAMES = 16
TICKS_PER_FRAME = 2

# Gradient stops from the dark swirl troughs to the bright crests: (position, (r, g, b, a)).
STOPS = [
    (0.00, (38, 84, 168, 200)),
    (0.35, (78, 146, 222, 205)),
    (0.65, (143, 200, 240, 215)),
    (0.88, (221, 242, 255, 230)),
    (1.00, (255, 255, 255, 240)),
]
GOLD = (243, 223, 162, 245)
TAU = math.tau


def gradient(t: float) -> tuple[int, int, int, int]:
    t = max(0.0, min(1.0, t))
    for (p0, c0), (p1, c1) in zip(STOPS, STOPS[1:]):
        if t <= p1:
            k = (t - p0) / (p1 - p0)
            return tuple(round(a + (b - a) * k) for a, b in zip(c0, c1))  # type: ignore[return-value]
    return STOPS[-1][1]


def value(x: int, y: int, phase: float) -> float:
    """Domain-warped waves, periodic in x and y (period SIZE) and in phase (period 1)."""
    u, v = x / SIZE, y / SIZE
    warp_u = 0.22 * math.sin(TAU * (v + phase))
    warp_v = 0.22 * math.cos(TAU * (u - phase))
    a = math.sin(TAU * (u + warp_u) + TAU * phase)
    b = math.sin(TAU * (2 * v + warp_v) - TAU * phase)
    c = math.sin(TAU * (u + v) + 2 * TAU * phase)
    return (a + b + 0.6 * c) / 2.6 * 0.5 + 0.5


def mote(x: int, y: int, frame: int) -> bool:
    """A few gold motes that drift upward one pixel per frame (wrapping, so the loop is seamless)."""
    yy = (y + frame) % SIZE
    h = (x * 73856093 ^ yy * 19349663) & 0xFFFF
    return h % 53 == 0


def main() -> int:
    canvas = Canvas(SIZE, SIZE * FRAMES, (0, 0, 0, 0))
    for frame in range(FRAMES):
        phase = frame / FRAMES
        for y in range(SIZE):
            for x in range(SIZE):
                color = GOLD if mote(x, y, frame) else gradient(value(x, y, phase))
                canvas.set(x, frame * SIZE + y, color)
    canvas.save(OUT)
    OUT.with_name(OUT.name + ".flipbook.json").write_text(json.dumps({"ticks_per_frame": TICKS_PER_FRAME}) + "\n")
    print(f"Wrote {OUT.relative_to(ROOT)} ({FRAMES} frames).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
