// Shattered Sky - per-player runtime state.
// Short-lived state (cooldowns, cached armor set) lives in memory, keyed by player.id and cleared
// when the player leaves. Anything that must survive a relog uses player dynamic properties.

import { world } from "@minecraft/server";

/**
 * @typedef {object} PlayerState
 * @property {string | undefined} setTier     Full armor set currently worn, if any.
 * @property {Record<string, number>} pieces  Worn pieces per tier (for partial-set effects).
 * @property {boolean} nightVisionFromSet    True if the Glimmerite set applied the current Night Vision.
 * @property {number} dashReadyTick          system.currentTick when Void Dash is ready again.
 * @property {number} dashImmuneUntil        system.currentTick until which dash i-frames apply.
 * @property {number} starfallReadyTick      system.currentTick when Starfall can trigger again.
 * @property {boolean} portalArmed           True once the player has stood outside a portal since arriving.
 * @property {number} portalTicks            Ticks spent standing in a portal.
 * @property {number} portalCooldownUntil    No portal travel before this tick.
 * @property {number} hazeCooldownUntil      No haze rescue before this tick.
 * @property {string | undefined} zone       Current Skyshards zone (for fog swaps).
 * @property {number} glideUntil             Wind Crystal glide active until this tick.
 * @property {number} updraftTicks           Ticks spent in updrafts toward the next Wind Crystal charge.
 * @property {number | undefined} updraftStartY  Height where the current updraft ride began.
 * @property {number} updraftSeenTick        Last tick an updraft lifted this player.
 * @property {string[]} trinkets             Active trinkets (first two in the hotbar).
 * @property {number} compassIndex           Realm Compass target index.
 * @property {number} tempestCallReadyTick   Stormcaller Spear's Tempest Call cooldown.
 * @property {number} fanReadyTick           Zephyr Fan gust cooldown.
 * @property {number} fanUpdraftReadyTick    Zephyr Fan updraft cooldown.
 * @property {number} thunderclapReadyTick   Thunderclap charge cooldown.
 */

/** @type {Map<string, PlayerState>} */
const states = new Map();

/**
 * @param {import("@minecraft/server").Player} player
 * @returns {PlayerState}
 */
export function stateOf(player) {
  let s = states.get(player.id);
  if (!s) {
    s = {
      setTier: undefined, pieces: {}, nightVisionFromSet: false, dashReadyTick: 0, dashImmuneUntil: 0, starfallReadyTick: 0,
      portalArmed: true, portalTicks: 0, portalCooldownUntil: 0, hazeCooldownUntil: 0, zone: undefined, glideUntil: 0,
      updraftTicks: 0, updraftStartY: undefined, updraftSeenTick: 0, trinkets: [], compassIndex: 0,
      tempestCallReadyTick: 0, fanReadyTick: 0, fanUpdraftReadyTick: 0, thunderclapReadyTick: 0,
    };
    states.set(player.id, s);
  }
  return s;
}

/** Subscribes the cleanup handler. Call once from worldLoad. */
export function initPlayerState() {
  world.afterEvents.playerLeave.subscribe(({ playerId }) => {
    states.delete(playerId);
  });
}
