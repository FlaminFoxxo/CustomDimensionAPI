// Shattered Sky - global constants.
// Everything tunable lives here or in a per-system config block, never inline.

export const ADDON = Object.freeze({
  name: "Shattered Sky",
  namespace: "shsky",
  version: "0.3.0",
  phase: 3,
});

/** Script module versions declared in the BP manifest. Keep in sync with manifest.json. */
export const SCRIPT_MODULES = Object.freeze({
  server: "2.11.0",
  serverUi: "2.3.0",
});

/** Minimum game version declared in both manifests. */
export const TARGET_ENGINE = "1.26.60";

/** Dynamic property keys (player-scoped unless noted). */
export const PROP = Object.freeze({
  /** JSON string: { d: dimensionId, x, y, z } - where to send the player when they leave a realm. */
  returnPoint: "shsky:return_point",
});

/** Tuning for landing preparation in void dimensions. */
export const LANDING = Object.freeze({
  /** Half-width of the temporary test platform (9x9 when 4). */
  platformRadius: 4,
  /** How long to wait for a destination chunk to load before giving up (ticks). */
  chunkWaitTicks: 200,
  /** Slow Falling given as a safety net whenever a landing could not be prepared in advance (ticks). */
  safetySlowFallTicks: 200,
});
