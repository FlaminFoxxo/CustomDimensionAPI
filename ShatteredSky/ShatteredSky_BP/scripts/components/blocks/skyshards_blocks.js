// Shattered Sky - custom components for Skyshards blocks.

import { ItemStack, system, world } from "@minecraft/server";
import { stateOf } from "../../core/player_state.js";
import { blockCenter, consumeMainhand, getMainhand, isCreative, isPlayer, randInt } from "../../core/util.js";
import { grantMilestone } from "../../lore/milestones.js";
import { goldwoodTree, lootChest } from "../../worldgen/builders.js";
import { mulberry32 } from "../../worldgen/noise.js";
import { rechargeWindCrystal } from "../../items/wind_crystal.js";

/** @typedef {import("@minecraft/server").Block} Block */

// Custom state names aren't in the typings' vanilla state list.
const AGE = /** @type {Parameters<import("@minecraft/server").BlockPermutation["getState"]>[0]} */ (/** @type {unknown} */ ("shsky:age"));
const HONEY = /** @type {Parameters<import("@minecraft/server").BlockPermutation["getState"]>[0]} */ (/** @type {unknown} */ ("shsky:honey"));

/**
 * Updraft Vent: lifts everything in the column above it (sneak to sink) and recharges Wind Crystals.
 * JSON: "shsky:updraft": { "height": 20 } plus "minecraft:tick" every 10 ticks.
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const UpdraftComponent = {
  onTick({ block, dimension }, { params }) {
    const height = /** @type {{ height?: number }} */ (params).height ?? 20;
    const base = block.location;
    const entities = dimension.getEntities({ location: { x: base.x, y: base.y + 1, z: base.z }, volume: { x: 1, y: height, z: 1 } });
    if (entities.length === 0) return;
    for (const entity of entities) {
      if (entity.typeId === "minecraft:item" || entity.typeId === "minecraft:xp_orb") continue;
      if (isPlayer(entity)) {
        const state = stateOf(entity);
        if (entity.isSneaking) continue;
        if (system.currentTick - state.updraftSeenTick > 20) state.updraftStartY = entity.location.y;
        state.updraftSeenTick = system.currentTick;
        if (state.updraftStartY !== undefined && entity.location.y - state.updraftStartY >= 20) grantMilestone(entity, "updraft_rider");
        state.updraftTicks += 10;
        if (state.updraftTicks >= 40) {
          state.updraftTicks = 0;
          rechargeWindCrystal(entity);
        }
      }
      entity.addEffect("levitation", 15, { amplifier: 2, showParticles: false });
    }
    const y = base.y + 1 + Math.random() * height;
    try {
      dimension.spawnParticle("minecraft:white_smoke_particle", { x: base.x + 0.5, y, z: base.z + 0.5 });
    } catch {
      // Cosmetic only.
    }
  },
};

/**
 * Cloudfluff: bounces whatever falls on it (fall damage is cancelled in gear/damage.js).
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const CloudfluffComponent = {
  onEntityFallOn({ entity, fallDistance }) {
    if (!entity || fallDistance < 1.5 || entity.isSneaking) return;
    const lift = Math.min(1.2, 0.3 + fallDistance * 0.05);
    system.run(() => {
      if (entity.isValid) entity.applyKnockback({ x: 0, z: 0 }, lift);
    });
  },
};

/**
 * Wind Chime: rings softly now and then while a player is near.
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const WindChimeComponent = {
  onTick({ block, dimension }) {
    const center = blockCenter(block.location);
    if (dimension.getPlayers({ location: center, maxDistance: 16 }).length === 0) return;
    for (let i = 0; i < 3; i++) {
      system.runTimeout(() => {
        dimension.playSound("note.chime", center, { volume: 0.4, pitch: 0.8 + Math.random() * 0.8 });
      }, i * 4 + randInt(0, 3));
    }
  },
};

/**
 * Goldwood Sapling: grows into a Goldwood tree on random ticks.
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const SaplingComponent = {
  onRandomTick({ block, dimension }) {
    if (Math.random() > 1 / 6) return;
    const { x, y, z } = block.location;
    block.setType("minecraft:air");
    const rng = mulberry32(Math.floor(Math.random() * 0x7fffffff));
    if (!goldwoodTree(dimension, x, y, z, rng)) block.setType("shsky:goldwood_sapling");
  },
};

/**
 * Cloudberry Bush: ripens over random ticks; use it when ripe to pick berries.
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const CloudberryBushComponent = {
  onRandomTick({ block }) {
    const age = Number(block.permutation.getState(AGE) ?? 0);
    if (age < 3 && Math.random() < 0.25) block.setPermutation(block.permutation.withState(AGE, age + 1));
  },
  onPlayerInteract({ block, dimension }) {
    const age = Number(block.permutation.getState(AGE) ?? 0);
    if (age < 3) return;
    block.setPermutation(block.permutation.withState(AGE, 1));
    dimension.spawnItem(new ItemStack("shsky:cloudberry", randInt(2, 3)), blockCenter(block.location));
    dimension.playSound("block.sweet_berry_bush.pick", blockCenter(block.location));
  },
  onPlayerBreak({ brokenBlockPermutation, block, dimension, player }) {
    if (player && isCreative(player)) return;
    if (Number(brokenBlockPermutation.getState(AGE) ?? 0) === 3) {
      dimension.spawnItem(new ItemStack("shsky:cloudberry", randInt(1, 2)), blockCenter(block.location));
    }
  },
};

/**
 * Sunmoth Hive: fills with Sunhoney over time; use a Glass Bottle on a full hive to collect it.
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const SunmothHiveComponent = {
  onRandomTick({ block }) {
    const honey = Number(block.permutation.getState(HONEY) ?? 0);
    if (honey < 3 && Math.random() < 0.34) block.setPermutation(block.permutation.withState(HONEY, honey + 1));
  },
  onPlayerInteract({ block, dimension, player }) {
    if (!player) return;
    if (Number(block.permutation.getState(HONEY) ?? 0) < 3 || getMainhand(player)?.typeId !== "minecraft:glass_bottle") return;
    block.setPermutation(block.permutation.withState(HONEY, 0));
    consumeMainhand(player);
    const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"))?.container;
    const leftover = container?.addItem(new ItemStack("shsky:sunhoney_bottle", 1));
    if (leftover) dimension.spawnItem(leftover, player.location);
    dimension.playSound("bottle.fill", blockCenter(block.location));
  },
};

// ------------------------------------------------------------------ Sky Vault
const VAULT_PROP = "shsky:vaults_cleared";
/** @type {Map<string, { wave: number, ids: string[] }>} active vaults by position key */
const activeVaults = new Map();
const WAVES = [2, 3, 4];

/** @param {import("@minecraft/server").Vector3} p */
const vaultKey = (p) => `${p.x},${p.y},${p.z}`;

/** @returns {Set<string>} */
function clearedVaults() {
  try {
    return new Set(JSON.parse(String(world.getDynamicProperty(VAULT_PROP) ?? "[]")));
  } catch {
    return new Set();
  }
}

/**
 * @param {import("@minecraft/server").Dimension} dim
 * @param {import("@minecraft/server").Vector3} loc
 * @param {number} count
 * @returns {string[]}
 */
function spawnWave(dim, loc, count) {
  const ids = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const mob = dim.spawnEntity("shsky:shardling", { x: loc.x + 0.5 + Math.cos(angle) * 3, y: loc.y + 1, z: loc.z + 0.5 + Math.sin(angle) * 3 });
    mob.triggerEvent("shsky:anger");
    ids.push(mob.id);
  }
  return ids;
}

/**
 * Vault Core: start the Sky Vault's three Shardling waves; clearing them reveals the treasure chest.
 * @type {import("@minecraft/server").BlockCustomComponent}
 */
export const VaultCoreComponent = {
  onPlayerInteract({ block, dimension, player }) {
    if (!player) return;
    const loc = block.location;
    const key = vaultKey(loc);
    if (activeVaults.has(key)) return;
    if (clearedVaults().has(key)) {
      player.onScreenDisplay.setActionBar({ translate: "shsky.vault.cleared" });
      return;
    }
    const extra = Math.max(0, dimension.getPlayers({ location: loc, maxDistance: 16 }).length - 1);
    activeVaults.set(key, { wave: 0, ids: spawnWave(dimension, loc, WAVES[0] + extra) });
    player.onScreenDisplay.setActionBar({ translate: "shsky.vault.wave", with: ["1", String(WAVES.length)] });
    const handle = system.runInterval(() => {
      const vault = activeVaults.get(key);
      if (!vault) {
        system.clearRun(handle);
        return;
      }
      const alive = vault.ids.filter((id) => world.getEntity(id)?.isValid);
      if (alive.length > 0) {
        vault.ids = alive;
        return;
      }
      vault.wave++;
      const nearby = dimension.getPlayers({ location: loc, maxDistance: 24 });
      if (nearby.length === 0) {
        activeVaults.delete(key); // everyone left: the vault resets
        system.clearRun(handle);
        return;
      }
      if (vault.wave < WAVES.length) {
        vault.ids = spawnWave(dimension, loc, WAVES[vault.wave] + Math.max(0, nearby.length - 1));
        for (const p of nearby) p.onScreenDisplay.setActionBar({ translate: "shsky.vault.wave", with: [String(vault.wave + 1), String(WAVES.length)] });
        return;
      }
      activeVaults.delete(key);
      system.clearRun(handle);
      const cleared = clearedVaults();
      cleared.add(key);
      world.setDynamicProperty(VAULT_PROP, JSON.stringify([...cleared]));
      lootChest(dimension, loc.x, loc.y + 1, loc.z, "shsky/chests/sky_vault");
      dimension.playSound("random.levelup", blockCenter(loc));
      for (const p of nearby) p.onScreenDisplay.setActionBar({ translate: "shsky.vault.cleared" });
    }, 20);
  },
};
