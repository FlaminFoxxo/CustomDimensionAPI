// Shattered Sky - small building helpers shared by terrain decoration and structure builders.
// All coordinates are absolute block positions; callers make sure the area is loaded.

import { BlockPermutation, BlockVolume, world } from "@minecraft/server";

/** @typedef {import("@minecraft/server").Dimension} Dimension */

const AIR_ONLY = { blockFilter: { includeTypes: ["minecraft:air"] } };

/**
 * Fills an axis-aligned box (inclusive corners).
 * @param {Dimension} dim
 * @param {number} x1 @param {number} y1 @param {number} z1
 * @param {number} x2 @param {number} y2 @param {number} z2
 * @param {string | BlockPermutation} block
 * @param {boolean} [airOnly]
 */
export function fill(dim, x1, y1, z1, x2, y2, z2, block, airOnly = false) {
  if (y2 < y1) return;
  dim.fillBlocks(new BlockVolume({ x: x1, y: y1, z: z1 }, { x: x2, y: y2, z: z2 }), block, airOnly ? AIR_ONLY : undefined);
}

/**
 * @param {Dimension} dim
 * @param {number} x @param {number} y @param {number} z
 * @param {string} type
 * @param {Record<string, string | number | boolean>} [states]
 */
export function put(dim, x, y, z, type, states) {
  const block = dim.getBlock({ x, y, z });
  if (!block) return;
  if (states) block.setPermutation(BlockPermutation.resolve(type, states));
  else block.setType(type);
}

/**
 * Places a block only where there is air.
 * @param {Dimension} dim
 * @param {number} x @param {number} y @param {number} z
 * @param {string} type
 * @param {Record<string, string | number | boolean>} [states]
 * @returns {boolean} True if placed.
 */
export function putIfAir(dim, x, y, z, type, states) {
  const block = dim.getBlock({ x, y, z });
  if (!block || !block.isAir) return false;
  if (states) block.setPermutation(BlockPermutation.resolve(type, states));
  else block.setType(type);
  return true;
}

/**
 * Horizontal filled disc.
 * @param {Dimension} dim
 * @param {number} cx @param {number} y @param {number} cz
 * @param {number} radius
 * @param {string} type
 * @param {number} [innerRadius] Leave a hole of this radius (ring).
 */
export function disc(dim, cx, y, cz, radius, type, innerRadius = -1) {
  const r = Math.ceil(radius);
  for (let dx = -r; dx <= r; dx++) {
    const half = Math.floor(Math.sqrt(Math.max(0, radius * radius - dx * dx)));
    if (innerRadius < 0) {
      fill(dim, cx + dx, y, cz - half, cx + dx, y, cz + half, type);
      continue;
    }
    for (let dz = -half; dz <= half; dz++) {
      if (dx * dx + dz * dz > innerRadius * innerRadius) put(dim, cx + dx, y, cz + dz, type);
    }
  }
}

/**
 * Places a chest filled from a loot table (path without "loot_tables/" and ".json").
 * @param {Dimension} dim
 * @param {number} x @param {number} y @param {number} z
 * @param {string} lootTable
 */
export function lootChest(dim, x, y, z, lootTable) {
  put(dim, x, y, z, "minecraft:chest");
  const block = dim.getBlock({ x, y, z });
  const container = /** @type {import("@minecraft/server").BlockInventoryComponent | undefined} */ (
    block?.getComponent("minecraft:inventory")
  )?.container;
  if (!container) return;
  const manager = world.getLootTableManager();
  const table = manager.getLootTable(lootTable);
  if (!table) return;
  const items = manager.generateLootFromTable(table) ?? [];
  const slots = [...Array(container.size).keys()];
  for (const stack of items) {
    if (slots.length === 0) break;
    const slot = slots.splice(Math.floor(Math.random() * slots.length), 1)[0];
    container.setItem(slot, stack);
  }
}

/**
 * Goldwood tree: a straight trunk under a round golden canopy. Only places into air.
 * @param {Dimension} dim
 * @param {number} x @param {number} y @param {number} z  Base of the trunk.
 * @param {() => number} rng
 * @returns {boolean} False if there was no room.
 */
export function goldwoodTree(dim, x, y, z, rng) {
  const height = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < height + 2; i++) {
    if (!dim.getBlock({ x, y: y + i, z })?.isAir) return false;
  }
  fill(dim, x, y, z, x, y + height - 1, z, "shsky:goldwood_log");
  for (let dy = height - 3; dy <= height + 1; dy++) {
    const r = dy < height ? 2 : 1;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (dx * dx + dz * dz > r * r + 1) continue;
        if (Math.abs(dx) === r && Math.abs(dz) === r && rng() < 0.5) continue;
        putIfAir(dim, x + dx, y + dy, z + dz, "shsky:goldwood_leaves");
      }
    }
  }
  if (rng() < 0.15) putIfAir(dim, x + 1, y + height - 3, z, "shsky:sunmoth_hive");
  return true;
}
