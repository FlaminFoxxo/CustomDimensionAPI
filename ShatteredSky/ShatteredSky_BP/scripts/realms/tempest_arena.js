// Shattered Sky - the Tempest Arena: a round floor of Crumbling Skystone on a storm-slate island.
// In phase 2 everything except five platforms and the spokes joining them falls away; after the fight
// the floor is rebuilt. The generator builds the arena chunk by chunk with buildArenaInChunk().

import { system } from "@minecraft/server";
import { SKYSHARDS } from "./skyshards_layout.js";
import { fill, put } from "../worldgen/builders.js";

const A = SKYSHARDS.arena;
const FLOOR = "shsky:crumbling_skystone";
const RIM = "shsky:stormslate";
const BARRIER = "minecraft:barrier";

/** Centres of the four outer platforms, relative to the arena centre. */
export const OUTER_PLATFORMS = Object.freeze([
  Object.freeze({ x: 18, z: 0 }), Object.freeze({ x: -18, z: 0 }),
  Object.freeze({ x: 0, z: 18 }), Object.freeze({ x: 0, z: -18 }),
]);
/** All five platforms (centre first), as absolute standing positions. */
export const PLATFORMS = Object.freeze([{ x: 0, z: 0 }, ...OUTER_PLATFORMS].map((p) => Object.freeze({
  x: A.x + p.x + 0.5, y: A.y + 1, z: A.z + p.z + 0.5,
})));

/**
 * Whether a floor cell (relative to the centre) survives the phase-2 shatter.
 * @param {number} dx
 * @param {number} dz
 * @returns {boolean}
 */
export function isPermanentFloor(dx, dz) {
  const r = Math.hypot(dx, dz);
  if (r <= 7) return true;
  if (OUTER_PLATFORMS.some((p) => Math.hypot(dx - p.x, dz - p.z) <= 5)) return true;
  return r <= 18 && (Math.abs(dx) <= 1 || Math.abs(dz) <= 1);
}

/**
 * Which platform index (0 = centre) a position stands on, or -1.
 * @param {import("@minecraft/server").Vector3} location
 * @returns {number}
 */
export function platformAt(location) {
  const dx = location.x - A.x;
  const dz = location.z - A.z;
  if (Math.hypot(dx, dz) <= 7.5) return 0;
  const i = OUTER_PLATFORMS.findIndex((p) => Math.hypot(dx - p.x, dz - p.z) <= 5.5);
  return i < 0 ? -1 : i + 1;
}

/**
 * Builds the part of the arena inside one chunk (called by the terrain generator).
 * @param {import("@minecraft/server").Dimension} dim
 * @param {number} x0 Chunk's minimum x.
 * @param {number} z0 Chunk's minimum z.
 */
export function buildArenaInChunk(dim, x0, z0) {
  for (let x = x0; x < x0 + 16; x++) {
    for (let z = z0; z < z0 + 16; z++) {
      const dx = x - A.x;
      const dz = z - A.z;
      const r = Math.hypot(dx, dz);
      if (r <= A.floorRadius) put(dim, x, A.y, z, FLOOR);
      else if (r <= A.rimRadius) put(dim, x, A.y, z, RIM);
    }
  }
  // Lightning rods every 30 degrees on the rim.
  for (let k = 0; k < 12; k++) {
    const angle = (k * Math.PI) / 6;
    const x = Math.round(A.x + Math.cos(angle) * 30);
    const z = Math.round(A.z + Math.sin(angle) * 30);
    if (x < x0 || x >= x0 + 16 || z < z0 || z >= z0 + 16) continue;
    fill(dim, x, A.y + 1, z, x, A.y + 3, z, RIM);
    put(dim, x, A.y + 4, z, "minecraft:lightning_rod");
  }
  if (A.x >= x0 && A.x < x0 + 16 && A.z >= z0 && A.z < z0 + 16) put(dim, A.x, A.y + 1, A.z, "shsky:tempest_altar");
}

/** @returns {{ dx: number, dz: number }[]} Floor cells that fall away in phase 2. */
export function shatterCells() {
  const cells = [];
  for (let dx = -A.floorRadius; dx <= A.floorRadius; dx++) {
    for (let dz = -A.floorRadius; dz <= A.floorRadius; dz++) {
      if (Math.hypot(dx, dz) <= A.floorRadius && !isPermanentFloor(dx, dz)) cells.push({ dx, dz });
    }
  }
  return cells;
}

/**
 * Removes the shatter cells (and the slate beneath them) over several ticks.
 * @param {import("@minecraft/server").Dimension} dim
 */
export function shatterFloor(dim) {
  const cells = shatterCells();
  system.runJob((function* () {
    let n = 0;
    for (const { dx, dz } of cells) {
      try {
        fill(dim, A.x + dx, A.y - 3, A.z + dz, A.x + dx, A.y, A.z + dz, "minecraft:air");
      } catch {
        // Chunk unloaded: the rebuild after the fight covers it.
      }
      if (++n % 40 === 0) yield;
    }
  })());
}

/**
 * Restores the full floor and the slate under it.
 * @param {import("@minecraft/server").Dimension} dim
 */
export function rebuildFloor(dim) {
  system.runJob((function* () {
    let n = 0;
    for (let dx = -A.floorRadius; dx <= A.floorRadius; dx++) {
      for (let dz = -A.floorRadius; dz <= A.floorRadius; dz++) {
        if (Math.hypot(dx, dz) > A.floorRadius) continue;
        try {
          fill(dim, A.x + dx, A.y - 3, A.z + dz, A.x + dx, A.y - 1, A.z + dz, RIM);
          put(dim, A.x + dx, A.y, A.z + dz, FLOOR);
        } catch {
          // Unloaded edge cell: rebuilt next time.
        }
        if (++n % 40 === 0) yield;
      }
    }
  })());
}

/**
 * Raises or lowers the invisible barrier ring that keeps a fight inside the arena.
 * @param {import("@minecraft/server").Dimension} dim
 * @param {boolean} locked
 */
export function setArenaLocked(dim, locked) {
  const r = A.rimRadius + 1;
  system.runJob((function* () {
    let n = 0;
    for (let i = 0; i < 360; i += 2) {
      const angle = (i * Math.PI) / 180;
      const x = Math.round(A.x + Math.cos(angle) * r);
      const z = Math.round(A.z + Math.sin(angle) * r);
      try {
        if (locked) fill(dim, x, A.y + 1, z, x, A.y + 14, z, BARRIER, true);
        else {
          for (let y = A.y + 1; y <= A.y + 14; y++) {
            if (dim.getBlock({ x, y, z })?.typeId === BARRIER) put(dim, x, y, z, "minecraft:air");
          }
        }
      } catch {
        // Unloaded: nothing to change there.
      }
      if (++n % 30 === 0) yield;
    }
  })());
}
