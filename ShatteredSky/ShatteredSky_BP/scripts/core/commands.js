// Shattered Sky - custom slash commands for testing.
// Registered during system.beforeEvents.startup. Callbacks run in restricted execution, so any
// world change is deferred with system.run().

import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, ItemStack, system, world } from "@minecraft/server";
import { ADDON, SCRIPT_MODULES, TARGET_ENGINE } from "../config.js";
import { ARMOR_SETS, TOOLS } from "../data/content.js";
import { REALMS, REALM_KEYS, getRealmByDimensionId, verifyDimensions } from "./realms.js";
import { returnFromRealm, sendToRealm } from "./teleport.js";
import { SKYSHARDS, SKYSHARDS_ID, columnAt, nearestSite } from "../realms/skyshards_layout.js";
import { generateNow } from "../worldgen/chunk_queue.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("./realms.js").RealmDef} RealmDef */

const REALM_ENUM = "shsky:realm_id";
const KIT_ENUM = "shsky:kit_id";
const PLACE_ENUM = "shsky:place_id";

/**
 * The "skyshards" test kit: [item, count]. 18 Sunstone Bricks build one portal frame with corners.
 * @type {[string, number][]}
 */
const SKYSHARDS_KIT = [
  ["shsky:sunstone_bricks", 18], ["shsky:sky_fragment", 4], ["shsky:storm_sigil", 1], ["shsky:storm_sigil", 1], ["shsky:wind_crystal", 1],
  ["shsky:stormcaller_spear", 1], ["shsky:zephyr_fan", 1], ["shsky:realm_compass", 1], ["shsky:lumenari_journal", 1],
  ["shsky:featherfall_charm", 1], ["shsky:eye_of_the_tempest", 1], ["shsky:skywhale_harness", 1], ["shsky:cloudberry", 16],
  ["shsky:stormglass_shard", 16], ["shsky:storm_infuser", 1], ["shsky:sunhoney_bottle", 4], ["shsky:sky_pie", 8],
];

/** Material stacks in the "materials" test kit. */
const MATERIAL_KIT = [
  "shsky:sky_fragment", "shsky:aurium_ingot", "shsky:raw_aurium", "shsky:stormglass_shard",
  "shsky:glimmerite_shard", "shsky:refined_glimmerite", "shsky:rotsteel_ingot", "shsky:voidglass_shard",
  "shsky:voidglass_plate", "shsky:starheart_shard", "shsky:void_upgrade_template",
];

/** @type {Readonly<Record<string, { tier: string, kind: string }>>} */
const TOOL_TIERS = TOOLS;
/** @type {Readonly<Record<string, string[]>>} */
const SETS = ARMOR_SETS;

/**
 * @param {string} kit
 * @returns {ItemStack[]}
 */
function kitItems(kit) {
  if (kit === "skyshards") return SKYSHARDS_KIT.map(([id, count]) => new ItemStack(id, count));
  if (kit === "materials") {
    return MATERIAL_KIT.map((id) => {
      const stack = new ItemStack(id, 1);
      stack.amount = stack.maxAmount;
      return stack;
    });
  }
  const tools = Object.entries(TOOL_TIERS).filter(([, t]) => t.tier === kit).map(([id]) => new ItemStack(id, 1));
  const armor = (SETS[kit] ?? []).map((id) => new ItemStack(id, 1));
  return [...armor, ...tools];
}

/**
 * Gives items, dropping anything that doesn't fit at the player's feet.
 * @param {Player} player
 * @param {ItemStack[]} stacks
 */
function giveItems(player, stacks) {
  const container = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (
    player.getComponent("minecraft:inventory")
  )?.container;
  for (const stack of stacks) {
    const leftover = container ? container.addItem(stack) : stack;
    if (leftover) player.dimension.spawnItem(leftover, player.location);
  }
}

/**
 * @param {import("@minecraft/server").CustomCommandRegistry} registry
 */
export function registerCommands(registry) {
  registry.registerEnum(REALM_ENUM, [...REALM_KEYS]);

  // /shsky:realm <realm> [targets]
  registry.registerCommand(
    {
      name: "shsky:realm",
      description: "Shattered Sky (testing): teleport to a realm. 'overworld' returns you to where you left.",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: true,
      mandatoryParameters: [{ name: REALM_ENUM, type: CustomCommandParamType.Enum }],
      optionalParameters: [{ name: "targets", type: CustomCommandParamType.PlayerSelector }],
    },
    (origin, realmKey, targets) => {
      const realm = REALMS[realmKey];
      if (!realm) {
        return { status: CustomCommandStatus.Failure, message: `Unknown realm "${realmKey}".` };
      }
      /** @type {Player[]} */
      let players = Array.isArray(targets) ? targets : [];
      if (players.length === 0 && origin.sourceEntity?.typeId === "minecraft:player") {
        players = [/** @type {Player} */ (origin.sourceEntity)];
      }
      if (players.length === 0) {
        return { status: CustomCommandStatus.Failure, message: "No target player. Run as a player or pass a selector." };
      }
      system.run(() => {
        for (const player of players) void teleportOne(player, realm);
      });
      return { status: CustomCommandStatus.Success, message: `Sending ${players.length} player(s) to ${realm.key}...` };
    }
  );

  // /shsky:kit <kit> [targets]
  registry.registerEnum(KIT_ENUM, ["aurium", "glimmerite", "rotsteel", "voidglass", "starforged", "materials", "skyshards"]);
  registry.registerCommand(
    {
      name: "shsky:kit",
      description: "Shattered Sky (testing): give a gear tier (armor + tools), every material, or the Skyshards relics.",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: true,
      mandatoryParameters: [{ name: KIT_ENUM, type: CustomCommandParamType.Enum }],
      optionalParameters: [{ name: "targets", type: CustomCommandParamType.PlayerSelector }],
    },
    (origin, kit, targets) => {
      /** @type {Player[]} */
      let players = Array.isArray(targets) ? targets : [];
      if (players.length === 0 && origin.sourceEntity?.typeId === "minecraft:player") {
        players = [/** @type {Player} */ (origin.sourceEntity)];
      }
      if (players.length === 0) {
        return { status: CustomCommandStatus.Failure, message: "No target player. Run as a player or pass a selector." };
      }
      system.run(() => {
        for (const player of players) if (player.isValid) giveItems(player, kitItems(kit));
      });
      return { status: CustomCommandStatus.Success, message: `Giving the ${kit} kit to ${players.length} player(s).` };
    }
  );

  // /shsky:goto <place>
  registry.registerEnum(PLACE_ENUM, ["plaza", "arena", "sky_temple", "wind_spire", "sky_vault"]);
  registry.registerCommand(
    {
      name: "shsky:goto",
      description: "Shattered Sky (testing): in the Skyshards, teleport to the plaza, the Tempest Arena or the nearest structure.",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: true,
      mandatoryParameters: [{ name: PLACE_ENUM, type: CustomCommandParamType.Enum }],
    },
    (origin, place) => {
      const player = origin.sourceEntity?.typeId === "minecraft:player" ? /** @type {Player} */ (origin.sourceEntity) : undefined;
      if (!player) return { status: CustomCommandStatus.Failure, message: "Run this as a player." };
      if (player.dimension.id !== SKYSHARDS_ID) {
        return { status: CustomCommandStatus.Failure, message: "Go to the Skyshards first: /shsky:realm skyshards" };
      }
      /** @type {{ x: number, z: number } | undefined} */
      let target;
      if (place === "plaza") target = SKYSHARDS.arrival;
      else if (place === "arena") target = { x: SKYSHARDS.arena.x + 0.5, z: SKYSHARDS.arena.z - 12.5 };
      else target = nearestSite(/** @type {"sky_temple" | "wind_spire" | "sky_vault"} */ (place), player.location.x, player.location.z, 4);
      if (!target) return { status: CustomCommandStatus.Failure, message: `No ${place} within range of you. Move and try again.` };
      const t = target;
      system.run(() => void gotoSkyshards(player, t));
      return { status: CustomCommandStatus.Success, message: `Travelling to ${place} at ${Math.floor(t.x)}, ${Math.floor(t.z)}...` };
    }
  );

  // /shsky:status
  registry.registerCommand(
    {
      name: "shsky:status",
      description: "Shattered Sky: show versions, realm dimension status and your current realm.",
      permissionLevel: CommandPermissionLevel.Any,
      cheatsRequired: false,
    },
    (origin) => {
      const lines = [
        `${ADDON.name} v${ADDON.version} (phase ${ADDON.phase})`,
        `Target engine ${TARGET_ENGINE}, @minecraft/server ${SCRIPT_MODULES.server}, @minecraft/server-ui ${SCRIPT_MODULES.serverUi}`,
      ];
      for (const r of verifyDimensions()) {
        lines.push(`${r.ok ? "OK     " : "MISSING"} ${r.dimensionId}`);
      }
      const here = origin.sourceEntity?.dimension.id;
      if (here) lines.push(`You are in: ${getRealmByDimensionId(here)?.key ?? here}`);
      const tam = world.tickingAreaManager;
      lines.push(`Ticking chunks used by this pack: ${tam.chunkCount}/${tam.maxChunkCount}`);
      return { status: CustomCommandStatus.Success, message: lines.join("\n") };
    }
  );
}

/**
 * @param {Player} player
 * @param {RealmDef} realm
 */
async function teleportOne(player, realm) {
  try {
    if (!player.isValid) return;
    const result = realm.custom ? await sendToRealm(player, realm) : await returnFromRealm(player);
    if (player.isValid && result.ok && !result.prepared) {
      player.sendMessage("§e[Shattered Sky] Destination was not pre-loaded; Slow Falling applied as a safety net.");
    }
  } catch (error) {
    console.warn(`[Shattered Sky] Teleport to ${realm.key} failed: ${error}`);
    if (player.isValid) player.sendMessage(`§c[Shattered Sky] Teleport failed: ${error}`);
  }
}

/**
 * Teleports into the Skyshards above `target` with Slow Falling, then generates the 3×3 chunks around it as
 * soon as they load (normally the chunk queue does this over a few seconds) and lands the player on top.
 * @param {Player} player
 * @param {{ x: number, z: number }} target
 */
async function gotoSkyshards(player, target) {
  const dim = player.dimension;
  const column = columnAt(Math.floor(target.x), Math.floor(target.z));
  const y = column ? column.top + 2 : 150;
  player.teleport({ x: target.x, y: y + 6, z: target.z }, { dimension: dim });
  player.addEffect("slow_falling", 200, { showParticles: false });
  for (let i = 0; i < 40; i++) {
    await system.waitTicks(5);
    if (!player.isValid) return;
    if (!dim.isChunkLoaded({ x: target.x, y, z: target.z })) continue;
    const cx = Math.floor(target.x / 16);
    const cz = Math.floor(target.z / 16);
    try {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) generateNow(dim, cx + dx, cz + dz);
    } catch {
      continue; // a neighbour is not loaded yet
    }
    player.teleport({ x: target.x, y, z: target.z }, { dimension: dim });
    return;
  }
}
