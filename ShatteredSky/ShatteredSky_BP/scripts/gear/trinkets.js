// Shattered Sky - trinkets work from the hotbar; the first two different trinkets there are active.
//   Featherfall Charm     no fall damage under 12 blocks, half above (gear/damage.js)
//   Eye of the Tempest    lightning immunity; 15% chance to zap a mob that hits you

import { EntityDamageCause, system, world } from "@minecraft/server";
import { TRINKETS } from "../data/content.js";
import { stateOf } from "../core/player_state.js";
import { isPlayer } from "../core/util.js";
import { stormShelters } from "../realms/skyshards.js";

/** @typedef {import("@minecraft/server").Player} Player */

const KNOWN = new Set(TRINKETS);
const MAX_ACTIVE = 2;

/**
 * @param {Player} player
 * @param {string} trinket
 * @returns {boolean}
 */
export function hasTrinket(player, trinket) {
  return stateOf(player).trinkets.includes(trinket);
}

export function initTrinkets() {
  system.runInterval(() => {
    for (const player of world.getAllPlayers()) {
      const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"))?.container;
      if (!container) continue;
      /** @type {string[]} */
      const active = [];
      for (let slot = 0; slot < 9 && active.length < MAX_ACTIVE; slot++) {
        const id = container.getItem(slot)?.typeId;
        if (id && KNOWN.has(id) && !active.includes(id)) active.push(id);
      }
      stateOf(player).trinkets = active;
    }
  }, 20);

  stormShelters.push((player) => hasTrinket(player, "shsky:eye_of_the_tempest"));

  world.afterEvents.entityHurt.subscribe(({ hurtEntity, damageSource }) => {
    if (!isPlayer(hurtEntity) || !hasTrinket(hurtEntity, "shsky:eye_of_the_tempest")) return;
    const attacker = damageSource.damagingEntity;
    if (!attacker || isPlayer(attacker) || !attacker.isValid || Math.random() > 0.15) return;
    attacker.applyDamage(5, { cause: EntityDamageCause.lightning, damagingEntity: hurtEntity });
    try {
      attacker.dimension.spawnParticle("minecraft:electric_spark_particle", attacker.location);
    } catch {
      // Cosmetic only.
    }
  });
}
