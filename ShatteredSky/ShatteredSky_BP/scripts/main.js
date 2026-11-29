// Shattered Sky - script entry point.
// Startup: custom components and commands (must be registered before the world loads).
// worldLoad: every runtime system subscribes its events and intervals.

import { system, world } from "@minecraft/server";
import { ADDON, SCRIPT_MODULES } from "./config.js";
import { registerComponents } from "./components/index.js";
import { initBuildingInteractions } from "./components/blocks/building.js";
import { registerCommands } from "./core/commands.js";
import { initPlayerState } from "./core/player_state.js";
import { initRealms, verifyDimensions } from "./core/realms.js";
import { initDamage } from "./gear/damage.js";
import { initSetBonuses } from "./gear/set_bonuses.js";
import { initStormCharges } from "./gear/storm_charges.js";
import { initTrinkets } from "./gear/trinkets.js";
import { initBossBase } from "./bosses/boss_base.js";
import { initTempestColossus } from "./bosses/tempest_colossus.js";
import { initStormcallerSpear } from "./items/stormcaller_spear.js";
import { initWindCrystal } from "./items/wind_crystal.js";
import { initSkyshardsMobs } from "./mobs/skyshards_mobs.js";
import { initPortals } from "./realms/portals.js";
import { initSkyshardsRealm } from "./realms/skyshards.js";
import { initRealmCompass } from "./ui/compass.js";
import { initJournal } from "./ui/journal.js";
import { initChunkQueue } from "./worldgen/chunk_queue.js";
import { initSkyshardsGenerator } from "./worldgen/skyshards_gen.js";

system.beforeEvents.startup.subscribe((event) => {
  registerComponents(event);
  registerCommands(event.customCommandRegistry);
});

world.afterEvents.worldLoad.subscribe(() => {
  const report = verifyDimensions();
  const missing = report.filter((r) => !r.ok);
  if (missing.length > 0) {
    console.error(
      `[Shattered Sky] Missing realm dimensions: ${missing.map((r) => r.dimensionId).join(", ")}. ` +
        "Check BP/dimensions and the content log."
    );
  } else {
    console.log(
      `[Shattered Sky] v${ADDON.version} (phase ${ADDON.phase}) loaded with @minecraft/server ${SCRIPT_MODULES.server}. ` +
        `Realms: ${report.map((r) => r.dimensionId).join(", ")}`
    );
  }
  // Each system is isolated so one failure is reported without taking the others down.
  /** @type {[string, () => void][]} */
  const systems = [
    ["player state", initPlayerState], ["realms", initRealms], ["building", initBuildingInteractions],
    ["set bonuses", initSetBonuses], ["damage", initDamage],
    // Phase 3: the Skyshards. The generator must register before the realm uses it for arrivals.
    ["chunk queue", initChunkQueue], ["skyshards generator", initSkyshardsGenerator], ["skyshards realm", initSkyshardsRealm],
    ["portals", initPortals], ["wind crystal", initWindCrystal], ["stormcaller spear", initStormcallerSpear],
    ["storm charges", initStormCharges], ["trinkets", initTrinkets], ["skyshards mobs", initSkyshardsMobs],
    ["boss base", initBossBase], ["tempest colossus", initTempestColossus], ["realm compass", initRealmCompass],
    ["journal", initJournal],
  ];
  for (const [name, init] of systems) {
    try {
      init();
    } catch (error) {
      console.error(`[Shattered Sky] Failed to start ${name}: ${error}`);
    }
  }
});
