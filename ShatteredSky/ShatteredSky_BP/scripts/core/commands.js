// Shattered Sky - custom slash commands for testing.
// Registered during system.beforeEvents.startup. Callbacks run in restricted execution, so any
// world change is deferred with system.run().

import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, ItemStack, system, world } from "@minecraft/server";
import { ADDON, SCRIPT_MODULES, TARGET_ENGINE } from "../config.js";
import { ARMOR_SETS, TOOLS } from "../data/content.js";
import { REALMS, REALM_KEYS, getRealmByDimensionId, verifyDimensions } from "./realms.js";
import { returnFromRealm, sendToRealm } from "./teleport.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("./realms.js").RealmDef} RealmDef */

const REALM_ENUM = "shsky:realm_id";
const KIT_ENUM = "shsky:kit_id";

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
  registry.registerEnum(KIT_ENUM, ["aurium", "glimmerite", "rotsteel", "voidglass", "starforged", "materials"]);
  registry.registerCommand(
    {
      name: "shsky:kit",
      description: "Shattered Sky (testing): give a full gear tier (armor + tools) or a stack of every material.",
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
