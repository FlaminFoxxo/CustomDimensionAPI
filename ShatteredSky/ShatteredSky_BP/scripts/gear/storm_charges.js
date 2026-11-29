// Shattered Sky - Storm Charges: lightning-themed, enchantment-like upgrades bound at the Storm Infuser.
//   Static       weapons  15% chance per hit to chain-zap 2 nearby enemies for 3
//   Thunderclap  weapons  falling critical hits call a lightning strike (10 s cooldown)
//   Galvanic     tools    Haste I while held in rain or in the Storm Reef
//   Grounded     armor    immunity to lightning (checked in gear/damage.js)
// One charge per item, stored as an item dynamic property and shown as a lore line.

import { EntityDamageCause, EquipmentSlot, system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { TOOLS } from "../data/content.js";
import { stateOf } from "../core/player_state.js";
import { equippable, getMainhand, isCreative, isPlayer } from "../core/util.js";
import { grantMilestone } from "../lore/milestones.js";
import { SKYSHARDS_ID, zoneAt } from "../realms/skyshards_layout.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").ItemStack} ItemStack */
/** @typedef {"static" | "thunderclap" | "galvanic" | "grounded"} Charge */

export const CHARGE_PROP = "shsky:charge";
const COST = Object.freeze({ shards: 2, levels: 5 });
/** @type {Record<Charge, "weapon" | "tool" | "armor">} */
const KIND = { static: "weapon", thunderclap: "weapon", galvanic: "tool", grounded: "armor" };

/** @type {Readonly<Record<string, { tier: string, kind: string }>>} */
const TOOL_TIERS = TOOLS;

/**
 * @param {ItemStack} stack
 * @returns {Set<"weapon" | "tool" | "armor">}
 */
function kindsOf(stack) {
  /** @type {Set<"weapon" | "tool" | "armor">} */
  const kinds = new Set();
  if (!stack.typeId.startsWith("shsky:")) return kinds;
  const tool = TOOL_TIERS[stack.typeId];
  if (stack.hasTag("shsky:weapon") || tool?.kind === "sword" || tool?.kind === "axe") kinds.add("weapon");
  if (tool && tool.kind !== "sword") kinds.add("tool");
  if (stack.getTags().some((t) => t.startsWith("shsky:armor_"))) kinds.add("armor");
  return kinds;
}

/**
 * @param {ItemStack | undefined} stack
 * @returns {Charge | undefined}
 */
export function chargeOf(stack) {
  const value = stack?.getDynamicProperty(CHARGE_PROP);
  return typeof value === "string" ? /** @type {Charge} */ (value) : undefined;
}

/**
 * @param {Player} player
 * @param {string} typeId
 * @returns {number}
 */
function countItem(player, typeId) {
  const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"))?.container;
  let n = 0;
  if (!container) return 0;
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (s?.typeId === typeId) n += s.amount;
  }
  return n;
}

/**
 * @param {Player} player
 * @param {string} typeId
 * @param {number} amount
 */
function removeItem(player, typeId, amount) {
  const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"))?.container;
  if (!container) return;
  for (let i = 0; i < container.size && amount > 0; i++) {
    const s = container.getItem(i);
    if (s?.typeId !== typeId) continue;
    const take = Math.min(amount, s.amount);
    amount -= take;
    if (take >= s.amount) container.setItem(i, undefined);
    else {
      s.amount -= take;
      container.setItem(i, s);
    }
  }
}

/** @param {Player} player */
export async function openInfuser(player) {
  const held = getMainhand(player);
  const kinds = held ? kindsOf(held) : new Set();
  if (!held || kinds.size === 0) {
    player.onScreenDisplay.setActionBar({ translate: "shsky.infuser.no_item" });
    return;
  }
  const options = /** @type {Charge[]} */ (Object.keys(KIND)).filter((c) => kinds.has(KIND[c]));
  const form = new ActionFormData()
    .title({ translate: "shsky.infuser.title" })
    .body({ translate: "shsky.infuser.body", with: [String(COST.shards), String(COST.levels)] });
  for (const c of options) form.button({ rawtext: [{ translate: `shsky.charge.${c}` }, { text: "\n§8" }, { translate: `shsky.charge.${c}.desc` }] });
  const response = await form.show(player);
  if (response.canceled || response.selection === undefined || !player.isValid) return;
  const charge = options[response.selection];
  const creative = isCreative(player);
  if (!creative && (countItem(player, "shsky:stormglass_shard") < COST.shards || player.level < COST.levels)) {
    player.onScreenDisplay.setActionBar({ translate: "shsky.infuser.cost", with: [String(COST.shards), String(COST.levels)] });
    return;
  }
  const eq = equippable(player);
  const current = eq?.getEquipment(EquipmentSlot.Mainhand);
  if (!eq || !current || current.typeId !== held.typeId) return;
  if (!creative) {
    removeItem(player, "shsky:stormglass_shard", COST.shards);
    player.addLevels(-COST.levels);
  }
  current.setDynamicProperty(CHARGE_PROP, charge);
  const lore = current.getLore().filter((line) => !line.startsWith("§bStorm Charge"));
  current.setLore([...lore, `§bStorm Charge: ${charge[0].toUpperCase()}${charge.slice(1)}`]);
  eq.setEquipment(EquipmentSlot.Mainhand, current);
  player.playSound("ambient.weather.thunder", { volume: 0.5, pitch: 1.6 });
  player.onScreenDisplay.setActionBar({ translate: "shsky.infuser.done", with: { rawtext: [{ translate: `shsky.charge.${charge}` }] } });
  grantMilestone(player, "lightning_in_a_bottle");
}

/** @type {import("@minecraft/server").BlockCustomComponent} */
export const StormInfuserComponent = {
  onPlayerInteract({ player }) {
    if (player) system.run(() => void openInfuser(player));
  },
};

/**
 * @param {Player} player
 * @returns {boolean} True if any worn armor piece carries Grounded.
 */
export function wearsGrounded(player) {
  const eq = equippable(player);
  if (!eq) return false;
  return [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet]
    .some((slot) => chargeOf(eq.getEquipment(slot)) === "grounded");
}

/** @type {Set<string>} dimensions where it is currently raining (tracked from weather events) */
const rainingIn = new Set();

export function initStormCharges() {
  world.afterEvents.weatherChange.subscribe(({ dimension, newWeather }) => {
    if (newWeather === "Clear") rainingIn.delete(dimension);
    else rainingIn.add(dimension);
  });

  world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
    if (!isPlayer(damagingEntity)) return;
    const charge = chargeOf(getMainhand(damagingEntity));
    if (!charge || !hitEntity.isValid) return;
    const dim = hitEntity.dimension;
    if (charge === "static" && Math.random() < 0.15) {
      const near = dim.getEntities({ location: hitEntity.location, maxDistance: 5, excludeTypes: ["minecraft:player", "minecraft:item", "minecraft:xp_orb"],
                                     excludeFamilies: ["inanimate"] }).filter((e) => e.id !== hitEntity.id).slice(0, 2);
      for (const e of near) {
        e.applyDamage(3, { cause: EntityDamageCause.lightning, damagingEntity });
        try {
          dim.spawnParticle("minecraft:electric_spark_particle", e.location);
        } catch {
          // Cosmetic only.
        }
      }
    } else if (charge === "thunderclap") {
      const state = stateOf(damagingEntity);
      const falling = !damagingEntity.isOnGround && damagingEntity.getVelocity().y < -0.08;
      if (falling && system.currentTick >= state.thunderclapReadyTick) {
        state.thunderclapReadyTick = system.currentTick + 200;
        dim.spawnEntity("minecraft:lightning_bolt", hitEntity.location);
      }
    }
  });

  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      if (chargeOf(getMainhand(player)) !== "galvanic") continue;
      const inReef = player.dimension.id === SKYSHARDS_ID && zoneAt(player.location.x, player.location.z) === "storm_reef";
      const raining = rainingIn.has(player.dimension.id);
      if (inReef || raining) player.addEffect("haste", 30, { amplifier: 0, showParticles: false });
    }
  }, 20);
}

