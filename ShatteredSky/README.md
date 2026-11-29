# Shattered Sky

A Minecraft Bedrock add-on: three lost realms, four bosses, and new gear tiers from early game through post-game. The full design is in [`docs/DESIGN.md`](docs/DESIGN.md), the planned layout in [`docs/FOLDER_TREE.md`](docs/FOLDER_TREE.md) and every texture's brief in [`docs/ART_BRIEFS.md`](docs/ART_BRIEFS.md).

**Current build: v0.2.0, Phase 2** (ores, blocks, materials, tools, armor).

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

## How the project is built

Most files are **generated**; edit the source, not the output:

| Source | Tool | Produces |
|---|---|---|
| `textures_src/**/*.json` (Texel 0.9.2 specs and families) | `tools/build_textures.py` | Every block, item and armor PNG, `flipbook_textures.json`, `docs/ART_BRIEFS.md` |
| Tables in `tools/gen_content.py` | `tools/gen_content.py` | Blocks, items, recipes, block loot tables, features and feature rules, item catalog, `en_US.lang`, texture atlases, block geometries, armor attachables, `scripts/data/content.js` |
| `ShatteredSky_BP/scripts/**` (except `data/`), manifests, `dimensions/` | hand-written | — |

```
npm install          # once: Texel, the script typings and TypeScript
npm run build        # textures -> content -> type-check -> validate -> dist/*.mcaddon
npm run check        # type-check + validate only
```

`tools/validate.py` fails the build on broken JSON, manifest mismatches, non-`shsky:` identifiers, missing display names, and dangling references (textures, geometries, recipe and loot items, worldgen blocks, catalog entries, attachable textures, unregistered custom components).

## Install for testing

1. Open `dist/ShatteredSky.mcaddon` (or the copy you were sent) on your device. Minecraft imports both packs.
2. Create a **new** world (use a fresh world each phase). Under **Behavior Packs**, activate **Shattered Sky**; the resource pack is added automatically. Turn **cheats on**. No experiments are needed.
3. Recommended: **Settings → Creator → Content Log GUI** on, so pack errors show on screen.

**Bedrock Dedicated Server:** copy `ShatteredSky_BP` into `behavior_packs/` and `ShatteredSky_RP` into `resource_packs/`, then add both to the world's `world_behavior_packs.json` / `world_resource_packs.json` with their header UUIDs and `"version": [0, 2, 0]`. **Realms:** apply the packs to a local world, then upload it.

## Phase 2 test checklist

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

## Known limitations (Phase 2)

- **Explosions:** blocks that need a tool drop nothing when blown up. This is an engine limitation for custom blocks.
- **Silk Touch** always drops the ore block itself, and Bedrock can't stop that. Attuned ores (Stormglass, Glimmerite, Rotsteel, Voidglass) therefore have no smelting recipe, so their shards still need an attuned pickaxe.
- **Fortune and ore XP are scripted.** They work when a player mines the block, not for other ways of breaking it.
- **No wrong-tool mining penalty:** custom blocks mine at normal speed with the wrong tool; they just drop nothing.
- **Void Edge** (Voidglass and Starforged weapons) is +15% damage. Bedrock has no "ignore armor" hit, so this stands in for the design's armor bypass.
- **Not built yet:** Rot (Rotsteel), the Darkness meter (Glimmerite immunity) and Void Hunger (Voidglass immunity) arrive with their realms in Phases 4 and 5. Goldwood saplings and leaf decay come with tree generation in Phase 3.
- Nothing has been run in a real game from this environment. Every file passes `tools/validate.py`, and every script passes a type-check against the official 2.11.0 typings.
