// Shattered Sky - "shsky:food" item component: effects and cures applied when the food is eaten.
// JSON: "shsky:food": { "effects": [["slow_falling", 40, 0]], "cure": ["poison"] }

import { system } from "@minecraft/server";
import { isPlayer } from "../core/util.js";

/** @typedef {{ effects?: [string, number, number][], cure?: string[] }} FoodParams */

/** @type {import("@minecraft/server").ItemCustomComponent} */
export const FoodComponent = {
  onConsume({ source }, { params }) {
    if (!isPlayer(source)) return;
    const p = /** @type {FoodParams} */ (params);
    system.run(() => {
      if (!source.isValid) return;
      for (const id of p.cure ?? []) source.removeEffect(id);
      for (const [id, ticks, amplifier] of p.effects ?? []) source.addEffect(id, ticks, { amplifier, showParticles: false });
    });
  },
};
