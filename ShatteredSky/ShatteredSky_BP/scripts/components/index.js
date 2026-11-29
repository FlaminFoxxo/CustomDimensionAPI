// Shattered Sky - registers every custom block and item component. Called from system.beforeEvents.startup.

import { OreComponent } from "./blocks/ore.js";
import { SlabComponent } from "./blocks/slab.js";
import {
  CloudberryBushComponent, CloudfluffComponent, SaplingComponent, SunmothHiveComponent, UpdraftComponent, VaultCoreComponent,
  WindChimeComponent,
} from "./blocks/skyshards_blocks.js";
import { ToolComponent } from "./items/tool.js";
import { TempestAltarComponent } from "../bosses/tempest_colossus.js";
import { StormInfuserComponent } from "../gear/storm_charges.js";
import { FoodComponent } from "../items/food.js";
import { SpearComponent } from "../items/stormcaller_spear.js";
import { WindCrystalComponent } from "../items/wind_crystal.js";
import { ZephyrFanComponent } from "../items/zephyr_fan.js";
import { RealmCompassComponent } from "../ui/compass.js";
import { JournalComponent } from "../ui/journal.js";

/** @type {Readonly<Record<string, import("@minecraft/server").BlockCustomComponent>>} */
const BLOCK_COMPONENTS = Object.freeze({
  "shsky:ore": OreComponent,
  "shsky:slab": SlabComponent,
  "shsky:updraft": UpdraftComponent,
  "shsky:cloudfluff": CloudfluffComponent,
  "shsky:wind_chime": WindChimeComponent,
  "shsky:sapling": SaplingComponent,
  "shsky:cloudberry_bush": CloudberryBushComponent,
  "shsky:sunmoth_hive": SunmothHiveComponent,
  "shsky:vault_core": VaultCoreComponent,
  "shsky:storm_infuser": StormInfuserComponent,
  "shsky:tempest_altar": TempestAltarComponent,
});

/** @type {Readonly<Record<string, import("@minecraft/server").ItemCustomComponent>>} */
const ITEM_COMPONENTS = Object.freeze({
  "shsky:tool": ToolComponent,
  "shsky:wind_crystal": WindCrystalComponent,
  "shsky:spear": SpearComponent,
  "shsky:zephyr_fan": ZephyrFanComponent,
  "shsky:food": FoodComponent,
  "shsky:realm_compass": RealmCompassComponent,
  "shsky:journal": JournalComponent,
});

/**
 * @param {import("@minecraft/server").StartupEvent} event
 */
export function registerComponents(event) {
  for (const [id, component] of Object.entries(BLOCK_COMPONENTS)) event.blockComponentRegistry.registerCustomComponent(id, component);
  for (const [id, component] of Object.entries(ITEM_COMPONENTS)) event.itemComponentRegistry.registerCustomComponent(id, component);
}
