// Shattered Sky - block interactions that vanilla handles for its own blocks:
// portal ignition, slab merging and stripping logs with an axe. One world-level before-event, filtered cheaply.

import { BlockPermutation, system, world } from "@minecraft/server";
import { STRIPPABLE } from "../../data/content.js";
import { blockCenter, damageMainhand } from "../../core/util.js";
import { tryMergeSlab } from "./slab.js";
import { tryIgnitePortal } from "../../realms/portals.js";

/** @type {Readonly<Record<string, string>>} */
const STRIP = STRIPPABLE;

export function initBuildingInteractions() {
  world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
    const { block, itemStack, player } = event;
    if (!itemStack || !block.typeId.startsWith("shsky:")) return;
    if (tryIgnitePortal(event) || tryMergeSlab(event)) return;

    const stripped = STRIP[block.typeId];
    if (stripped && itemStack.hasTag("minecraft:is_axe")) {
      event.cancel = true;
      if (!event.isFirstEvent) return;
      const typeId = block.typeId;
      const axeId = itemStack.typeId;
      system.run(() => {
        if (!block.isValid || block.typeId !== typeId) return;
        const face = block.permutation.getState("minecraft:block_face");
        block.setPermutation(BlockPermutation.resolve(stripped, { "minecraft:block_face": face ?? "up" }));
        block.dimension.playSound("use.wood", blockCenter(block.location));
        damageMainhand(player, 1, axeId);
      });
    }
  });
}
