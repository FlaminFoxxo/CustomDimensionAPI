// Shattered Sky - per-world generation seed, stored once in a world dynamic property.

import { world } from "@minecraft/server";

const PROP_SEED = "shsky:seed";
/** @type {number | undefined} */
let cached;

/** @returns {number} The world's 31-bit generation seed (created on first use). */
export function worldSeed() {
  if (cached !== undefined) return cached;
  const stored = world.getDynamicProperty(PROP_SEED);
  if (typeof stored === "number") {
    cached = stored;
  } else {
    cached = Math.floor(Math.random() * 0x7fffffff);
    world.setDynamicProperty(PROP_SEED, cached);
  }
  return cached;
}
