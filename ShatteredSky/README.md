# Shattered Sky

A Minecraft Bedrock add-on: three lost realms, four bosses, and new gear tiers from early game through post-game. The full design is in [`docs/DESIGN.md`](docs/DESIGN.md), the planned layout in [`docs/FOLDER_TREE.md`](docs/FOLDER_TREE.md) and every texture's brief in [`docs/ART_BRIEFS.md`](docs/ART_BRIEFS.md).

**Current build: v0.3.0, Phase 3** (the Skyshards: realm, mobs, the Tempest Colossus, relics, journal).

| Target | Value |
|---|---|
| Minecraft Bedrock | 26.60+ (tested target 26.66) |
| Manifest | `format_version` 3, `min_engine_version` "1.26.60" |
| Script modules | `@minecraft/server` 2.11.0, `@minecraft/server-ui` 2.3.0 (both stable) |
| Experimental toggles | **None** |

## What's in the packs

| Phase | Content |
|---|---|
| 1 | Three realm dimensions (empty void for now), realm titles, `/shsky:realm`, `/shsky:status` |
| 2 | 75 blocks: 7 ores, 4 stone families, Sunstone, Goldwood, mineral blocks, and 11 stairs/slab sets with 10 walls. 53 items: 14 materials, 23 tools, 16 armor pieces. 181 recipes, 69 block loot tables, Sky Fragment worldgen (Overworld mountains and End), creative-menu groups, tier gating, set bonuses, set damage reduction, and `/shsky:kit` |
| 3 | **The Skyshards.** Sunstone portals; script-generated floating islands over a golden haze (haze rescue, three zones with their own fog, Storm Reef lightning); the Lumenari Skyway; Arrival Plaza, Sky Temples, Wind Spires and Sky Vaults; 14 blocks (Updraft Vent, Cloudfluff, Wind Chime, Sky Lantern, Skybloom, Goldwood Sapling, Cloudberry Bush, Sunmoth Hive, Storm Infuser and more); 18 items (Wind Crystal, Stormcaller Spear, Zephyr Fan, Storm Sigil, Realm Compass, Lumenari Journal, two trinkets, three foods, five materials); 6 mobs (Skywhale, Gale Wisp, Shardling, Lumenari Sentinel, Stormhawk, Sunmoth); **the Tempest Colossus** with a cinematic intro, two phases, an enrage and party scaling; Storm Charges; 10 journal milestones and 4 chapters; `/shsky:kit skyshards` and `/shsky:goto` |

## How the project is built

Most files are **generated**; edit the source, not the output:

| Source | Tool | Produces |
|---|---|---|
| `textures_src/**/*.json` (Texel 0.9.2 specs and families) | `tools/build_textures.py` | Every block, item and armor PNG, `flipbook_textures.json`, `docs/ART_BRIEFS.md` |
| Tables in `tools/gen_content.py` | `tools/gen_content.py` | Blocks, items, recipes, block loot tables, features and feature rules, item catalog, `en_US.lang`, texture atlases, block geometries, armor attachables, `scripts/data/content.js` |
| `tools/content_skyshards.py`, `tools/entities.py` (called by `gen_content.py`) | `tools/gen_content.py` | Skyshards blocks, items, recipes, biome, fogs, music, chest loot; every entity (BP + RP), spawn rules, mob loot, render controllers, spawn eggs |
| `tools/make_portal_texture.py` | itself | The animated Skyshards portal swirl (`textures_src/blocks/skyshards_portal.png` + flipbook), which `build_textures.py` then copies like any hand-made texture |
| `tools/placeholders.py` | `tools/placeholders.py` | Stand-in models, animations and textures in `placeholders/RP/` for any model the Blockbench session hasn't delivered yet ([`docs/MODEL_BRIEFS.md`](docs/MODEL_BRIEFS.md)). `package.py` adds a stand-in only when the real file is missing |
| `ShatteredSky_BP/scripts/**` (except `data/`), manifests, `dimensions/` | hand-written | — |

```
npm install          # once: Texel, the script typings and TypeScript
npm run build        # textures -> content -> type-check -> validate -> dist/*.mcaddon
python3 tools/placeholders.py   # refresh model stand-ins (after changing entities)
npm run check        # type-check + validate only
```

`tools/validate.py` fails the build on broken JSON, manifest mismatches, non-`shsky:` identifiers, missing display names, and dangling references (textures, geometries, recipe and loot items, worldgen blocks, catalog entries, attachable textures, unregistered custom components).

## Install for testing

1. Open `dist/ShatteredSky.mcaddon` (or the copy you were sent) on your device. Minecraft imports both packs.
2. Create a **new** world (use a fresh world each phase). Under **Behavior Packs**, activate **Shattered Sky**; the resource pack is added automatically. Turn **cheats on**. No experiments are needed.
3. Recommended: **Settings → Creator → Content Log GUI** on, so pack errors show on screen.

**Bedrock Dedicated Server:** copy `ShatteredSky_BP` into `behavior_packs/` and `ShatteredSky_RP` into `resource_packs/`, then add both to the world's `world_behavior_packs.json` / `world_resource_packs.json` with their header UUIDs and `"version": [0, 3, 0]`. **Realms:** apply the packs to a local world, then upload it.

## Phase 3 test checklist

Fastest route: `/shsky:kit skyshards` (portal bricks, Sky Fragments, every relic, Storm Sigils, an Infuser, food), then `/shsky:realm skyshards` or build a portal. In the Skyshards, `/shsky:goto <plaza|arena|sky_temple|wind_spire|sky_vault>` teleports you and generates the area. Test in **Survival** unless a step says otherwise: Creative is exempt from the haze. Items marked **report** check engine behaviour that couldn't be tested here.

| # | Do | Expect |
|---|---|---|
| 1 | Pick up a Sky Fragment (or take one from the kit) | Milestone toast "A Piece of the Sky", and a Lumenari Journal appears in your inventory once per player |
| 2 | Build a Sunstone Brick frame 4 wide × 5 tall (corners optional) and use a Sky Fragment on the inside | The opening fills with a shimmering gold portal and "Gatewright" pops. A wrong shape shows a hint on the action bar |
| 3 | Stand in the portal for 3 s | Nausea, then you arrive on the **Arrival Plaza** at 0, 121, 0: pale blue sky, golden fog, "Into the Blue". **Report** if you fall before the plaza appears |
| 4 | Look around and walk off the plaza | Islands generate around you within a few seconds: Skygrass meadows, Goldwood trees, Skyblooms, Cloudberry bushes, Aurium ore in island cores. The Skyway (a gold bridge) runs east from the plaza |
| 5 | Jump off an island | Below Y 30 the screen flashes gold and you're back on the plaza with Slow Falling, hurt but never killed. "Not Today, Haze" pops |
| 6 | Use the plaza's return portal (north side) | You go back to the portal you came through. Hold the Realm Compass in the Overworld: it points to that portal |
| 7 | Hold the Realm Compass in the Skyshards; sneak + use to cycle | The action bar shows an arrow and the distance to: Arrival Plaza, Tempest Arena, nearest Sky Temple, Wind Spire, Sky Vault |
| 8 | `/shsky:goto wind_spire`, stand on an Updraft Vent | You're lifted up the column (sneak to sink). Rising 20+ blocks gives "Updraft Rider". Gale Wisps spawn nearby and shoot gusts that push you |
| 9 | Use the Wind Crystal in the air | A 6 s glide where you look. Lore shows charges (3); empty crystals recharge in an updraft |
| 10 | `/shsky:goto sky_temple` | A gilded temple with a loot chest and two dormant Lumenari Sentinels that wake when you approach, thrust a lance, pulse you back, and block arrows from the front |
| 11 | `/shsky:goto sky_vault`, use the Vault Core | Three waves of Shardlings (more with more players), then a treasure chest. A cleared vault stays cleared |
| 12 | Fly (Creative is fine) past about 700 and 1,600 blocks from the plaza | The fog turns clearer in the Shattered Spires (tall rock needles), then dark blue-grey in the **Storm Reef** (Stormslate, charged spikes). In Survival, lightning strikes near you in the Reef every few seconds unless you're under cover or carry the Eye of the Tempest; Grounded armor makes you immune to the strikes |
| 13 | Mine Stormglass Ore in the Storm Reef with an Aurium pickaxe | Shards drop, "Storm Chaser" pops, and nearby Shardlings get angry |
| 14 | Feed a Skywhale 3 Cloudberries, use a Skywhale Harness on it, then ride it | Hearts, then it accepts the harness and 4 players can ride. "Whale Song" pops. **Report** how flying controls feel |
| 15 | Tame a Stormhawk with Cloudberries; watch Sunmoths near Skyblooms | The hawk follows you and fights your target. Sunmoths ripen nearby Cloudberry bushes |
| 16 | Place a Storm Infuser, hold the Stormcaller Spear, use the Infuser | A form offers Static or Thunderclap (weapons), Galvanic (tools) and Grounded (armor) for 2 Stormglass + 5 levels. The charge appears as a lore line. "Lightning in a Bottle" pops |
| 17 | Stormcaller Spear: throw it at a mob; sneak + use | A static burst on hit, then the spear flies back to you with its durability and charge. Sneak-use calls three strikes in a line (30 s cooldown) |
| 18 | Zephyr Fan: use near mobs; sneak + use | A cone gust knocks them back; sneak-use launches you about 8 blocks up with Slow Falling |
| 19 | Featherfall Charm in the hotbar, then jump from 10 blocks; land on Cloudfluff | No damage from short falls (half from high ones); Cloudfluff bounces you with no damage |
| 20 | Eat Cloudberries, drink Sunhoney (use a Glass Bottle on a full Sunmoth Hive), eat Sky Pie | Cloudberries: 2 s Slow Falling, and they plant a bush on Skygrass. Sunhoney: 10 s Slow Falling, cures Poison, returns the bottle. Sky Pie: filling |
| 21 | Plant a Goldwood Sapling on Skygrass, Sky Soil or dirt and wait (`/gamerule randomtickspeed 100` speeds it up) | It grows into a Goldwood tree |
| 22 | `/shsky:goto arena`, use a Storm Sigil on the Tempest Altar | Barriers seal the arena, the camera sweeps around the assembling **Tempest Colossus** and its title appears (sneak skips). Boss music and storm fog start |
| 23 | Fight phase 1 | Telegraphed blue-flame lanes then lightning, a cone gust that throws you, a stomp shockwave (jump to dodge), homing static orbs |
| 24 | Bring it to half health | The floor shatters except five platforms joined by spokes. It hovers behind a shield; three Storm Conduits appear on outer platforms. Break them: it crashes onto the centre platform for 12 s and takes +50% damage, then rises and the shield returns. Gale Wisps join. Falling into the haze puts you back on the centre platform |
| 25 | Bring it below 15% | "Eye of the Storm": lightning on every platform except the one marked with gold sparkles |
| 26 | Kill it | Each participant gets their own Storm Core, Stormglass, Aurium blocks; the Eye of the Tempest is guaranteed on your first kill (20% after). "The Tempest Falls", journal Chapter IV unlocks; the floor rebuilds after a minute |
| 27 | Start a fight, then leave the arena for 30 s (or `/kill` yourself) | The fight resets: the Colossus leaves, the floor rebuilds, barriers drop and the Storm Sigil is returned on the altar |
| 28 | Co-op: 2+ players start or join the fight | The Colossus grows and gains health per player (up to 5), keeping its health fraction |
| 29 | Open the Lumenari Journal | Chapters (I–IV unlock with your milestones; V–VIII show as sealed) and a Milestones page with ✔/✘ for all 10 |
| 30 | `/shsky:status` and the content log | v0.3.0, phase 3, all three realms OK, no errors from Shattered Sky |

<details>
<summary>Phase 2 test checklist</summary>

Use `/shsky:kit <aurium|glimmerite|rotsteel|voidglass|starforged|materials>` for gear, and the creative menu for blocks. Items marked **report** check engine behaviour that couldn't be tested here.

| # | Do | Expect |
|---|---|---|
| 1 | Open the creative inventory | New groups: Sunstone, Skystone, Goldwood, Umbral Stone, Voidstone, Lumenari Mineral Blocks (Construction); Shattered Sky Ores, Realm Ground (Nature); five gear groups (Equipment); Shattered Sky Materials (Items). Every name readable and no missing-texture blocks |
| 2 | `/shsky:kit aurium`, then wear the armor | The armor shows on your model; tools are held diagonally. **Report** if any armor piece looks misplaced (layout check) |
| 3 | Aurium set: jump off something, hold sneak | You float down (Slow Falling) and take no fall damage. The actionbar shows "Aurium set: Featherstep" when you put the set on |
| 4 | Glimmerite set | Permanent Night Vision without flicker; removed when you take a piece off |
| 5 | Voidglass or Starforged set: jump, then press jump again in mid-air | Dash forward about 6 blocks; "Void Dash ready" after 4 s |
| 6 | Starforged set, Survival: `/damage @s 100 entity_attack` | You survive at half a heart with Regeneration and "Second Dawn!". Doing it again within 10 minutes kills you |
| 7 | Survival: mine Stormglass Ore with a **diamond** pickaxe | It breaks with no drop, and an actionbar hint says it needs an attuned pickaxe |
| 8 | Mine it with an **Aurium** pickaxe | 1–2 Stormglass Shards plus XP. With Fortune III, often more |
| 9 | Voidglass Ore: Aurium pickaxe, then Glimmerite pickaxe | Hint and no drop, then a Voidglass Shard. Sky Fragment Ore needs iron or better |
| 10 | Mine about 20 blocks with an Aurium pickaxe; hit a mob with an Aurium sword | Durability drops by about 1 per block; the sword loses 1 per hit. Aurium hits give a short Speed boost |
| 11 | Slabs: place one, then use the same slab on its top face | It becomes a double slab; breaking it drops 2. Clicking the upper half of a block's side places a top slab |
| 12 | Stairs: place facing all 4 directions, then build inner and outer corners and upside-down stairs | They face away from you and corner automatically. **Report** if inner/outer corners look mirrored |
| 13 | Walls: build a line, a corner and a lone post | Arms connect to walls and solid blocks; the tall post shows except in straight runs; you can't jump over them |
| 14 | Logs: place on each face; right-click with an axe | The log axis follows the face; it turns into Stripped Goldwood Log |
| 15 | Recipes: 8 Sandstone + 1 Gold Ingot; a stonecutter on Skystone; smelt Raw Aurium | 8 Sunstone Bricks; stairs/slab/wall options; an Aurium Ingot |
| 16 | Smithing table: Glimmerite Pickaxe + Void Upgrade Template + Voidglass Plate | A Voidglass Pickaxe. **Report** whether enchantments carried over |
| 17 | New world: explore mountain peaks above Y 110, or End island cliffs | Sky Fragment Ore appears (rare: about 1 in 4 mountain chunks) |
| 18 | Look at Stormglass Ore and Charged Stormslate; place Glimmerite and Starstone blocks | The two ores flicker (animated); the glowing blocks light their surroundings |

</details>

## Known limitations (Phase 3)

- **Models are stand-ins.** Mobs, the boss and the five Skyshards block models use simple placeholder shapes and textures until the Blockbench models from [`docs/MODEL_BRIEFS.md`](docs/MODEL_BRIEFS.md) land. Real files replace them automatically on the next build; nothing else changes.
- **Terrain appears as you go.** The Skyshards are a void dimension filled in by script, a few chunks around each player. Fast flight can outrun it, and structures appear a moment after their chunk does.
- **Music and sounds are vanilla stand-ins:** the creative-mode tracks for the realm and the End boss music for the Colossus.
- **Dying in the Tempest fight** respawns you at your Overworld spawn, so you walk back through the portal (or use `/shsky:goto arena` while testing). The fight waits 30 s for an empty arena before resetting.
- **One Tempest fight per world at a time.** The fight's lightning bolts are cosmetic for players in the arena; the boss's damage is scripted, so Grounded armor gives 10% off its storm attacks instead of immunity.
- **Galvanic "in rain"** only knows the weather after the first weather change since the world loaded (there's no stable weather query). In the Storm Reef it always works.
- **Deferred:** the Sky Temple wind-chime puzzle door and the Echoes of the Lumenari (Phase 6), held 3D models for the spear and fan (they show as icons), and the Underglow Rift the Colossus opens (Phase 4).

## Known limitations (Phase 2)

- **Explosions:** blocks that need a tool drop nothing when blown up. This is an engine limitation for custom blocks.
- **Silk Touch** always drops the ore block itself, and Bedrock can't stop that. Attuned ores (Stormglass, Glimmerite, Rotsteel, Voidglass) therefore have no smelting recipe, so their shards still need an attuned pickaxe.
- **Fortune and ore XP are scripted.** They work when a player mines the block, not for other ways of breaking it.
- **No wrong-tool mining penalty:** custom blocks mine at normal speed with the wrong tool; they just drop nothing.
- **Void Edge** (Voidglass and Starforged weapons) is +15% damage. Bedrock has no "ignore armor" hit, so this stands in for the design's armor bypass.
- **Not built yet:** Rot (Rotsteel), the Darkness meter (Glimmerite immunity) and Void Hunger (Voidglass immunity) arrive with their realms in Phases 4 and 5. Goldwood saplings and leaf decay come with tree generation in Phase 3.
- Nothing has been run in a real game from this environment. Every file passes `tools/validate.py`, every script passes a strict type-check against the official 2.11.0 typings, and the Skyshards layout code was smoke-tested in Node.
