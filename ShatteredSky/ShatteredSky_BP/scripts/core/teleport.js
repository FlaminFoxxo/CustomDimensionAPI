// Shattered Sky - safe cross-dimension teleport.
// Custom realms are void dimensions, so the destination must exist before a player arrives.
// Flow: load the destination with a temporary ticking area -> build the landing -> teleport.
// If no ticking-area capacity is left, teleport with Slow Falling and build once the chunk loads.

import { BlockVolume, system, world } from "@minecraft/server";
import { LANDING, PROP } from "../config.js";
import { isCustomRealm } from "./realms.js";

/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */
/** @typedef {import("./realms.js").RealmDef} RealmDef */
/** @typedef {import("./realms.js").PlatformStyle} PlatformStyle */

/** @typedef {{ ok: boolean, prepared: boolean }} TeleportResult */

// Unique id per request so concurrent teleports never remove each other's ticking area.
let prepCounter = 0;

/**
 * Realm-specific arrival preparation (e.g. generate terrain and build the arrival structure), keyed by
 * dimension id. Called while the arrival area is loaded; replaces the Phase 1 test platform.
 * @type {Map<string, (dimension: Dimension) => void>}
 */
export const realmPreparers = new Map();

/**
 * @param {Dimension} dimension
 * @param {RealmDef} realm
 * @param {Vector3} landing
 * @param {PlatformStyle} platform
 */
function prepareLanding(dimension, realm, landing, platform) {
  const preparer = realmPreparers.get(realm.dimensionId);
  if (!preparer) {
    buildTestPlatform(dimension, landing, platform);
    return;
  }
  try {
    preparer(dimension);
  } catch (error) {
    console.warn(`[Shattered Sky] Arrival preparation for ${realm.key} failed: ${error}`);
    buildTestPlatform(dimension, landing, platform);
  }
}

/**
 * Keeps an area loaded while `work` runs, then releases it.
 * @template T
 * @param {Dimension} dimension
 * @param {Vector3} from
 * @param {Vector3} to
 * @param {(loaded: boolean) => T} work Receives true when the area was force-loaded.
 * @returns {Promise<T>}
 */
async function withLoadedArea(dimension, from, to, work) {
  const manager = world.tickingAreaManager;
  const id = `shsky:prep_${++prepCounter}`;
  const options = { dimension, from, to };
  let created = false;
  try {
    if (manager.hasCapacity(options)) {
      await manager.createTickingArea(id, options);
      created = true;
    }
  } catch (error) {
    console.warn(`[Shattered Sky] Could not create ticking area ${id}: ${error}`);
  }
  try {
    return work(created);
  } finally {
    if (created) {
      try {
        manager.removeTickingArea(id);
      } catch (error) {
        console.warn(`[Shattered Sky] Could not remove ticking area ${id}: ${error}`);
      }
    }
  }
}

/**
 * Resolves true once the chunk containing `location` is loaded, or false after `timeoutTicks`.
 * @param {Dimension} dimension
 * @param {Vector3} location
 * @param {number} timeoutTicks
 * @returns {Promise<boolean>}
 */
function waitForChunk(dimension, location, timeoutTicks) {
  return new Promise((resolve) => {
    if (dimension.isChunkLoaded(location)) {
      resolve(true);
      return;
    }
    let waited = 0;
    const handle = system.runInterval(() => {
      waited += 5;
      let loaded = false;
      try {
        loaded = dimension.isChunkLoaded(location);
      } catch {
        loaded = false;
      }
      if (loaded || waited >= timeoutTicks) {
        system.clearRun(handle);
        resolve(loaded);
      }
    }, 5);
  });
}

/**
 * Places a square test platform one block below `center`. Only replaces air, so it never
 * overwrites terrain that later phases generate. The chunk must already be loaded.
 * @param {Dimension} dimension
 * @param {Vector3} center
 * @param {PlatformStyle} style
 * @param {number} [radius]
 */
export function buildTestPlatform(dimension, center, style, radius = LANDING.platformRadius) {
  const cx = Math.floor(center.x);
  const cz = Math.floor(center.z);
  const y = Math.floor(center.y) - 1;
  dimension.fillBlocks(
    new BlockVolume({ x: cx - radius, y, z: cz - radius }, { x: cx + radius, y, z: cz + radius }),
    style.floor,
    { blockFilter: { includeTypes: ["minecraft:air"] } }
  );
  /** @type {[Vector3, string][]} */
  const accents = [
    [{ x: cx, y, z: cz }, style.accent],
    [{ x: cx - radius, y, z: cz - radius }, style.light],
    [{ x: cx + radius, y, z: cz - radius }, style.light],
    [{ x: cx - radius, y, z: cz + radius }, style.light],
    [{ x: cx + radius, y, z: cz + radius }, style.light],
  ];
  for (const [location, blockId] of accents) {
    const block = dimension.getBlock(location);
    // Only decorate blocks this function just placed.
    if (block?.typeId === style.floor) block.setType(blockId);
  }
}

/**
 * @param {Player} player
 */
function saveReturnPoint(player) {
  const { x, y, z } = player.location;
  player.setDynamicProperty(PROP.returnPoint, JSON.stringify({ d: player.dimension.id, x, y, z }));
}

/**
 * @param {Player} player
 * @returns {{ d: string, x: number, y: number, z: number } | undefined}
 */
function readReturnPoint(player) {
  const raw = player.getDynamicProperty(PROP.returnPoint);
  if (typeof raw !== "string") return undefined;
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed.d === "string" && [parsed.x, parsed.y, parsed.z].every((n) => typeof n === "number")) {
      return parsed;
    }
  } catch {
    // Corrupt value: ignore and fall back to the spawn point.
  }
  return undefined;
}

/**
 * Sends a player to a custom realm's landing point.
 * @param {Player} player
 * @param {RealmDef} realm Must be a custom realm with `landing` and `platform`.
 * @returns {Promise<TeleportResult>}
 */
export async function sendToRealm(player, realm) {
  if (!realm.custom || !realm.landing || !realm.platform) {
    throw new Error(`Realm ${realm.key} has no landing definition.`);
  }
  const dimension = world.getDimension(realm.dimensionId);
  const landing = realm.landing;
  const platform = realm.platform;

  // Remember where the player came from, unless they are hopping between realms.
  if (!isCustomRealm(player.dimension.id)) saveReturnPoint(player);

  const r = realmPreparers.has(realm.dimensionId) ? 24 : LANDING.platformRadius + 1;
  const prepared = await withLoadedArea(
    dimension,
    { x: landing.x - r, y: landing.y - 2, z: landing.z - r },
    { x: landing.x + r, y: landing.y + 2, z: landing.z + r },
    (loaded) => {
      if (!loaded || !dimension.isChunkLoaded(landing)) return false;
      prepareLanding(dimension, realm, landing, platform);
      return true;
    }
  );

  if (!player.isValid) return { ok: false, prepared };
  player.teleport(landing, { dimension, forceProvidedPositionOnDimensionChange: true });

  if (!prepared) {
    player.addEffect("slow_falling", LANDING.safetySlowFallTicks, { showParticles: false });
    if (await waitForChunk(dimension, landing, LANDING.chunkWaitTicks)) {
      prepareLanding(dimension, realm, landing, platform);
    }
  }
  return { ok: true, prepared };
}

/**
 * Returns a player from a realm to where they entered from (or their spawn point).
 * @param {Player} player
 * @returns {Promise<TeleportResult>}
 */
export async function returnFromRealm(player) {
  const saved = readReturnPoint(player);
  /** @type {Dimension} */
  let dimension;
  /** @type {Vector3} */
  let location;

  if (saved) {
    dimension = world.getDimension(saved.d);
    location = { x: saved.x, y: saved.y, z: saved.z };
  } else {
    const spawn = player.getSpawnPoint();
    if (spawn) {
      dimension = spawn.dimension;
      location = { x: spawn.x + 0.5, y: spawn.y, z: spawn.z + 0.5 };
    } else {
      dimension = world.getDimension("minecraft:overworld");
      const s = world.getDefaultSpawnLocation();
      location = { x: s.x + 0.5, y: s.y, z: s.z + 0.5 };
    }
  }

  // The default spawn can report an out-of-range Y meaning "find the surface". Resolve it.
  let prepared = true;
  const { min, max } = dimension.heightRange;
  if (location.y < min || location.y >= max) {
    const surfaceY = await withLoadedArea(
      dimension,
      { x: location.x, y: min, z: location.z },
      { x: location.x, y: max - 1, z: location.z },
      () => dimension.getTopmostBlock({ x: location.x, z: location.z })?.y
    );
    prepared = surfaceY !== undefined;
    location = { ...location, y: surfaceY !== undefined ? surfaceY + 1 : Math.min(max - 1, 200) };
  }

  if (!player.isValid) return { ok: false, prepared };
  player.teleport(location, { dimension, forceProvidedPositionOnDimensionChange: true });
  if (!prepared) player.addEffect("slow_falling", LANDING.safetySlowFallTicks, { showParticles: false });
  player.setDynamicProperty(PROP.returnPoint, undefined);
  return { ok: true, prepared };
}
