// Shattered Sky - realm registry and realm enter/exit hooks.
// Realms are native data-driven custom dimensions (BP/dimensions/*.json, void generator).
// Later phases replace the test platforms with generated terrain and arrival structures.

import { DimensionTypes, world } from "@minecraft/server";

/**
 * @typedef {object} PlatformStyle
 * @property {string} floor  Block used for the platform floor.
 * @property {string} accent Block placed at the centre.
 * @property {string} light  Block placed at the four corners.
 */

/**
 * @typedef {object} RealmDef
 * @property {string} key          Short key used by commands.
 * @property {string} dimensionId  Full dimension identifier.
 * @property {string} nameKey      Lang key for the realm's display name.
 * @property {string} subtitleKey  Lang key for the realm's subtitle.
 * @property {boolean} custom      True for Shattered Sky dimensions.
 * @property {import("@minecraft/server").Vector3} [landing] Arrival point (custom realms only).
 * @property {PlatformStyle} [platform] Phase 1 test platform style (custom realms only).
 */

/** @type {Readonly<Record<string, RealmDef>>} */
export const REALMS = Object.freeze({
  overworld: {
    key: "overworld",
    dimensionId: "minecraft:overworld",
    nameKey: "shsky.realm.overworld",
    subtitleKey: "shsky.realm.overworld.subtitle",
    custom: false,
  },
  skyshards: {
    key: "skyshards",
    dimensionId: "shsky:skyshards",
    nameKey: "shsky.realm.skyshards",
    subtitleKey: "shsky.realm.skyshards.subtitle",
    custom: true,
    landing: { x: 0.5, y: 121, z: 0.5 },
    platform: { floor: "minecraft:smooth_quartz", accent: "minecraft:gold_block", light: "minecraft:glowstone" },
  },
  underglow: {
    key: "underglow",
    dimensionId: "shsky:underglow",
    nameKey: "shsky.realm.underglow",
    subtitleKey: "shsky.realm.underglow.subtitle",
    custom: true,
    landing: { x: 0.5, y: 65, z: 0.5 },
    platform: { floor: "minecraft:polished_deepslate", accent: "minecraft:prismarine_bricks", light: "minecraft:sea_lantern" },
  },
  hollow_throne: {
    key: "hollow_throne",
    dimensionId: "shsky:hollow_throne",
    nameKey: "shsky.realm.hollow_throne",
    subtitleKey: "shsky.realm.hollow_throne.subtitle",
    custom: true,
    landing: { x: 0.5, y: 129, z: 700.5 },
    platform: { floor: "minecraft:black_concrete", accent: "minecraft:quartz_block", light: "minecraft:pearlescent_froglight" },
  },
});

/** Keys accepted by the /shsky:realm command, in display order. */
export const REALM_KEYS = Object.freeze(Object.keys(REALMS));

/** @type {Map<string, RealmDef>} */
const byDimensionId = new Map(Object.values(REALMS).map((r) => [r.dimensionId, r]));

/**
 * @param {string} dimensionId
 * @returns {RealmDef | undefined}
 */
export function getRealmByDimensionId(dimensionId) {
  return byDimensionId.get(dimensionId);
}

/**
 * @param {string} dimensionId
 * @returns {boolean} True if the dimension is one of the Shattered Sky realms.
 */
export function isCustomRealm(dimensionId) {
  return byDimensionId.get(dimensionId)?.custom === true;
}

/**
 * Checks that every custom realm dimension was loaded from BP/dimensions.
 * Must run after the startup event has completed (custom dimensions are not listed before that).
 * @returns {{ key: string, dimensionId: string, ok: boolean }[]}
 */
export function verifyDimensions() {
  return Object.values(REALMS)
    .filter((r) => r.custom)
    .map((r) => ({ key: r.key, dimensionId: r.dimensionId, ok: DimensionTypes.get(r.dimensionId) !== undefined }));
}

/**
 * Subscribes realm enter/exit hooks. Event-driven: nothing polls per tick.
 * Phase 3+ attaches fog, music, zone tracking and hazards here.
 */
export function initRealms() {
  world.afterEvents.playerDimensionChange.subscribe((event) => {
    const realm = getRealmByDimensionId(event.toDimension.id);
    if (!realm?.custom) return;
    const player = event.player;
    if (!player.isValid) return;
    player.onScreenDisplay.setTitle(
      { translate: realm.nameKey },
      {
        subtitle: { translate: realm.subtitleKey },
        fadeInDuration: 10,
        stayDuration: 50,
        fadeOutDuration: 20,
      }
    );
    player.playSound("beacon.activate", { volume: 0.6, pitch: 1.2 });
  });
}
