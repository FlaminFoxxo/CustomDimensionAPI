// Shattered Sky - small shared helpers.

import { EquipmentSlot, GameMode } from "@minecraft/server";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").Entity} Entity */
/** @typedef {import("@minecraft/server").ItemStack} ItemStack */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */

/**
 * @param {number} min
 * @param {number} max
 * @returns {number} Random integer in [min, max].
 */
export function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * @param {Entity | undefined} entity
 * @returns {entity is Player}
 */
export function isPlayer(entity) {
  return entity?.typeId === "minecraft:player";
}

/**
 * @param {Player} player
 * @returns {boolean}
 */
export function isCreative(player) {
  try {
    return player.getGameMode() === GameMode.Creative;
  } catch {
    return false;
  }
}

/**
 * @param {Entity} entity
 * @returns {import("@minecraft/server").EntityEquippableComponent | undefined}
 */
export function equippable(entity) {
  return /** @type {import("@minecraft/server").EntityEquippableComponent | undefined} */ (
    entity.getComponent("minecraft:equippable")
  );
}

/**
 * @param {Entity} entity
 * @returns {ItemStack | undefined}
 */
export function getMainhand(entity) {
  return equippable(entity)?.getEquipment(EquipmentSlot.Mainhand);
}

/**
 * @param {ItemStack | undefined} stack
 * @param {string} enchantment Enchantment id without namespace, e.g. "fortune".
 * @returns {number} Level, or 0.
 */
export function enchantLevel(stack, enchantment) {
  if (!stack) return 0;
  const enchantable = /** @type {import("@minecraft/server").ItemEnchantableComponent | undefined} */ (
    stack.getComponent("minecraft:enchantable")
  );
  try {
    return enchantable?.getEnchantment(enchantment)?.level ?? 0;
  } catch {
    return 0;
  }
}

/**
 * Damages the item in the player's main hand, honouring Unbreaking and the item's damage chance.
 * Breaks the item (with sound) when it runs out. Does nothing in creative mode.
 * @param {Player} player
 * @param {number} amount
 * @param {string} [expectedTypeId] Skip if the held item is no longer this type.
 */
export function damageMainhand(player, amount, expectedTypeId) {
  if (amount <= 0 || isCreative(player)) return;
  const eq = equippable(player);
  const stack = eq?.getEquipment(EquipmentSlot.Mainhand);
  if (!eq || !stack || (expectedTypeId && stack.typeId !== expectedTypeId)) return;
  const durability = /** @type {import("@minecraft/server").ItemDurabilityComponent | undefined} */ (
    stack.getComponent("minecraft:durability")
  );
  if (!durability || durability.unbreakable) return;
  const raw = durability.getDamageChance(enchantLevel(stack, "unbreaking"));
  const chance = raw > 1 ? raw / 100 : raw;
  let applied = 0;
  for (let i = 0; i < amount; i++) if (Math.random() < chance) applied++;
  if (applied === 0) return;
  if (durability.damage + applied >= durability.maxDurability) {
    eq.setEquipment(EquipmentSlot.Mainhand, undefined);
    player.playSound("random.break");
    return;
  }
  durability.damage += applied;
  eq.setEquipment(EquipmentSlot.Mainhand, stack);
}

/**
 * Removes one item from the player's main hand stack (survival only).
 * @param {Player} player
 */
export function consumeMainhand(player) {
  if (isCreative(player)) return;
  const eq = equippable(player);
  const stack = eq?.getEquipment(EquipmentSlot.Mainhand);
  if (!eq || !stack) return;
  if (stack.amount <= 1) {
    eq.setEquipment(EquipmentSlot.Mainhand, undefined);
  } else {
    stack.amount -= 1;
    eq.setEquipment(EquipmentSlot.Mainhand, stack);
  }
}

/**
 * @param {Vector3} location Block location.
 * @returns {Vector3} The block's centre.
 */
export function blockCenter(location) {
  return { x: location.x + 0.5, y: location.y + 0.5, z: location.z + 0.5 };
}
