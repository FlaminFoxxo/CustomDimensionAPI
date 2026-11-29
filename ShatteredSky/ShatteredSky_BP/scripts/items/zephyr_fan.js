// Shattered Sky - Zephyr Fan.
//   Use:         Gust, a 5-block, 70° cone that knocks mobs and players back and puts out fire (1.5 s).
//   Sneak-use:   Updraft, launches you about 8 blocks up, then Slow Falling (8 s).

import { system } from "@minecraft/server";
import { stateOf } from "../core/player_state.js";
import { damageMainhand, isPlayer } from "../core/util.js";

const CONFIG = Object.freeze({ gustTicks: 30, updraftTicks: 160, range: 5, cosHalfAngle: Math.cos((35 * Math.PI) / 180), force: 2.5 });

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const ZephyrFanComponent = {
  onUse({ source, itemStack }) {
    if (!isPlayer(source)) return;
    const player = source;
    const state = stateOf(player);
    const now = system.currentTick;
    const typeId = itemStack?.typeId;
    if (player.isSneaking) {
      if (now < state.fanUpdraftReadyTick) return;
      state.fanUpdraftReadyTick = now + CONFIG.updraftTicks;
      system.run(() => {
        player.applyKnockback({ x: 0, z: 0 }, 1.25);
        system.runTimeout(() => player.isValid && player.addEffect("slow_falling", 60, { showParticles: false }), 10);
        player.playSound("mob.breeze.jump", { volume: 0.8 });
        damageMainhand(player, 1, typeId);
      });
      return;
    }
    if (now < state.fanReadyTick) return;
    state.fanReadyTick = now + CONFIG.gustTicks;
    system.run(() => {
      const view = player.getViewDirection();
      const origin = player.getHeadLocation();
      const targets = player.dimension.getEntities({ location: origin, maxDistance: CONFIG.range,
                                                    excludeTypes: ["minecraft:item", "minecraft:xp_orb"] });
      for (const e of targets) {
        if (e.id === player.id) continue;
        const dx = e.location.x - origin.x;
        const dy = e.location.y - origin.y;
        const dz = e.location.z - origin.z;
        const dist = Math.hypot(dx, dy, dz) || 1;
        if ((dx * view.x + dy * view.y + dz * view.z) / dist < CONFIG.cosHalfAngle) continue;
        const flat = Math.hypot(dx, dz) || 1;
        try {
          e.applyKnockback({ x: (dx / flat) * CONFIG.force, z: (dz / flat) * CONFIG.force }, 0.3);
        } catch {
          // Some entities (e.g. projectiles) can't take knockback.
        }
        e.extinguishFire();
      }
      try {
        player.dimension.spawnParticle("minecraft:white_smoke_particle", {
          x: origin.x + view.x * 1.5, y: origin.y + view.y * 1.5, z: origin.z + view.z * 1.5 });
      } catch {
        // Cosmetic only.
      }
      player.playSound("mob.breeze.shoot", { volume: 0.8, pitch: 1.2 });
      damageMainhand(player, 1, typeId);
    });
  },
};
