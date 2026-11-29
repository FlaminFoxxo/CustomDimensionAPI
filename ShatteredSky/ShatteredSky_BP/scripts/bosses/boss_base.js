// Shattered Sky - shared boss machinery: party detection, health scaling, cinematic intros, music, fog
// and per-participant drops. Each boss module (bosses/*.js) builds its fight on these helpers.

import { ButtonState, EasingType, GameMode, InputButton, InputPermissionCategory, ItemStack, system, world } from "@minecraft/server";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Entity} Entity */
/** @typedef {import("@minecraft/server").Dimension} Dimension */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */

const BOSS_FOG_TAG = "shsky_boss";
/** @type {Set<string>} players currently watching an intro */
const inIntro = new Set();

/**
 * Living, non-spectator players within `radius` of `center`.
 * @param {Dimension} dimension
 * @param {Vector3} center
 * @param {number} radius
 * @returns {Player[]}
 */
export function playersNear(dimension, center, radius) {
  return dimension.getPlayers({ location: center, maxDistance: radius }).filter((p) => {
    try {
      return p.getGameMode() !== GameMode.Spectator;
    } catch {
      return false;
    }
  });
}

/**
 * Moves a boss to the scale group for `count` players (1..5+), keeping its current health fraction.
 * @param {Entity} boss
 * @param {number} count
 */
export function scaleBoss(boss, count) {
  const health = /** @type {import("@minecraft/server").EntityHealthComponent | undefined} */ (boss.getComponent("minecraft:health"));
  const fraction = health && health.effectiveMax > 0 ? health.currentValue / health.effectiveMax : 1;
  boss.triggerEvent(`shsky:scale_${Math.max(1, Math.min(5, count))}`);
  system.runTimeout(() => {
    const after = /** @type {import("@minecraft/server").EntityHealthComponent | undefined} */ (boss.isValid ? boss.getComponent("minecraft:health") : undefined);
    if (after) after.setCurrentValue(Math.max(1, after.effectiveMax * fraction));
  }, 1);
}

/**
 * @param {Player} player
 * @param {string} music
 * @param {string} fog
 */
export function startBossAudio(player, music, fog) {
  player.playMusic(music, { loop: true, fade: 2, volume: 0.9 });
  player.fogSettings.remove(BOSS_FOG_TAG);
  player.fogSettings.push(fog, BOSS_FOG_TAG);
}

/** @param {Player} player */
export function stopBossAudio(player) {
  if (!player.isValid) return;
  player.stopMusic();
  player.fogSettings.remove(BOSS_FOG_TAG);
}

/** @param {Player} player */
function endIntro(player) {
  if (!inIntro.delete(player.id) || !player.isValid) return;
  player.camera.clear();
  player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
}

/**
 * Plays a cinematic intro: movement locked, a free camera easing between two points while looking at
 * the boss, then title cards. Any player can skip it by sneaking.
 * @param {Player[]} players
 * @param {{ focus: Vector3, from: Vector3, to: Vector3, titleKey: string, subtitleKey: string, ticks: number }} opts
 * @returns {Promise<void>}
 */
export function playIntro(players, opts) {
  for (const p of players) {
    inIntro.add(p.id);
    p.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
    p.camera.setCamera("minecraft:free", { location: opts.from, facingLocation: opts.focus });
    p.onScreenDisplay.setActionBar({ translate: "shsky.boss.skip" });
  }
  system.runTimeout(() => {
    for (const p of players) {
      if (!inIntro.has(p.id) || !p.isValid) continue;
      p.camera.setCamera("minecraft:free", { location: opts.to, facingLocation: opts.focus,
                                             easeOptions: { easeTime: (opts.ticks - 10) / 20, easeType: EasingType.InOutSine } });
    }
  }, 2);
  system.runTimeout(() => {
    for (const p of players) {
      if (!p.isValid) continue;
      p.onScreenDisplay.setTitle({ translate: opts.titleKey }, { subtitle: { translate: opts.subtitleKey },
                                                               fadeInDuration: 10, stayDuration: 60, fadeOutDuration: 20 });
    }
  }, Math.floor(opts.ticks * 0.4));
  return new Promise((resolve) => {
    system.runTimeout(() => {
      for (const p of players) endIntro(p);
      resolve();
    }, opts.ticks);
  });
}

/**
 * Gives each player their own drops at their feet (no drop stealing in co-op).
 * @param {Player} player
 * @param {[string, number][]} items
 */
export function dropFor(player, items) {
  for (const [id, count] of items) {
    if (count > 0) player.dimension.spawnItem(new ItemStack(id, count), player.location);
  }
}

export function initBossBase() {
  world.afterEvents.playerButtonInput.subscribe(({ player, button, newButtonState }) => {
    if (button === InputButton.Sneak && newButtonState === ButtonState.Pressed && inIntro.has(player.id)) endIntro(player);
  });
  // Never leave anyone frozen: restore movement on every spawn (covers leaving mid-intro).
  world.afterEvents.playerSpawn.subscribe(({ player }) => {
    inIntro.delete(player.id);
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true);
    player.camera.clear();
  });
}
