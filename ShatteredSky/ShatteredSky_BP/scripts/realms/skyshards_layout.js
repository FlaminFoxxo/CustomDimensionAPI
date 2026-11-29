// Shattered Sky - the Skyshards' fixed layout and terrain shape (shared by the generator, the Realm
// Compass and the boss arena). Pure functions of (seed, x, z): no world access here.

import { Perlin2D, hash2 } from "../worldgen/noise.js";

export const SKYSHARDS_ID = "shsky:skyshards";

export const SKYSHARDS = Object.freeze({
  minY: -64,
  /** Realm radius in blocks; nothing generates beyond it. */
  bounds: 4000,
  /** Falling below this height triggers the haze rescue. */
  hazeY: 30,
  arrival: Object.freeze({ x: 0.5, y: 121, z: 0.5 }),
  plazaY: 120,
  plazaRadius: 15,
  /** The Lumenari Skyway runs east along z = 0 from the plaza to the arena. */
  skyway: Object.freeze({ fromX: 16, toX: 1568, y: 120, halfWidth: 1 }),
  arena: Object.freeze({ x: 1600, y: 140, z: 0, floorRadius: 28, rimRadius: 31, islandRadius: 36 }),
});

/** @typedef {"gilded_isles" | "shattered_spires" | "storm_reef"} Zone */
/**
 * @typedef {object} Column
 * @property {number} top
 * @property {number} bottom
 * @property {Zone} zone
 * @property {string} surface  Block at `top`.
 * @property {string} sub      Blocks from top-3 to top-1.
 * @property {string} body     Blocks from bottom to top-4.
 */

/** @type {{ seed: number, island: Perlin2D, height: Perlin2D, warp: Perlin2D, detail: Perlin2D } | undefined} */
let N;

/** @param {number} seed */
export function initLayout(seed) {
  N = {
    seed,
    island: new Perlin2D(seed ^ 0x5151),
    height: new Perlin2D(seed ^ 0x2a2a),
    warp: new Perlin2D(seed ^ 0x7777),
    detail: new Perlin2D(seed ^ 0x1234),
  };
}

function noise() {
  if (!N) throw new Error("Skyshards layout used before initLayout()");
  return N;
}

/**
 * @param {number} x
 * @param {number} z
 * @returns {Zone}
 */
export function zoneAt(x, z) {
  const n = noise();
  const dArena = Math.hypot(x - SKYSHARDS.arena.x, z - SKYSHARDS.arena.z);
  if (dArena < 160) return "storm_reef";
  const d = Math.hypot(x, z) + n.warp.fbm(x / 420, z / 420, 3) * 260;
  if (d < 700) return "gilded_isles";
  const reefPatch = n.warp.noise(x / 300 + 40, z / 300 - 40);
  if (d < 1600) return reefPatch > 0.45 ? "storm_reef" : "shattered_spires";
  return reefPatch < -0.5 ? "shattered_spires" : "storm_reef";
}

/**
 * @param {number} x
 * @param {number} z
 * @returns {boolean}
 */
export function inArenaIsland(x, z) {
  return Math.hypot(x - SKYSHARDS.arena.x, z - SKYSHARDS.arena.z) <= SKYSHARDS.arena.islandRadius;
}

/**
 * The island column at (x, z), or undefined for open sky.
 * @param {number} x
 * @param {number} z
 * @returns {Column | undefined}
 */
export function columnAt(x, z) {
  if (Math.abs(x) > SKYSHARDS.bounds || Math.abs(z) > SKYSHARDS.bounds) return undefined;
  const n = noise();
  const A = SKYSHARDS.arena;
  const dArena = Math.hypot(x - A.x, z - A.z);
  if (dArena <= A.islandRadius) {
    const top = A.y - 1;
    return { top, bottom: Math.floor(top - 6 - (A.islandRadius - dArena) * 1.4), zone: "storm_reef",
             surface: "shsky:stormslate", sub: "shsky:stormslate", body: "shsky:stormslate" };
  }
  const zone = zoneAt(x, z);
  let density = n.island.fbm(x / 110, z / 110, 4);
  const dOrigin = Math.hypot(x, z);
  if (dOrigin < 40) density = Math.max(density, 0.45 - dOrigin / 200);
  const threshold = zone === "gilded_isles" ? -0.02 : zone === "shattered_spires" ? 0.1 : 0.06;
  const h = n.height.fbm(x / 64, z / 64, 3);

  let top;
  let needle = 0;
  if (zone === "gilded_isles") top = 118 + Math.round(h * 9);
  else if (zone === "shattered_spires") top = 126 + Math.round(h * 14);
  else top = 119 + Math.round(h * 7);
  if (dOrigin < 24) top = SKYSHARDS.plazaY - 1;

  if (zone === "shattered_spires") {
    const spike = n.detail.noise(x / 14, z / 14);
    if (spike > 0.55) needle = Math.round((spike - 0.55) * 380);
  }
  let spikeTop = 0;
  if (zone === "storm_reef") {
    const s = n.detail.noise(x / 9 + 100, z / 9);
    if (s > 0.6) spikeTop = Math.round((s - 0.6) * 60) + 4;
  }

  if (density <= threshold && needle === 0) return undefined;
  const thickness = density > threshold ? Math.round((density - threshold) * 70) + 3 : 0;
  let bottom = top - thickness;
  if (needle > 0) {
    top = Math.min(230, top + needle);
    if (density <= threshold) bottom = top - 28;
  }
  if (spikeTop > 0 && density > threshold) top += spikeTop;
  bottom = Math.max(SKYSHARDS.hazeY + 12, bottom);

  if (zone === "storm_reef") {
    const charged = spikeTop > 0 || hash2(n.seed, x, z) < 0.05;
    return { top, bottom, zone, surface: charged ? "shsky:charged_stormslate" : "shsky:stormslate",
             sub: "shsky:stormslate", body: "shsky:stormslate" };
  }
  if (zone === "shattered_spires") {
    const grassy = needle === 0 && n.detail.noise(x / 20 + 50, z / 20) > 0.15;
    return { top, bottom, zone, surface: grassy ? "shsky:skygrass" : "shsky:skystone",
             sub: grassy ? "shsky:sky_soil" : "shsky:skystone", body: "shsky:skystone" };
  }
  return { top, bottom, zone, surface: "shsky:skygrass", sub: "shsky:sky_soil", body: "shsky:skystone" };
}

// ------------------------------------------------------------------ structure sites
/** @typedef {"sky_temple" | "wind_spire" | "sky_vault"} SiteType */

/** @type {Record<SiteType, { cell: number, zone?: Zone, chance: number, salt: number, footprint: number }>} */
export const SITE_TYPES = {
  sky_temple: { cell: 384, zone: "gilded_isles", chance: 1, salt: 0x101, footprint: 11 },
  wind_spire: { cell: 256, zone: "shattered_spires", chance: 1, salt: 0x202, footprint: 5 },
  sky_vault: { cell: 128, chance: 0.5, salt: 0x303, footprint: 6 },
};

/**
 * The site of `type` inside grid cell (cx, cz), if any.
 * @param {SiteType} type
 * @param {number} cx
 * @param {number} cz
 * @returns {{ x: number, z: number } | undefined}
 */
export function siteInCell(type, cx, cz) {
  const n = noise();
  const t = SITE_TYPES[type];
  if (hash2(n.seed ^ t.salt, cx, cz) >= t.chance) return undefined;
  const margin = 24;
  const x = cx * t.cell + margin + Math.floor(hash2(n.seed ^ (t.salt + 1), cx, cz) * (t.cell - 2 * margin));
  const z = cz * t.cell + margin + Math.floor(hash2(n.seed ^ (t.salt + 2), cx, cz) * (t.cell - 2 * margin));
  if (Math.abs(x) > SKYSHARDS.bounds - 64 || Math.abs(z) > SKYSHARDS.bounds - 64) return undefined;
  if (Math.hypot(x, z) < 120) return undefined;
  if (Math.hypot(x - SKYSHARDS.arena.x, z - SKYSHARDS.arena.z) < 140) return undefined;
  if (Math.abs(z) < 20 && x > 0 && x < SKYSHARDS.arena.x) return undefined; // keep the Skyway clear
  if (t.zone && zoneAt(x, z) !== t.zone) return undefined;
  if (!columnAt(x, z)) return undefined;
  return { x, z };
}

/**
 * Nearest site of a type to (x, z), searching `radius` cells around.
 * @param {SiteType} type
 * @param {number} x
 * @param {number} z
 * @param {number} [radius]
 * @returns {{ x: number, z: number } | undefined}
 */
export function nearestSite(type, x, z, radius = 2) {
  const cell = SITE_TYPES[type].cell;
  const ccx = Math.floor(x / cell);
  const ccz = Math.floor(z / cell);
  /** @type {{ x: number, z: number } | undefined} */
  let best;
  let bestD = Infinity;
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const s = siteInCell(type, ccx + dx, ccz + dz);
      if (!s) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
  }
  return best;
}

/**
 * Sites of every type whose centre lies in the chunk at (chunkX, chunkZ).
 * @param {number} chunkX
 * @param {number} chunkZ
 * @returns {{ type: SiteType, x: number, z: number }[]}
 */
export function sitesInChunk(chunkX, chunkZ) {
  /** @type {{ type: SiteType, x: number, z: number }[]} */
  const out = [];
  const x0 = chunkX * 16;
  const z0 = chunkZ * 16;
  for (const type of /** @type {SiteType[]} */ (Object.keys(SITE_TYPES))) {
    const cell = SITE_TYPES[type].cell;
    const s = siteInCell(type, Math.floor(x0 / cell), Math.floor(z0 / cell));
    if (s && s.x >= x0 && s.x < x0 + 16 && s.z >= z0 && s.z < z0 + 16) out.push({ type, ...s });
  }
  return out;
}
