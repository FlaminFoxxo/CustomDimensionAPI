// Shattered Sky - the Skyshards terrain generator: floating islands, ores, plants, the Lumenari Skyway,
// the Tempest Arena and structure placement. Runs through worldgen/chunk_queue.js.

import { system, world } from "@minecraft/server";
import { SKYSHARDS, SKYSHARDS_ID, SITE_TYPES, columnAt, initLayout, inArenaIsland, sitesInChunk } from "../realms/skyshards_layout.js";
import { buildArenaInChunk } from "../realms/tempest_arena.js";
import { generateNow, isChunkGenerated, registerRealmGenerator } from "./chunk_queue.js";
import { disc, fill, goldwoodTree, lootChest, put, putIfAir } from "./builders.js";
import { hash2, mulberry32 } from "./noise.js";
import { worldSeed } from "./seed.js";

/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("../realms/skyshards_layout.js").Column} Column */
/** @typedef {import("../realms/skyshards_layout.js").SiteType} SiteType */

const PROP_PENDING_SITES = "shsky:skyshards_pending_sites";
const PROP_PLAZA = "shsky:skyshards_plaza_built";
let seed = 0;

// ------------------------------------------------------------------ terrain
/**
 * @param {Dimension} dim
 * @param {number} x
 * @param {number} z
 * @param {Column} col
 */
function fillColumn(dim, x, z, col) {
  if (col.top - 4 >= col.bottom) fill(dim, x, col.bottom, z, x, col.top - 4, z, col.body);
  fill(dim, x, Math.max(col.bottom, col.top - 3), z, x, col.top - 1, z, col.sub);
  put(dim, x, col.top, z, col.surface);
}

/**
 * @param {Dimension} dim
 * @param {() => number} rng
 * @param {(Column | undefined)[]} cols
 * @param {number} x0 @param {number} z0
 * @param {string} ore
 * @param {string} host
 * @param {number} size
 */
function vein(dim, rng, cols, x0, z0, ore, host, size) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const i = Math.floor(rng() * 256);
    const col = cols[i];
    if (!col || col.top - col.bottom < 7 || col.body !== host) continue;
    let x = x0 + (i >> 4);
    let z = z0 + (i & 15);
    let y = col.bottom + 1 + Math.floor(rng() * (col.top - col.bottom - 5));
    for (let k = 0; k < size; k++) {
      const block = dim.getBlock({ x, y, z });
      if (block?.typeId === host) block.setType(ore);
      const step = Math.floor(rng() * 6);
      if (step === 0) x = Math.min(x0 + 15, x + 1);
      else if (step === 1) x = Math.max(x0, x - 1);
      else if (step === 2) z = Math.min(z0 + 15, z + 1);
      else if (step === 3) z = Math.max(z0, z - 1);
      else if (step === 4) y += 1;
      else y -= 1;
    }
    return;
  }
}

/**
 * @param {Dimension} dim
 * @param {() => number} rng
 * @param {(Column | undefined)[]} cols
 * @param {number} x0 @param {number} z0
 */
function decorate(dim, rng, cols, x0, z0) {
  const pick = (/** @type {(c: Column) => boolean} */ ok, /** @type {number} */ margin = 0) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const lx = margin + Math.floor(rng() * (16 - 2 * margin));
      const lz = margin + Math.floor(rng() * (16 - 2 * margin));
      const col = cols[lx * 16 + lz];
      if (col && ok(col)) return { x: x0 + lx, z: z0 + lz, col };
    }
    return undefined;
  };
  const grassy = (/** @type {Column} */ c) => c.surface === "shsky:skygrass";
  const zoneOfChunk = cols.find((c) => c)?.zone;

  for (let i = 0; i < 2; i++) {
    const spot = pick((c) => grassy(c) && (c.zone === "gilded_isles" || rng() < 0.3), 2);
    if (spot) goldwoodTree(dim, spot.x, spot.col.top + 1, spot.z, rng);
  }
  for (let i = 0; i < 6; i++) {
    const spot = pick(grassy);
    if (spot && spot.col.zone === "gilded_isles") putIfAir(dim, spot.x, spot.col.top + 1, spot.z, "shsky:skybloom");
  }
  for (let i = 0; i < 2; i++) {
    const spot = pick(grassy);
    if (spot && spot.col.zone === "gilded_isles") {
      putIfAir(dim, spot.x, spot.col.top + 1, spot.z, "shsky:cloudberry_bush", { "shsky:age": 1 + Math.floor(rng() * 3) });
    }
  }
  if (zoneOfChunk === "shattered_spires" && rng() < 0.5) {
    const spot = pick((c) => c.zone === "shattered_spires" && c.top < 150, 1);
    if (spot) put(dim, spot.x, spot.col.top, spot.z, "shsky:updraft_vent");
  }
  if (zoneOfChunk === "gilded_isles" && rng() < 0.35) {
    const spot = pick((c) => c.top - c.bottom > 3);
    if (spot) putIfAir(dim, spot.x, spot.col.bottom - 1, spot.z, "shsky:wind_chime");
  }
  if (zoneOfChunk !== "storm_reef" && rng() < 0.12) {
    const cx = x0 + 6 + Math.floor(rng() * 4);
    const cz = z0 + 6 + Math.floor(rng() * 4);
    const cy = 100 + Math.floor(rng() * 45);
    const r = 2 + Math.floor(rng() * 3);
    for (let dx = -r - 1; dx <= r + 1; dx++) {
      for (let dz = -r - 1; dz <= r + 1; dz++) {
        for (let dy = -2; dy <= 2; dy++) {
          if ((dx * dx) / ((r + 1) * (r + 1)) + (dz * dz) / (r * r) + (dy * dy) / 4 <= 1) {
            putIfAir(dim, cx + dx, cy + dy, cz + dz, "shsky:cloudfluff");
          }
        }
      }
    }
  }
}

/**
 * The Lumenari Skyway: a 3-wide bridge east from the plaza to the arena, with jumpable 2-block gaps
 * every 72 blocks and lantern posts every 32. It cuts a clear path through any island in the way.
 * @param {Dimension} dim
 * @param {number} x0 @param {number} z0
 */
function skyway(dim, x0, z0) {
  const S = SKYSHARDS.skyway;
  if (z0 > S.halfWidth + 1 || z0 + 15 < -S.halfWidth - 1) return;
  for (let x = Math.max(x0, S.fromX); x <= Math.min(x0 + 15, S.toX); x++) {
    const inGap = x % 72 >= 70;
    for (let z = -S.halfWidth; z <= S.halfWidth; z++) {
      if (z < z0 || z > z0 + 15) continue;
      fill(dim, x, S.y + 1, z, x, S.y + 4, z, "minecraft:air");
      if (inGap) put(dim, x, S.y, z, "minecraft:air");
      else put(dim, x, S.y, z, z === 0 ? "shsky:polished_skystone" : "shsky:sunstone_bricks");
    }
    if (!inGap && x % 32 === 0) {
      for (const side of [-S.halfWidth - 1, S.halfWidth + 1]) {
        if (side < z0 || side > z0 + 15) continue;
        put(dim, x, S.y, side, "shsky:sunstone_bricks");
        put(dim, x, S.y + 1, side, "shsky:sunstone_brick_wall");
        put(dim, x, S.y + 2, side, "shsky:sky_lantern");
      }
    }
  }
}

/**
 * @param {Dimension} dim
 * @param {number} cx
 * @param {number} cz
 * @returns {Generator<void, void, void>}
 */
function* generateChunk(dim, cx, cz) {
  const x0 = cx * 16;
  const z0 = cz * 16;
  if (Math.abs(x0) > SKYSHARDS.bounds + 16 || Math.abs(z0) > SKYSHARDS.bounds + 16) return;
  const rng = mulberry32(Math.floor(hash2(seed, cx, cz) * 0x7fffffff));
  /** @type {(Column | undefined)[]} */
  const cols = new Array(256);
  let arena = false;
  for (let lx = 0; lx < 16; lx++) {
    for (let lz = 0; lz < 16; lz++) {
      const col = columnAt(x0 + lx, z0 + lz);
      cols[lx * 16 + lz] = col;
      if (col) fillColumn(dim, x0 + lx, z0 + lz, col);
      if (!arena && inArenaIsland(x0 + lx, z0 + lz)) arena = true;
    }
    if (lx % 2 === 1) yield;
  }
  if (arena) buildArenaInChunk(dim, x0, z0);
  for (let i = 0; i < 6; i++) vein(dim, rng, cols, x0, z0, "shsky:aurium_ore", "shsky:skystone", 4 + Math.floor(rng() * 5));
  for (let i = 0; i < 4; i++) vein(dim, rng, cols, x0, z0, "shsky:stormglass_ore", "shsky:stormslate", 2 + Math.floor(rng() * 3));
  yield;
  if (!arena) decorate(dim, rng, cols, x0, z0);
  yield;
  skyway(dim, x0, z0);
}

// ------------------------------------------------------------------ structures
/**
 * @param {Dimension} dim
 * @param {number} x
 * @param {number} z
 * @returns {number} The y to build on (one above the island top, or a fixed height over open sky).
 */
function groundY(dim, x, z) {
  const col = columnAt(x, z);
  return col ? col.top + 1 : 120;
}

/** @param {Dimension} dim */
function buildPlaza(dim) {
  const y = SKYSHARDS.plazaY;
  const R = SKYSHARDS.plazaRadius;
  for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
    if (dx * dx + dz * dz <= R * R) fill(dim, dx, y + 1, dz, dx, y + 6, dz, "minecraft:air");
  }
  disc(dim, 0, y, 0, R, "shsky:polished_skystone");
  disc(dim, 0, y, 0, R, "shsky:sunstone_bricks", R - 1.5);
  // Return portal on the north side: frame 4 wide × 5 tall, opening x -1..0, y+1..y+3, z -9.
  const z = -9;
  fill(dim, -2, y, z, 1, y, z, "shsky:sunstone_bricks");
  fill(dim, -2, y + 4, z, 1, y + 4, z, "shsky:sunstone_bricks");
  fill(dim, -2, y + 1, z, -2, y + 3, z, "shsky:sunstone_bricks");
  fill(dim, 1, y + 1, z, 1, y + 3, z, "shsky:sunstone_bricks");
  for (const [cx, cy] of [[-2, y], [1, y], [-2, y + 4], [1, y + 4]]) put(dim, cx, cy, z, "shsky:chiseled_sunstone");
  for (let px = -1; px <= 0; px++) for (let py = y + 1; py <= y + 3; py++) put(dim, px, py, z, "shsky:skyshards_portal", { "shsky:axis": "x" });
  for (const [lx, lz] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) {
    put(dim, lx, y + 1, lz, "shsky:sunstone_brick_wall");
    put(dim, lx, y + 2, lz, "shsky:sky_lantern");
  }
  lootChest(dim, 4, y + 1, 4, "shsky/chests/arrival_cache");
}

/**
 * @param {Dimension} dim
 * @param {number} x @param {number} z
 */
function buildTemple(dim, x, z) {
  const y = groundY(dim, x, z);
  const R = 10;
  fill(dim, x - R, y - 1, z - R, x + R, y - 1, z + R, "shsky:sunstone_bricks");
  fill(dim, x - R + 1, y - 1, z - R + 1, x + R - 1, y - 1, z + R - 1, "shsky:polished_skystone");
  fill(dim, x - R, y, z - R, x + R, y + 6, z + R, "minecraft:air");
  for (const [px, pz] of [[-R, -R], [R, -R], [-R, R], [R, R], [0, -R], [0, R], [-R, 0], [R, 0]]) {
    fill(dim, x + px, y, z + pz, x + px, y + 5, z + pz, "shsky:skystone_bricks");
  }
  fill(dim, x - R, y + 6, z - R, x + R, y + 6, z + R, "shsky:skystone_bricks");
  fill(dim, x - R + 2, y + 6, z - R + 2, x + R - 2, y + 6, z + R - 2, "shsky:polished_skystone");
  put(dim, x, y + 6, z, "shsky:chiseled_sunstone");
  fill(dim, x - 1, y, z - 1, x + 1, y, z + 1, "shsky:chiseled_sunstone");
  lootChest(dim, x, y + 1, z, "shsky/chests/sky_temple");
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(dim, x + lx, y + 1, z + lz, "shsky:sky_lantern");
  for (const [cx, cz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) put(dim, x + cx, y + 5, z + cz, "shsky:wind_chime");
  for (const dx of [-3, 3]) dim.spawnEntity("shsky:lumenari_sentinel", { x: x + dx + 0.5, y, z: z + R - 2 + 0.5 });
}

/**
 * @param {Dimension} dim
 * @param {number} x @param {number} z
 */
function buildSpire(dim, x, z) {
  const y = groundY(dim, x, z);
  const H = 26;
  fill(dim, x - 4, y - 1, z - 4, x + 4, y + H, z + 4, "shsky:skystone_bricks");
  fill(dim, x - 3, y, z - 3, x + 3, y + H - 1, z + 3, "minecraft:air");
  fill(dim, x - 1, y - 1, z - 1, x + 1, y - 1, z + 1, "shsky:updraft_vent");
  fill(dim, x, y, z + 4, x, y + 1, z + 4, "minecraft:air");
  for (let wy = y + 5; wy < y + H - 2; wy += 6) {
    put(dim, x - 4, wy, z, "minecraft:air");
    put(dim, x + 4, wy, z, "minecraft:air");
  }
  const roomY = y + 20;
  fill(dim, x - 3, roomY, z - 3, x + 3, roomY, z + 3, "shsky:polished_skystone");
  fill(dim, x - 1, roomY, z - 1, x + 1, roomY, z + 1, "minecraft:air");
  lootChest(dim, x + 2, roomY + 1, z + 2, "shsky/chests/wind_spire");
  put(dim, x - 2, roomY + 1, z + 2, "shsky:sky_lantern");
  dim.spawnEntity("shsky:lumenari_sentinel", { x: x - 2 + 0.5, y: roomY + 1, z: z - 2 + 0.5 });
  fill(dim, x - 4, y + H, z - 4, x + 4, y + H, z + 4, "shsky:skystone_brick_slab");
}

/**
 * @param {Dimension} dim
 * @param {number} x @param {number} z
 */
function buildVault(dim, x, z) {
  const col = columnAt(x, z);
  const top = col ? col.top : 118;
  const thick = col ? col.top - col.bottom : 0;
  const floor = thick >= 14 ? top - 11 : top + 1;
  fill(dim, x - 5, floor - 1, z - 5, x + 5, floor + 5, z + 5, "shsky:skystone_bricks");
  fill(dim, x - 4, floor, z - 4, x + 4, floor + 4, z + 4, "minecraft:air");
  if (floor < top) {
    fill(dim, x, floor + 5, z - 3, x, top, z - 3, "minecraft:air");
    put(dim, x, top, z - 3, "minecraft:air");
    put(dim, x + 1, top + 1, z - 3, "shsky:sunstone_brick_wall");
    put(dim, x + 1, top + 2, z - 3, "shsky:sky_lantern");
  } else {
    fill(dim, x, floor, z + 5, x, floor + 1, z + 5, "minecraft:air");
  }
  put(dim, x, floor, z, "shsky:vault_core");
  for (const [lx, lz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) put(dim, x + lx, floor, z + lz, "shsky:sky_lantern");
}

/** @type {Record<SiteType, (dim: Dimension, x: number, z: number) => void>} */
const BUILDERS = { sky_temple: buildTemple, wind_spire: buildSpire, sky_vault: buildVault };

/** @returns {{ type: SiteType, x: number, z: number }[]} */
function pendingSites() {
  try {
    return JSON.parse(String(world.getDynamicProperty(PROP_PENDING_SITES) ?? "[]"));
  } catch {
    return [];
  }
}

/** @param {{ type: SiteType, x: number, z: number }[]} sites */
function savePendingSites(sites) {
  world.setDynamicProperty(PROP_PENDING_SITES, JSON.stringify(sites));
}

/**
 * Called when a chunk finishes: remember any structure sites centred in it.
 * @param {Dimension} _dim
 * @param {number} cx
 * @param {number} cz
 */
function afterChunk(_dim, cx, cz) {
  const found = sitesInChunk(cx, cz);
  if (found.length === 0) return;
  const sites = pendingSites();
  for (const s of found) if (!sites.some((p) => p.x === s.x && p.z === s.z)) sites.push(s);
  savePendingSites(sites);
}

/** Builds each pending structure once every chunk under its footprint is generated and loaded. */
function processSites() {
  const sites = pendingSites();
  if (sites.length === 0) return;
  const dim = world.getDimension(SKYSHARDS_ID);
  const remaining = [];
  for (const site of sites) {
    const r = SITE_TYPES[site.type].footprint + 1;
    let ready = true;
    for (let cx = Math.floor((site.x - r) / 16); cx <= Math.floor((site.x + r) / 16) && ready; cx++) {
      for (let cz = Math.floor((site.z - r) / 16); cz <= Math.floor((site.z + r) / 16) && ready; cz++) {
        if (!isChunkGenerated(dim, cx, cz)) ready = false;
      }
    }
    if (!ready) {
      remaining.push(site);
      continue;
    }
    try {
      BUILDERS[site.type](dim, site.x, site.z);
    } catch (error) {
      console.warn(`[Shattered Sky] ${site.type} at ${site.x},${site.z} failed: ${error}`);
    }
  }
  if (remaining.length !== sites.length) savePendingSites(remaining);
}

/**
 * Generates the arrival chunks and builds the Arrival Plaza (once). The area must be loaded.
 * @param {Dimension} dim
 */
export function prepareSkyshardsArrival(dim) {
  for (const cx of [-1, 0]) for (const cz of [-1, 0]) generateNow(dim, cx, cz);
  if (world.getDynamicProperty(PROP_PLAZA) !== true) {
    buildPlaza(dim);
    world.setDynamicProperty(PROP_PLAZA, true);
  }
}

export function initSkyshardsGenerator() {
  seed = worldSeed();
  initLayout(seed);
  registerRealmGenerator({ dimensionId: SKYSHARDS_ID, minY: SKYSHARDS.minY, radius: 4, generateChunk, afterChunk });
  system.runInterval(processSites, 40);
}
