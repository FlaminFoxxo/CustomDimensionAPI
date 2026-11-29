# SHATTERED SKY: Design Document

Version 0.1 (Phase 1). Every identifier uses the `shsky:` namespace. Numbers here are targets, and the Phase 6 balance pass finalises them in `docs/BALANCE.md`.

---

## 0. Pitch

Long ago the **Lumenari**, a sky-faring people, built the **Star Vessel** to bottle starlight. They caught a star, and something inside it was alive. The Vessel cracked, the sky cracked with it, and their world fell apart into three hidden realms. Shards of that broken sky still fall into the Overworld as **Sky Fragments**. The player uses them to rebuild Lumenari gateways and climbs realm by realm toward the **Starborn Maw**, the hunger that broke the sky. At the end the player reforges the Vessel, this time to give the stolen light back.

**Pillars**
1. **Wonder first, dread later.** Each realm is darker and stranger than the one before.
2. **Every tier opens the next.** You need each realm's gear to harvest the next realm's ore and to beat its boss.
3. **Server-first.** Everything is event-driven or runs on staggered intervals. State is stored per player or per entity. Bosses scale with the number of players.

**Palette**

| Realm | Primary | Secondary | Accent | Mood |
|---|---|---|---|---|
| Overworld touches | `#E9D8A6` sandstone gold | `#8FC8F0` sky blue | `#FFF8E6` star white | Curiosity |
| The Skyshards | `#F3DFA2` pale gold | `#9FD3FF` sky blue | `#FFFFFF` cloud | Wonder |
| The Underglow | `#3FE0D0` teal | `#7A3FD0` violet | `#0F3B44` deep teal | Unease |
| The Hollow Throne | `#000000` void | `#FFFFFF` white | `#E8E6FF` starlight | Dread, awe |

---

## 1. Technical foundation

### 1.1 Versions used (checked 29 Nov 2026)

| Item | Value | How it was verified |
|---|---|---|
| Target game | **Bedrock 26.60** (feature release, 27 Oct 2026). Latest hotfix **26.66** (18 Nov 2026) | npm release tags for the script modules (`2.12.0-beta.1.26.66-stable`) and Minecraft Wiki listings |
| Manifest `format_version` | **3** | bedrock.dev project-setup guide (updated 25 Nov 2026) |
| `min_engine_version` | **"1.26.60"** | Same guide; matches the 26.60 release line |
| `@minecraft/server` | **2.11.0** (stable, shipped with 26.60) | `npm view` shows `latest` = 2.11.0, published 27 Oct 2026 |
| `@minecraft/server-ui` | **2.3.0** (stable) | `npm view` shows `latest` = 2.3.0, published 27 Oct 2026 |
| Dimension / biome JSON | `format_version` **"1.26.60"** | bedrock.dev Dimensions and Biomes pages |
| Client biome JSON | **"1.26.60"** (page requires 1.21.130 or newer) | bedrock.dev Client Biomes page |
| Block / item / entity JSON | Set per file in Phase 2 against the 26.60 schema | n/a |

Every script API this design relies on is present in the **stable** 2.11.0 typings: `DimensionRegistry`, `DimensionTypes`, `world.tickingAreaManager`, `CustomCommandRegistry`, block/item custom components, `world.beforeEvents.entityHurt` (damage can be changed or cancelled), `playerButtonInput`, `playerDimensionChange`, the player fog stack (`player.fogSettings`), per-player music, `Camera`, `inputPermissions`, item dynamic properties and `system.runJob`. The Phase 1 scripts are type-checked against those typings (`npm run typecheck`).

### 1.2 Custom dimensions: the decision

**Bedrock 26.60 supports data-driven custom dimensions, so Shattered Sky uses them.** Each realm is a real dimension (`shsky:skyshards`, `shsky:underglow`, `shsky:hollow_throne`) defined in `BP/dimensions/*.json`. I did not use the reserved-region simulation.

| Bedrock provides | Shattered Sky builds on top |
|---|---|
| A separate dimension per realm that persists with the world and is listed in `DimensionTypes` | Realm registry, per-player return points, realm enter/exit hooks (`playerDimensionChange`) |
| **Void generator only**: no terrain, features or structures are generated | A **script terrain generator**: a chunk queue around players in realm dimensions, deterministic seeded noise, column fills with `fillBlocks`, structures placed with `structureManager.place`, ore veins and decorations placed with `placeFeature`. A hidden marker block at each chunk's minimum Y records that the chunk is generated, so nothing extra is stored |
| `minecraft:default_biome` (custom biomes allowed) | One realm biome each. It sets sky colour, base fog, water tint (used for star-sap), music, ambient loops and mob-spawn tags |
| No portal or command support for entering custom dimensions | Custom portal blocks. Script checks each player's feet every 10 ticks and teleports with `Entity.teleport({ dimension })` |
| Ticking areas from script (stable in 2.11.0) | Destination chunks are pre-loaded and the landing is built **before** the player arrives. A Slow Falling fallback is already coded |

**Zones inside a realm.** A dimension has one default biome and there is no script API to set biomes, so the three zones in each realm are produced by script:
- A noise zone map, so borders look natural rather than like rings.
- A per-player fog-stack swap when the player crosses a zone border (`player.fogSettings.push/remove`, only on change).
- Zone-specific surface blocks (for example, Stormslate exists only in Storm Reef), so spawn rules can target zones through `minecraft:spawns_on_block_filter`.
- Scripted ambience and particles.

**Realm bounds.** Realms are finite: Skyshards radius 4,000 blocks, Underglow and Hollow Throne radius 3,000. Finite realms keep world size and generation cost bounded on servers. Boss pockets (Threshold, Dying Star) sit outside those bounds at fixed coordinates.

**Fallback if your platform rejects custom dimensions.** Phase 1 tests this. The fallback is the reserved-region plan: a dedicated band of the Overworld far from spawn (|x| > 1,000,000), with the same generator and per-realm fog, music and camera applied by script. Everything above the dimension layer (realm registry, generator, zones) is written to work in either mode, so switching costs little.

### 1.3 Experimental toggles

**None are planned.** Features with any doubt:

| Feature | Status in 26.60 | Our use / fallback |
|---|---|---|
| Custom dimensions (JSON, default height) | Documented with no toggle | Verified by the Phase 1 smoke test. Fallback: §1.2 reserved region |
| Dimension height outside −64..320 | Sources disagree; the 26.50 notes put the full range behind a toggle | **Not used.** All realms stay in the default range |
| Script ticking areas | Stable in 2.11.0 typings (a wiki tip still says beta) | Used for landings; the Slow Falling fallback is coded |
| Custom biomes + client biomes | Stable, documented | Realm atmosphere |
| Jigsaw structures (Overworld Fallen Shrine) | Documented, no toggle | Fallback: structure-template feature + feature rule |
| Brewing custom elixirs | **Unverified** for custom items | Phase 2 checks. Fallback: crafted elixirs (drinkable items with scripted effects) |
| Smithing upgrades keeping enchantments on custom items | **Unverified** | Phase 2/5 check. Fallback: a Lumenari Forge block that upgrades through script and copies enchantments and dynamic properties |

### 1.4 Performance and multiplayer rules

| Rule | Implementation |
|---|---|
| No per-tick world scans | No `getEntities()` over the whole world. Scripted mobs and bosses are tracked in sets fed by `entitySpawn` / `entityLoad` / `entityRemove` |
| Staggered intervals | Realm checks every 10 ticks, only for players in that realm. Set bonuses every 20 ticks. Darkness meter every 10 ticks (Underglow only). Void Hunger every 40 ticks (Hollow Throne only). Meteor roll once per in-game night |
| Generation budget | `system.runJob` generator yields every ~64 columns. Generation radius 4 chunks per player, deduplicated across players. Only loaded chunks are touched |
| Block ticking | Only Updraft Vents, Rotbloom Tiles and Collapsing Platforms tick, on long random intervals |
| No fragile global state | Player state lives in player dynamic properties. Boss state lives on the boss entity. In-memory maps are keyed by `player.id` and cleared on `playerLeave` |
| Boss multiplayer scaling | Players inside the arena are counted at summon and on each phase change (scaling only goes up). Health uses component groups (×1.0 / 1.6 / 2.1 / 2.5 / 2.8 for 1 / 2 / 3 / 4 / 5+ players). Adds scale +1 per extra player. Drops are rolled **per participant** |
| BDS and Realms | Only stable modules, no `beta`, no editor or debug APIs. Custom commands require operator permission and cheats |

### 1.5 Impossible or limited in Bedrock, and the closest workable version

| Requested | Bedrock reality | What Shattered Sky does |
|---|---|---|
| Terrain in custom dimensions | Void generator only | Script terrain generator (§1.2). **Limit:** players flying very fast can briefly see ungenerated chunks pop in |
| Biomes per zone | One biome per custom dimension; no biome setter | Fog swaps, zone surface blocks, ambience (§1.2). Sky colour is per realm, not per zone |
| Time lock per realm | World time is global | Underglow is fully roofed. Hollow Throne has a black sky colour and dense fog. Skyshards keeps the day/night cycle (nights are "starlit hours" when Sunmoths glow). Phase 1 test checks whether the sun and moon render in void dimensions |
| True inverted gravity | No gravity API; the camera can't turn upside down | "Fall upward" using tuned Levitation onto ceiling platforms built as floors, Slow Falling on landing, and a camera fade and shake at each flip |
| Custom fluid (star-sap) | Custom fluids are not supported | Vanilla water tinted teal by the realm biome, glowing Sapstone riverbeds and sap particles |
| Gliding without an elytra | No glide API | Wind Crystal = Slow Falling plus a push in the look direction every 5 ticks |
| Coloured boss bars | Boss bar colour is fixed | Boss name, music and fog carry each boss's identity |
| Trinket slots | No accessory slots | Trinkets work from the **hotbar** (first 2 count) |
| Custom potion effects in the brewing stand | Custom effects can't be registered | Elixirs: drinkable items whose effects are scripted |
| Entities emitting light | Entities can't emit block light | Emissive textures. Bosses carry a script-moved light block (2 updates/s) |
| Parrot-style shoulder perch for Stormhawk | Hardcoded to parrots | Stormhawk hover-follows its owner |
| Original music | Can't be authored in code | Sound definitions point to vanilla tracks as placeholders, with named OGG slots for a composer |
| Hand-made `.mcstructure` files | Binary NBT | A Python tool compiles text blueprints into `.mcstructure`, so structures stay source-controlled |
| Tool-gated block drops | Custom blocks can't declare a required tool. Silk Touch always drops the block, and explosions drop nothing | `match_tool` loot conditions on our tier tags. Script adds Fortune, ore XP and wrong-tool hints. Attuned ores have no smelting recipe, so Silk Touch can't skip the gate |
| Armor above netherite | Armor points cap at 20 | Higher tiers add **script damage reduction** (`beforeEvents.entityHurt`), more durability and set bonuses |
| End credits | No credits API | Camera sequence, title cards and the journal epilogue |
| Healing the Overworld sky | Vanilla sky can't be repainted per world by script | Before victory: a faint "cracked sky" fog tint and aurora-crack particles at night for Overworld players who have found a Sky Fragment. After victory these stop for everyone and a starfall celebration plays. Vanilla client biomes are not overridden, for compatibility with other packs |

---

## 2. Lore thread

| Chapter (Journal) | Where it unlocks | What the player learns |
|---|---|---|
| I. A Piece of the Sky | First Sky Fragment | Sky Fragments are pieces of a broken sky. Gateways of Sunstone once reached a city above the clouds |
| II. The People of Light | Arrival Plaza, Sky Temple | The Lumenari: navigators, chime-singers and whale-riders who lived on floating isles |
| III. The Vessel | Wind Spire, Echo of the Archivist | Their great work: a vessel to bottle starlight as endless power |
| IV. The Storm Warden | Tempest Colossus defeated | The Colossus was built to hold the broken sky together. Its fall opens the way down |
| V. Where the Light Went | Underglow, Echo of the Gardener | Spilled starlight seeped below and rotted. The fungus learned to eat light, and its queen grew vast |
| VI. The Last Vigil | Gravekeeper of Light defeated | The last Lumenari sealed the Maw behind the Hollow Gate and stood guard until only light was left of them |
| VII. What Waits | Hollow Throne, Echo of the Astronomer | The star they caught was a mouth. It ate their sky, and it is still hungry |
| VIII. The Sky Remembers | Starborn Maw defeated | The Vessel is reforged to release the light, not to bottle it. The sky heals |

Three **Echoes of a Lumenari** (one per realm) give quests and voice the lore. Their reward, the **Lumenari Echo**, is required for the Star Vessel, so the lore is part of the critical path without blocking exploration.

---

## 3. Realms

### 3.1 The Skyshards (early-mid game)

| Field | Design |
|---|---|
| Entry | **Sunstone Brick portal frame**, 4 wide × 5 tall (corners optional, 2 × 3 opening), either orientation. Using a **Sky Fragment** on the frame consumes it and fills the opening with `shsky:skyshards_portal`. Standing in the portal for 3 s takes you to the **Arrival Plaza** (0, 121, 0). The plaza's return portal sends each player back to the frame they used, stored per player |
| Terrain | Floating islands between Y 60 and 220 over a bottomless **golden haze** (fog layer below Y 40). Islands have flat meadow tops and tapered hanging-rock undersides, 8–80 blocks across. Ruined Lumenari bridges link islands near structures |
| Haze rule | Falling below Y 30 fades the screen to gold and returns you to the portal you arrived through (or the plaza). You take 40% of max health, clamped so it is never lethal (via `beforeEvents.entityHurt`), plus Slow Falling for 6 s. A 3 s cooldown prevents loops |
| Zones | **Gilded Isles** (around spawn, roughly 0–700 blocks): Skygrass meadows, Goldwood trees, Skyblooms, Cloudberry bushes, wind chimes, gentle. **Shattered Spires** (roughly 700–1,600 plus noise patches): broken towers and rock needles up to Y 220, Updraft Vents, Gale Wisps, Wind Spires. **Storm Reef** (beyond 1,600 plus noise "reefs"): dark Stormslate islands, lightning on Charged Stormslate spikes, Stormglass |
| Sky / fog | Sky `#9FD3FF`. Base fog: warm gold `#F3DFA2`, long distance. Spires: `#DDE9F7`, clearer. Storm Reef: `#5B6A8A`, short distance |
| Ambience | Loop: soft wind with distant chimes. Mood: whale song (Gilded Isles), thunder rumble (Storm Reef). Particles: drifting gold motes, Skybloom petals, static sparks in Storm Reef |
| Unique blocks | Skystone family, Skygrass, Sky Soil, Goldwood set, Cloudfluff (bouncy, cancels fall damage), Updraft Vent, Wind Chime, Sky Lantern, Skybloom, Cloudberry Bush, Sunmoth Hive, Aurium Ore, Stormslate, Charged Stormslate, Stormglass Ore, Storm Infuser, Crumbling Skystone (arena), Tempest Altar |
| Mechanics | **Updraft columns:** Updraft Vents project a 12–24 block column. Entities inside get Levitation II (refreshed every 10 ticks); sneak to sink. **Wind Crystals:** 6 s glide, 3 charges, recharged by standing in an updraft |
| Native mobs | Skywhale, Gale Wisp, Shardling, Lumenari Sentinel, Stormhawk, Sunmoth |
| Structures | Arrival Plaza, Sky Temple, Wind Spire, Sky Vault (dungeon), Tempest Arena |
| Hazards | The haze. Lateral gust events near Spires. Lightning in Storm Reef (random strikes near players every 6–20 s; avoided under cover or with Eye of the Tempest) |
| Reasons to return | Aurium and Stormglass, Storm Charges, Skywhale travel and Drift Scales, Sunhoney, recharging Wind Crystals, Tempest rematches (Storm Core, Eye of the Tempest), Echo of the Archivist |

### 3.2 The Underglow (mid-late game)

| Field | Design |
|---|---|
| Entry | The **Underglow Rift** opens at the centre of the Tempest Arena when the Colossus dies. It is permanent; a world flag lets the arena rebuild it if broken. Dropping into it takes you to the **Rift Landing** (0, 65, 0) in Lumen Forest. A Rift Anchor there returns you to the arena |
| Terrain | One enclosed cavern. Umbral bedrock floor Y 0–10, rolling cavern floor Y 30–70, ceiling Y 110–150 with hanging spires, giant pillars from floor to ceiling. Star-sap rivers (teal-tinted water) run along noise valleys over glowing Sapstone. No sky anywhere |
| Zones | **Lumen Forest** (hub ring): giant Glowcap mushrooms, Glowmoss, Myco Villages. **Rotbloom Marsh**: shallow sap pools, Rotted Umbral Stone, slowly spreading Rotbloom Tiles, Rotsteel, Spore Warrens, the Rot Heart. **Crystal Hollows**: huge geodes, Glimmerite clusters, Echo Crystals that ring when you walk near them, Echo Stalkers, the Great Sunken Observatory |
| Sky / fog | Sky `#0A1A22` (never visible). Base fog: teal `#0F3B44`, 24–80 blocks. Marsh: violet `#3A1F4A`, thicker. Hollows: deep blue `#102040` |
| Ambience | Loop: dripping and a low hum. Mood: distant echoes. Hollows: crystal chimes. Marsh: wet squelch and spore pops. Particles: teal spores (forest), violet spores (marsh), glints (hollows) |
| Unique blocks | Umbral Stone family, Glowmoss, Myco Soil, Glowcap Stem / Cap / small Glowcap, Sapstone, Glimmerite Ore / Cluster / Block / Bricks, Rotted Umbral Stone, Rotbloom Tile, Rot Spore Pod, Rotsteel Ore / Block / Grate, Lumen Lantern, Echo Crystal, Heartroot |
| Mechanics | **Darkness meter (0–100)**, sampled every 10 ticks at head height: light ≥ 10 → −6; 6–9 → 0; 1–5 → +2; 0 → +4 (about 25 s from empty to full in total darkness). Within 8 blocks of a **Lumen Lantern** it resets to 0 and stays there. At 50: Slowness I. At 75: adds Weakness I and whispers. At 100: Darkness effect and Wither I pulses until the meter drops below 90. Shown as a glyph bar on the actionbar, only in the Underglow. Immune: Glimmerite set, Elixir of Lumen. **Corruption:** Rotbloom Tiles convert one neighbouring natural block every 3–5 min and stop within 8 blocks of a Lumen Lantern. Standing on a tile: Poison I for 3 s |
| Native mobs | Glowcap Crawler, Lanternfish, Rotbloom Shambler, Rotling, Echo Stalker, Crystal Mite, Myco-Merchant |
| Structures | Rift Landing, Myco Village, Sunken Observatory (the Great one holds the Hollow Gate), Spore Warren (dungeon), Rot Heart (arena) |
| Hazards | Darkness meter, corruption, Echo Stalkers (hunt by sound), sap currents |
| Reasons to return | Glimmerite and Rotsteel, Myco-Merchant trades, Lanternfish, Echo Membranes, Mother Rotbloom rematches (Spore Ward), Echo of the Gardener, Lumen Lanterns for the Hollow Throne |

### 3.3 The Hollow Throne (endgame)

| Field | Design |
|---|---|
| Entry | The **Hollow Gate** in the Great Sunken Observatory is a ring frame with three sockets. Insert the **Storm Core** and **Rot Core** and the **Gravekeeper of Light** wakes, pulling everyone within 16 blocks into the Threshold arena. Defeat it, insert the **Light Core** it drops, and the gate becomes a permanent portal to the **Starfall Landing** (0, 129, 700). See §12, decision 1 |
| Terrain | Black void with drifting star dust. Platforms of Voidstone and glowing Starstone. Huge chunks of the Overworld (dirt, stone, trees, even houses) hang frozen mid-fall at odd angles. Inverted Bastions hang upside down. The **Throne Citadel** at the centre (0, 120, 0) is visible from far away |
| Zones | **Starfall Expanse** (outer): sparse platforms, Overworld fragments, Starling Swarms, Void Drifters. **Inverted Bastions** (middle ring): upside-down fortresses, gravity flip pads, collapsing platforms, Fractured Knights, Gravity Wardens. **Throne Citadel** (centre): final dungeon and the Starwell |
| Sky / fog | Sky `#000000`. Fog: black-violet `#07040F` with white star specks. Citadel: pale `#E8E6FF` glare |
| Ambience | Loop: deep sub-bass drone. Mood: Lumenari whispers. Citadel: choir pad. Particles: star dust, sparks falling off fragments |
| Unique blocks | Voidstone family, Starstone (light 12), Voidglass Ore / Block, Gravity Pad, Collapsing Platform, Throne Starwell, Dying Star Plasma |
| Mechanics | **Gravity flip pads:** stepping on one puts you in the inverted state for 8 s or until the next pad. You fall upward onto ceilings (tuned Levitation), then get Slow Falling on exit; the screen fades and shakes at the flip. **Inverted zones** inside Bastions force the state. **Collapsing platforms** crack 1 s after you step on them, vanish for 6 s, then rebuild. **Void Hunger:** −1 HP every 2 s unless you wear a full Voidglass or Starforged set, hold a **Star Anchor**, or have a Void Ration or Elixir of Anchoring active (a lit Lumen Lantern within 6 blocks halves the rate). **Void falls below Y −32 are lethal**; the Star Anchor saves you once every 5 min |
| Native mobs | Void Drifter, Fractured Knight, Starling Swarm, Gravity Warden, Rift Leech, Echo of a Lumenari |
| Structures | Starfall Landing, Starfall Wreck (dungeon), Inverted Bastion, Throne Citadel, Threshold (Gravekeeper pocket), Dying Star (Maw pocket) |
| Hazards | Void Hunger, void falls, flips, collapsing platforms, invisible Drifters |
| Reasons to return | Voidglass, Void Upgrade Templates, Starheart farming (Maw rematches), Echo of the Astronomer, Starforged upgrades, journal completion |

---

## 4. Ores and materials

### 4.1 Ores

"Aurium-tier pickaxe" means any pickaxe tagged `shsky:attuned_aurium`, which is Aurium or any later Shattered Sky pickaxe. **Vanilla pickaxes break these ores and get no drop**, enforced with a `match_tool` loot condition. This keeps every realm's gear necessary for the next realm (§9.2).

| Material | Realm / zone | Y range | Vein | Rarity | Tool needed | Drops | Smelting | Uses | Texture direction |
|---|---|---|---|---|---|---|---|---|---|
| **Sky Fragment** | Overworld mountains (meadow, grove, snowy slopes, jagged / frozen / stony peaks), prefers air-exposed faces. End: outer-island cliffs. Also Fallen Shrine archaeology and meteor events | OW 110–256 (stone). End 30–70 (end stone) | 1–2 | OW ~1 per 4 mountain chunks. End ~1 per 6 chunks | Iron pickaxe+ | Sky Fragment ×1 (Fortune +0–1) | — | Portal ignition, Realm Compass, Star Vessel, Heart of the Sky | Stone split by a crack of pale-blue sky glass with one white star pixel. End variant: violet rim |
| **Aurium** | Skyshards, all zones, inside island cores; surface veins in Gilded Isles | 60–220 | 4–8 | ~1.25 × iron | Iron pickaxe+ | Raw Aurium ×1 (Fortune) | Aurium Ingot (furnace or blast furnace, 1.0 XP) | Aurium gear, Wind Crystal, Sky Lantern, Storm Sigil, Refined Glimmerite | Skystone with gold-white flecks and a sky-blue glint |
| **Stormglass** | Skyshards, **Storm Reef only**; densest in Charged Stormslate spikes | 90–220 | 2–4 | ~1.5 × diamond inside the Reef | Aurium-tier pickaxe | Stormglass Shard ×1–2 (Fortune) | — | Stormcaller Spear, Storm Sigil, Storm Charges, Zephyr Fan, Storm Draught | Dark slate with electric-blue crystal and a white-violet core; 4-frame flicker |
| **Glimmerite** | Underglow: Crystal Hollows geodes, Lumen Forest walls | 10–100 | 3–6 (geodes 10–20) | ~2 × diamond in the Hollows | Aurium-tier pickaxe | Glimmerite Shard ×1–2 (Fortune); clusters ×1–4 | — (4 Shards + 1 Aurium Ingot → **Refined Glimmerite**) | Glimmerite gear, Lumen Lantern, Lumen Bow, Prism Hammer | Umbral stone with teal hexagonal crystals. Ore light 4, block light 12 |
| **Rotsteel** | Underglow: **Rotbloom Marsh only** | 5–50 | 3–5 | ~0.8 × iron | Aurium-tier pickaxe | Raw Rotsteel ×1 (Fortune) | Rotsteel Ingot (blast furnace twice as fast) | Rotsteel weapons and tools, Rotfang Scythe, Rotsteel Grate | Rotted stone with dull green-purple metal veins |
| **Voidglass** | Hollow Throne: Starfall Expanse platforms, Inverted Bastion walls | 0–250 | 1–3 | ~1.2 × ancient debris | Glimmerite-tier pickaxe (`shsky:attuned_glimmerite`) | Voidglass Shard ×1 (no Fortune) | — (3 Shards + 1 Refined Glimmerite → **Voidglass Plate**) | Voidglass upgrades, Hollow Lance, Star Anchor, Star Vessel | Black glassy crystal with white star specks and a white edge glow, on Voidstone |
| **Starheart** | **Boss drop only:** Starborn Maw (1 per participant, guaranteed); Gravekeeper (10%) | — | — | — | — | Starheart → 3 **Starheart Shards** (crafting) | — | Starforged upgrades (1 Shard each), Starbreaker Greatsword, Heart of the Sky | Pulsing white-gold star in a cracked violet shell (animated) |

### 4.2 Mob and boss materials

| Material | Source | Main uses |
|---|---|---|
| Sky Dust | Shard Wraith, peaceful starfall after the ending | 9 → 1 Sky Fragment |
| Wind Essence | Gale Wisp | Wind Crystal, Zephyr Fan, Elixir of Updraft |
| Storm Feather | Stormhawk | Stormcaller Spear, Zephyr Fan |
| Sunmoth Silk | Sunmoth | Featherfall Charm, Skywhale Harness, Zephyr Fan |
| Drift Scale | Shed by Skywhales every ~10 min (never needs a kill) | Echo of the Archivist quest, Sky Lantern |
| Sentinel Core | Lumenari Sentinel | Realm Compass |
| Glowcap Spores | Glowcap Crawler, small Glowcaps | Lumen Lantern, Glowcap Stew, Withered Lumen Seed |
| Rot Spore | Rotbloom Shambler, Rotling | Withered Lumen Seed, Rotfang Scythe |
| Echo Membrane | Echo Stalker | Lumen Bow (string) |
| Mite Chitin | Crystal Mite | Prism Hammer handle, Lumen Lantern frame |
| Void Essence | Void Drifter | Void Ration, Elixir of Anchoring |
| Fractured Plate | Fractured Knight | Duplicating Void Upgrade Templates |
| Starling Dust | Starling Swarm | Void Ration |
| Gravity Core | Gravity Warden | Star Anchor, Hollow Lance |
| Lumenari Echo | Echo quest rewards (×3) | Star Vessel |
| Storm Core / Rot Core / Light Core | Tempest Colossus / Mother Rotbloom / Gravekeeper | Hollow Gate sockets |

### 4.3 Building block families

| Family | Blocks |
|---|---|
| Sunstone | Sunstone Bricks, Stairs, Slab, Wall, Chiseled Sunstone |
| Skystone | Skystone, Cobbled / Polished Skystone, Skystone Bricks, each with Stairs / Slab / Wall |
| Goldwood | Log, Stripped Log, Planks, Stairs, Slab, Leaves (Sapling arrives in Phase 3 with tree generation) |
| Aurium | Raw Aurium Block, Block of Aurium, Aurium Bricks + Stairs / Slab / Wall |
| Stormslate | Stormslate, Charged Stormslate, Block of Stormglass |
| Umbral | Umbral Stone, Cobbled / Polished Umbral Stone, Umbral Bricks, each with Stairs / Slab / Wall |
| Glimmerite | Block of Glimmerite, Glimmerite Bricks + Stairs / Slab / Wall (both glow) |
| Rotsteel | Raw Rotsteel Block, Block of Rotsteel, Rotsteel Grate |
| Voidstone | Voidstone, Polished Voidstone, Voidstone Bricks, each with Stairs / Slab / Wall; Starstone |
| Voidglass | Block of Voidglass |

---

## 5. Gear and items

### 5.1 Tool tiers

Damage is the tooltip "Attack Damage". Vanilla rows are references.

| Tier | Harvest level | Durability | Mining speed | Sword | Axe | Enchantability | Repair | Tier passive |
|---|---|---|---|---|---|---|---|---|
| Iron *(vanilla)* | iron | 250 | 6 | 7 | 6 | 14 | Iron Ingot | — |
| **Aurium** | iron + `attuned_aurium` | 640 | **10** | 7 | 6 | 18 | Aurium Ingot | *Tailwind:* hits grant Speed I for 2 s; tools mine 15% faster in the Skyshards |
| Diamond *(vanilla)* | diamond | 1561 | 8 | 8 | 7 | 10 | Diamond | — |
| **Glimmerite** | diamond + `attuned_glimmerite` | 1800 | 9 | 8 | 7 | 12 | Refined Glimmerite | *Lumen Edge:* +30% damage against rot-family mobs and against targets standing in light ≤ 4 |
| **Rotsteel** (side branch) | diamond | 1400 | 9 | 9 | 8 | 10 | Rotsteel Ingot | *Rot* (§5.4) |
| Netherite *(vanilla)* | netherite | 2031 | 9 | 9 | 8 | 15 | Netherite Ingot | — |
| **Voidglass** | netherite + `attuned_void` | 2600 | 10 | 10 | 9 | 15 | Voidglass Plate | *Void Edge:* 15% of each hit ignores armor |
| **Starforged** | netherite + all | 3600 | 12 | 12 | 11 | 18 | Starheart Shard | Void Edge, plus *Starfall:* critical hits release a star shard (+4 damage, 2-block radius), 3 s internal cooldown |

Each tier has a sword, pickaxe, axe, shovel and hoe. Rotsteel has a sword, pickaxe and axe, plus the Rotfang Scythe.

### 5.2 Armor tiers and set bonuses

Vanilla armor math applies first, then the set's **script damage reduction** (DR). Points are helmet / chest / legs / boots.

| Tier | Points | Total | Durability (H / C / L / B) | Set DR | Enchant. | Full-set bonus (4/4) | Partial |
|---|---|---|---|---|---|---|---|
| Iron *(vanilla)* | 2/6/5/2 | 15 | 165/240/225/195 | — | 9 | — | — |
| **Aurium** | 2/7/5/2 | 16 | 240/350/330/285 | — | 18 | *Featherstep:* sneaking while airborne gives Slow Falling (refreshed while held) and no fall damage | — |
| Diamond *(vanilla)* | 3/8/6/3 | 20 | 363/528/495/429 | — | 10 | — | — |
| **Glimmerite** | 3/8/6/3 | 20 | 390/570/535/465 | 6% | 12 | *Lumensight:* permanent Night Vision (refreshed before it flickers), Darkness meter immunity, immunity to the vanilla Darkness effect | — |
| Netherite *(vanilla)* | 3/8/6/3 | 20 | 407/592/555/481 | — | 15 | (vanilla toughness and knockback resistance) | — |
| **Voidglass** | 3/8/6/3 | 20 | 450/650/610/530 | 15% | 15 | *Voidwalker:* Void Hunger immunity. **Void Dash:** press Jump in mid-air to dash 6 blocks where you look (4 s cooldown, 6 ticks of damage immunity) | 2–3 pieces: Void Hunger halved |
| **Starforged** | 3/8/6/3 | 20 | 520/760/710/615 | 25% | 18 | All Voidglass bonuses + *Second Dawn:* a killing blow leaves you at 1 HP with Regeneration III for 4 s, once every 10 min | As Voidglass |

### 5.3 Unique weapons (7)

| Weapon | Unlock | Recipe (summary) | Damage | Durability | Passive | Active ability | Cooldown |
|---|---|---|---|---|---|---|---|
| **Stormcaller Spear** | Skyshards | 2 Stormglass, 1 Aurium Ingot, 2 Storm Feather | 8 melee / 10 thrown | 900 | Hold use to charge, release to throw; returns to the thrower after a hit or 3 s | Thrown hits call a static burst (6 damage, radius 2; real lightning only in Storm Reef). **Sneak-use: Tempest Call**, 3 strikes in a line ahead | Tempest Call 30 s |
| **Zephyr Fan** | Skyshards | 3 Wind Essence, 2 Sunmoth Silk, 2 Goldwood sticks | 4 | 400 | — | **Use: Gust** — 5-block, 70° cone of knockback that puts out fire. **Sneak-use: Updraft** — launches you 8 blocks up, then Slow Falling 3 s | 1.5 s / 8 s |
| **Lumen Bow** | Underglow | 3 Echo Membrane, 3 Refined Glimmerite | 9 (full charge) | 900 | Fires Lumen Arrows (normal arrows as ammo). Impacts leave light 15 for 30 s and reset the Darkness meter for players within 6. A full charge pierces 2 targets | **Sneak-use: Flare** — lights a 16-block radius for 20 s | 25 s |
| **Rotfang Scythe** | Underglow | 3 Rotsteel Ingot, 2 Rot Spore, 2 sticks | 10 | 1200 | *Reap:* every hit also deals 60% to enemies in a 100° arc within 3.5 blocks. Builds Rot twice as fast | **Sneak-use: Harvest** — spends all Rot: heals 1 HP per 10% Rot and deals Rot% × 0.2 damage in a 4-block radius | 12 s |
| **Prism Hammer** | Underglow | Block of Glimmerite, 2 Refined Glimmerite, 2 Mite Chitin | 9 (diamond-tier pickaxe, speed 6) | 1600 | Mines 3×3 (sneak to mine one block) | **Sneak-use on ground: Prism Slam** — knock-up in a 5-block radius, 8 damage, Slowness II for 3 s | 15 s |
| **Hollow Lance** | Hollow Throne | 3 Voidglass Plate, Gravity Core, Refined Glimmerite | 11 | 2200 | — | **Hold and release: Void Lunge** — dash 8 blocks, dealing 14 damage and dragging enemies along the line | 6 s |
| **Starbreaker Greatsword** | Post-game | 2 Voidglass Plate, 1 Starheart, Block of Voidglass | 14 | 3200 | Every 4th consecutive hit sends out a star-shard wave (6-block cone, 8 damage) | **Sneak-use: Supernova** — charge 1.5 s (slowed), then a 6-block blast for 20 damage that launches enemies | 25 s |

### 5.4 Upgrade systems

| System | How it works |
|---|---|
| **Storm Charges** (lightning-themed, enchantment-like) | A **Storm Infuser** block opens a form UI and applies one Charge per item for Stormglass plus XP levels. The Charge is stored as an item dynamic property and shown as a lore line. **Static** (weapons): 15% chance to chain-zap 2 nearby enemies for 3. **Thunderclap** (weapons): falling critical hits call a mini-strike (10 s cooldown). **Galvanic** (tools): Haste I while held in rain or the Storm Reef. **Grounded** (armor): lightning immunity and 10% DR against lightning and electric sources |
| **Rot** (Rotsteel risk and reward) | A 0–100% meter, shown on the actionbar while holding Rotsteel. +8% per Rotsteel hit (+16% with the scythe). Decays −2%/s after 5 s without hitting, twice as fast in bright light or near a Lumen Lantern. Damage bonus +0.5% per 1% Rot (up to +50%). At 100%, **Rot Burst**: Wither II for 5 s, Hunger II for 10 s, then the meter resets |
| **Smithing upgrades** | Glimmerite piece + **Void Upgrade Template** + Voidglass Plate → Voidglass piece. Voidglass piece + Void Upgrade Template + Starheart Shard → Starforged piece. Templates are found in Inverted Bastions and duplicated with 7 Voidstone + 1 Fractured Plate + the template. If smithing drops enchantments on custom items, the **Lumenari Forge** block does the same upgrade by script and keeps them (§1.3) |

### 5.5 Utility items

| Item | Recipe / source | Function |
|---|---|---|
| **Wind Crystal** | 4 Wind Essence + 1 Aurium Ingot | 6 s glide. 3 charges shown as durability. Stand in an updraft to recharge (1 charge every 2 s) |
| **Lumen Lantern** | 1 Glimmerite Shard + 4 Glowcap Spores + 2 Mite Chitin + 1 Iron Ingot → 2 | Placeable, light 15. Resets the Darkness meter within 8 blocks, stops Rotbloom spread within 8, halves Void Hunger within 6 |
| **Star Anchor** | Gravity Core + 2 Voidglass Plate + 2 Refined Glimmerite | Held in either hand: Void Hunger immunity and gravity-pad immunity. Saves you from a void fall once every 5 min |
| **Realm Compass** | Sky Fragment + Sentinel Core + 4 Aurium Ingot | While held, the actionbar shows an arrow and distance to the nearest structure of the selected type in the current realm. Structure sites come from a deterministic grid, so no search is needed. Sneak-use cycles the type. In the Overworld it points to your last portal or the last meteor crater |
| **Lumenari Journal** | Given on your first Sky Fragment; craftable (Book + Sunmoth Silk) | Form UI with Chapters, Milestones (with progress), Bestiary and Realm Notes. Per player |
| **Skywhale Harness** | 3 Sunmoth Silk + 3 Leather + 2 Aurium Ingot + 1 Goldwood Planks | Put on a calmed Skywhale to ride it (4 seats) |
| **Storm Sigil** | 4 Stormglass + Block of Aurium + Wind Crystal | Summons the Tempest Colossus at the Tempest Altar |
| **Withered Lumen Seed** | 4 Rot Spore + 4 Glowcap Spores + 1 Refined Glimmerite | Planted in the Heartroot, summons Mother Rotbloom |
| **Star Vessel** | 4 Voidglass Plate + 3 Lumenari Echo + 1 Sky Fragment + 1 Glass | Used at the Throne Starwell, summons the Starborn Maw |

### 5.6 Food

| Food | Source | Hunger / saturation | Effect |
|---|---|---|---|
| Cloudberry | Cloudberry Bush (Gilded Isles) | 2 / 1.2 | Slow Falling 2 s |
| Sunhoney Bottle | Sunmoth Hive + Glass Bottle | 6 / 1.2 | Cures Poison, Slow Falling 10 s |
| Sky Pie | 3 Cloudberry + Sunhoney Bottle + Egg + Sugar | 8 / 4.8 | — |
| Glowcap Stew | 3 Glowcap + Bowl | 6 / 7.2 | Night Vision 30 s, Darkness meter −20 |
| Raw / Cooked Lanternfish | Lanternfish | 2 / 0.4 · 6 / 9.6 | Cooked: Darkness meter −10 |
| Star-Sap Tonic | Glass Bottle + Glowcap Spores + Glimmerite Shard | 0, always drinkable | Resets the Darkness meter, Regeneration I 5 s |
| Void Ration | Bread + 2 Starling Dust + Void Essence | 5 / 6.0 | Void Hunger immunity 90 s |

### 5.7 Elixirs

Elixirs are drinkable items. They use the brewing stand if Phase 2 confirms it accepts custom items, otherwise crafting.

| Elixir | Key ingredient | Effect (3 min unless noted) |
|---|---|---|
| Elixir of Updraft | Wind Essence | Slow Falling + Jump Boost II (90 s) |
| Elixir of Lumen | Glimmerite Shard | Darkness meter frozen at 0 |
| Elixir of Anchoring | Void Essence | Void Hunger and gravity-pad immunity |
| Storm Draught | Stormglass Shard | Strength I + lightning immunity |

### 5.8 Trinkets

Trinkets work while in the hotbar; the first two count.

| Trinket | Source | Effect |
|---|---|---|
| **Featherfall Charm** | 4 Sunmoth Silk + Aurium Ingot | No fall damage under 12 blocks; −50% fall damage above |
| **Eye of the Tempest** | Tempest Colossus (guaranteed on each player's first kill, then 20%) | Lightning immunity. When a mob hits you, 15% chance it is struck by static (5 damage) |
| **Spore Ward** | Mother Rotbloom (first kill, then 20%) | Immune to Poison and corruption tiles; Rot decays twice as fast |
| **Lightkeeper's Lens** | Gravekeeper of Light (first kill, then 20%) | Reveals invisible mobs (Glowing). +20% damage to Hollow Throne mobs while you stand in light |
| **Heart of the Sky** | Starheart + 4 Sky Fragment + Block of Glimmerite (post-game) | +4 max health. Regeneration I in Overworld sunlight |

---

## 6. Mobs (21 + 4 bosses)

HP and damage are for Normal difficulty. Damage is in half-hearts. Natural spawns use our realm biome tags plus zone surface blocks. "Scripted" spawns are placed by structures or events.

### 6.1 Skyshards

| Mob | Zone | Type | HP | Dmg | Behaviour and attacks | Drops | Spawning | Look (size, model, texture) |
|---|---|---|---|---|---|---|---|---|
| **Skywhale** | Gilded Isles | Passive, **rideable** | 80 | 0 | Slow sky cruising in pods of 1–2. Feed 3 Cloudberries to calm it, then put on a Skywhale Harness to ride. Flying control via `minecraft:input_air_controlled`, 4 seats. Sheds Drift Scales every ~10 min | Drift Scale (shed; killing it drops nothing special and adds a sad journal line) | Open air above Gilded Isles, max 2 per player area | ~12 × 4 × 5 blocks. Cream whale with gold-leaf barnacles, glowing sky-blue belly, sail-like fins, a tiny garden island on its back |
| **Gale Wisp** | Shattered Spires | Hostile | 14 | 3 + knockback | Darts around updrafts and fires gust projectiles that push players toward edges | Wind Essence 0–2 | Air near Updraft Vents, groups of 1–3 | 0.6 cube. Translucent white-cyan swirl around a gold core, swirl animation |
| **Shardling** | All | Neutral (hostile if hit or if ore is mined nearby) | 30 | 6 | Slow crystal golem. Curls into a ball and rolls at you (1 s shimmer telegraph). Takes −50% damage from arrows | Raw Aurium 1–3; Storm Reef variant: 15% Stormglass Shard | On Skystone or Stormslate, groups of 1–2 | 1.2 tall. Knee-high Skystone golem with pale-gold crystal spikes; Reef variant has blue-violet crystals |
| **Lumenari Sentinel** | Ruins | Hostile guardian | 60 | 9 | Dormant until approached. Lance thrust (0.8 s raise), light pulse, blocks projectiles from the front (cancelled in `beforeEvents.entityHurt`) | Sentinel Core (50%), journal page (first kill) | Scripted, placed by structures | 2.6 tall hollow statue in white stone with gold filigree, glowing blue visor, floating hands |
| **Stormhawk** | Storm Reef | Neutral, **tameable** | 16 | 4 | Dives at targets. Tame with Cloudberries (30%). A tamed hawk follows, attacks its owner's target and stays out of water | Storm Feather 0–2 | On Stormslate, in the air | 0.9 × 0.7. Slate-grey falcon with electric-blue feather tips and crackling eyes |
| **Sunmoth** | Gilded Isles | Passive | 6 | 0 | Pollinates Skyblooms (grows Cloudberries), lives in Sunmoth Hives, drawn to light at night | Sunmoth Silk 0–1 | On Skygrass near Skyblooms, groups of 2–4 | 0.5. Pale-yellow moth, gold-dusted wings, glowing abdomen |

### 6.2 Underglow

| Mob | Zone | Type | HP | Dmg | Behaviour and attacks | Drops | Spawning | Look |
|---|---|---|---|---|---|---|---|---|
| **Glowcap Crawler** | Lumen Forest | Hostile | 20 | 4 | Climbs walls. Spore puff gives Nausea for 4 s | Glowcap Spores 1–2 | Glowmoss and walls, groups of 1–3 | 1.0 × 0.6. Six-legged crawler under a glowing teal mushroom shell |
| **Lanternfish** | Star-sap rivers | Passive | 6 | 0 | Schools in sap water. Can be caught in a water bucket (custom bucket item) | Raw Lanternfish 1 | In water, groups of 3–5 | 0.6. Dark fish with a violet glowing lure (emissive) |
| **Rotbloom Shambler** | Rotbloom Marsh | Hostile | 32 | 6 + Poison I 3 s | Slow. Sometimes leaves a Rotbloom Tile where it walks. Bursts into a spore cloud on death | Rot Spore 1–3; Raw Rotsteel 5% | Rotted Umbral Stone, light ≤ 7 | 2.0 tall humanoid heap of rotting violet fungus |
| **Rotling** | Marsh, boss adds | Hostile | 10 | 3 | Fast, swarms | Rot Spore 0–1 | Marsh (rare); spawned by Brood Pods | 0.6. Rot sprout with a toothed bud |
| **Echo Stalker** | Crystal Hollows | Hostile, elite | 120 | 14 | **Blind; hunts by sound.** Anger builds from footsteps, sprinting, broken blocks and projectiles; sneaking keeps you quiet. Ranged **Echo Shriek** (6 damage, half ignores armor) after a 1 s pulse telegraph. Data-driven anger level plus script sound hooks | Echo Membrane 1–2 | Hollows only, light ≤ 3, at most 1 per 64 blocks | 2.4 tall gaunt eyeless stalker; crystal-studded ribcage that pulses when it hears |
| **Crystal Mite** | Crystal Hollows | Hostile | 8 | 2 | Swarms of 3–6. Eats Glimmerite clusters. Hitting one can knock a shard loose | Mite Chitin 0–1; Glimmerite Shard 10% | Near clusters | 0.4. Teal crystal beetle |
| **Myco-Merchant** | Myco Villages | Passive **trader** | 40 | 0 | Custom trade table (`trading/myco_merchant.json`). Trades Lumen Lanterns, Star-Sap Tonic, Glowcap Stew, Refined Glimmerite, Realm Compass targets and Echo Membranes for Aurium, Sky Fragments, Rot Spores and Drift Scales. Restocks daily | — | Placed by villages | 1.8 tall mushroom person with a violet cap and a satchel of glowing jars |

### 6.3 Hollow Throne

| Mob | Zone | Type | HP | Dmg | Behaviour and attacks | Drops | Spawning | Look |
|---|---|---|---|---|---|---|---|---|
| **Void Drifter** | Starfall Expanse | Hostile flyer | 30 | 7 | Turns invisible when no one looks at it. Its hits double Void Hunger for 10 s | Void Essence 1–2 | Air near platforms | 1.5 tall ragged black-cloth jellyfish with star-dust tendrils |
| **Fractured Knight** | Bastions, Expanse | Hostile | 70 | 11 | Takes 20% less damage. At 0 HP it shatters into 3 shards that re-form after 5 s unless all are hit | Fractured Plate 1–2; Voidglass Shard 10% | Voidstone platforms | 2.2 tall Lumenari knight in cracked black-and-white armor, stars visible in the cracks |
| **Starling Swarm** | Starfall Expanse | Hostile | 20 | 2 per second (contact aura) | One entity drawn as a flock (model cluster plus particles). Weak to sweeps and explosions | Starling Dust 1–3 | Open void | ~2-block cloud of tiny white star-birds |
| **Gravity Warden** | Bastion core rooms | Hostile mini-elite | 150 | 12 | Slams that invert nearby players; pulls them in with a tether (1 s glowing-ring telegraph) | Gravity Core 1; Voidglass Shard 1–2 | 1 per Inverted Bastion | 3.0 tall monolith guardian with orbiting rings |
| **Rift Leech** | Everywhere | Hostile | 12 | 3 | Latches with a lunge. Its hit gives *Leeched* (double Void Hunger for 10 s) | Void Essence 0–1 | Platforms, groups of 2 | 0.5. Black worm with a starry mouth |
| **Echo of a Lumenari** | Major structures in each realm | Passive lore NPC, invulnerable | — | — | Dialogue UI, gives journal chapters and quests. Rewards a Lumenari Echo | — | Scripted, one per realm | Translucent pale-gold humanoid with a star crown, flickering |

### 6.4 Overworld additions

| Mob | Where | Type | HP | Dmg | Behaviour | Drops | Spawning | Look |
|---|---|---|---|---|---|---|---|---|
| **Shard Wraith** | Meteor sites, Fallen Shrines at night | Hostile flyer | 20 | 5 | Swoops; flees from light 12+ | Sky Dust 1–3 | Meteor event, shrines at night | Wispy gold-blue ghost with a crystal mask |
| **Starfallen Revenant** | Meteor craters | Hostile mini-boss | 80 | 8 | Ground slam (crouch telegraph), summons 2 wraiths at 50% | Sky Fragment 1–2 (guaranteed), Lumenari Journal (first time) | Meteor event only | 2.2 tall knight encrusted with blue sky-crystal |

**Meteor event.** At night, the world rolls once (12% chance) to pick a random surface location 48–96 blocks from a random Overworld player. A streaking meteor (particle trail and sound) lands, makes a small crater of Sky Fragment Ore and charred stone, and spawns the Revenant with 3 Shard Wraiths. After the ending it becomes a peaceful **Starfall** that drops Sky Dust.

Tameable or rideable: **Skywhale** (rideable), **Stormhawk** (tameable). Trader: **Myco-Merchant**.

---

## 7. Bosses

### 7.1 Shared boss rules

| Rule | Design |
|---|---|
| Arena lock | Summoning seals the arena with a barrier ring. Participants are the players inside, plus anyone who enters later (scaling only goes up) |
| Boss bar / music / fog | `minecraft:boss` component (HUD range 64). Per-participant looping boss music via the player music API. Boss fog pushed with a boss tag, removed on exit |
| Cinematic intro | 6–10 s. Movement locked through `inputPermissions`; free camera with eased keyframes; title and subtitle cards; roar sound. Sneak skips it for that player |
| Multiplayer scaling | Health ×1.0 / 1.6 / 2.1 / 2.5 / 2.8 for 1 / 2 / 3 / 4 / 5+ players (component groups). +1 add per extra player. Damage unchanged |
| Reset | If every participant is dead or gone for 30 s, the boss despawns at full health, the arena unlocks and the summon item drops back at the altar |
| Drops | Rolled **per participant** and spawned at each player's feet, so nobody steals them in multiplayer |
| Balance target | Each boss is beatable solo in the best full gear available before it: Tempest → Aurium; Rotbloom → Glimmerite; Gravekeeper → Glimmerite; Maw → Voidglass. Starforged is post-game |

### 7.2 Boss overview

| Boss | Arena | Summon | Base HP | Phases | Target time (solo) | Key drops |
|---|---|---|---|---|---|---|
| **The Tempest Colossus** | Tempest Arena, Storm Reef (1600, 140, 0) | Storm Sigil on the Tempest Altar | 600 | 2 + enrage | 4–6 min | Storm Core, Stormglass 4–8, Block of Aurium 1–2, Eye of the Tempest. **Opens the Underglow Rift** |
| **Mother Rotbloom** | The Rot Heart, Rotbloom Marsh (−1200, 40, 900) | Withered Lumen Seed in the Heartroot | 900 | 3 | 6–8 min | Rot Core, Rotsteel Ingot 3–6, Glimmerite Shard 8–12, Spore Ward |
| **The Gravekeeper of Light** | The Threshold (sealed pocket in the Hollow Throne) | Storm Core + Rot Core in the Hollow Gate | 1100 | 3 | 6–8 min | Light Core, Voidglass Shard 3–6, Refined Glimmerite 4, Lightkeeper's Lens, Starheart 10%. **Opens the Hollow Throne** |
| **The Starborn Maw** | The Dying Star (sealed pocket) | Star Vessel at the Throne Starwell | 2000 | 3 | 10–12 min | Starheart (per participant), Block of Voidglass 2, final chapter, sky heal |

### 7.3 The Tempest Colossus

| Part | Design |
|---|---|
| Arena | Round sky platform (radius 28) of Crumbling Skystone ringed by lightning rods, over the Storm Reef haze |
| Intro | Camera starts low behind the players and rises to the clouds as rock and lightning fall together into the titan. **THE TEMPEST COLOSSUS**: *Storm-forged Warden of the Broken Sky* |
| Phase 1 (100–50%) | **Lightning Lanes:** 3–5 lanes glow on the floor for 1.5 s, then strike along their length (8). **Gale Gust:** arms pulled back with a roaring-wind wind-up for 1 s, then a cone that pushes 12 blocks toward the edges (4). **Stomp:** foot raised for 0.8 s, then a shockwave ring you jump over (10). **Static Orbs:** 2 slow homing orbs (5, can be destroyed) |
| Transition | The outer ring cracks visibly for 3 s, then falls away in sections, leaving 5 platforms linked by updrafts |
| Phase 2 (50–0%) | The Colossus hovers over the centre behind a storm shield fed by **3 Storm Conduits** on the outer platforms (40 HP each, scaled). Destroy them to drop the shield for 12 s (stagger, +50% damage taken). Adds **Chain Lightning** (jumps between players within 6 blocks), 2 Storm Wisps every 20 s, and gusts aimed at the gaps |
| Enrage (<15%) | **Eye of the Storm:** every 6 s lightning blankets every platform except one marked gold |
| Music / bar | "Tempest" (placeholder vanilla track); bar "The Tempest Colossus" |

### 7.4 Mother Rotbloom

| Part | Design |
|---|---|
| Arena | Round cavern (radius 30) with 4 bloom pits, a Rotted Umbral floor and 8 Lumen Lantern sconces on the walls |
| Intro | The Heartroot splits; the camera rises through a spore storm as she unfurls. **MOTHER ROTBLOOM**: *Queen of the Rotted Light* |
| Phase 1 (100–60%) | Rooted at the centre. **Spore Mortar:** shadow circles for 1.5 s, then bursts (7 + Poison). **Vine Lash:** vines rise along a line for 1 s, then sweep (9 + knockback). **Brood Pods:** 2 pods each release 3 Rotlings every 10 s until destroyed. **Corruption Wave:** turns a ring of floor into Rotbloom Tiles; light cleanses them |
| Phase 2 (60–25%) | **Lightless:** she shatters the sconces and the arena goes dark. The Darkness meter fills twice as fast. She takes **75% less damage unless illuminated** (a player-placed Lumen Lantern within 8 blocks, a Lumen Arrow hit in the last 8 s, or light ≥ 7 at her position). She burrows between pits (the ground bulges for 2 s first) |
| Phase 3 (25–0%) | **Full Bloom:** fast spore rain. She heals 1% every 2 s for each tile within 6 blocks of her (cleanse them to stop it). More Rotlings |
| Music / bar | "Rotbloom"; bar "Mother Rotbloom" |

### 7.5 The Gravekeeper of Light

| Part | Design |
|---|---|
| Arena | Sealed pocket: two round platforms (radius 22), a floor at Y 100 and a "ceiling" at Y 130, in black void ringed by mirror pillars |
| Intro | The camera circles a kneeling figure as its halo ignites. **THE GRAVEKEEPER OF LIGHT**: *Last of the Lumenari, Warden of the Hollow Gate* |
| Phase 1 (100–66%), floor | **Prism Beam:** a thin aiming line for 1.2 s, then a 2 s beam along it (10 per second; step aside). **Radiant Nova:** kneels for 1 s, then an expanding ring (8; jump). **Lightblade Dash:** a ground glyph marks a player for 0.8 s, then he blinks in and slashes (12) |
| Gravity flip (66% and 33%) | A white flash; every player is inverted and falls up to the ceiling platform (Slow Falling on arrival). The boss follows |
| Phase 2 (66–33%), ceiling | **Mirror Clones:** 3 clones (40 HP each, scaled) copy his attacks at 50% damage. The real one has a **cracked halo**, and only its beams leave scorch trails. Breaking a clone heals him 2%. **Prism Cross:** 4 rotating beams, shown as lines 1.5 s before they fire |
| Phase 3 (33–0%), floor | **Last Light:** the arena is dark except his halo; Nova and Dash come fast. At 10% he kneels and channels **Dawnfall** for 6 s. Hit him to stagger it, or take 20 (less from behind a pillar) |
| Music / bar | "Vigil"; bar "The Gravekeeper of Light" |

### 7.6 The Starborn Maw

| Part | Design |
|---|---|
| Arena | Sealed pocket: a hollow sphere (radius 40) of glowing Dying Star Plasma, floating platforms around a central core, orange-white fog and heat-shimmer particles |
| Intro (10 s) | The camera falls from the Starwell into the star. The Vessel cracks and the Maw's star-eyes open one by one. **THE STARBORN MAW**: *The Hunger That Broke the Sky* |
| Phase 1 "The Hunger" (100–60%) | A constant gentle pull toward the mouth. **Inhale:** a glowing intake for 2 s, then a strong pull for 3 s; touching the mouth means **Bite** (16 and a throw). **Star Shard Rain:** circles on the platforms for 1.5 s, then shards (8). **Eye Beams:** 2 red tracking dots for 1 s, then beams (6 per second) |
| Phase 2 "Echoes" (60–25%) | It devours the memory of the fallen guardians and cycles every 25 s, with a title cue each time. **Storm:** Tempest lightning lanes plus gusts toward the star's edge. **Rot:** corruption tiles on platforms plus Rotlings. **Light:** prism beams plus 2 mirror clones |
| Phase 3 "Collapse" (25–0%) | Platforms start to collapse and gravity flips every 20 s. The Maw shields itself behind **4 Vessel Pylons** (60 HP each, scaled). Break all 4 for a 15 s **Core Exposed** window (+75% damage). Repeat until it dies |
| Ending | Time slows; the Maw implodes into the Vessel; stars burst outward. The camera pulls up through the Citadel into open sky: **THE SKY REMEMBERS**. Credits play as 8 title cards (skippable) and the journal epilogue unlocks. Participants return to their Overworld return points at night under a meteor-shower display. The world flag `shsky:sky_healed` turns off the cracked-sky effect for everyone and changes meteor events into peaceful Starfall |
| Music / bar | "Starborn"; bar "The Starborn Maw" |

---

## 8. Structures

Realm structures are placed by the script generator on deterministic site grids (one site per grid cell with a seeded offset), so the Realm Compass can compute the nearest site without searching. Overworld structures use data-driven worldgen. Every structure is built from a **text blueprint** compiled to `.mcstructure` by `tools/build_structures.py` (Phase 6). Large structures are split into pieces of 48×48 or smaller.

| Structure | Realm / zone | Size (W×H×L) | Placement | Contents | Loot table | Guardians |
|---|---|---|---|---|---|---|
| **Fallen Lumenari Shrine** | Overworld: mountains, meadows, deserts, badlands | 15×10×15 | Jigsaw structure set (spacing 40 chunks, separation 16); fallback structure feature + feature rule | A broken Sunstone gateway that shows the portal shape, 6–10 suspicious sand/gravel blocks with a Sky Fragment loot table, a lectern journal page, a mural | `chests/fallen_shrine`, `archaeology/fallen_shrine` | 2 Shard Wraiths at night |
| Arrival Plaza | Skyshards (0, 120, 0) | 31×16×31 | Fixed | Return portal, signposts, Sky Lanterns | `chests/arrival_cache` | — |
| **Sky Temple** | Gilded Isles | 33×28×33 | 1 per 24×24-chunk cell | Wind-chime puzzle door (ring the chimes in the order the murals show), altar room, Echo of the Archivist (the first temple) | `chests/sky_temple` | 2 Lumenari Sentinels |
| **Wind Spire** | Shattered Spires | 15×96×15 | 1 per 16×16 cell | Climbed through internal Updraft Vents; balconies; a treasure room at the top | `chests/wind_spire` | Sentinel, Gale Wisps |
| **Sky Vault** (dungeon) | Any Skyshards zone, under islands | 13×9×13 | 1 per 8×8 cell, 50% | Sealed room with a scripted 3-wave Shardling spawner that unlocks the chest when cleared | `chests/sky_vault` | Shardling waves |
| Tempest Arena | Storm Reef (1600, 140, 0) | 61×30×61 | Fixed | Altar, crumbling floor, conduit sockets | `bosses/tempest_colossus` | Boss |
| Rift Landing | Underglow (0, 64, 0) | 25×14×25 | Fixed | Rift Anchor, Lumen Lanterns, signs | — | — |
| **Myco Village** | Lumen Forest | 48×24×48 | 1 per 20×20 cell | 5–9 mushroom huts, 2–4 Myco-Merchants, lantern posts. The first village's elder hut holds the Echo of the Gardener | `chests/myco_village` | — |
| **Sunken Observatory** | Crystal Hollows. The Great Observatory is fixed at (900, 30, −900) and holds the Hollow Gate; ruins appear elsewhere | 41×40×41 | Fixed + 1 per 24×24 cell | Half-flooded dome, star-map murals, a giant telescope | `chests/sunken_observatory` | Echo Stalker nearby |
| **Spore Warren** (dungeon) | Rotbloom Marsh | 21×12×21 | 1 per 10×10 cell | Fungal tunnels, Rot Spore Pods, scripted Shambler spawners | `chests/spore_warren` | Shamblers, Rotlings |
| Rot Heart | Rotbloom Marsh (−1200, 40, 900) | 61×40×61 | Fixed | Heartroot, bloom pits, sconces | `bosses/mother_rotbloom` | Boss |
| Starfall Landing | Hollow Throne (0, 128, 700) | 25×14×25 | Fixed | Gate exit, Echo of the Astronomer | — | — |
| **Starfall Wreck** (dungeon) | Starfall Expanse | 20×20×20, tilted | 1 per 12×12 cell | A frozen Overworld house mid-fall, tilted and cracked | `chests/starfall_wreck` | Void Drifters |
| **Inverted Bastion** | Inverted Bastions | 45×40×45, upside down | 1 per 20×20 cell | Gravity pads, collapsing bridges, a Gravity Warden core room, Void Upgrade Template chest | `chests/inverted_bastion` | Fractured Knights, Gravity Warden |
| **Throne Citadel** | Hollow Throne (0, 120, 0) | 96×120×96, multi-piece | Fixed | Three wings of echo trials (Storm, Rot, Light), then the apex Starwell | `chests/throne_citadel` | Everything |
| Threshold | Hollow pocket (100000, 100, 0) | 51×40×51 | Fixed | Gravekeeper arena (floor and ceiling) | `bosses/gravekeeper_of_light` | Boss |
| Dying Star | Hollow pocket (−100000, 100, 0) | 81×81×81 | Fixed | Maw arena | `bosses/starborn_maw` | Boss |

That is 17 structures: 8 explorable, 3 dungeons, 4 boss arenas and 3 hubs. Hubs and arenas are counted once.

---

## 9. Progression

### 9.1 Path from first Sky Fragment to the final boss

| # | Step | You get | Time |
|---|---|---|---|
| 1 | Reach iron tools; find a Fallen Shrine (archaeology) or mountain Sky Fragment Ore | Sky Fragment, Lumenari Journal | 30–60 min (after a normal early game) |
| 2 | Craft Sunstone Bricks (8 Sandstone + 1 Gold Ingot → 8), build the frame, light it | Skyshards portal | 15 min |
| 3 | Gilded Isles: mine Aurium, craft the Aurium set, find Cloudberries and Sunmoths | Aurium gear (set bonus) | 1–2 h |
| 4 | Sky Temple and Wind Spire: Wind Crystals, Realm Compass, Echo of the Archivist | Mobility, Lumenari Echo #1 | 1–2 h |
| 5 | Storm Reef: mine Stormglass (Aurium pickaxe), Stormcaller Spear, Storm Charges | Storm Sigil | 1 h |
| 6 | **Tempest Colossus** | Storm Core, Eye of the Tempest, **Underglow Rift** | 30–45 min |
| 7 | Lumen Forest and Myco Village: Lumen Lanterns, trades, manage the Darkness meter | Light supply | 1 h |
| 8 | Crystal Hollows: Glimmerite (Aurium pickaxe), Refined Glimmerite, Glimmerite set, Lumen Bow | Glimmerite gear | 2 h |
| 9 | Rotbloom Marsh: optional Rotsteel; cleanse tiles for the Echo of the Gardener; craft the Withered Lumen Seed | Lumenari Echo #2 | 1 h |
| 10 | **Mother Rotbloom** | Rot Core, Spore Ward | 30–45 min |
| 11 | Great Sunken Observatory: Hollow Gate → **Gravekeeper of Light** | Light Core, **Hollow Throne access** | 45–60 min |
| 12 | Hollow Throne: Voidglass (Glimmerite pickaxe), Bastions for templates, Voidglass set, Star Anchor, Echo of the Astronomer | Voidglass gear, Lumenari Echo #3 | 3 h |
| 13 | Craft the Star Vessel; clear the Throne Citadel | Starwell access | 1–2 h |
| 14 | **Starborn Maw** | Starheart, ending, healed sky | 45–60 min |
| 15 | Post-game: Starforged set, Starbreaker, Heart of the Sky, boss rematches, 100% journal | — | open-ended |

**Total to the credits: about 15–20 hours** after reaching iron.

### 9.2 Gate chain (each new tier is required for the next realm)

| To reach | You need | Which requires | Enforced by |
|---|---|---|---|
| Skyshards | Sky Fragment + Sunstone portal | Iron pickaxe, gold | Ore harvest level |
| Stormglass | Aurium-tier pickaxe | Aurium (Skyshards) | Loot `match_tool` on `shsky:attuned_aurium` |
| Tempest Colossus | Storm Sigil | Stormglass + Block of Aurium + Wind Crystal | Recipe |
| Underglow | Underglow Rift | Tempest defeated | World flag |
| Glimmerite / Rotsteel | Aurium-tier pickaxe | — | `match_tool` |
| Mother Rotbloom | Withered Lumen Seed | Refined Glimmerite (Glimmerite + Aurium) | Recipe |
| Gravekeeper | Storm Core + Rot Core | Both earlier bosses | Gate sockets |
| Hollow Throne | Light Core | Gravekeeper defeated | Gate |
| Voidglass | Glimmerite-tier pickaxe | Glimmerite | `match_tool` on `shsky:attuned_glimmerite` |
| Voidglass gear | Glimmerite gear as the smithing base | Glimmerite | Smithing recipe |
| Starborn Maw | Star Vessel | Voidglass Plates + 3 Lumenari Echoes | Recipe |
| Starforged gear | Starheart Shards | Maw defeated | Smithing recipe |

### 9.3 Journal milestones (advancement-style)

| # | Milestone | Trigger |
|---|---|---|
| 1 | A Piece of the Sky | Pick up a Sky Fragment |
| 2 | Gatewright | Light a Sunstone portal |
| 3 | Into the Blue | Enter the Skyshards |
| 4 | Not Today, Haze | Get saved from the haze |
| 5 | Gilded | Wear a full Aurium set |
| 6 | Updraft Rider | Ride an updraft 20+ blocks |
| 7 | Whale Song | Ride a Skywhale |
| 8 | Storm Chaser | Mine Stormglass |
| 9 | Lightning in a Bottle | Apply a Storm Charge |
| 10 | The Tempest Falls | Defeat the Tempest Colossus |
| 11 | Into the Glow | Enter the Underglow |
| 12 | Keep the Lights On | Place 10 Lumen Lanterns |
| 13 | Spore Friend | Trade with a Myco-Merchant |
| 14 | Glimmering | Wear a full Glimmerite set |
| 15 | Quiet Feet | Sneak within 8 blocks of an Echo Stalker without angering it |
| 16 | Root and Rot | Defeat Mother Rotbloom |
| 17 | The Last Vigil | Defeat the Gravekeeper of Light |
| 18 | Hollow | Enter the Hollow Throne |
| 19 | Anchored | Survive a void fall with the Star Anchor |
| 20 | Voidwalker | Wear a full Voidglass set |
| 21 | Echoes of the Lumenari | Collect all three Lumenari Echoes |
| 22 | The Sky Remembers | Defeat the Starborn Maw |
| 23 | Starforged | Make any Starforged item |
| 24 | Archivist | Unlock every journal page and bestiary entry |

---

## 10. Balance at a glance

The full per-item balance table is a Phase 6 deliverable (`docs/BALANCE.md`). The targets it will hold to:

| Measure | Target |
|---|---|
| Time-to-kill for a realm's common mob with that realm's gear | 2–4 hits |
| Time-to-kill for an elite (Sentinel, Echo Stalker, Gravity Warden) | 10–20 s |
| Boss fight length (solo, previous-tier gear) | Tempest 4–6 min · Rotbloom 6–8 · Gravekeeper 6–8 · Maw 10–12 |
| Telegraph windows | 0.8–2.0 s, always with sound and particles, never visual only |
| Damage per boss hit vs full previous-tier armor | 2–4 hearts typical; 6–8 for big punishes; nothing one-shots a full-health player in previous-tier gear |
| Durability lasting a full realm | Each tier lasts about one realm of heavy use with Unbreaking III |

---

## 11. Phase plan

| Phase | Scope | Test focus |
|---|---|---|
| **1** *(this)* | Design doc, folder tree, manifests, dimension smoke test (3 void realms, realm titles, `/shsky:realm`, `/shsky:status`), tooling (type-check, validate, package, texture generator) | Packs load without errors. Custom dimensions work on your platforms (single player, BDS, Realms) |
| 2 | Every ore, material and building block. Aurium, Glimmerite, Rotsteel, Voidglass and Starforged tools and armor. Tier tags and `match_tool` gating. Set bonuses and the DR system. Overworld Sky Fragment worldgen. Recipes, loot, placeholder textures, art briefs, lang | Give, craft and mine; gating; set bonuses |
| 3 | Skyshards: biome, fog and music; terrain generator; zones; portal; haze; updrafts; Wind Crystal; 6 mobs; Tempest Colossus and arena; Arrival Plaza, Sky Temple, Wind Spire and Sky Vault placement; Stormcaller Spear; Zephyr Fan; Storm Charges; Realm Compass; journal skeleton | The realm loop up to the Tempest kill |
| 4 | Underglow: generator, zones, Rift, Darkness meter, corruption, Lumen Lantern, 7 mobs, Mother Rotbloom, Myco Village, Sunken Observatory, Spore Warren, Lumen Bow, Rotfang Scythe, Prism Hammer, Rot system | The realm loop up to the Rotbloom kill |
| 5 | Hollow Throne: generator, zones, Hollow Gate, gravity pads, collapsing platforms, Void Hunger, Star Anchor, 6 mobs, Gravekeeper, Starborn Maw, ending and sky heal, Hollow Lance, Starbreaker | The full endgame |
| 6 | Fallen Shrine and meteor event, the structure blueprint tool with all structures, full journal content, trinkets, elixirs, balance pass, `BALANCE.md`, art briefs complete, packaging guide, testing checklist | A full playthrough |

### 11.1 Phase 3 build notes (how the Skyshards were actually built)

- **The Lumenari Skyway.** A 3-wide gold bridge at Y 120 runs east along z = 0 from the Arrival Plaza to the Tempest Arena (1,600 blocks), so the boss can be reached without flight. Structure sites keep clear of it.
- **Structures are built by script** as their chunks generate (`worldgen/skyshards_gen.js`), not from `.mcstructure` files. The blueprint tool in Phase 6 can replace them without changing placement.
- **Tempest Colossus changes:** the five phase-2 platforms are joined by stone spokes, not updrafts. When the shield drops, the Colossus crashes onto the centre platform so melee players can hit it during the 12 s stagger. The fight's lightning bolts are cosmetic for players in the arena; all boss damage is scripted and dealt by the Colossus, so armor applies and Grounded takes 10% off storm attacks rather than nullifying them. The fight resets after 30 s with nobody in the arena and returns the Storm Sigil.
- **Journal chapters in Phase 3:** I (first Sky Fragment), II (Into the Blue), III (Updraft Rider, standing in for the Echo of the Archivist until Phase 6), IV (The Tempest Falls). V–VIII appear sealed.
- **Deferred:** the Sky Temple wind-chime puzzle door and the Echoes (Phase 6); held 3D models for the spear and fan (icons for now); the Underglow Rift opened by the Colossus (Phase 4).
- **Testing helpers:** `/shsky:kit skyshards` and `/shsky:goto <plaza|arena|sky_temple|wind_spire|sky_vault>` (cheats only).

---

## 12. Decisions I made that you may want to change

1. **The third Boss Core.** The brief says the Hollow Throne entry needs three Boss Cores, but only two bosses come before it. I read the Gravekeeper as **the guardian of the gate itself**: two cores wake it, and its Light Core completes the gateway. Its arena lives inside the Hollow Throne dimension, so it still belongs to Phase 5.
2. **Finite realms** (radius 3–4k). This is better for servers. Infinite realms are possible at the cost of world size.
3. **Hollow Throne void falls are lethal**, unlike the forgiving Skyshards haze. The Star Anchor is the safety net.
4. **Armor above netherite** works through script damage reduction, because armor points cap at 20.
5. **Trinkets in the hotbar** (first two count) rather than offhand-only.
6. **Boss loot per participant**, so co-op runs never fight over drops.
7. **Placeholder music** points to vanilla tracks until custom OGGs exist.
8. **Where the code lives.** It is in a `ShatteredSky/` folder inside the CustomDimensionAPI checkout on branch `claude/shattered-sky-addon-ogo1ar`. A dedicated repository would be cleaner; tell me if you create one.
