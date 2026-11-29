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
  initPlayerState();
  initRealms();
  initBuildingInteractions();
  initSetBonuses();
  initDamage();
});
