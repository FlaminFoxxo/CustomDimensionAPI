// Shattered Sky - slabs: "shsky:slab" component (double-slab drops) and slab merging.
// Custom slabs use the vertical_half trait plus a "shsky:double" state. Using a slab on the open face of
// the same slab turns it into a double slab; breaking a double slab drops two.

import { Direction, system, world } from "@minecraft/server";
import { SLABS } from "../../data/content.js";
import { blockCenter, consumeMainhand, getMainhand, isCreative } from "../../core/util.js";

const SLAB_SET = new Set(SLABS);
// Custom state names aren't in the typings' vanilla state list, so the name is cast for getState/withState.
const DOUBLE = /** @type {Parameters<import("@minecraft/server").BlockPermutation["getState"]>[0]} */ (
  /** @type {unknown} */ ("shsky:double")
);
const HALF = "minecraft:vertical_half";

/** @type {import("@minecraft/server").BlockCustomComponent} */
export const SlabComponent = {
  onPlayerBreak(event) {
    const player = event.player;
    const permutation = event.brokenBlockPermutation;
    if (!player || isCreative(player) || permutation.getState(DOUBLE) !== true) return;
    const tool = getMainhand(player);
    const dimension = event.dimension;
    const center = blockCenter(event.block.location);
    system.run(() => {
      // The loot table already dropped one slab; roll it once more for the second half.
      for (const stack of world.getLootTableManager().generateLootFromBlockPermutation(permutation, tool) ?? []) {
        dimension.spawnItem(stack, center);
      }
    });
  },
};

/**
 * Handles slab merging from the world-level interact event. Returns true if the event was a slab merge.
 * @param {import("@minecraft/server").PlayerInteractWithBlockBeforeEvent} event
 * @returns {boolean}
 */
export function tryMergeSlab(event) {
  const { block, itemStack, blockFace, player } = event;
  if (!itemStack || !SLAB_SET.has(block.typeId) || itemStack.typeId !== block.typeId) return false;
  const permutation = block.permutation;
  if (permutation.getState(DOUBLE) === true) return false;
  const half = permutation.getState(HALF);
  const opensUp = half === "bottom" && blockFace === Direction.Up;
  const opensDown = half === "top" && blockFace === Direction.Down;
  if (!opensUp && !opensDown) return false;
  event.cancel = true;
  if (!event.isFirstEvent) return true;
  const typeId = block.typeId;
  system.run(() => {
    if (!block.isValid || block.typeId !== typeId || block.permutation.getState(DOUBLE) === true) return;
    block.setPermutation(block.permutation.withState(DOUBLE, true));
    consumeMainhand(player);
    block.dimension.playSound("use.stone", blockCenter(block.location));
  });
  return true;
}
