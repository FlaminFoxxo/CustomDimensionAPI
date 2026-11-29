// Shattered Sky - "shsky:ore" block component.
// The block's loot table decides whether the tool is good enough (match_tool). This component adds what
// loot tables can't do for custom blocks: vanilla-style XP, the Fortune bonus, and a hint when the wrong
// tool shatters an attuned ore. The loot table is re-rolled through LootTableManager with the player's
// actual tool, so the tier rules live in exactly one place.
//
// JSON: "shsky:ore": { "drop": "shsky:raw_aurium", "xp": [0, 0], "fortune": true, "hint": "<lang key>" }

import { system, world } from "@minecraft/server";
import { blockCenter, enchantLevel, getMainhand, isCreative, randInt } from "../../core/util.js";
import { grantMilestone } from "../../lore/milestones.js";

/** @typedef {{ drop: string, xp: [number, number], fortune: boolean, hint?: string }} OreParams */

/** @type {import("@minecraft/server").BlockCustomComponent} */
export const OreComponent = {
  onPlayerBreak(event, { params }) {
    const player = event.player;
    if (!player || isCreative(player)) return;
    const p = /** @type {OreParams} */ (params);
    const tool = getMainhand(player);
    if (enchantLevel(tool, "silk_touch") > 0) return; // the block dropped itself: no XP, no bonus
    const permutation = event.brokenBlockPermutation;
    const dimension = event.dimension;
    const center = blockCenter(event.block.location);

    system.run(() => {
      const manager = world.getLootTableManager();
      const qualifies = (manager.generateLootFromBlockPermutation(permutation, tool) ?? []).length > 0;
      if (!qualifies) {
        if (p.hint && player.isValid) player.onScreenDisplay.setActionBar({ translate: p.hint });
        return;
      }
      if (p.drop === "shsky:stormglass_shard") grantMilestone(player, "storm_chaser");
      const [xpMin, xpMax] = p.xp ?? [0, 0];
      if (xpMax > 0) dimension.spawnXp(center, randInt(xpMin, xpMax));
      if (p.fortune) {
        const level = enchantLevel(tool, "fortune");
        // Vanilla ore formula: 0..level extra multiples, weighted toward 0.
        const bonus = level > 0 ? Math.max(0, randInt(0, level + 1) - 1) : 0;
        for (let i = 0; i < bonus; i++) {
          for (const stack of manager.generateLootFromBlockPermutation(permutation, tool) ?? []) {
            dimension.spawnItem(stack, center);
          }
        }
      }
    });
  },
};
