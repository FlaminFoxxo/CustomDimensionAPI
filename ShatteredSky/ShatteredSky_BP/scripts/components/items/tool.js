// Shattered Sky - "shsky:tool" item component, on every Shattered Sky tool and weapon.
// - Mining durability: custom diggers take no durability from mining by default, so it is applied here
//   (1 per block, 2 for swords, like vanilla, with Unbreaking honoured).
// - Hit durability: custom items lose 2 per hit; swords are corrected to vanilla's 1.
// - Tier passives on hit: Aurium "Tailwind" and Starforged "Starfall". Damage multipliers (Glimmerite,
//   Voidglass) live in gear/damage.js because they change the damage of the hit itself.
//
// JSON: "shsky:tool": { "tier": "aurium", "kind": "pickaxe" }

import { EntityDamageCause, system } from "@minecraft/server";
import { stateOf } from "../../core/player_state.js";
import { damageMainhand, isPlayer } from "../../core/util.js";

/** @typedef {{ tier: string, kind: string }} ToolParams */

const STARFALL = Object.freeze({ cooldownTicks: 60, radius: 2.5, damage: 4 });
const TAILWIND_TICKS = 40;

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const ToolComponent = {
  onMineBlock(event, { params }) {
    const source = event.source;
    if (!isPlayer(source)) return;
    const p = /** @type {ToolParams} */ (params);
    const typeId = event.itemStack?.typeId;
    system.run(() => {
      if (source.isValid) damageMainhand(source, p.kind === "sword" ? 2 : 1, typeId);
    });
  },

  onBeforeDurabilityDamage(event, { params }) {
    if (/** @type {ToolParams} */ (params).kind === "sword") event.durabilityDamage = 1;
  },

  onHitEntity(event, { params }) {
    const attacker = event.attackingEntity;
    if (!event.hadEffect || !isPlayer(attacker)) return;
    const tier = /** @type {ToolParams} */ (params).tier;
    const target = event.hitEntity;
    if (tier === "aurium") {
      system.run(() => {
        if (attacker.isValid) attacker.addEffect("speed", TAILWIND_TICKS, { amplifier: 0, showParticles: false });
      });
    } else if (tier === "starforged") {
      starfall(attacker, target);
    }
  },
};

/**
 * Critical hits (falling, not on ground, not in water) release a star shard that damages nearby mobs.
 * @param {import("@minecraft/server").Player} player
 * @param {import("@minecraft/server").Entity} target
 */
function starfall(player, target) {
  if (player.isOnGround || player.isInWater || player.getVelocity().y >= -0.08) return;
  const state = stateOf(player);
  const now = system.currentTick;
  if (now < state.starfallReadyTick) return;
  state.starfallReadyTick = now + STARFALL.cooldownTicks;
  const dimension = target.dimension;
  const location = target.location;
  const targetId = target.id;
  system.run(() => {
    const nearby = dimension.getEntities({
      location,
      maxDistance: STARFALL.radius,
      excludeTypes: ["minecraft:player", "minecraft:item", "minecraft:xp_orb"],
      excludeFamilies: ["inanimate"],
    });
    for (const entity of nearby) {
      if (entity.id === targetId) continue; // already struck by the critical hit itself
      entity.applyDamage(STARFALL.damage, { cause: EntityDamageCause.magic, damagingEntity: player });
    }
    try {
      dimension.spawnParticle("minecraft:critical_hit_emitter", location);
    } catch {
      // Particle unavailable on this platform: the effect still applies.
    }
    if (player.isValid) player.playSound("random.orb", { pitch: 1.6, volume: 0.6 });
  });
}
