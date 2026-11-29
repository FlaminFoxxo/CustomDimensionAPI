// Shattered Sky - the Realm Compass. Held in either hand, it shows an arrow and the distance to its
// target on the action bar (every 10 ticks, only for players holding one).
//   In the Skyshards: Arrival Plaza, Tempest Arena, nearest Sky Temple, Wind Spire or Sky Vault.
//   Anywhere else:    the last portal you travelled through.
// Sneak + use cycles the Skyshards target; use alone reads it out with a chime.

import { EquipmentSlot, system, world } from "@minecraft/server";
import { stateOf } from "../core/player_state.js";
import { SKYSHARDS, SKYSHARDS_ID, nearestSite } from "../realms/skyshards_layout.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {{ x: number, z: number }} Point */

const COMPASS = "shsky:realm_compass";
export const LAST_PORTAL_PROP = "shsky:last_portal";
/** @type {readonly ("arrival_plaza" | "tempest_arena" | "sky_temple" | "wind_spire" | "sky_vault")[]} */
const TARGETS = Object.freeze(["arrival_plaza", "tempest_arena", "sky_temple", "wind_spire", "sky_vault"]);
const ARROWS = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
const CONFIG = Object.freeze({ tickInterval: 10, recomputeDistance: 48 });

/** @type {Map<string, { index: number, from: Point, target: Point | undefined }>} site lookups, per player */
const cache = new Map();

/**
 * @param {Player} player
 * @returns {boolean}
 */
function holdsCompass(player) {
  const eq = /** @type {import("@minecraft/server").EntityEquippableComponent | undefined} */ (player.getComponent("minecraft:equippable"));
  return eq?.getEquipment(EquipmentSlot.Mainhand)?.typeId === COMPASS || eq?.getEquipment(EquipmentSlot.Offhand)?.typeId === COMPASS;
}

/**
 * @param {Player} player
 * @returns {{ key: string, target: Point | undefined }}
 */
function skyshardsTarget(player) {
  const index = stateOf(player).compassIndex % TARGETS.length;
  const key = TARGETS[index];
  if (key === "arrival_plaza") return { key, target: SKYSHARDS.arrival };
  if (key === "tempest_arena") return { key, target: SKYSHARDS.arena };
  const { x, z } = player.location;
  const hit = cache.get(player.id);
  if (hit && hit.index === index && Math.hypot(hit.from.x - x, hit.from.z - z) < CONFIG.recomputeDistance) return { key, target: hit.target };
  const target = nearestSite(key, x, z, key === "sky_vault" ? 3 : 2);
  cache.set(player.id, { index, from: { x, z }, target });
  return { key, target };
}

/**
 * @param {Player} player
 * @returns {{ key: string, target: Point | undefined }}
 */
function currentTarget(player) {
  if (player.dimension.id === SKYSHARDS_ID) return skyshardsTarget(player);
  try {
    const raw = player.getDynamicProperty(LAST_PORTAL_PROP);
    const saved = typeof raw === "string" ? JSON.parse(raw) : undefined;
    if (saved && saved.d === player.dimension.id) return { key: "last_portal", target: { x: saved.x, z: saved.z } };
  } catch {
    // Corrupt value: treat as none.
  }
  return { key: "last_portal", target: undefined };
}

/**
 * @param {Player} player
 * @returns {import("@minecraft/server").RawMessage}
 */
function reading(player) {
  const { key, target } = currentTarget(player);
  const name = { translate: `shsky.site.${key}` };
  if (!target) return { translate: "shsky.compass.none", with: { rawtext: [name] } };
  const dx = target.x - player.location.x;
  const dz = target.z - player.location.z;
  const distance = Math.round(Math.hypot(dx, dz));
  // Minecraft yaw: 0 = +Z, increasing clockwise (to the player's right).
  const targetYaw = (Math.atan2(-dx, dz) * 180) / Math.PI;
  const relative = ((targetYaw - player.getRotation().y) % 360 + 540) % 360 - 180;
  const arrow = distance < 4 ? "•" : ARROWS[((Math.round(relative / 45) % 8) + 8) % 8];
  return { rawtext: [{ text: `§e${arrow}§r ` }, { translate: "shsky.compass.target", with: { rawtext: [name, { text: String(distance) }] } }] };
}

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const RealmCompassComponent = {
  onUse({ source }) {
    if (source.isSneaking && source.dimension.id === SKYSHARDS_ID) {
      const state = stateOf(source);
      state.compassIndex = (state.compassIndex + 1) % TARGETS.length;
      cache.delete(source.id);
      source.onScreenDisplay.setActionBar({ translate: "shsky.compass.cycle", with: { rawtext: [{ translate: `shsky.site.${TARGETS[state.compassIndex]}` }] } });
      source.playSound("random.click", { pitch: 1.4 });
      return;
    }
    source.onScreenDisplay.setActionBar(reading(source));
    source.playSound("note.chime", { pitch: 1.2, volume: 0.7 });
  },
};

export function initRealmCompass() {
  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (player.isValid && holdsCompass(player)) player.onScreenDisplay.setActionBar(reading(player));
    }
  }, CONFIG.tickInterval);
  world.afterEvents.playerLeave.subscribe(({ playerId }) => cache.delete(playerId));
}
