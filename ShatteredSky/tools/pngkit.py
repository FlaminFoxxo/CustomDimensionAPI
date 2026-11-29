"""Tiny dependency-free RGBA canvas + PNG writer used to generate placeholder art.

Only the Python standard library is used (zlib + struct), so it runs anywhere Python 3.8+ runs.
"""

from __future__ import annotations

import math
import random
import struct
import zlib
from pathlib import Path

Color = tuple[int, int, int, int]


def hex_color(value: str, alpha: int = 255) -> Color:
    value = value.lstrip("#")
    return (int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16), alpha)


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def mix(c1: Color, c2: Color, t: float) -> Color:
    t = max(0.0, min(1.0, t))
    return tuple(int(round(lerp(c1[i], c2[i], t))) for i in range(4))  # type: ignore[return-value]


class Canvas:
    def __init__(self, width: int, height: int, fill: Color = (0, 0, 0, 0)) -> None:
        self.width = width
        self.height = height
        self.pixels: list[list[Color]] = [[fill for _ in range(width)] for _ in range(height)]

    # ---------- pixel ops ----------
    def get(self, x: int, y: int) -> Color:
        return self.pixels[y][x]

    def set(self, x: int, y: int, color: Color) -> None:
        if 0 <= x < self.width and 0 <= y < self.height:
            self.pixels[y][x] = color

    def blend(self, x: int, y: int, color: Color, strength: float = 1.0) -> None:
        """Alpha-composite `color` over the existing pixel."""
        if not (0 <= x < self.width and 0 <= y < self.height):
            return
        a = (color[3] / 255.0) * max(0.0, min(1.0, strength))
        if a <= 0:
            return
        r0, g0, b0, a0 = self.pixels[y][x]
        out_a = a + (a0 / 255.0) * (1 - a)
        if out_a <= 0:
            return
        r = (color[0] * a + r0 * (a0 / 255.0) * (1 - a)) / out_a
        g = (color[1] * a + g0 * (a0 / 255.0) * (1 - a)) / out_a
        b = (color[2] * a + b0 * (a0 / 255.0) * (1 - a)) / out_a
        self.pixels[y][x] = (int(round(r)), int(round(g)), int(round(b)), int(round(out_a * 255)))

    # ---------- shapes ----------
    def vertical_gradient(self, stops: list[tuple[float, Color]]) -> None:
        stops = sorted(stops)
        for y in range(self.height):
            t = y / max(1, self.height - 1)
            for i in range(len(stops) - 1):
                t0, c0 = stops[i]
                t1, c1 = stops[i + 1]
                if t0 <= t <= t1:
                    color = mix(c0, c1, (t - t0) / max(1e-6, t1 - t0))
                    break
            else:
                color = stops[-1][1] if t > stops[-1][0] else stops[0][1]
            for x in range(self.width):
                self.pixels[y][x] = color

    def line(self, x0: float, y0: float, x1: float, y1: float, color: Color, width: float = 1.0, glow: float = 0.0) -> None:
        """Anti-aliased thick line with an optional soft glow radius."""
        reach = width / 2 + glow + 1
        min_x, max_x = int(min(x0, x1) - reach), int(max(x0, x1) + reach) + 1
        min_y, max_y = int(min(y0, y1) - reach), int(max(y0, y1) + reach) + 1
        dx, dy = x1 - x0, y1 - y0
        length_sq = dx * dx + dy * dy or 1e-6
        for py in range(max(0, min_y), min(self.height, max_y)):
            for px in range(max(0, min_x), min(self.width, max_x)):
                t = max(0.0, min(1.0, ((px + 0.5 - x0) * dx + (py + 0.5 - y0) * dy) / length_sq))
                cx, cy = x0 + t * dx, y0 + t * dy
                dist = math.hypot(px + 0.5 - cx, py + 0.5 - cy)
                core = width / 2
                if dist <= core:
                    self.blend(px, py, color)
                elif dist <= core + 1:
                    self.blend(px, py, color, 1 - (dist - core))
                elif glow > 0 and dist <= core + glow:
                    self.blend(px, py, color, 0.45 * (1 - (dist - core) / glow) ** 2)

    def polygon(self, points: list[tuple[float, float]], color: Color) -> None:
        """Scanline polygon fill (even-odd)."""
        ys = [p[1] for p in points]
        for py in range(max(0, int(min(ys))), min(self.height, int(max(ys)) + 1)):
            sy = py + 0.5
            xs: list[float] = []
            for i, (ax, ay) in enumerate(points):
                bx, by = points[(i + 1) % len(points)]
                if (ay <= sy < by) or (by <= sy < ay):
                    xs.append(ax + (sy - ay) * (bx - ax) / (by - ay))
            xs.sort()
            for j in range(0, len(xs) - 1, 2):
                for px in range(max(0, int(math.ceil(xs[j] - 0.5))), min(self.width, int(math.floor(xs[j + 1] - 0.5)) + 1)):
                    self.blend(px, py, color)

    def disc(self, cx: float, cy: float, radius: float, color: Color, soft: float = 1.0) -> None:
        r_out = radius + soft
        for py in range(max(0, int(cy - r_out)), min(self.height, int(cy + r_out) + 1)):
            for px in range(max(0, int(cx - r_out)), min(self.width, int(cx + r_out) + 1)):
                dist = math.hypot(px + 0.5 - cx, py + 0.5 - cy)
                if dist <= radius:
                    self.blend(px, py, color)
                elif dist <= r_out:
                    self.blend(px, py, color, 1 - (dist - radius) / soft)

    def noise(self, amount: int, seed: int = 0) -> None:
        """Per-pixel brightness jitter, the classic Minecraft texture grain."""
        rng = random.Random(seed)
        for y in range(self.height):
            for x in range(self.width):
                r, g, b, a = self.pixels[y][x]
                if a == 0:
                    continue
                d = rng.randint(-amount, amount)
                self.pixels[y][x] = (max(0, min(255, r + d)), max(0, min(255, g + d)), max(0, min(255, b + d)), a)

    # ---------- output ----------
    def save(self, path: str | Path) -> Path:
        path = Path(path)
        path.parent.mkdir(parents=True, exist_ok=True)
        raw = b"".join(b"\x00" + b"".join(struct.pack("BBBB", *px) for px in row) for row in self.pixels)

        def chunk(tag: bytes, data: bytes) -> bytes:
            return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

        png = b"\x89PNG\r\n\x1a\n"
        png += chunk(b"IHDR", struct.pack(">IIBBBBB", self.width, self.height, 8, 6, 0, 0, 0))
        png += chunk(b"IDAT", zlib.compress(raw, 9))
        png += chunk(b"IEND", b"")
        path.write_bytes(png)
        return path
