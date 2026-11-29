// Shattered Sky - Sunstone portals to the Skyshards.
// Build a Sunstone Brick frame (4 wide × 5 tall, corners optional, 2×3 opening) in either orientation and
// use a Sky Fragment on it. Standing in the portal for 3 seconds travels: from any other dimension to the
// Skyshards' Arrival Plaza, and from the Skyshards back to the portal you entered by.

import { BlockPermutation, Direction, system, world } from "@minecraft/server";
import { REALMS } from "../core/realms.js";
import { returnFromRealm, sendToRealm } from "../core/teleport.js";
import { stateOf } from "../core/player_state.js";
import { consumeMainhand, isCreative } from "../core/util.js";
import { grantMilestone } from "../lore/milestones.js";
import { LAST_PORTAL_PROP } from "../ui/compass.js";
import { SKYSHARDS_ID } from "./skyshards_layout.js";

/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */

const FRAME = "shsky:sunstone_bricks";
const PORTAL = "shsky:skyshards_portal";
const CONFIG = Object.freeze({ checkTicks: 5, travelTicks: 60, arrivalCooldownTicks: 100 });

/** @type {Record<string, Vector3>} */
const FACE_OFFSET = {
  [Direction.Up]: { x: 0, y: 1, z: 0 }, [Direction.Down]: { x: 0, y: -1, z: 0 },
  [Direction.North]: { x: 0, y: 0, z: -1 }, [Direction.South]: { x: 0, y: 0, z: 1 },
  [Direction.East]: { x: 1, y: 0, z: 0 }, [Direction.West]: { x: -1, y: 0, z: 0 },
};

/**
 * @param {Dimension} dim
 * @param {Vector3} p
 * @returns {string | undefined}
 */
const typeAt = (dim, p) => dim.getBlock(p)?.typeId;

/**
 * Finds a valid frame whose opening contains `start`.
 * @param {Dimension} dim
 * @param {Vector3} start
 * @returns {{ origin: Vector3, axis: "x" | "z" } | undefined}
 */
function findFrame(dim, start) {
  for (const axis of /** @type {("x" | "z")[]} */ (["x", "z"])) {
    const step = axis === "x" ? { x: 1, z: 0 } : { x: 0, z: 1 };
    for (let di = -1; di <= 0; di++) {
      for (let dj = -2; dj <= 0; dj++) {
        const origin = { x: start.x + step.x * di, y: start.y + dj, z: start.z + step.z * di };
        const at = (/** @type {number} */ i, /** @type {number} */ j) => ({ x: origin.x + step.x * i, y: origin.y + j, z: origin.z + step.z * i });
        let ok = true;
        for (let i = 0; i < 2 && ok; i++) for (let j = 0; j < 3 && ok; j++) if (typeAt(dim, at(i, j)) !== "minecraft:air") ok = false;
        for (let i = 0; i < 2 && ok; i++) if (typeAt(dim, at(i, -1)) !== FRAME || typeAt(dim, at(i, 3)) !== FRAME) ok = false;
        for (let j = 0; j < 3 && ok; j++) if (typeAt(dim, at(-1, j)) !== FRAME || typeAt(dim, at(2, j)) !== FRAME) ok = false;
        if (ok) return { origin, axis };
      }
    }
  }
  return undefined;
}

/**
 * Handles a Sky Fragment used on Sunstone Bricks (from the world interact event). Returns true if handled.
 * @param {import("@minecraft/server").PlayerInteractWithBlockBeforeEvent} event
 * @returns {boolean}
 */
export function tryIgnitePortal(event) {
  const { block, itemStack, blockFace, player } = event;
  if (itemStack?.typeId !== "shsky:sky_fragment" || block.typeId !== FRAME) return false;
  event.cancel = true;
  if (!event.isFirstEvent) return true;
  const offset = FACE_OFFSET[blockFace];
  const start = { x: block.location.x + offset.x, y: block.location.y + offset.y, z: block.location.z + offset.z };
  const dim = block.dimension;
  system.run(() => {
    const frame = findFrame(dim, start);
    if (!frame) {
      player.onScreenDisplay.setActionBar({ translate: "shsky.portal.invalid" });
      return;
    }
    const step = frame.axis === "x" ? { x: 1, z: 0 } : { x: 0, z: 1 };
    const permutation = BlockPermutation.resolve(PORTAL, { "shsky:axis": frame.axis });
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      dim.getBlock({ x: frame.origin.x + step.x * i, y: frame.origin.y + j, z: frame.origin.z + step.z * i })?.setPermutation(permutation);
    }
    consumeMainhand(player);
    dim.playSound("block.end_portal_frame.fill", start, { volume: 1, pitch: 0.8 });
    player.onScreenDisplay.setActionBar({ translate: "shsky.portal.ignite" });
    grantMilestone(player, "gatewright");
  });
  return true;
}

/**
 * Removes portal blocks connected to a broken frame block.
 * @param {Dimension} dim
 * @param {Vector3} origin
 */
function collapsePortal(dim, origin) {
  const queue = [origin];
  const seen = new Set();
  let removed = 0;
  while (queue.length > 0 && removed < 64) {
    const p = /** @type {Vector3} */ (queue.shift());
    for (const o of Object.values(FACE_OFFSET)) {
      const n = { x: p.x + o.x, y: p.y + o.y, z: p.z + o.z };
      const key = `${n.x},${n.y},${n.z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const b = dim.getBlock(n);
      if (b?.typeId === PORTAL) {
        b.setType("minecraft:air");
        removed++;
        queue.push(n);
      }
    }
  }
}

/** @param {import("@minecraft/server").Player} player */
function isInPortal(player) {
  const { x, y, z } = player.location;
  const dim = player.dimension;
  try {
    return typeAt(dim, { x, y, z }) === PORTAL || typeAt(dim, { x, y: y + 1, z }) === PORTAL;
  } catch {
    return false;
  }
}

/** @param {import("@minecraft/server").Player} player */
async function travel(player) {
  const state = stateOf(player);
  state.portalCooldownUntil = system.currentTick + CONFIG.arrivalCooldownTicks;
  state.portalArmed = false;
  if (player.dimension.id === SKYSHARDS_ID) {
    await returnFromRealm(player);
    return;
  }
  // The Realm Compass points back to this portal from the dimension it stands in.
  const { x, y, z } = player.location;
  player.setDynamicProperty(LAST_PORTAL_PROP, JSON.stringify({ d: player.dimension.id, x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) }));
  await sendToRealm(player, REALMS.skyshards);
}

export function initPortals() {
  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (!player.isValid) continue;
      const state = stateOf(player);
      const inside = isInPortal(player);
      if (!inside) {
        state.portalArmed = true;
        state.portalTicks = 0;
        continue;
      }
      if (!state.portalArmed || system.currentTick < state.portalCooldownUntil) continue;
      state.portalTicks += CONFIG.checkTicks;
      if (state.portalTicks === CONFIG.checkTicks) player.addEffect("nausea", 100, { showParticles: false });
      if (state.portalTicks >= (isCreative(player) ? 10 : CONFIG.travelTicks)) {
        state.portalTicks = 0;
        player.removeEffect("nausea");
        void travel(player).catch((error) => console.warn(`[Shattered Sky] Portal travel failed: ${error}`));
      }
    }
  }, CONFIG.checkTicks);

  world.afterEvents.playerBreakBlock.subscribe(({ brokenBlockPermutation, block, dimension }) => {
    if (brokenBlockPermutation.type.id === FRAME) collapsePortal(dimension, block.location);
  });
}
