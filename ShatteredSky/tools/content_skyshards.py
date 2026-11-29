"""Phase 3 content tables: the Skyshards realm (blocks, items, recipes, chest loot, atmosphere).

Imported by tools/gen_content.py, which calls register(g) before writing and write_files(g) after the
Phase 2 writers. `g` is the gen_content module itself, so these tables use its helpers (block, item,
material, shaped, ...) and land in the same outputs (lang, catalog, atlases, validation).
"""

from __future__ import annotations

PLANT_SOIL = ["shsky:skygrass", "shsky:sky_soil", "minecraft:grass_block", "minecraft:dirt"]


def _plant(texture_key: str, *, selection: list[int], extra: dict | None = None) -> dict:
    comps = {
        "minecraft:geometry": "minecraft:geometry.cross",
        "minecraft:collision_box": False,
        "minecraft:selection_box": {"origin": [-selection[0], 0, -selection[0]], "size": [selection[0] * 2, selection[1], selection[0] * 2]},
        "minecraft:light_dampening": 0,
        "minecraft:placement_filter": {"conditions": [{"allowed_faces": ["up"], "block_filter": PLANT_SOIL}]},
        "minecraft:liquid_detection": {"detection_rules": [{"liquid_type": "water", "can_contain_liquid": False, "on_liquid_touches": "popped"}]},
    }
    comps.update(extra or {})
    return {"components": comps}


def _model(geometry: str, *, collision, selection, extra: dict | None = None) -> dict:
    comps = {"minecraft:geometry": geometry, "minecraft:collision_box": collision, "minecraft:selection_box": selection,
             "minecraft:light_dampening": 0}
    comps.update(extra or {})
    return {"components": comps}


def register(g) -> None:
    G_DECOR = g.group("skyshards_decor", "construction", "Skyshards Decor", "sky_lantern")
    G_RELICS = g.group("skyshards_relics", "equipment", "Lumenari Relics", "wind_crystal")
    G_FOOD = g.group("food", "items", "Shattered Sky Food", "cloudberry")

    # ------------------------------------------------------------------ technical blocks
    g.block("gen_marker", "Realm Generation Marker", tex="gen_marker", hardness=-1, resistance=0, sound="stone",
            cat_group=None, tool=None, render="alpha_test", map_color=None, shape="custom",
            custom={"components": {"minecraft:geometry": "minecraft:geometry.full_block", "minecraft:collision_box": False,
                                   "minecraft:selection_box": False, "minecraft:light_dampening": 0,
                                   "minecraft:movable": {"movement_type": "immovable"}}})
    g.block("skyshards_portal", "Skyshards Portal", tex="skyshards_portal", hardness=-1, resistance=0, sound="glass",
            cat_group=None, tool=None, render="blend", light=11, map_color="#8FC8F0", shape="custom",
            custom={"desc": {"states": {"shsky:axis": ["x", "z"]}},
                    "components": {"minecraft:geometry": "minecraft:geometry.full_block", "minecraft:collision_box": False,
                                   "minecraft:light_dampening": 0, "minecraft:movable": {"movement_type": "immovable"}},
                    "perms": [
                        {"condition": "q.block_state('shsky:axis') == 'x'",
                         "components": {"minecraft:transformation": {"scale": [1, 1, 0.125]}}},
                        {"condition": "q.block_state('shsky:axis') == 'z'",
                         "components": {"minecraft:transformation": {"rotation": [0, 90, 0], "scale": [1, 1, 0.125]}}}]})
    g.block("crumbling_skystone", "Crumbling Skystone", tex="crumbling_skystone", hardness=-1, resistance=0,
            sound="stone", cat_group=None, tool=None, map_color="#B9B2A2")
    g.block("tempest_altar", "Tempest Altar", tex="tempest_altar", hardness=-1, resistance=0, sound="deepslate",
            cat_group=None, tool=None, render="alpha_test", light=4, map_color="#4A5268", shape="custom",
            custom=_model("geometry.shsky.tempest_altar", collision=True, selection=True,
                          extra={"shsky:tempest_altar": {}}))
    g.block("vault_core", "Vault Core", tex="vault_core", hardness=-1, resistance=0, sound="amethyst_block",
            cat_group=None, tool=None, light=7, map_color="#E3C25A", components={"shsky:vault_core": {}})

    # ------------------------------------------------------------------ Skyshards blocks
    g.block("updraft_vent", "Updraft Vent", tex={"*": "updraft_vent_side", "up": "updraft_vent_top"}, hardness=3.0,
            resistance=6, sound="metal", cat_group=G_DECOR, loot="self_pickaxe", map_color="#B08A34", shape="custom",
            custom=_model("geometry.shsky.updraft_vent", collision=True, selection=True,
                          extra={"minecraft:tick": {"interval_range": [10, 10], "looping": True},
                                 "shsky:updraft": {"height": 20}}))
    g.block("cloudfluff", "Cloudfluff", tex="cloudfluff", hardness=0.3, resistance=0.3, sound="cloth", cat_group=G_DECOR,
            tool=None, map_color="#FFFFFF", components={"minecraft:entity_fall_on": {"min_fall_distance": 1},
                                                         "shsky:cloudfluff": {}})
    g.block("wind_chime", "Wind Chime", tex="wind_chime", hardness=0.5, resistance=0.5, sound="metal", cat_group=G_DECOR,
            tool=None, render="alpha_test", map_color="#E3C25A", shape="custom",
            custom=_model("geometry.shsky.wind_chime", collision=False,
                          selection={"origin": [-4, 2, -4], "size": [8, 14, 8]},
                          extra={"minecraft:tick": {"interval_range": [160, 480], "looping": True}, "shsky:wind_chime": {}}))
    g.block("sky_lantern", "Sky Lantern", tex="sky_lantern", hardness=1.0, resistance=1, sound="lantern",
            cat_group=G_DECOR, loot="self_pickaxe", render="alpha_test", light=15, map_color="#F6E7A8", shape="custom",
            custom=_model("geometry.shsky.sky_lantern", collision=[{"origin": [-4, 0, -4], "size": [8, 10, 8]}],
                          selection={"origin": [-4, 0, -4], "size": [8, 10, 8]}))
    g.block("skybloom", "Skybloom", tex="skybloom", hardness=0, resistance=0, sound="grass", cat_group=G_DECOR,
            tool=None, render="alpha_test_single_sided", map_color="#F6E7A8", shape="custom",
            custom=_plant("skybloom", selection=[3, 10], extra={"minecraft:flower_pottable": {}}))
    g.block("goldwood_sapling", "Goldwood Sapling", tex="goldwood_sapling", hardness=0, resistance=0, sound="grass",
            cat_group=g.G_WOOD, tool=None, render="alpha_test_single_sided", map_color="#E2B93B", shape="custom",
            custom=_plant("goldwood_sapling", selection=[5, 12],
                          extra={"minecraft:flower_pottable": {}, "shsky:sapling": {"tree": "goldwood"}}))
    bush_textures = {f"cloudberry_bush_{i}" for i in range(4)}
    bush = _plant("cloudberry_bush_0", selection=[6, 12], extra={"shsky:cloudberry_bush": {}})
    bush["desc"] = {"states": {"shsky:age": [0, 1, 2, 3]}}
    bush["perms"] = [{"condition": f"q.block_state('shsky:age') == {i}", "components": {"minecraft:material_instances": {
        "*": {"texture": f"shsky:cloudberry_bush_{i}", "render_method": "alpha_test_single_sided",
              "ambient_occlusion": 0.0, "face_dimming": False}}}} for i in range(4)]
    g.block("cloudberry_bush", "Cloudberry Bush", tex="cloudberry_bush_0", hardness=0, resistance=0, sound="grass",
            cat_group=None, tool=None, render="alpha_test_single_sided", map_color="#C3D27A", shape="custom", custom=bush,
            loot=("drop_unless_silk", "cloudberry"))
    assert bush_textures  # every stage texture is built from textures_src/blocks/cloudberry_bush.family.json
    hive = {"desc": {"states": {"shsky:honey": [0, 1, 2, 3]}},
            "components": {"minecraft:geometry": "minecraft:geometry.full_block", "shsky:sunmoth_hive": {}},
            "perms": [{"condition": "q.block_state('shsky:honey') == 3", "components": {"minecraft:material_instances": {
                "*": {"texture": "shsky:sunmoth_hive_full", "render_method": "opaque"},
                "up": {"texture": "shsky:sunmoth_hive_top", "render_method": "opaque"},
                "down": {"texture": "shsky:sunmoth_hive_top", "render_method": "opaque"}}}}]}
    g.block("sunmoth_hive", "Sunmoth Hive", tex={"*": "sunmoth_hive_side", "up": "sunmoth_hive_top", "down": "sunmoth_hive_top"},
            hardness=0.6, resistance=0.6, sound="wood", cat_group=G_DECOR, tool="axe", map_color="#E3C25A",
            shape="custom", custom=hive, flammable={"catch_chance_modifier": 5, "destroy_chance_modifier": 20})
    g.block("storm_infuser", "Storm Infuser", tex="storm_infuser", hardness=3.5, resistance=6, sound="metal",
            cat_group=G_DECOR, loot="self_pickaxe", render="alpha_test", light=6, map_color="#4F8CFF", shape="custom",
            custom=_model("geometry.shsky.storm_infuser", collision=True, selection=True,
                          extra={"shsky:storm_infuser": {}}))

    # ------------------------------------------------------------------ items
    def simple(id_, name, cat, *, stack=64, rarity="common", tags=None, extra=None):
        comps = {"minecraft:icon": g.sid(id_), "minecraft:max_stack_size": stack}
        if rarity != "common":
            comps["minecraft:rarity"] = rarity
        if tags:
            comps["minecraft:tags"] = {"tags": tags}
        comps.update(extra or {})
        g.item(id_, name, cat_group=cat, components=comps)

    for id_, name, rarity in [("wind_essence", "Wind Essence", "common"), ("storm_feather", "Storm Feather", "common"),
                              ("sunmoth_silk", "Sunmoth Silk", "common"), ("drift_scale", "Drift Scale", "uncommon"),
                              ("sentinel_core", "Sentinel Core", "uncommon")]:
        simple(id_, name, g.G_MAT, rarity=rarity)
    simple("storm_sigil", "Storm Sigil", G_RELICS, stack=1, rarity="rare", tags=["shsky:boss_key"])
    simple("storm_core", "Storm Core", G_RELICS, stack=16, rarity="epic", tags=["shsky:boss_core"],
           extra={"minecraft:glint": True})
    simple("wind_crystal", "Wind Crystal", G_RELICS, stack=1, rarity="uncommon", extra={"shsky:wind_crystal": {"charges": 3}})
    simple("realm_compass", "Realm Compass", G_RELICS, stack=1, rarity="uncommon", extra={"shsky:realm_compass": {}})
    simple("lumenari_journal", "Lumenari Journal", G_RELICS, stack=1, rarity="uncommon", extra={"shsky:journal": {}})
    simple("skywhale_harness", "Skywhale Harness", G_RELICS, stack=1)
    simple("featherfall_charm", "Featherfall Charm", G_RELICS, stack=1, rarity="uncommon", tags=["shsky:trinket"])
    simple("eye_of_the_tempest", "Eye of the Tempest", G_RELICS, stack=1, rarity="rare", tags=["shsky:trinket"],
           extra={"minecraft:glint": True})
    simple("stormcaller_spear", "Stormcaller Spear", G_RELICS, stack=1, rarity="rare",
           tags=["shsky:weapon", "shsky:storm_chargeable", "minecraft:is_trident"],
           extra={"minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": 900}, "minecraft:damage": 8,
                  "minecraft:enchantable": {"slot": "sword", "value": 15},
                  "minecraft:repairable": {"repair_items": [{"items": ["shsky:stormglass_shard"], "repair_amount": "q.max_durability * 0.25"}]},
                  "minecraft:use_animation": "spear",
                  "minecraft:use_modifiers": {"use_duration": 3600, "movement_modifier": 0.6},
                  "minecraft:throwable": {"do_swing_animation": False, "launch_power_scale": 1.2, "max_draw_duration": 1.0,
                                          "max_launch_power": 2.6, "min_draw_duration": 0.25,
                                          "scale_power_by_draw_duration": True},
                  "minecraft:projectile": {"projectile_entity": "shsky:stormcaller_spear_thrown", "minimum_critical_power": 1.0},
                  "minecraft:can_destroy_in_creative": False, "shsky:spear": {}})
    simple("zephyr_fan", "Zephyr Fan", G_RELICS, stack=1, rarity="uncommon", tags=["shsky:weapon", "shsky:storm_chargeable"],
           extra={"minecraft:durability": {"max_durability": 400}, "minecraft:damage": 4,
                  "minecraft:can_destroy_in_creative": False, "shsky:zephyr_fan": {}})

    def food(id_, name, nutrition, saturation, *, stack=64, drink=False, always=False, effects=None, cure=None,
             placer=None, duration=1.6):
        comps = {"minecraft:icon": g.sid(id_), "minecraft:max_stack_size": stack,
                 "minecraft:food": {"nutrition": nutrition, "saturation_modifier": saturation, "can_always_eat": always},
                 "minecraft:use_animation": "drink" if drink else "eat",
                 "minecraft:use_modifiers": {"use_duration": duration, "movement_modifier": 0.35},
                 "shsky:food": {"effects": effects or [], "cure": cure or []}}
        if drink:
            comps["minecraft:food"]["using_converts_to"] = "minecraft:glass_bottle"
        if placer:
            comps["minecraft:block_placer"] = {"block": placer, "use_on": PLANT_SOIL}
        g.item(id_, name, cat_group=G_FOOD, components=comps)

    food("cloudberry", "Cloudberry", 2, 0.6, effects=[["slow_falling", 40, 0]], placer="shsky:cloudberry_bush", duration=1.0)
    food("sunhoney_bottle", "Sunhoney Bottle", 6, 0.6, stack=16, drink=True, always=True,
         effects=[["slow_falling", 200, 0]], cure=["poison"])
    food("sky_pie", "Sky Pie", 8, 0.6)

    g.SCRIPT_DATA_EXTRA["TRINKETS"] = ["shsky:featherfall_charm", "shsky:eye_of_the_tempest"]

    # ------------------------------------------------------------------ recipes
    def recipes() -> None:
        g.shaped("wind_crystal", [" E ", "EAE", " E "], {"E": "wind_essence", "A": "aurium_ingot"}, "wind_crystal")
        g.shaped("stormcaller_spear", ["F G", " A ", "G F"], {"F": "storm_feather", "G": "stormglass_shard", "A": "aurium_ingot"},
                 "stormcaller_spear", unlock="stormglass_shard")
        g.shaped("zephyr_fan", ["SES", "E E", "K K"], {"S": "sunmoth_silk", "E": "wind_essence", "K": "minecraft:stick"}, "zephyr_fan")
        g.shaped("storm_sigil", ["GWG", "GBG"], {"G": "stormglass_shard", "W": "wind_crystal", "B": "aurium_block"},
                 "storm_sigil", unlock="stormglass_shard")
        g.shaped("realm_compass", ["A A", " F ", "ACA"], {"A": "aurium_ingot", "F": "sky_fragment", "C": "sentinel_core"},
                 "realm_compass", unlock="sentinel_core")
        g.shapeless("lumenari_journal", [("minecraft:book", 1), ("sunmoth_silk", 1)], "lumenari_journal")
        g.shapeless("sky_pie", [("cloudberry", 3), ("sunhoney_bottle", 1), ("minecraft:egg", 1), ("minecraft:sugar", 1)], "sky_pie")
        g.shaped("featherfall_charm", [" S ", "SAS", " S "], {"S": "sunmoth_silk", "A": "aurium_ingot"}, "featherfall_charm")
        g.shaped("skywhale_harness", ["LSL", "SAS", "LPA"], {"L": "minecraft:leather", "S": "sunmoth_silk",
                                                            "A": "aurium_ingot", "P": "goldwood_planks"}, "skywhale_harness",
                 unlock="sunmoth_silk")
        g.shaped("updraft_vent", ["BEB", "B B", "BAB"], {"B": "skystone_bricks", "E": "wind_essence", "A": "aurium_ingot"},
                 "updraft_vent", 2, unlock="wind_essence")
        g.shaped("sky_lantern", ["NNN", "NTN", "NNN"], {"N": "aurium_nugget", "T": "minecraft:torch"}, "sky_lantern")
        g.shaped("wind_chime", [" S ", "NNN", "N N"], {"S": "minecraft:string", "N": "aurium_nugget"}, "wind_chime")
        g.shapeless("cloudfluff", [("wind_essence", 1), ("minecraft:white_wool", 4)], "cloudfluff", 4)
        g.shaped("storm_infuser", ["GRG", "ABA", "AAA"], {"G": "stormglass_shard", "R": "minecraft:lightning_rod",
                                                         "A": "aurium_ingot", "B": "stormglass_block"}, "storm_infuser",
                 unlock="stormglass_shard")

    g.RECIPE_HOOKS.append(recipes)

    # ------------------------------------------------------------------ gameplay text
    g.LANG.update({
        "shsky.portal.ignite": "The Sunstone frame drinks the light of the Sky Fragment.",
        "shsky.portal.invalid": "The frame must be 4 Sunstone Bricks wide and 5 tall around a 2×3 opening.",
        "shsky.haze.saved": "The golden haze carries you back, bruised but alive.",
        "shsky.zone.gilded_isles": "Gilded Isles",
        "shsky.zone.shattered_spires": "Shattered Spires",
        "shsky.zone.storm_reef": "Storm Reef",
        "shsky.wind_crystal.charges": "Wind Crystal charges: %s/%s",
        "shsky.wind_crystal.empty": "The Wind Crystal is empty. Stand in an updraft to recharge it.",
        "shsky.compass.target": "%s: %s blocks",
        "shsky.compass.none": "No %s found nearby",
        "shsky.compass.cycle": "Realm Compass now seeks: %s",
        "shsky.site.arrival_plaza": "Arrival Plaza",
        "shsky.site.sky_temple": "Sky Temple",
        "shsky.site.wind_spire": "Wind Spire",
        "shsky.site.sky_vault": "Sky Vault",
        "shsky.site.tempest_arena": "Tempest Arena",
        "shsky.site.last_portal": "Your last portal",
        "shsky.whale.calmed": "The Skywhale hums softly. It trusts you now.",
        "shsky.whale.needs_calm": "The Skywhale shies away. Feed it Cloudberries first.",
        "shsky.vault.wave": "The vault stirs: wave %s of %s",
        "shsky.vault.cleared": "The vault falls silent. Its treasure is yours.",
        "shsky.infuser.title": "Storm Infuser",
        "shsky.infuser.body": "Bind a Storm Charge to the item in your hand. Cost: %s Stormglass Shards and %s levels.",
        "shsky.infuser.no_item": "Hold a Shattered Sky weapon, tool or armor piece to infuse it.",
        "shsky.infuser.cost": "You need %s Stormglass Shards and %s levels.",
        "shsky.infuser.done": "Storm Charge bound: %s",
        "shsky.charge.static": "Static",
        "shsky.charge.thunderclap": "Thunderclap",
        "shsky.charge.galvanic": "Galvanic",
        "shsky.charge.grounded": "Grounded",
        "shsky.charge.static.desc": "Weapons: 15% chance to chain-zap 2 nearby enemies.",
        "shsky.charge.thunderclap.desc": "Weapons: falling critical hits call a lightning strike (10 s cooldown).",
        "shsky.charge.galvanic.desc": "Tools: Haste while held in rain or in the Storm Reef.",
        "shsky.charge.grounded.desc": "Armor: immunity to lightning.",
        "shsky.spear.recalled": "The Stormcaller Spear returns to your hand.",
        "shsky.boss.tempest.name": "The Tempest Colossus",
        "shsky.boss.tempest.title": "THE TEMPEST COLOSSUS",
        "shsky.boss.tempest.subtitle": "Storm-forged Warden of the Broken Sky",
        "shsky.boss.tempest.phase2": "The arena shatters! Break the Storm Conduits!",
        "shsky.boss.tempest.shield_down": "The storm shield falters!",
        "shsky.boss.tempest.enrage": "The Eye of the Storm opens. Find the golden platform!",
        "shsky.boss.tempest.defeated": "The Tempest Colossus falls. Somewhere far below, something stirs.",
        "shsky.boss.reset": "The guardian withdraws. The arena resets.",
        "shsky.boss.need_sigil": "The altar waits for a Storm Sigil.",
        "shsky.boss.busy": "The arena is already awake.",
        "shsky.boss.skip": "Sneak to skip",
        "shsky.whale.mourned": "The sky feels emptier. Your journal records a Skywhale that will not sing again.",
        # Milestones
        "shsky.milestone.toast": "Milestone",
        "shsky.milestone.a_piece_of_the_sky": "A Piece of the Sky",
        "shsky.milestone.a_piece_of_the_sky.desc": "Pick up a Sky Fragment",
        "shsky.milestone.gatewright": "Gatewright",
        "shsky.milestone.gatewright.desc": "Light a Sunstone portal",
        "shsky.milestone.into_the_blue": "Into the Blue",
        "shsky.milestone.into_the_blue.desc": "Enter the Skyshards",
        "shsky.milestone.not_today_haze": "Not Today, Haze",
        "shsky.milestone.not_today_haze.desc": "Get saved from the golden haze",
        "shsky.milestone.gilded": "Gilded",
        "shsky.milestone.gilded.desc": "Wear a full set of Aurium armor",
        "shsky.milestone.updraft_rider": "Updraft Rider",
        "shsky.milestone.updraft_rider.desc": "Ride an updraft 20 blocks or more",
        "shsky.milestone.whale_song": "Whale Song",
        "shsky.milestone.whale_song.desc": "Ride a harnessed Skywhale",
        "shsky.milestone.storm_chaser": "Storm Chaser",
        "shsky.milestone.storm_chaser.desc": "Mine Stormglass",
        "shsky.milestone.lightning_in_a_bottle": "Lightning in a Bottle",
        "shsky.milestone.lightning_in_a_bottle.desc": "Bind a Storm Charge at a Storm Infuser",
        "shsky.milestone.the_tempest_falls": "The Tempest Falls",
        "shsky.milestone.the_tempest_falls.desc": "Defeat the Tempest Colossus",
        # Lumenari Journal
        "shsky.journal.title": "Lumenari Journal",
        "shsky.journal.summary": "Chapters written: %s/%s  ·  Milestones: %s/%s",
        "shsky.journal.chapters": "Chapters",
        "shsky.journal.milestones": "Milestones",
        "shsky.journal.back": "Back",
        "shsky.journal.locked": "??? (sealed)",
        "shsky.journal.locked_body": "The page is blank. Keep exploring and it will fill itself in.",
        "shsky.journal.given": "A Lumenari Journal falls open in your pack.",
        "shsky.journal.chapter.1.title": "I. A Piece of the Sky",
        "shsky.journal.chapter.1.p1": "The shard in my hand is warm, and it hums when I hold it up to the sky. It isn't stone and it isn't glass. It's a piece of the sky itself, broken off and fallen.",
        "shsky.journal.chapter.1.p2": "The old ruins speak of gateways of Sunstone that once reached a city above the clouds. A frame four bricks wide and five tall, they say, and a fragment of sky to wake it.",
        "shsky.journal.chapter.1.p3": "Whoever built those gates is long gone. The pages of this journal are blank, but they fill as I walk. The journal remembers what I find.",
        "shsky.journal.chapter.2.title": "II. The People of Light",
        "shsky.journal.chapter.2.p1": "Islands of gold drift over a bottomless haze. Someone lived here: there are bridges, plazas and lanterns that still burn after untold years.",
        "shsky.journal.chapter.2.p2": "They called themselves the Lumenari. They were navigators and chime-singers, and they rode the great Skywhales from isle to isle the way we ride horses.",
        "shsky.journal.chapter.2.p3": "The murals all end the same way: a crack running across the sky, and the Lumenari looking up at it.",
        "shsky.journal.chapter.3.title": "III. The Vessel",
        "shsky.journal.chapter.3.p1": "The wind spires still breathe. Their updrafts carried the Lumenari to their workshops in the high air, where they built their greatest work.",
        "shsky.journal.chapter.3.p2": "The Star Vessel: a cage of glass and gold made to bottle starlight as endless power. They reached up and caught a star.",
        "shsky.journal.chapter.3.p3": "Something inside it was alive. The Vessel cracked, and the sky cracked with it.",
        "shsky.journal.chapter.4.title": "IV. The Storm Warden",
        "shsky.journal.chapter.4.p1": "The Tempest Colossus was never a monster. The Lumenari built it to hold the broken sky together, and it kept that watch long after there was anyone left to thank it.",
        "shsky.journal.chapter.4.p2": "Its storm core is still warm. Where it fell, the floor of the arena hums with a deeper note, coming from somewhere far below the haze.",
        "shsky.journal.chapter.4.p3": "The light that spilled from the broken Vessel went down, not up. To follow it, I'll have to go down too.",
        "shsky.journal.chapter.5.title": "V. Where the Light Went",
        "shsky.journal.chapter.6.title": "VI. The Last Vigil",
        "shsky.journal.chapter.7.title": "VII. What Waits",
        "shsky.journal.chapter.8.title": "VIII. The Sky Remembers",
    })


def write_files(g) -> None:
    W = g.write_json
    BP, RP, FV = g.BP, g.RP, g.FV
    # Biome: tags only (the void generator ignores terrain); custom tags keep vanilla mobs out.
    W(BP / "biomes" / "skyshards.biome.json", {"format_version": FV, "minecraft:biome": {
        "description": {"identifier": "shsky:skyshards"},
        "components": {"minecraft:climate": {"temperature": 0.8, "downfall": 0.4, "snow_accumulation": [0.0, 0.125]},
                       "minecraft:tags": {"tags": ["shsky_realm", "shsky_skyshards"]}}}})
    W(RP / "biomes" / "skyshards.client_biome.json", {"format_version": FV, "minecraft:client_biome": {
        "description": {"identifier": "shsky:skyshards"},
        "components": {
            "minecraft:sky_color": {"sky_color": "#9FD3FF"},
            "minecraft:fog_appearance": {"fog_identifier": "shsky:fog_skyshards"},
            "minecraft:water_appearance": {"surface_color": "#7FD0FF", "surface_opacity": 0.65},
            "minecraft:grass_appearance": {"color": "#C3D27A"},
            "minecraft:foliage_appearance": {"color": "#E2B93B"},
            "minecraft:biome_music": {"music_definition": "shsky.skyshards", "volume_multiplier": 0.8}}}})

    def fog(identifier: str, color: str, start: float, end: float, water: str = "#7FD0FF") -> dict:
        return {"format_version": "1.16.100", "minecraft:fog_settings": {
            "description": {"identifier": identifier},
            "distance": {
                "air": {"fog_start": start, "fog_end": end, "fog_color": color, "render_distance_type": "render"},
                "weather": {"fog_start": start * 0.5, "fog_end": end * 0.7, "fog_color": color, "render_distance_type": "render"},
                "water": {"fog_start": 0.0, "fog_end": 40.0, "fog_color": water, "render_distance_type": "fixed"}}}}

    W(RP / "fogs" / "skyshards.json", fog("shsky:fog_skyshards", "#F3DFA2", 0.35, 1.0))
    W(RP / "fogs" / "skyshards_spires.json", fog("shsky:fog_skyshards_spires", "#DDE9F7", 0.55, 1.0))
    W(RP / "fogs" / "skyshards_storm_reef.json", fog("shsky:fog_skyshards_storm_reef", "#5B6A8A", 0.05, 0.55))
    W(RP / "fogs" / "tempest.json", fog("shsky:fog_tempest", "#3A4258", 0.0, 0.45))

    # Music: placeholder vanilla tracks until custom OGGs exist (see docs/DESIGN.md §1.5).
    W(RP / "sounds" / "music_definitions.json", {
        "shsky.skyshards": {"event_name": "music.game.creative", "min_delay": 60, "max_delay": 180}})
    # Entity sounds reuse vanilla sound events, pitched to fit each creature.
    W(RP / "sounds.json", {"entity_sounds": {"entities": {
        "shsky:skywhale": {"volume": 1.0, "pitch": [0.4, 0.5], "events": {"ambient": "mob.dolphin.idle", "hurt": "mob.dolphin.hurt", "death": "mob.dolphin.death"}},
        "shsky:gale_wisp": {"volume": 0.8, "pitch": [1.2, 1.4], "events": {"ambient": "mob.breeze.idle_air", "hurt": "mob.breeze.hurt", "death": "mob.breeze.death"}},
        "shsky:shardling": {"volume": 0.8, "pitch": [1.4, 1.6], "events": {"hurt": "mob.irongolem.hit", "death": "mob.irongolem.death", "step": "mob.irongolem.walk"}},
        "shsky:lumenari_sentinel": {"volume": 1.0, "pitch": [0.8, 0.9], "events": {"hurt": "mob.irongolem.hit", "death": "mob.irongolem.death"}},
        "shsky:stormhawk": {"volume": 0.9, "pitch": [0.8, 1.0], "events": {"ambient": "mob.parrot.idle", "hurt": "mob.parrot.hurt", "death": "mob.parrot.death"}},
        "shsky:sunmoth": {"volume": 0.4, "pitch": [1.4, 1.6], "events": {"hurt": "mob.bat.hurt", "death": "mob.bat.death"}},
        "shsky:tempest_colossus": {"volume": 2.0, "pitch": [0.4, 0.5], "events": {"hurt": "mob.irongolem.hit", "death": "mob.irongolem.death", "step": "mob.irongolem.walk"}},
        "shsky:storm_conduit": {"volume": 1.0, "pitch": [1.0, 1.2], "events": {"hurt": "random.glass", "death": "random.glass"}},
    }}})

    # Chest loot tables, placed by the structure builders.
    def table(*pools):
        return {"pools": list(pools)}

    def pool(rolls, entries):
        return {"rolls": rolls, "entries": entries}

    def entry(name, weight=1, count=None):
        e = {"type": "item", "name": name, "weight": weight}
        if count:
            e["functions"] = [{"function": "set_count", "count": {"min": count[0], "max": count[1]}}]
        return e

    chests = {
        "arrival_cache": table(pool(1, [entry("shsky:cloudberry", 1, [4, 8])]),
                               pool(1, [entry("shsky:wind_essence", 1, [2, 4])]),
                               pool(1, [entry("shsky:lumenari_journal")])),
        "sky_temple": table(
            pool({"min": 3, "max": 5}, [entry("shsky:aurium_ingot", 4, [2, 5]), entry("shsky:wind_essence", 3, [2, 5]),
                                        entry("shsky:cloudberry", 3, [3, 7]), entry("shsky:sunmoth_silk", 2, [1, 3]),
                                        entry("shsky:sky_fragment", 1, [1, 1])]),
            pool(1, [entry("shsky:wind_crystal", 2), entry("shsky:featherfall_charm", 1), entry("shsky:aurium_pickaxe", 1)])),
        "wind_spire": table(
            pool({"min": 3, "max": 6}, [entry("shsky:aurium_ingot", 4, [3, 6]), entry("shsky:wind_essence", 4, [3, 6]),
                                        entry("shsky:storm_feather", 2, [1, 3]), entry("shsky:stormglass_shard", 1, [1, 2])]),
            pool(1, [entry("shsky:sentinel_core", 2), entry("shsky:zephyr_fan", 1), entry("shsky:aurium_chestplate", 1)])),
        "sky_vault": table(
            pool({"min": 2, "max": 4}, [entry("shsky:raw_aurium", 3, [4, 9]), entry("shsky:aurium_block", 1, [1, 1]),
                                        entry("shsky:stormglass_shard", 2, [1, 3]), entry("shsky:sky_fragment", 1, [1, 2])]),
            pool(1, [entry("shsky:wind_crystal", 2), entry("shsky:aurium_sword", 1), entry("shsky:realm_compass", 1)])),
    }
    for name, doc in chests.items():
        W(BP / "loot_tables" / "shsky" / "chests" / f"{name}.json", doc)
