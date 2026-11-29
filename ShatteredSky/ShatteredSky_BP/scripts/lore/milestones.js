// Shattered Sky - Lumenari Journal milestones (advancement-style), stored per player.

/** @typedef {import("@minecraft/server").Player} Player */

const PROP = "shsky:milestones";

/** Milestones in journal order (Phase 3: the first ten; later phases append). */
export const MILESTONES = Object.freeze([
  "a_piece_of_the_sky", "gatewright", "into_the_blue", "not_today_haze", "gilded",
  "updraft_rider", "whale_song", "storm_chaser", "lightning_in_a_bottle", "the_tempest_falls",
]);

/**
 * @param {Player} player
 * @returns {Set<string>}
 */
export function milestonesOf(player) {
  try {
    const raw = player.getDynamicProperty(PROP);
    return new Set(typeof raw === "string" ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

/**
 * @param {Player} player
 * @param {string} id
 * @returns {boolean}
 */
export function hasMilestone(player, id) {
  return milestonesOf(player).has(id);
}

/**
 * Grants a milestone once, with a toast. Safe to call repeatedly.
 * @param {Player} player
 * @param {string} id
 */
export function grantMilestone(player, id) {
  if (!player.isValid) return;
  const set = milestonesOf(player);
  if (set.has(id)) return;
  set.add(id);
  player.setDynamicProperty(PROP, JSON.stringify([...set]));
  player.onScreenDisplay.setTitle({ text: " " }, {
    subtitle: { rawtext: [{ text: "§e" }, { translate: "shsky.milestone.toast" }, { text: ": §f" },
                          { translate: `shsky.milestone.${id}` }] },
    fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 15,
  });
  player.playSound("random.levelup", { volume: 0.6, pitch: 1.3 });
}
