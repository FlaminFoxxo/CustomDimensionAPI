// Shattered Sky - script entry point.
// Phase 1: realm dimension smoke test (dimension check, realm titles, test teleport commands).
// Every later system registers itself from here, in startup (components, commands) or worldLoad.

import { system, world } from "@minecraft/server";
import { ADDON, SCRIPT_MODULES } from "./config.js";
import { registerCommands } from "./core/commands.js";
import { initRealms, verifyDimensions } from "./core/realms.js";

system.beforeEvents.startup.subscribe((event) => {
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
  initRealms();
});
