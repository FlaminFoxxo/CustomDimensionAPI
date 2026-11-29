// Shattered Sky - custom slash commands for testing.
// Registered during system.beforeEvents.startup. Callbacks run in restricted execution, so any
// world change is deferred with system.run().

import { CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, system, world } from "@minecraft/server";
import { ADDON, SCRIPT_MODULES, TARGET_ENGINE } from "../config.js";
import { REALMS, REALM_KEYS, getRealmByDimensionId, verifyDimensions } from "./realms.js";
import { returnFromRealm, sendToRealm } from "./teleport.js";

/** @typedef {import("@minecraft/server").Player} Player */
/** @typedef {import("./realms.js").RealmDef} RealmDef */

const REALM_ENUM = "shsky:realm_id";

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
