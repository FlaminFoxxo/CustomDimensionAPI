// Shattered Sky - damage rules, applied in world.beforeEvents.entityHurt (damage can be changed or cancelled).
// Outgoing (player melee with a Shattered Sky weapon or tool):
//   Glimmerite  Lumen Edge  +30% against rot-family mobs and against targets standing in light <= 4
//   Voidglass / Starforged  Void Edge  +15% (stands in for "15% of the hit ignores armor")
// Incoming (players):
//   Void Dash i-frames, set damage reduction (Glimmerite 6%, Voidglass 15%, Starforged 25%),
//   Starforged Second Dawn (survive a killing blow at 1 HP, once per 10 minutes of world time).

import { EntityDamageCause, system, world } from "@minecraft/server";
import { SET_DAMAGE_REDUCTION, TOOLS } from "../data/content.js";
import { stateOf } from "../core/player_state.js";
import { getMainhand, isPlayer } from "../core/util.js";
import { wearsGrounded } from "./storm_charges.js";
import { hasTrinket } from "./trinkets.js";

/** @typedef {import("@minecraft/server").Entity} Entity */

const CONFIG = Object.freeze({
  lumenEdge: 1.3,
  lumenEdgeMaxLight: 4,
  voidEdge: 1.15,
  secondDawnCooldownTicks: 12000,
  secondDawnRegenTicks: 80,
  /** Fall damage of 9 or less is about a 12-block fall. */
  featherfallFreeDamage: 9,
});

/**
 * @param {Entity} entity
 * @returns {boolean}
 */
function onCloudfluff(entity) {
  try {
    const { x, y, z } = entity.location;
    return entity.dimension.getBlock({ x, y: y - 0.5, z })?.typeId === "shsky:cloudfluff";
  } catch {
    return false;
  }
}
const PROP_SECOND_DAWN = "shsky:second_dawn_ready_at";

/** @type {Readonly<Record<string, { tier: string, kind: string }>>} */
const TOOL_TIERS = TOOLS;
/** @type {Readonly<Record<string, number>>} */
const SET_DR = SET_DAMAGE_REDUCTION;

/**
 * @param {Entity} target
 * @returns {boolean}
 */
function lumenEdgeApplies(target) {
  try {
    if (target.matches({ families: ["shsky_rot"] })) return true;
    return target.dimension.getLightLevel(target.location) <= CONFIG.lumenEdgeMaxLight;
  } catch {
    return false;
  }
}

/**
 * @param {import("@minecraft/server").EntityHurtBeforeEvent} event
 * @param {import("@minecraft/server").Player} player
 */
function secondDawn(event, player) {
  const health = /** @type {import("@minecraft/server").EntityHealthComponent | undefined} */ (
    player.getComponent("minecraft:health")
  );
  if (!health || event.damage < health.currentValue) return;
  const now = world.getAbsoluteTime();
  const readyAt = Number(player.getDynamicProperty(PROP_SECOND_DAWN) ?? 0);
  if (now < readyAt) return;
  event.damage = Math.max(0, health.currentValue - 1);
  system.run(() => {
    if (!player.isValid) return;
    player.setDynamicProperty(PROP_SECOND_DAWN, now + CONFIG.secondDawnCooldownTicks);
    player.addEffect("regeneration", CONFIG.secondDawnRegenTicks, { amplifier: 2 });
    player.onScreenDisplay.setActionBar({ translate: "shsky.set.second_dawn" });
    player.playSound("random.totem");
    try {
      player.dimension.spawnParticle("minecraft:totem_particle", player.location);
    } catch {
      // Cosmetic only.
    }
  });
}

export function initDamage() {
  world.beforeEvents.entityHurt.subscribe((event) => {
    const { hurtEntity, damageSource } = event;
    const attacker = damageSource.damagingEntity;

    if (isPlayer(attacker) && damageSource.cause === EntityDamageCause.entityAttack) {
      const tier = TOOL_TIERS[getMainhand(attacker)?.typeId ?? ""]?.tier;
      if (tier === "glimmerite" && lumenEdgeApplies(hurtEntity)) event.damage *= CONFIG.lumenEdge;
      else if (tier === "voidglass" || tier === "starforged") event.damage *= CONFIG.voidEdge;
    }

    if (isPlayer(hurtEntity)) {
      const state = stateOf(hurtEntity);
      if (system.currentTick < state.dashImmuneUntil) {
        event.cancel = true;
        return;
      }
      const cause = damageSource.cause;
      if (cause === EntityDamageCause.fall) {
        if (onCloudfluff(hurtEntity)) {
          event.cancel = true;
          return;
        }
        if (hasTrinket(hurtEntity, "shsky:featherfall_charm")) {
          if (event.damage <= CONFIG.featherfallFreeDamage) {
            event.cancel = true;
            return;
          }
          event.damage *= 0.5;
        }
      }
      if (cause === EntityDamageCause.lightning && (hasTrinket(hurtEntity, "shsky:eye_of_the_tempest") || wearsGrounded(hurtEntity))) {
        event.cancel = true;
        return;
      }
      const reduction = state.setTier ? SET_DR[state.setTier] ?? 0 : 0;
      if (reduction > 0) event.damage *= 1 - reduction;
      if (state.setTier === "starforged") secondDawn(event, hurtEntity);
    }
  });
}
