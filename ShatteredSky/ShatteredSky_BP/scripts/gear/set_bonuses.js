// Shattered Sky - armor set detection and set bonuses.
// One 20-tick interval reads each player's four armor slots and caches the full set they wear (also used
// by gear/damage.js for set damage reduction). Per-set effects:
//   Aurium      Featherstep  - sneaking in mid-air gives Slow Falling (checked every 4 ticks, Aurium only)
//   Glimmerite  Lumensight   - permanent Night Vision, immunity to Darkness (Darkness meter immunity: Phase 4)
//   Voidglass   Voidwalker   - Void Dash: press Jump in mid-air (Void Hunger immunity: Phase 5)
//   Starforged  Second Dawn  - everything Voidglass has, plus a once-per-10-minutes death save (gear/damage.js)

import { ButtonState, EquipmentSlot, InputButton, system, world } from "@minecraft/server";
import { ARMOR_SETS } from "../data/content.js";
import { stateOf } from "../core/player_state.js";
import { equippable } from "../core/util.js";
import { grantMilestone } from "../lore/milestones.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("../core/player_state.js").PlayerState} PlayerState */

const CONFIG = Object.freeze({
  checkTicks: 20,
  featherstepTicks: 4,
  nightVisionTicks: 400,
  /** Refresh Night Vision before it drops under 10 s, where the screen starts flickering. */
  nightVisionRefreshBelow: 260,
  dashCooldownTicks: 80,
  dashImmuneTicks: 6,
  dashForce: 2.2,
  dashLift: 0.25,
});

const SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];
const DASH_TIERS = new Set(["voidglass", "starforged"]);

/** @type {Map<string, string>} armor item id -> tier */
const PIECE_TIER = new Map();
for (const [tier, ids] of Object.entries(ARMOR_SETS)) for (const id of ids) PIECE_TIER.set(id, tier);

/**
 * @param {Player} player
 * @returns {{ tier: string | undefined, pieces: Record<string, number> }}
 */
function readArmor(player) {
  /** @type {Record<string, number>} */
  const pieces = {};
  const eq = equippable(player);
  if (eq) {
    for (const slot of SLOTS) {
      const tier = PIECE_TIER.get(eq.getEquipment(slot)?.typeId ?? "");
      if (tier) pieces[tier] = (pieces[tier] ?? 0) + 1;
    }
  }
  const full = Object.keys(pieces).find((tier) => pieces[tier] === 4);
  return { tier: full, pieces };
}

/**
 * @param {Player} player
 * @param {PlayerState} state
 */
function applyPersistentEffects(player, state) {
  if (state.setTier === "glimmerite") {
    const nightVision = player.getEffect("night_vision");
    if (!nightVision || nightVision.duration < CONFIG.nightVisionRefreshBelow) {
      player.addEffect("night_vision", CONFIG.nightVisionTicks, { showParticles: false });
      state.nightVisionFromSet = true;
    }
    if (player.getEffect("darkness")) player.removeEffect("darkness");
  } else if (state.nightVisionFromSet) {
    player.removeEffect("night_vision");
    state.nightVisionFromSet = false;
  }
}

export function initSetBonuses() {
  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (!player.isValid) continue;
      const state = stateOf(player);
      const { tier, pieces } = readArmor(player);
      if (tier !== state.setTier) {
        state.setTier = tier;
        if (tier) player.onScreenDisplay.setActionBar({ translate: `shsky.set.${tier}` });
        if (tier === "aurium") grantMilestone(player, "gilded");
      }
      state.pieces = pieces;
      applyPersistentEffects(player, state);
    }
  }, CONFIG.checkTicks);

  // Featherstep: only players wearing full Aurium do any work here.
  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (stateOf(player).setTier !== "aurium") continue;
      if (player.isSneaking && !player.isOnGround && !player.isGliding && !player.isInWater) {
        player.addEffect("slow_falling", 12, { showParticles: false });
      }
    }
  }, CONFIG.featherstepTicks);

  // Void Dash: Jump pressed while airborne.
  world.afterEvents.playerButtonInput.subscribe(({ player, button, newButtonState }) => {
    if (button !== InputButton.Jump || newButtonState !== ButtonState.Pressed) return;
    const state = stateOf(player);
    if (!state.setTier || !DASH_TIERS.has(state.setTier)) return;
    if (player.isOnGround || player.isGliding || player.isInWater) return;
    const now = system.currentTick;
    if (now < state.dashReadyTick) return;
    state.dashReadyTick = now + CONFIG.dashCooldownTicks;
    state.dashImmuneUntil = now + CONFIG.dashImmuneTicks;
    const view = player.getViewDirection();
    const length = Math.hypot(view.x, view.z) || 1;
    player.applyKnockback({ x: (view.x / length) * CONFIG.dashForce, z: (view.z / length) * CONFIG.dashForce }, CONFIG.dashLift);
    player.playSound("mob.endermen.portal", { pitch: 1.4, volume: 0.7 });
    try {
      player.dimension.spawnParticle("minecraft:portal_reverse_particle", player.location);
    } catch {
      // Cosmetic only.
    }
    system.runTimeout(() => {
      if (player.isValid && DASH_TIERS.has(stateOf(player).setTier ?? "")) {
        player.onScreenDisplay.setActionBar({ translate: "shsky.set.dash_ready" });
      }
    }, CONFIG.dashCooldownTicks);
  });
}
