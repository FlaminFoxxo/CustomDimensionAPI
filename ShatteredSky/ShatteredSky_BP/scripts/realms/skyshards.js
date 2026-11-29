// Shattered Sky - the Skyshards' runtime rules, checked every 10 ticks for players in the realm only:
//   Haze      falling below Y 30 returns you to the Arrival Plaza (or a boss arena), hurt but alive.
//   Zones     crossing a zone border swaps the zone fog (player fog stack, tag "shsky_zone").
//   Storm     lightning strikes near players in the Storm Reef unless they are under cover.

import { GameMode, system, world } from "@minecraft/server";
import { stateOf } from "../core/player_state.js";
import { grantMilestone } from "../lore/milestones.js";
import { realmPreparers } from "../core/teleport.js";
import { prepareSkyshardsArrival } from "../worldgen/skyshards_gen.js";
import { SKYSHARDS, SKYSHARDS_ID, zoneAt } from "./skyshards_layout.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */

const CONFIG = Object.freeze({
  checkTicks: 10,
  zoneTicks: 20,
  hazeDamageFraction: 0.4,
  hazeCooldownTicks: 60,
  stormTicks: 100,
  stormChance: 0.35,
});
const ZONE_TAG = "shsky_zone";
/** @type {Record<string, string | undefined>} */
const ZONE_FOG = {
  gilded_isles: undefined,
  shattered_spires: "shsky:fog_skyshards_spires",
  storm_reef: "shsky:fog_skyshards_storm_reef",
};

/**
 * Other systems (boss fights) can redirect the haze rescue, e.g. back onto an arena platform.
 * @type {((player: Player) => Vector3 | undefined)[]}
 */
export const hazeRedirects = [];

/**
 * Trinkets and charges that shelter a player from Storm Reef lightning.
 * @type {((player: Player) => boolean)[]}
 */
export const stormShelters = [];

/** @param {Player} player */
function hazeRescue(player) {
  const state = stateOf(player);
  if (system.currentTick < state.hazeCooldownUntil) return;
  state.hazeCooldownUntil = system.currentTick + CONFIG.hazeCooldownTicks;
  const target = hazeRedirects.map((f) => f(player)).find((v) => v) ?? SKYSHARDS.arrival;
  const health = /** @type {import("@minecraft/server").EntityHealthComponent | undefined} */ (player.getComponent("minecraft:health"));
  player.camera.fade({ fadeColor: { red: 0.95, green: 0.85, blue: 0.55 }, fadeTime: { fadeInTime: 0.2, holdTime: 0.4, fadeOutTime: 0.8 } });
  player.teleport(target, { dimension: player.dimension });
  player.addEffect("slow_falling", 120, { showParticles: false });
  if (health) {
    const damage = Math.min(health.currentValue - 1, health.effectiveMax * CONFIG.hazeDamageFraction);
    if (damage > 0) health.setCurrentValue(health.currentValue - damage);
  }
  player.onScreenDisplay.setActionBar({ translate: "shsky.haze.saved" });
  grantMilestone(player, "not_today_haze");
}

/** @param {Player} player */
function updateZone(player) {
  const state = stateOf(player);
  const zone = zoneAt(player.location.x, player.location.z);
  if (zone === state.zone) return;
  state.zone = zone;
  player.fogSettings.remove(ZONE_TAG);
  const fog = ZONE_FOG[zone];
  if (fog) player.fogSettings.push(fog, ZONE_TAG);
  player.onScreenDisplay.setActionBar({ rawtext: [{ text: "§e" }, { translate: `shsky.zone.${zone}` }] });
}

/** @param {Player} player */
function stormStrike(player) {
  if (Math.random() > CONFIG.stormChance || stormShelters.some((f) => f(player))) return;
  const dim = player.dimension;
  const { x, y, z } = player.location;
  const roof = dim.getTopmostBlock({ x, z });
  if (roof && roof.y > y + 2) return; // under cover
  const angle = Math.random() * Math.PI * 2;
  const distance = 4 + Math.random() * 8;
  const sx = x + Math.cos(angle) * distance;
  const sz = z + Math.sin(angle) * distance;
  const ground = dim.getTopmostBlock({ x: sx, z: sz });
  if (ground) dim.spawnEntity("minecraft:lightning_bolt", { x: sx, y: ground.y + 1, z: sz });
}

/** @param {Player} player */
function exemptFromHaze(player) {
  const mode = player.getGameMode();
  return mode === GameMode.Creative || mode === GameMode.Spectator;
}

export function initSkyshardsRealm() {
  realmPreparers.set(SKYSHARDS_ID, prepareSkyshardsArrival);
  let tick = 0;
  system.runInterval(() => {
    tick += CONFIG.checkTicks;
    for (const player of world.getAllPlayers()) {
      if (!player.isValid || player.dimension.id !== SKYSHARDS_ID) continue;
      try {
        if (player.location.y < SKYSHARDS.hazeY && !exemptFromHaze(player)) hazeRescue(player);
        if (tick % CONFIG.zoneTicks === 0) updateZone(player);
        if (tick % CONFIG.stormTicks === 0 && stateOf(player).zone === "storm_reef") stormStrike(player);
      } catch (error) {
        console.warn(`[Shattered Sky] Skyshards rules: ${error}`);
      }
    }
  }, CONFIG.checkTicks);

  world.afterEvents.playerDimensionChange.subscribe(({ player, toDimension, fromDimension }) => {
    if (toDimension.id === SKYSHARDS_ID) {
      grantMilestone(player, "into_the_blue");
      stateOf(player).zone = undefined;
    } else if (fromDimension.id === SKYSHARDS_ID) {
      player.fogSettings.remove(ZONE_TAG);
      stateOf(player).zone = undefined;
    }
  });
}
