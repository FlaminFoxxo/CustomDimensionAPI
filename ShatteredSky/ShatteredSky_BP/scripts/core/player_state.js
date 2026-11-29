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
    s = { setTier: undefined, pieces: {}, nightVisionFromSet: false, dashReadyTick: 0, dashImmuneUntil: 0, starfallReadyTick: 0 };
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
