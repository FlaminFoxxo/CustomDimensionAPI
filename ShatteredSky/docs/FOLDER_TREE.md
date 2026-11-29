# Shattered Sky: Folder Tree

This is the full planned layout. The tag after each entry says which phase delivers it. **[P1]** files exist now; everything else is planned. Families of variants are written on one line (for example `x.json · x_stairs.json`), but each is its own file.

## Repository layout

```
ShatteredSky/
├── README.md                              [P1] status, install, phase test checklist
├── package.json · jsconfig.json           [P1] dev tooling (type-check against @minecraft/server 2.11.0)
├── .gitignore                             [P1]
├── types/bedrock-env.d.ts                 [P1] runtime globals for the type-checker
├── docs/
│   ├── DESIGN.md                          [P1] design document (summary tables)
│   ├── FOLDER_TREE.md                     [P1] this file
│   ├── ART_BRIEFS.md                      [P2→P6] texture + model briefs per block, item and mob
│   ├── BALANCE.md                         [P6] full balance table
│   ├── BUILD_GUIDE.md                     [P6] packaging, install, BDS/Realms
│   └── TESTING.md                         [P6] full testing checklist (commands)
├── textures_src/                          [P2] Texel 0.9.2 texture sources (specs + families): blocks/, items/, armor/
├── tools/
│   ├── pngkit.py                          [P1] dependency-free PNG canvas
│   ├── make_textures.py                   [P1] pack icon (mob/model placeholders from P3)
│   ├── build_textures.py                  [P2] textures_src -> RP PNGs, flipbooks, docs/ART_BRIEFS.md
│   ├── gen_content.py                     [P2] content tables -> blocks, items, recipes, loot, worldgen, catalog, lang, atlases, geometry, attachables
│   ├── validate.py                        [P1→P2] JSON, manifest, namespace, import, lang and cross-reference checks
│   ├── package.py                         [P1] builds dist/*.mcaddon and *.mcpack
│   ├── build_structures.py                [P6] text blueprints → .mcstructure (NBT)
│   └── blueprints/*.txt                   [P3→P6] structure blueprints (layers + palette)
├── ShatteredSky_BP/                       behavior pack (below)
└── ShatteredSky_RP/                       resource pack (below)
```

**Phase 2 changes to the plan below:** block textures live flat in `textures/blocks/shsky/` (no realm subfolders). Block sounds use the `minecraft:sound` component, so there is no `blocks.json`. `goldwood_sapling` moved to Phase 3 with tree generation. Smithing recipes and the Void Upgrade Template arrived in Phase 2 (template duplication still comes in Phase 5). Phase 2 scripts are `core/util.js`, `core/player_state.js`, `components/index.js`, `components/blocks/{ore,slab,building}.js`, `components/items/tool.js`, `gear/{set_bonuses,damage}.js` and the generated `data/content.js`.

## ShatteredSky_BP

```
ShatteredSky_BP/
├── manifest.json                          [P1]
├── pack_icon.png                          [P1]
├── texts/
│   ├── en_US.lang                         [P1] pack name/description only (all display names live in the RP)
│   └── languages.json                     [P1]
├── dimensions/
│   ├── skyshards.json                     [P1] void generator  (+ default_biome in P3)
│   ├── underglow.json                     [P1]                 (+ default_biome in P4)
│   └── hollow_throne.json                 [P1]                 (+ default_biome in P5)
├── biomes/
│   ├── skyshards.biome.json               [P3] climate + tags shsky_realm, shsky_skyshards
│   ├── underglow.biome.json               [P4]
│   └── hollow_throne.biome.json           [P5]
├── blocks/
│   ├── overworld/
│   │   ├── sky_fragment_ore.json · end_stone_sky_fragment_ore.json            [P2]
│   │   └── sunstone_bricks.json · sunstone_brick_stairs.json · sunstone_brick_slab.json · sunstone_brick_wall.json · chiseled_sunstone.json  [P2]
│   ├── portals/
│   │   ├── skyshards_portal.json                                              [P3]
│   │   ├── underglow_rift.json · rift_anchor.json                             [P4]
│   │   └── hollow_gate_frame.json · hollow_gate_portal.json                   [P5]
│   ├── skyshards/
│   │   ├── skystone.json · cobbled_skystone.json · polished_skystone.json · skystone_bricks.json        [P2]
│   │   ├── cobbled_skystone_{stairs,slab,wall}.json · polished_skystone_{stairs,slab,wall}.json · skystone_brick_{stairs,slab,wall}.json  [P2]
│   │   ├── skygrass.json · sky_soil.json                                      [P2]
│   │   ├── goldwood_log.json · stripped_goldwood_log.json · goldwood_planks.json · goldwood_stairs.json · goldwood_slab.json · goldwood_leaves.json · goldwood_sapling.json  [P2]
│   │   ├── aurium_ore.json · raw_aurium_block.json · aurium_block.json · aurium_bricks.json · aurium_brick_{stairs,slab,wall}.json  [P2]
│   │   ├── stormslate.json · charged_stormslate.json · stormglass_ore.json · stormglass_block.json  [P2]
│   │   ├── cloudfluff.json · updraft_vent.json · wind_chime.json · sky_lantern.json                [P3]
│   │   ├── skybloom.json · cloudberry_bush.json · sunmoth_hive.json                                [P3]
│   │   └── storm_infuser.json · tempest_altar.json · crumbling_skystone.json                       [P3]
│   ├── underglow/
│   │   ├── umbral_stone.json · cobbled_umbral_stone.json · polished_umbral_stone.json · umbral_bricks.json  [P2]
│   │   ├── cobbled_umbral_stone_{stairs,slab,wall}.json · polished_umbral_stone_{stairs,slab,wall}.json · umbral_brick_{stairs,slab,wall}.json  [P2]
│   │   ├── glimmerite_ore.json · glimmerite_cluster.json · glimmerite_block.json · glimmerite_bricks.json · glimmerite_brick_{stairs,slab,wall}.json  [P2]
│   │   ├── rotsteel_ore.json · raw_rotsteel_block.json · rotsteel_block.json · rotsteel_grate.json  [P2]
│   │   ├── glowmoss.json · myco_soil.json · glowcap_stem.json · glowcap_cap.json · glowcap.json · sapstone.json  [P4]
│   │   ├── rotted_umbral_stone.json · rotbloom_tile.json · rot_spore_pod.json                     [P4]
│   │   └── lumen_lantern.json · echo_crystal.json · heartroot.json                                [P4]
│   ├── hollow_throne/
│   │   ├── voidstone.json · polished_voidstone.json · voidstone_bricks.json · polished_voidstone_{stairs,slab,wall}.json · voidstone_brick_{stairs,slab,wall}.json · starstone.json  [P2]
│   │   ├── voidglass_ore.json · voidglass_block.json                                              [P2]
│   │   └── gravity_pad.json · collapsing_platform.json · throne_starwell.json · dying_star_plasma.json  [P5]
│   └── technical/
│       └── gen_marker.json                [P3] invisible "chunk generated" marker at a chunk's min Y
├── items/
│   ├── materials/                         [P2] sky_fragment, sky_dust, raw_aurium, aurium_ingot, aurium_nugget, stormglass_shard,
│   │                                           glimmerite_shard, refined_glimmerite, raw_rotsteel, rotsteel_ingot, voidglass_shard,
│   │                                           voidglass_plate, starheart, starheart_shard
│   ├── mob_drops/                         [P3→P5] wind_essence, storm_feather, sunmoth_silk, drift_scale, sentinel_core, glowcap_spores,
│   │                                           rot_spore, echo_membrane, mite_chitin, void_essence, fractured_plate, starling_dust,
│   │                                           gravity_core, lumenari_echo
│   ├── tools/                             [P2] {aurium,glimmerite,voidglass,starforged}_{sword,pickaxe,axe,shovel,hoe}, rotsteel_{sword,pickaxe,axe}
│   ├── armor/                             [P2] {aurium,glimmerite,voidglass,starforged}_{helmet,chestplate,leggings,boots}
│   ├── weapons/                           [P3→P5] stormcaller_spear, zephyr_fan, lumen_bow, rotfang_scythe, prism_hammer, hollow_lance, starbreaker
│   ├── utility/                           [P3→P5] wind_crystal, star_anchor, realm_compass, lumenari_journal, skywhale_harness, lanternfish_bucket
│   ├── keys/                              [P3→P5] storm_sigil, storm_core, withered_lumen_seed, rot_core, light_core, star_vessel, void_upgrade_template
│   ├── food/                              [P3→P5] cloudberry, sunhoney_bottle, sky_pie, glowcap_stew, raw_lanternfish, cooked_lanternfish, star_sap_tonic, void_ration
│   ├── elixirs/                           [P6] elixir_of_updraft, elixir_of_lumen, elixir_of_anchoring, storm_draught
│   └── trinkets/                          [P3→P6] featherfall_charm, eye_of_the_tempest, spore_ward, lightkeepers_lens, heart_of_the_sky
├── entities/
│   ├── skyshards/                         [P3] skywhale, gale_wisp, shardling, lumenari_sentinel, stormhawk, sunmoth
│   ├── underglow/                         [P4] glowcap_crawler, lanternfish, rotbloom_shambler, rotling, echo_stalker, crystal_mite, myco_merchant
│   ├── hollow_throne/                     [P5] void_drifter, fractured_knight, fractured_shard, starling_swarm, gravity_warden, rift_leech, echo_of_a_lumenari
│   ├── overworld/                         [P6] shard_wraith, starfallen_revenant, sky_meteor
│   ├── bosses/                            [P3] tempest_colossus, storm_conduit · [P4] mother_rotbloom, brood_pod · [P5] gravekeeper_of_light,
│   │                                           gravekeeper_clone, starborn_maw, vessel_pylon
│   └── projectiles/                       [P3→P5] stormcaller_spear_thrown, gale_gust, static_orb, lumen_arrow, spore_mortar, star_shard
├── spawn_rules/                           [P3→P6] one file per naturally spawning mob
├── loot_tables/shsky/
│   ├── blocks/                            [P2] ore drops with match_tool tier gating, Fortune
│   ├── entities/                          [P3→P6] one per mob
│   ├── bosses/                            [P3→P5] tempest_colossus, mother_rotbloom, gravekeeper_of_light, starborn_maw
│   ├── chests/                            [P3→P6] fallen_shrine, arrival_cache, sky_temple, wind_spire, sky_vault, myco_village,
│   │                                           sunken_observatory, spore_warren, starfall_wreck, inverted_bastion, throne_citadel
│   ├── archaeology/fallen_shrine.json     [P6]
│   └── gameplay/                          [P3→P6] sunmoth_hive, skywhale_shed, meteor_crater
├── recipes/
│   ├── materials/ · blocks/ · tools/ · armor/      [P2] shaped/shapeless + furnace/blast furnace
│   ├── smithing/                          [P5] void and starforged upgrades, template duplication
│   └── weapons/ · utility/ · food/ · elixirs/      [P3→P6]
├── trading/myco_merchant.json             [P4]
├── features/                              [P2] overworld_sky_fragment_ore(_scatter), end_sky_fragment_ore(_scatter)
│                                          [P3→P5] script-placed decorations: goldwood_tree, cloudberry_patch, glowcap_giant,
│                                                  glimmerite_geode, rotbloom_patch, voidglass_vein, overworld_fragment_debris
├── feature_rules/                         [P2] overworld_sky_fragment_ore, end_sky_fragment_ore
├── worldgen/                              [P6] Fallen Shrine jigsaw: structures/, template_pools/, structure_sets/, processors/
├── structures/shsky/                      [P3→P6] *.mcstructure built from tools/blueprints
├── item_catalog/crafting_item_catalog.json [P2] creative-inventory groups
└── scripts/
    ├── main.js                            [P1] entry point
    ├── config.js                          [P1] constants and tuning
    ├── core/
    │   ├── realms.js                      [P1] realm registry, enter/exit hooks
    │   ├── teleport.js                    [P1] safe cross-dimension teleport (ticking-area pre-load)
    │   ├── commands.js                    [P1] /shsky:realm, /shsky:status (+ /shsky:give, /shsky:boss, /shsky:journal in later phases)
    │   ├── scheduler.js                   [P2] staggered interval registry
    │   ├── player_state.js                [P2] typed per-player dynamic properties
    │   └── noise.js                       [P3] seeded value/simplex noise
    ├── components/
    │   ├── blocks/                        [P2→P5] custom block components (ore xp, updraft, corruption, gravity pad, collapse, portals)
    │   └── items/                         [P2→P5] custom item components (tier passives, weapons, utility, food, trinkets)
    ├── gear/                              [P2] tiers.js, set_bonuses.js, damage.js (entityHurt DR), storm_charges.js [P3], rot.js [P4]
    ├── worldgen/                          [P3→P5] chunk_queue.js, sites.js, skyshards_gen.js, underglow_gen.js, hollow_gen.js, overworld_meteor.js [P6]
    ├── realms/                            [P3→P5] skyshards.js (haze, updrafts, zones, storms), underglow.js (darkness, corruption), hollow_throne.js (void hunger, gravity)
    ├── mobs/                              [P3→P5] scripted behaviours (skywhale, sentinel, echo_stalker, fractured_knight, gravity_warden, echo_npc)
    ├── bosses/                            [P3→P5] boss_base.js (arena, scaling, bar, music, intro), tempest_colossus.js, mother_rotbloom.js,
    │                                           gravekeeper.js, starborn_maw.js, ending.js
    ├── ui/                                [P3→P6] journal.js, compass.js, hud.js, storm_infuser_ui.js, dialogue.js
    └── lore/                              [P3→P6] journal_entries.js, milestones.js, bestiary.js
```

## ShatteredSky_RP

```
ShatteredSky_RP/
├── manifest.json                          [P1]
├── pack_icon.png                          [P1]
├── texts/
│   ├── en_US.lang                         [P1] every display name (blocks, items, entities, spawn eggs, UI)
│   └── languages.json                     [P1]
├── blocks.json                            [P2] block sound types
├── textures/
│   ├── terrain_texture.json               [P2]
│   ├── item_texture.json                  [P2]
│   ├── flipbook_textures.json             [P2] stormglass ore flicker, portal swirl, plasma
│   ├── blocks/shsky/{overworld,skyshards,underglow,hollow_throne,portals}/*.png   [P2→P5]
│   ├── items/shsky/{materials,tools,armor,weapons,utility,keys,food,elixirs,trinkets}/*.png  [P2→P6]
│   ├── models/armor/shsky_{aurium,glimmerite,voidglass,starforged}_{1,2}.png      [P2]
│   ├── entity/shsky/*.png                 [P3→P6] one per mob/boss (+ emissive variants)
│   ├── particle/shsky/*.png               [P3→P5]
│   └── ui/shsky/journal/*.png             [P3→P6]
├── font/glyph_E1.png                      [P4] HUD glyphs (Darkness meter, Rot, Void Hunger, compass arrows)
├── models/
│   ├── entity/shsky/*.geo.json            [P3→P6] mobs, bosses, projectiles
│   └── blocks/shsky/*.geo.json            [P2→P5] stairs, slabs, walls, lantern, chime, vent, altar, starwell
├── entity/*.entity.json                   [P3→P6] client entity definitions
├── attachables/                           [P2] armor ×16 · [P3→P5] spear, fan, bow, scythe, hammer, lance, greatsword
├── animations/*.animation.json            [P3→P6]
├── animation_controllers/*.json           [P3→P6]
├── render_controllers/shsky.render_controllers.json  [P3]
├── particles/*.json                       [P3→P5] motes, petals, sparks, spores, star dust, telegraph lines/circles, beams
├── fogs/                                  [P3→P5] realm, zone and boss fogs (skyshards_gilded, skyshards_spires, skyshards_storm_reef, ...)
├── biomes/                                [P3→P5] skyshards / underglow / hollow_throne .client_biome.json
├── sounds.json                            [P3] entity and block sound events
└── sounds/
    ├── sound_definitions.json             [P3]
    ├── music_definitions.json             [P3] realm + boss music (placeholders point at vanilla tracks)
    └── shsky/                             [P3→P6] ogg slots: ambience, mobs, bosses, items, music
```
