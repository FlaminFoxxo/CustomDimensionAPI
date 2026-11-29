// Shattered Sky - Wind Crystal: use for a 6-second glide (Slow Falling plus a steady push where you
// look). 3 charges, stored on the item and shown in its lore; standing in an updraft recharges it.
// JSON: "shsky:wind_crystal": { "charges": 3 }

import { EquipmentSlot, system, world } from "@minecraft/server";
import { stateOf } from "../core/player_state.js";
import { equippable, isPlayer } from "../core/util.js";

/** @typedef {import("@minecraft/server").ItemStack} ItemStack */
/** @typedef {import("@minecraft/server").Player} Player */

const ID = "shsky:wind_crystal";
const PROP = "shsky:charges";
const MAX = 3;
const CONFIG = Object.freeze({ glideTicks: 120, pushTicks: 5, push: 0.55 });

/**
 * @param {ItemStack} stack
 * @returns {number}
 */
export function chargesOf(stack) {
  const value = stack.getDynamicProperty(PROP);
  return typeof value === "number" ? value : MAX;
}

/**
 * @param {ItemStack} stack
 * @param {number} charges
 */
function setCharges(stack, charges) {
  stack.setDynamicProperty(PROP, charges);
  stack.setLore([`§7Charges: §b${charges}/${MAX}`]);
}

/**
 * Adds one charge to the first Wind Crystal in the player's inventory that isn't full.
 * @param {Player} player
 */
export function rechargeWindCrystal(player) {
  const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"))?.container;
  if (!container) return;
  for (let slot = 0; slot < container.size; slot++) {
    const stack = container.getItem(slot);
    if (stack?.typeId !== ID) continue;
    const charges = chargesOf(stack);
    if (charges >= MAX) continue;
    setCharges(stack, charges + 1);
    container.setItem(slot, stack);
    player.playSound("random.orb", { volume: 0.4, pitch: 1.8 });
    return;
  }
}

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const WindCrystalComponent = {
  onUse({ source, itemStack }) {
    if (!isPlayer(source) || !itemStack) return;
    const charges = chargesOf(itemStack);
    if (charges <= 0) {
      source.onScreenDisplay.setActionBar({ translate: "shsky.wind_crystal.empty" });
      return;
    }
    system.run(() => {
      const eq = equippable(source);
      const held = eq?.getEquipment(EquipmentSlot.Mainhand);
      if (!eq || held?.typeId !== ID) return;
      setCharges(held, charges - 1);
      eq.setEquipment(EquipmentSlot.Mainhand, held);
      stateOf(source).glideUntil = system.currentTick + CONFIG.glideTicks;
      source.playSound("mob.breeze.idle_air", { volume: 0.8, pitch: 1.3 });
      source.onScreenDisplay.setActionBar({ translate: "shsky.wind_crystal.charges", with: [String(charges - 1), String(MAX)] });
    });
  },
};

export function initWindCrystal() {
  system.runInterval(() => {
    const now = system.currentTick;
    for (const player of world.getAllPlayers()) {
      const state = stateOf(player);
      if (now >= state.glideUntil) continue;
      if (player.isOnGround || player.isInWater) {
        state.glideUntil = 0;
        continue;
      }
      const view = player.getViewDirection();
      const length = Math.hypot(view.x, view.z) || 1;
      player.addEffect("slow_falling", 10, { showParticles: false });
      player.applyKnockback({ x: (view.x / length) * CONFIG.push, z: (view.z / length) * CONFIG.push }, 0.02);
    }
  }, CONFIG.pushTicks);
}
