// Shattered Sky - registers every custom block and item component. Called from system.beforeEvents.startup.

import { OreComponent } from "./blocks/ore.js";
import { SlabComponent } from "./blocks/slab.js";
import { ToolComponent } from "./items/tool.js";

/**
 * @param {import("@minecraft/server").StartupEvent} event
 */
export function registerComponents(event) {
  event.blockComponentRegistry.registerCustomComponent("shsky:ore", OreComponent);
  event.blockComponentRegistry.registerCustomComponent("shsky:slab", SlabComponent);
  event.itemComponentRegistry.registerCustomComponent("shsky:tool", ToolComponent);
}
