# Shattered Sky

A Minecraft Bedrock add-on: three lost realms, four bosses, and new gear tiers from early game through post-game. The full design is in [`docs/DESIGN.md`](docs/DESIGN.md) and the planned file layout is in [`docs/FOLDER_TREE.md`](docs/FOLDER_TREE.md).

**Current build: v0.1.0, Phase 1** (design, manifests, realm dimension smoke test).

| Target | Value |
|---|---|
| Minecraft Bedrock | 26.60+ (tested target 26.66) |
| Manifest | `format_version` 3, `min_engine_version` "1.26.60" |
| Script modules | `@minecraft/server` 2.11.0, `@minecraft/server-ui` 2.3.0 (both stable) |
| Experimental toggles | **None** |

## Install for testing

1. Build the add-on (or use the `ShatteredSky.mcaddon` you were sent):
   ```
   python3 tools/package.py
   ```
   This validates the packs, then writes `dist/ShatteredSky.mcaddon` plus separate `.mcpack` files.
2. Open `ShatteredSky.mcaddon` on your device. Minecraft imports both packs.
3. Create a **new** world (use a fresh world each phase). Under **Behavior Packs**, activate **Shattered Sky**; the resource pack is added automatically. Turn **cheats on**. No experiments are needed.
4. Optional but recommended: **Settings → Creator → Content Log GUI** on, so pack errors are shown on screen.

**Bedrock Dedicated Server:** copy `ShatteredSky_BP` into `behavior_packs/` and `ShatteredSky_RP` into `resource_packs/`. Add them to the world's `world_behavior_packs.json` / `world_resource_packs.json`, using the header UUIDs from each `manifest.json` with `"version": [0, 1, 0]`. Make sure `config/default/permissions.json` allows `@minecraft/server` and `@minecraft/server-ui` (it does by default).

**Realms:** apply the packs to a local world, then upload or replace the Realm world with it.

## Phase 1 test checklist

Run these as an operator, with cheats on.

| # | Do | Expect |
|---|---|---|
| 1 | Load the world with the Content Log on | No errors from Shattered Sky |
| 2 | `/shsky:status` | Three `OK` lines (`shsky:skyshards`, `shsky:underglow`, `shsky:hollow_throne`) and "You are in: overworld" |
| 3 | `/shsky:realm skyshards` | Title **The Skyshards**; you stand on a 9×9 quartz platform (gold centre, glowstone corners) at 0 121 0. No yellow "not pre-loaded" warning |
| 4 | `/shsky:realm underglow`, then `/shsky:realm hollow_throne` | The same, with deepslate/sea-lantern and black-concrete/froglight platforms (Hollow Throne at 0 129 700) |
| 5 | `/shsky:realm overworld` | Back exactly where you were before the first realm |
| 6 | Look at the sky in each realm | **Please report:** do the sun, moon, stars and clouds render? (This affects the sky plans in Phases 3–5) |
| 7 | Leave the world while inside a realm, then rejoin | **Please report:** are you still in the realm? |
| 8 | `/kill @s` inside a realm | **Please report:** where do you respawn? |
| 9 | `/summon cow` in a realm, leave, rejoin | **Please report:** is the cow still there? |
| 10 | From a command block: `/shsky:realm skyshards @p` | The nearest player is sent |
| 11 | On BDS and/or Realms with 2 players: both run step 3 at the same time | Both land safely; `/shsky:status` works for non-operators too |

Steps 6–9 answer platform questions that this environment can't (it has no Minecraft client).

## Known limitations in Phase 1

- The realms are empty void apart from the test platforms. Terrain arrives in Phase 3.
- Realm skies use default colours until the realm biomes arrive (Phases 3–5).
- Test platforms only replace air, so they never damage later terrain. They do stay in the world.
- Nothing has been run in a real game from this environment. The build passes `tools/validate.py` and a type-check against the official 2.11.0 typings.

## Developer commands

```
npm install          # once: type definitions + TypeScript for the checker
npm run typecheck    # checks scripts against @minecraft/server 2.11.0 / server-ui 2.3.0
npm run validate     # JSON, manifests, namespaces, imports, lang coverage
npm run build        # validate + package into dist/
python3 tools/make_textures.py   # regenerate placeholder art
```
