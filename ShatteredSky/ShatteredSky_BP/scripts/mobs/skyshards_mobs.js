// Shattered Sky - scripted behaviour for Skyshards mobs. Most behaviour is data-driven in the entity files;
// this covers what JSON can't do. Everything is event-driven except the Sentinel pulse, which only visits
// Sentinels that are currently loaded (tracked from spawn/load/remove events).

import { EntityDamageCause, system, world } from "@minecraft/server";
import { isPlayer } from "../core/util.js";
import { grantMilestone } from "../lore/milestones.js";

/** @typedef {import("@minecraft/server").Entity} Entity */

const SENTINEL = "shsky:lumenari_sentinel";
const AGE = /** @type {Parameters<import("@minecraft/server").BlockPermutation["getState"]>[0]} */ (/** @type {unknown} */ ("shsky:age"));
const CONFIG = Object.freeze({ feedsToCalm: 3, pulseTicks: 160, pulseRange: 4, pulseDamage: 4, angerRange: 12 });

/** @type {Set<string>} loaded Lumenari Sentinels */
const sentinels = new Set();

/**
 * @param {Entity} entity
 * @returns {boolean}
 */
function isAwake(entity) {
  try {
    return entity.getProperty("shsky:awake") === true;
  } catch {
    return false;
  }
}

/**
 * Sunmoth reached a Skybloom: ripen up to one Cloudberry bush nearby.
 * @param {Entity} moth
 */
function pollinate(moth) {
  const dim = moth.dimension;
  const base = moth.location;
  for (let i = 0; i < 12; i++) {
    const p = { x: Math.floor(base.x) + Math.floor(Math.random() * 9) - 4, y: Math.floor(base.y) + Math.floor(Math.random() * 5) - 2,
                z: Math.floor(base.z) + Math.floor(Math.random() * 9) - 4 };
    const block = dim.getBlock(p);
    if (block?.typeId !== "shsky:cloudberry_bush") continue;
    const age = Number(block.permutation.getState(AGE) ?? 0);
    if (age >= 3) continue;
    block.setPermutation(block.permutation.withState(AGE, age + 1));
    try {
      dim.spawnParticle("minecraft:villager_happy", { x: p.x + 0.5, y: p.y + 0.7, z: p.z + 0.5 });
    } catch {
      // Cosmetic only.
    }
    return;
  }
}

/** @param {Entity} sentinel */
function pulse(sentinel) {
  const dim = sentinel.dimension;
  const players = dim.getPlayers({ location: sentinel.location, maxDistance: CONFIG.pulseRange });
  if (players.length === 0) return;
  sentinel.playAnimation("animation.shsky.lumenari_sentinel.pulse");
  system.runTimeout(() => {
    if (!sentinel.isValid) return;
    for (const p of dim.getPlayers({ location: sentinel.location, maxDistance: CONFIG.pulseRange })) {
      const dx = p.location.x - sentinel.location.x;
      const dz = p.location.z - sentinel.location.z;
      const d = Math.hypot(dx, dz) || 1;
      p.applyKnockback({ x: (dx / d) * 1.6, z: (dz / d) * 1.6 }, 0.4);
      p.applyDamage(CONFIG.pulseDamage, { cause: EntityDamageCause.entityAttack, damagingEntity: sentinel });
    }
    try {
      dim.spawnParticle("minecraft:sonic_explosion", sentinel.location);
    } catch {
      // Cosmetic only.
    }
  }, 20);
}

export function initSkyshardsMobs() {
  const track = (/** @type {Entity} */ entity) => {
    if (entity.typeId === SENTINEL) sentinels.add(entity.id);
  };
  world.afterEvents.entityLoad.subscribe(({ entity }) => track(entity));
  world.beforeEvents.entityRemove.subscribe(({ removedEntity }) => {
    sentinels.delete(removedEntity.id);
  });

  world.afterEvents.entitySpawn.subscribe(({ entity }) => {
    track(entity);
    if (entity.typeId !== "shsky:shardling") return;
    const { x, y, z } = entity.location;
    const below = entity.dimension.getBlock({ x, y: y - 0.5, z })?.typeId;
    if (below === "shsky:stormslate" || below === "shsky:charged_stormslate") entity.triggerEvent("shsky:become_storm");
  });

  world.afterEvents.dataDrivenEntityTrigger.subscribe(({ entity, eventId }) => {
    if (eventId === "shsky:roll_start") {
      entity.playAnimation("animation.shsky.shardling.curl");
      system.runTimeout(() => entity.isValid && entity.playAnimation("animation.shsky.shardling.roll"), 12);
    } else if (eventId === "shsky:pollinated") {
      pollinate(entity);
    } else if (eventId === "shsky:awaken") {
      entity.playAnimation("animation.shsky.lumenari_sentinel.awaken");
      sentinels.add(entity.id);
    }
  }, { entityTypes: ["shsky:shardling", "shsky:sunmoth", SENTINEL] });

  // Skywhales: three Cloudberries calm one; a harness needs a calm whale. Riding grants "Whale Song".
  world.afterEvents.playerInteractWithEntity.subscribe(({ player, target, beforeItemStack }) => {
    if (target.typeId !== "shsky:skywhale") return;
    const used = beforeItemStack?.typeId;
    if (used === "shsky:cloudberry") {
      const fed = Number(target.getDynamicProperty("shsky:fed") ?? 0) + 1;
      target.setDynamicProperty("shsky:fed", fed);
      target.playAnimation("animation.shsky.skywhale.bump");
      if (fed >= CONFIG.feedsToCalm && target.getProperty("shsky:calm") !== true) {
        target.triggerEvent("shsky:calm");
        player.onScreenDisplay.setActionBar({ translate: "shsky.whale.calmed" });
        try {
          target.dimension.spawnParticle("minecraft:heart_particle", target.getHeadLocation());
        } catch {
          // Cosmetic only.
        }
      }
    } else if (used === "shsky:skywhale_harness" && target.getProperty("shsky:calm") !== true) {
      player.onScreenDisplay.setActionBar({ translate: "shsky.whale.needs_calm" });
    } else if (target.getProperty("shsky:harnessed") === true) {
      system.runTimeout(() => {
        const riding = /** @type {import("@minecraft/server").EntityRidingComponent | undefined} */ (player.getComponent("minecraft:riding"));
        if (riding?.entityRidingOn?.typeId === "shsky:skywhale") grantMilestone(player, "whale_song");
      }, 10);
    }
  });

  // Mining Skyshards ore angers nearby Shardlings.
  world.afterEvents.playerBreakBlock.subscribe(({ brokenBlockPermutation, player, dimension }) => {
    const id = brokenBlockPermutation.type.id;
    if (id !== "shsky:aurium_ore" && id !== "shsky:stormglass_ore") return;
    for (const mob of dimension.getEntities({ type: "shsky:shardling", location: player.location, maxDistance: CONFIG.angerRange })) {
      mob.triggerEvent("shsky:anger");
    }
  });

  // Gale gusts push players away from the wisp that fired them.
  world.afterEvents.projectileHitEntity.subscribe((event) => {
    if (event.projectile.typeId !== "shsky:gale_gust") return;
    const hit = event.getEntityHit().entity;
    if (!hit || !hit.isValid) return;
    const from = event.source?.location ?? event.location;
    const dx = hit.location.x - from.x;
    const dz = hit.location.z - from.z;
    const d = Math.hypot(dx, dz) || 1;
    try {
      hit.applyKnockback({ x: (dx / d) * 1.8, z: (dz / d) * 1.8 }, 0.35);
    } catch {
      // Not every entity accepts knockback.
    }
  });

  // Awake Sentinels block projectiles from the front with their shields.
  world.beforeEvents.entityHurt.subscribe((event) => {
    const { hurtEntity, damageSource } = event;
    if (hurtEntity.typeId !== SENTINEL || damageSource.cause !== EntityDamageCause.projectile) return;
    const attacker = damageSource.damagingEntity;
    if (!attacker || !isAwake(hurtEntity)) return;
    const view = hurtEntity.getViewDirection();
    const dx = attacker.location.x - hurtEntity.location.x;
    const dz = attacker.location.z - hurtEntity.location.z;
    const d = Math.hypot(dx, dz) || 1;
    if ((view.x * dx + view.z * dz) / d > 0.4) {
      event.cancel = true;
      system.run(() => hurtEntity.isValid && hurtEntity.dimension.playSound("item.shield.block", hurtEntity.location));
    }
  });

  system.runInterval(() => {
    for (const id of sentinels) {
      const sentinel = world.getEntity(id);
      if (!sentinel?.isValid) {
        sentinels.delete(id);
        continue;
      }
      if (isAwake(sentinel)) pulse(sentinel);
    }
  }, CONFIG.pulseTicks);

  world.afterEvents.entityDie.subscribe(({ deadEntity, damageSource }) => {
    if (deadEntity.typeId === SENTINEL) sentinels.delete(deadEntity.id);
    if (deadEntity.typeId === "shsky:skywhale" && isPlayer(damageSource.damagingEntity)) {
      damageSource.damagingEntity.onScreenDisplay.setActionBar({ translate: "shsky.whale.mourned" });
    }
  });
}
