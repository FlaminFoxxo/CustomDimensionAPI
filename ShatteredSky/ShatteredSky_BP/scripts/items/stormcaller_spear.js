// Shattered Sky - Stormcaller Spear.
//   Throw:        hold use and release. The spear returns to its thrower after a hit or 3 seconds,
//                 keeping its durability, enchantments and Storm Charge.
//   Impact:       a static burst (6 damage, radius 2) around the hit; real lightning in the Storm Reef.
//   Sneak-use:    Tempest Call, three strikes in a line ahead (30 s cooldown).

import { EntityDamageCause, system, world } from "@minecraft/server";
import { stateOf } from "../core/player_state.js";
import { getMainhand, isCreative, isPlayer } from "../core/util.js";
import { SKYSHARDS_ID, zoneAt } from "../realms/skyshards_layout.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("@minecraft/server").ItemStack} ItemStack */
/** @typedef {import("@minecraft/server").Vector3} Vector3 */

const SPEAR = "shsky:stormcaller_spear";
const THROWN = "shsky:stormcaller_spear_thrown";
const CONFIG = Object.freeze({ returnTicks: 60, burstDamage: 6, burstRadius: 2, callCooldownTicks: 600, callDamage: 4 });

/** @type {Map<string, ItemStack>} player id -> spear about to be thrown */
const drawn = new Map();
/** @type {Map<string, { ownerId: string, stack: ItemStack | undefined, spawned: number, returned: boolean }>} */
const flying = new Map();

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const SpearComponent = {};

/**
 * Damages every mob near a point except the owner (static burst).
 * @param {import("@minecraft/server").Dimension} dim
 * @param {Vector3} location
 * @param {Player | undefined} owner
 * @param {number} damage
 * @param {number} radius
 */
function staticBurst(dim, location, owner, damage, radius) {
  for (const e of dim.getEntities({ location, maxDistance: radius, excludeTypes: ["minecraft:item", "minecraft:xp_orb", THROWN],
                                    excludeFamilies: ["inanimate"] })) {
    if (owner && e.id === owner.id) continue;
    e.applyDamage(damage, owner ? { cause: EntityDamageCause.lightning, damagingEntity: owner } : { cause: EntityDamageCause.lightning });
  }
  try {
    dim.spawnParticle("minecraft:electric_spark_particle", location);
  } catch {
    // Cosmetic only.
  }
  dim.playSound("ambient.weather.thunder", location, { volume: 0.4, pitch: 1.8 });
}

/**
 * @param {string} projectileId
 */
function returnSpear(projectileId) {
  const record = flying.get(projectileId);
  if (!record || record.returned) return;
  record.returned = true;
  flying.delete(projectileId);
  const projectile = world.getEntity(projectileId);
  const owner = world.getEntity(record.ownerId);
  const stack = record.stack;
  const where = projectile?.isValid ? projectile.location : owner?.location;
  const dim = projectile?.isValid ? projectile.dimension : owner?.dimension;
  if (projectile?.isValid) projectile.remove();
  if (!stack) return;
  const durability = /** @type {import("@minecraft/server").ItemDurabilityComponent | undefined} */ (stack.getComponent("minecraft:durability"));
  if (durability && owner && isPlayer(owner) && !isCreative(owner)) {
    if (durability.damage + 1 >= durability.maxDurability) {
      owner.playSound("random.break");
      return;
    }
    durability.damage += 1;
  }
  if (owner && isPlayer(owner) && owner.isValid) {
    const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (owner.getComponent("minecraft:inventory"))?.container;
    const leftover = container?.addItem(stack);
    if (leftover) owner.dimension.spawnItem(leftover, owner.location);
    owner.playSound("item.trident.return");
    owner.onScreenDisplay.setActionBar({ translate: "shsky.spear.recalled" });
  } else if (dim && where) {
    dim.spawnItem(stack, where);
  }
}

/** @param {Player} player */
function tempestCall(player) {
  const state = stateOf(player);
  if (system.currentTick < state.tempestCallReadyTick) return;
  state.tempestCallReadyTick = system.currentTick + CONFIG.callCooldownTicks;
  const view = player.getViewDirection();
  const length = Math.hypot(view.x, view.z) || 1;
  const dim = player.dimension;
  [4, 8, 12].forEach((distance, i) => {
    system.runTimeout(() => {
      if (!player.isValid) return;
      const x = player.location.x + (view.x / length) * distance;
      const z = player.location.z + (view.z / length) * distance;
      const ground = dim.getTopmostBlock({ x, z });
      const location = { x, y: (ground?.y ?? player.location.y) + 1, z };
      dim.spawnEntity("minecraft:lightning_bolt", location);
      staticBurst(dim, location, player, CONFIG.callDamage, 2);
    }, i * 6);
  });
}

export function initStormcallerSpear() {
  // Sneak-use calls the storm instead of throwing.
  world.beforeEvents.itemUse.subscribe((event) => {
    if (event.itemStack.typeId !== SPEAR) return;
    const player = event.source;
    if (player.isSneaking) {
      event.cancel = true;
      system.run(() => tempestCall(player));
      return;
    }
    drawn.set(player.id, event.itemStack.clone());
  });

  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    if (entity.typeId !== THROWN) return;
    const owner = /** @type {import("@minecraft/server").EntityProjectileComponent | undefined} */ (entity.getComponent("minecraft:projectile"))?.owner;
    if (!owner) return;
    const stack = drawn.get(owner.id) ?? (isPlayer(owner) ? getMainhand(owner) : undefined);
    drawn.delete(owner.id);
    const id = entity.id;
    flying.set(id, { ownerId: owner.id, stack, spawned: system.currentTick, returned: false });
    system.runTimeout(() => returnSpear(id), CONFIG.returnTicks);
  });

  const onHit = (/** @type {import("@minecraft/server").Entity} */ projectile, /** @type {Vector3} */ location,
                 /** @type {import("@minecraft/server").Dimension} */ dim) => {
    const record = flying.get(projectile.id);
    if (!record) return;
    const owner = world.getEntity(record.ownerId);
    const player = owner && isPlayer(owner) ? owner : undefined;
    staticBurst(dim, location, player, CONFIG.burstDamage, CONFIG.burstRadius);
    if (dim.id === SKYSHARDS_ID && zoneAt(location.x, location.z) === "storm_reef") dim.spawnEntity("minecraft:lightning_bolt", location);
    const id = projectile.id;
    system.runTimeout(() => returnSpear(id), 10);
  };
  world.afterEvents.projectileHitEntity.subscribe(({ projectile, location, dimension }) => {
    if (projectile.typeId === THROWN) onHit(projectile, location, dimension);
  });
  world.afterEvents.projectileHitBlock.subscribe(({ projectile, location, dimension }) => {
    if (projectile.typeId === THROWN) onHit(projectile, location, dimension);
  });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => drawn.delete(playerId));
}
