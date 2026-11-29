"""Entity definitions and writers: behavior (BP), client entity (RP), spawn rules, loot, lang.

Geometry, animation and texture identifiers follow docs/MODEL_BRIEFS.md exactly: the real models come
from Blockbench, and tools/placeholders.py supplies stand-ins (injected at package time) until they do.
"""

from __future__ import annotations

import copy
import shutil

ENTITY_FV = "1.21.90"
ENTITIES: list[dict] = []
SPAWN_RULES: dict[str, dict] = {}
LOOT: dict[str, dict] = {}


# ----------------------------------------------------------------------------- helpers
def health(v: int) -> dict:
    return {"minecraft:health": {"value": v, "max": v}}


def family(*names: str) -> dict:
    return {"minecraft:type_family": {"family": list(names)}}


def target_players(priority: int, distance: float = 24, must_see: bool = True) -> dict:
    return {"minecraft:behavior.nearest_attackable_target": {
        "priority": priority, "must_see": must_see, "reselect_targets": True, "within_radius": distance,
        "entity_types": [{"filters": {"test": "is_family", "subject": "other", "value": "player"}, "max_dist": distance}]}}


def no_fall_damage() -> dict:
    return {"minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]}}


def hover_flight(speed: float, flying: float) -> dict:
    return {
        "minecraft:physics": {"has_gravity": False},
        "minecraft:can_fly": {},
        "minecraft:movement": {"value": speed},
        "minecraft:flying_speed": {"value": flying},
        "minecraft:navigation.hover": {"can_path_over_water": True, "can_sink": False, "can_pass_doors": False,
                                       "can_path_from_air": True, "avoid_water": True, "avoid_damage_blocks": True},
        "minecraft:movement.hover": {},
    }


def walker(speed: float) -> dict:
    return {
        "minecraft:physics": {},
        "minecraft:movement": {"value": speed},
        "minecraft:navigation.walk": {"can_path_over_water": True, "avoid_damage_blocks": True, "avoid_water": True},
        "minecraft:movement.basic": {},
        "minecraft:jump.static": {},
        "minecraft:behavior.float": {"priority": 0},
    }


def despawning() -> dict:
    return {"minecraft:despawn": {"despawn_from_distance": {"min_distance": 48, "max_distance": 96}}}


def loot_ref(name: str) -> dict:
    return {"minecraft:loot": {"table": f"loot_tables/shsky/entities/{name}.json"}}


def drop(item: str, lo: int, hi: int, chance: float | None = None, looting: bool = True) -> dict:
    functions = [{"function": "set_count", "count": {"min": lo, "max": hi}}]
    if looting:
        functions.append({"function": "looting_enchant", "count": {"min": 0, "max": 1}})
    pool = {"rolls": 1, "entries": [{"type": "item", "name": item, "weight": 1, "functions": functions}]}
    if chance is not None:
        pool["conditions"] = [{"condition": "killed_by_player"}, {"condition": "random_chance_with_looting",
                                                                  "chance": chance, "looting_multiplier": 0.05}]
    return pool


def entity(id_: str, name: str, *, components: dict, groups: dict | None = None, events: dict | None = None,
           properties: dict | None = None, spawnable: bool = True, egg: tuple[str, str] | None = None,
           client: dict, loot: list | None = None, spawn: dict | None = None) -> None:
    ENTITIES.append(dict(id=id_, name=name, components=components, groups=groups or {}, events=events or {},
                         properties=properties or {}, spawnable=spawnable, egg=egg, client=client))
    if loot is not None:
        LOOT[id_] = {"pools": loot}
    if spawn:
        SPAWN_RULES[id_] = spawn


def client(name: str, anims: dict[str, str], animate: list, *, material: str = "entity_alphatest",
           textures: dict[str, str] | None = None, render: str = "controller.render.shsky.default") -> dict:
    tex = {"default": f"textures/entity/shsky/{name}"}
    tex.update(textures or {})
    return {
        "materials": {"default": material},
        "textures": tex,
        "geometry": {"default": f"geometry.shsky.{name}"},
        "animations": anims,
        "scripts": {"animate": animate},
        "render_controllers": [render],
    }


def anims(name: str, *names: str, look: bool = False) -> dict:
    out = {n: f"animation.shsky.{name}.{n}" for n in names}
    if look:
        out["look_at_target"] = "animation.common.look_at_target"
    return out


def spawn_rule(population: str, blocks: list[str], *, weight: int, herd: tuple[int, int], density: int,
               brightness: tuple[int, int] = (0, 15)) -> dict:
    return {
        "population": population,
        "conditions": [{
            "minecraft:spawns_on_surface": {},
            "minecraft:spawns_on_block_filter": blocks,
            "minecraft:brightness_filter": {"min": brightness[0], "max": brightness[1], "adjust_for_weather": False},
            "minecraft:weight": {"default": weight},
            "minecraft:herd": {"min_size": herd[0], "max_size": herd[1]},
            "minecraft:density_limit": {"surface": density},
            "minecraft:biome_filter": {"test": "has_biome_tag", "operator": "==", "value": "shsky_skyshards"},
        }],
    }


def scale_groups(base: int, factors=(1.0, 1.6, 2.1, 2.5, 2.8)) -> tuple[dict, dict]:
    """Health component groups + events for 1..5+ players (bosses scale with the party)."""
    groups, events = {}, {}
    for i, f in enumerate(factors, start=1):
        value = int(round(base * f))
        groups[f"shsky:scale_{i}"] = {"minecraft:health": {"value": value, "max": value}}
        others = [f"shsky:scale_{j}" for j in range(1, len(factors) + 1) if j != i]
        events[f"shsky:scale_{i}"] = {"add": {"component_groups": [f"shsky:scale_{i}"]},
                                      "remove": {"component_groups": others}}
    return groups, events


# ----------------------------------------------------------------------------- Skyshards entities
def register_skyshards(g) -> None:
    CLOUDBERRY = "shsky:cloudberry"
    holding = lambda item: {"test": "has_equipment", "subject": "other", "domain": "hand", "value": item}  # noqa: E731
    is_player = {"test": "is_family", "subject": "other", "value": "player"}

    # Skywhale: passive giant flyer. Feed 3 Cloudberries (script counts) to calm it, then harness it to ride.
    entity("shsky:skywhale", "Skywhale", egg=("#F2E8D0", "#8FC8F0"),
           properties={"shsky:calm": {"type": "bool", "default": False},
                       "shsky:harnessed": {"type": "bool", "default": False, "client_sync": True}},
           components={
               **family("shsky_skywhale", "mob"), **health(80), **hover_flight(0.08, 0.12), **no_fall_damage(),
               "minecraft:collision_box": {"width": 3.5, "height": 3.0},
               "minecraft:knockback_resistance": {"value": 0.8},
               "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               "minecraft:nameable": {},
               "minecraft:behavior.random_hover": {"priority": 6, "xz_dist": 16, "y_dist": 6, "y_offset": 0, "interval": 2,
                                                   "hover_height": [8, 24]},
               "minecraft:behavior.tempt": {"priority": 4, "speed_multiplier": 1.2, "within_radius": 16, "items": [CLOUDBERRY],
                                            "can_tempt_vertically": True},
               "minecraft:behavior.look_at_player": {"priority": 8, "look_distance": 12},
               "minecraft:spawn_entity": {"entities": {"min_wait_time": 600, "max_wait_time": 900,
                                                       "spawn_sound": "plop", "spawn_item": "shsky:drift_scale"}},
               "minecraft:interact": {"interactions": [
                   {"on_interact": {"filters": {"all_of": [is_player, holding(CLOUDBERRY)]}, "event": "shsky:fed"},
                    "use_item": True, "interact_text": "action.interact.feed"},
                   {"on_interact": {"filters": {"all_of": [is_player, holding("shsky:skywhale_harness"),
                                                           {"test": "bool_property", "domain": "shsky:calm"},
                                                           {"test": "bool_property", "domain": "shsky:harnessed", "operator": "!="}]},
                                    "event": "shsky:harness"},
                    "use_item": True, "interact_text": "action.interact.saddle"}]},
               **despawning(), **loot_ref("skywhale")},
           groups={"shsky:harnessed": {
               "minecraft:persistent": {},
               "minecraft:rideable": {"seat_count": 4, "family_types": ["player"], "interact_text": "action.interact.ride.horse",
                                      "pull_in_entities": False,
                                      "seats": [{"position": [0.0, 4.6, -1.6]}, {"position": [0.0, 4.6, -0.4]},
                                                {"position": [0.0, 4.6, 0.8]}, {"position": [0.0, 4.6, 2.0]}]},
               "minecraft:input_air_controlled": {"strafe_speed_modifier": 1.0, "backwards_movement_modifier": 0.5},
               "minecraft:vertical_movement_action": {"vertical_velocity": 0.4}}},
           events={"shsky:fed": {},
                   "shsky:calm": {"set_property": {"shsky:calm": True}},
                   "shsky:harness": {"add": {"component_groups": ["shsky:harnessed"]},
                                     "remove": {"component_groups": []},
                                     "set_property": {"shsky:harnessed": True}}},
           client=client("skywhale", anims("skywhale", "swim", "idle", "bump"),
                         [{"swim": "q.modified_move_speed > 0.05"}, {"idle": "q.modified_move_speed <= 0.05"}],
                         material="entity_emissive_alpha", render="controller.render.shsky.skywhale"),
           loot=[drop("shsky:drift_scale", 1, 2, looting=False)],
           spawn=spawn_rule("animal", ["shsky:skygrass"], weight=3, herd=(1, 2), density=2))

    # Gale Wisp: hostile flyer that fires pushing gusts around the Shattered Spires.
    entity("shsky:gale_wisp", "Gale Wisp", egg=("#E8FBFF", "#FFD45A"),
           components={
               **family("shsky_gale_wisp", "monster", "mob"), **health(14), **hover_flight(0.3, 0.25), **no_fall_damage(),
               "minecraft:collision_box": {"width": 0.6, "height": 0.6},
               "minecraft:follow_range": {"value": 24},
               **target_players(2, 20),
               "minecraft:behavior.hurt_by_target": {"priority": 1},
               "minecraft:shooter": {"def": "shsky:gale_gust"},
               "minecraft:behavior.ranged_attack": {"priority": 3, "attack_interval_min": 2.0, "attack_interval_max": 3.5,
                                                    "attack_radius": 14, "speed_multiplier": 1.0},
               "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 10, "y_dist": 6, "y_offset": 1, "interval": 1,
                                                   "hover_height": [3, 9]},
               "minecraft:behavior.look_at_player": {"priority": 9, "look_distance": 10},
               **despawning(), **loot_ref("gale_wisp")},
           client=client("gale_wisp", anims("gale_wisp", "float", "attack"), ["float"], material="entity_alphablend"),
           loot=[drop("shsky:wind_essence", 0, 2)],
           spawn=spawn_rule("monster", ["shsky:skystone"], weight=6, herd=(1, 3), density=6))

    # Shardling: neutral crystal golem; rolls at you (ram attack). Storm Reef variant set by script on spawn.
    entity("shsky:shardling", "Shardling", egg=("#CFC8B8", "#F6E7A8"),
           components={
               **family("shsky_shardling", "monster", "mob"), **health(30), **walker(0.2),
               "minecraft:collision_box": {"width": 1.0, "height": 1.2},
               "minecraft:attack": {"damage": 6},
               "minecraft:variant": {"value": 0},
               "minecraft:knockback_resistance": {"value": 0.5},
               "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"},
                                                        {"cause": "projectile", "damage_multiplier": 0.5}]},
               "minecraft:behavior.hurt_by_target": {"priority": 1, "alert_same_type": True},
               "minecraft:behavior.ram_attack": {"priority": 2, "run_speed": 0.6, "ram_speed": 1.6, "min_ram_distance": 4,
                                                 "ram_distance": 8, "knockback_force": 2.0, "knockback_height": 0.1,
                                                 "cooldown_range": [8, 16],
                                                 "on_start": [{"event": "shsky:roll_start", "target": "self"}]},
               "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.1, "track_target": True},
               "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.8},
               "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 8},
               "minecraft:behavior.random_look_around": {"priority": 8},
               **despawning(), **loot_ref("shardling")},
           groups={"shsky:storm": {"minecraft:variant": {"value": 1}, **loot_ref("shardling_storm")},
                   "shsky:angry": {**target_players(2, 16, must_see=False),
                                   "minecraft:timer": {"looping": False, "time": 20,
                                                       "time_down_event": {"event": "shsky:calm", "target": "self"}}}},
           events={"shsky:become_storm": {"add": {"component_groups": ["shsky:storm"]}},
                   "shsky:anger": {"add": {"component_groups": ["shsky:angry"]}},
                   "shsky:calm": {"remove": {"component_groups": ["shsky:angry"]}},
                   "shsky:roll_start": {}},
           client=client("shardling", anims("shardling", "walk", "idle", "curl", "roll", look=True),
                         [{"walk": "q.modified_move_speed"}, "idle", "look_at_target"],
                         textures={"storm": "textures/entity/shsky/shardling_storm"},
                         render="controller.render.shsky.shardling"),
           loot=[drop("shsky:raw_aurium", 1, 3)],
           spawn=spawn_rule("monster", ["shsky:skystone", "shsky:stormslate"], weight=5, herd=(1, 2), density=5))
    LOOT["shsky:shardling_storm"] = {"pools": [drop("shsky:raw_aurium", 1, 2), drop("shsky:stormglass_shard", 1, 1, chance=0.15)]}

    # Lumenari Sentinel: dormant guardian placed by structures; wakes when a player comes close or hits it.
    entity("shsky:lumenari_sentinel", "Lumenari Sentinel", egg=("#EDE8DC", "#8FC8F0"),
           properties={"shsky:awake": {"type": "bool", "default": False, "client_sync": True}},
           components={
               **family("shsky_sentinel", "monster", "mob"), **health(60),
               "minecraft:physics": {"has_gravity": False},
               "minecraft:collision_box": {"width": 1.2, "height": 2.6},
               "minecraft:attack": {"damage": 9},
               "minecraft:knockback_resistance": {"value": 0.8},
               "minecraft:fire_immune": {},
               "minecraft:persistent": {},
               "minecraft:movement": {"value": 0.0},
               "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               **loot_ref("lumenari_sentinel")},
           groups={
               "shsky:dormant": {
                   "minecraft:entity_sensor": {"subsensors": [{"event": "shsky:awaken", "cooldown": 0.5, "range": [9.0, 6.0],
                                                               "minimum_count": 1,
                                                               "event_filters": {"all_of": [is_player,
                                                                                            {"test": "has_ability", "subject": "other", "value": "instabuild", "operator": "!="}]}}]},
                   "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "yes",
                                                             "on_damage": {"event": "shsky:awaken", "target": "self"}}]}},
               "shsky:awake": {
                   **hover_flight(0.18, 0.12),
                   "minecraft:follow_range": {"value": 32},
                   **target_players(2, 24, must_see=False),
                   "minecraft:behavior.hurt_by_target": {"priority": 1},
                   "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.2, "track_target": True,
                                                       "cooldown_time": 1.5},
                   "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 6, "y_dist": 2, "y_offset": 0, "interval": 2,
                                                       "hover_height": [0, 2]},
                   "minecraft:behavior.look_at_player": {"priority": 9, "look_distance": 12},
                   "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]}}},
           events={"minecraft:entity_spawned": {"add": {"component_groups": ["shsky:dormant"]}},
                   "shsky:awaken": {"add": {"component_groups": ["shsky:awake"]}, "remove": {"component_groups": ["shsky:dormant"]},
                                    "set_property": {"shsky:awake": True}}},
           client=client("lumenari_sentinel", anims("lumenari_sentinel", "dormant", "awaken", "float", "thrust", "pulse", look=True),
                         [{"dormant": "!q.property('shsky:awake')"}, {"float": "q.property('shsky:awake')"},
                          {"look_at_target": "q.property('shsky:awake')"}],
                         material="entity_emissive_alpha"),
           loot=[drop("shsky:sentinel_core", 1, 1, chance=0.5, looting=False)])

    # Stormhawk: neutral Storm Reef falcon; tame with Cloudberries.
    entity("shsky:stormhawk", "Stormhawk", egg=("#5E6678", "#7FB8FF"),
           components={
               **family("shsky_stormhawk", "mob"), **health(16), **hover_flight(0.3, 0.3), **no_fall_damage(),
               "minecraft:collision_box": {"width": 0.9, "height": 0.7},
               "minecraft:attack": {"damage": 4},
               "minecraft:behavior.hurt_by_target": {"priority": 1},
               "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.4, "track_target": True},
               "minecraft:behavior.look_at_player": {"priority": 9, "look_distance": 10},
               **loot_ref("stormhawk")},
           groups={
               "shsky:wild": {
                   **despawning(),
                   "minecraft:tameable": {"probability": 0.3, "tame_items": [CLOUDBERRY],
                                          "tame_event": {"event": "shsky:on_tame", "target": "self"}},
                   "minecraft:behavior.random_hover": {"priority": 8, "xz_dist": 12, "y_dist": 6, "y_offset": 2, "interval": 1,
                                                       "hover_height": [4, 12]}},
               "shsky:tamed": {
                   "minecraft:is_tamed": {}, "minecraft:persistent": {},
                   "minecraft:behavior.follow_owner": {"priority": 4, "speed_multiplier": 1.5, "start_distance": 10,
                                                       "stop_distance": 3, "can_teleport": True},
                   "minecraft:behavior.owner_hurt_by_target": {"priority": 1},
                   "minecraft:behavior.owner_hurt_target": {"priority": 2},
                   "minecraft:behavior.random_hover": {"priority": 10, "xz_dist": 4, "y_dist": 3, "y_offset": 1, "interval": 1,
                                                       "hover_height": [1, 4]}}},
           events={"minecraft:entity_spawned": {"add": {"component_groups": ["shsky:wild"]}},
                   "shsky:on_tame": {"add": {"component_groups": ["shsky:tamed"]}, "remove": {"component_groups": ["shsky:wild"]}}},
           client=client("stormhawk", anims("stormhawk", "fly", "glide", "dive", "perch", look=True),
                         [{"fly": "!q.is_on_ground && q.modified_move_speed > 0.1"},
                          {"glide": "!q.is_on_ground && q.modified_move_speed <= 0.1"},
                          {"perch": "q.is_on_ground"}, "look_at_target"],
                         material="entity_emissive_alpha"),
           loot=[drop("shsky:storm_feather", 0, 2)],
           spawn=spawn_rule("animal", ["shsky:stormslate", "shsky:charged_stormslate"], weight=4, herd=(1, 2), density=4))

    # Sunmoth: passive pollinator; flies to Skyblooms, which ripens nearby Cloudberry bushes (script).
    entity("shsky:sunmoth", "Sunmoth", egg=("#F5E6A8", "#E3C25A"),
           components={
               **family("shsky_sunmoth", "mob"), **health(6), **hover_flight(0.2, 0.15), **no_fall_damage(),
               "minecraft:collision_box": {"width": 0.5, "height": 0.3},
               "minecraft:behavior.move_to_block": {"priority": 4, "search_range": 8, "search_height": 4, "tick_interval": 20,
                                                    "start_chance": 0.3, "goal_radius": 1.0, "stay_duration": 3.0,
                                                    "target_blocks": ["shsky:skybloom"],
                                                    "on_reach": [{"event": "shsky:pollinated", "target": "self"}]},
               "minecraft:behavior.random_hover": {"priority": 6, "xz_dist": 8, "y_dist": 4, "y_offset": 0, "interval": 1,
                                                   "hover_height": [1, 4]},
               **despawning(), **loot_ref("sunmoth")},
           events={"shsky:pollinated": {}},
           client=client("sunmoth", anims("sunmoth", "flutter"), ["flutter"], material="entity_emissive_alpha"),
           loot=[drop("shsky:sunmoth_silk", 0, 1)],
           spawn=spawn_rule("ambient", ["shsky:skygrass"], weight=6, herd=(2, 4), density=6))

    # Tempest Colossus: the Skyshards boss. Movement is data-driven; attacks and phases are scripted.
    groups, events = scale_groups(600)
    groups["shsky:hover"] = {"minecraft:physics": {"has_gravity": False}, "minecraft:movement": {"value": 0.0}}
    events["shsky:hover"] = {"add": {"component_groups": ["shsky:hover"]}, "set_property": {"shsky:phase": 2}}
    events["shsky:enrage"] = {"set_property": {"shsky:phase": 3}}
    events["shsky:shield_on"] = {"set_property": {"shsky:shielded": True}}
    events["shsky:shield_off"] = {"set_property": {"shsky:shielded": False}}
    entity("shsky:tempest_colossus", "The Tempest Colossus", egg=("#3A4258", "#7FB8FF"),
           properties={"shsky:phase": {"type": "int", "range": [1, 3], "default": 1, "client_sync": True},
                       "shsky:shielded": {"type": "bool", "default": False, "client_sync": True}},
           components={
               **family("shsky_boss", "shsky_tempest", "monster", "mob"), **health(600), **walker(0.16),
               "minecraft:collision_box": {"width": 3.0, "height": 8.0},
               "minecraft:boss": {"should_darken_sky": True, "hud_range": 64},
               "minecraft:attack": {"damage": 10},
               "minecraft:knockback_resistance": {"value": 1.0},
               "minecraft:fire_immune": {},
               "minecraft:persistent": {},
               "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               "minecraft:follow_range": {"value": 48},
               "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"},
                                                        {"cause": "lightning", "deals_damage": "no"},
                                                        {"cause": "all", "damage_multiplier": 0.8}]},
               **target_players(2, 40, must_see=False),
               "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.0, "track_target": True, "cooldown_time": 2.5},
               "minecraft:behavior.look_at_player": {"priority": 8, "look_distance": 24},
               **loot_ref("tempest_colossus")},
           groups=groups, events=events,
           client=client("tempest_colossus",
                         anims("tempest_colossus", "idle", "walk", "stomp", "gust", "lanes", "hover", "stagger", "assemble", "death", look=True),
                         ["idle", {"walk": "q.property('shsky:phase') == 1 ? q.modified_move_speed : 0"},
                          {"hover": "q.property('shsky:phase') >= 2"}, "look_at_target"],
                         material="entity_emissive_alpha"),
           loot=[])

    c_groups, c_events = scale_groups(40)
    entity("shsky:storm_conduit", "Storm Conduit", egg=("#4A5268", "#7FB8FF"),
           components={
               **family("shsky_boss_part", "inanimate"), **health(40),
               "minecraft:physics": {}, "minecraft:movement": {"value": 0.0},
               "minecraft:collision_box": {"width": 1.0, "height": 1.5},
               "minecraft:knockback_resistance": {"value": 1.0},
               "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               "minecraft:fire_immune": {}, "minecraft:persistent": {},
               "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"},
                                                        {"cause": "lightning", "deals_damage": "no"}]},
               **loot_ref("storm_conduit")},
           groups=c_groups, events=c_events,
           client=client("storm_conduit", anims("storm_conduit", "spin", "shatter"), ["spin"], material="entity_emissive_alpha"),
           loot=[])

    entity("shsky:static_orb", "Static Orb", spawnable=False,
           components={
               **family("shsky_boss_part", "inanimate"), **health(4),
               "minecraft:physics": {"has_gravity": False}, "minecraft:can_fly": {},
               "minecraft:collision_box": {"width": 0.5, "height": 0.5},
               "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               "minecraft:fire_immune": {},
               "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"},
                                                        {"cause": "lightning", "deals_damage": "no"}]},
               **loot_ref("static_orb")},
           client=client("static_orb", anims("static_orb", "crackle"), ["crackle"], material="entity_emissive_alpha"),
           loot=[])

    # Projectiles.
    entity("shsky:stormcaller_spear_thrown", "Thrown Stormcaller Spear", spawnable=False,
           components={
               "minecraft:collision_box": {"width": 0.25, "height": 0.25},
               "minecraft:physics": {}, "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               "minecraft:projectile": {"on_hit": {"impact_damage": {"damage": 10, "knockback": True, "destroy_on_hit": False},
                                                   "stick_in_ground": {"shake_time": 0}},
                                        "power": 2.6, "gravity": 0.05, "uncertainty_base": 0, "uncertainty_multiplier": 0,
                                        "anchor": 1, "offset": [0, -0.1, 0], "should_bounce": True,
                                        "hit_sound": "item.trident.hit", "hit_ground_sound": "item.trident.hit_ground"},
               "minecraft:conditional_bandwidth_optimization": {"default_values": {"max_optimized_distance": 80.0,
                                                                                   "max_dropped_ticks": 7,
                                                                                   "use_motion_prediction_hints": True}}},
           client=client("stormcaller_spear_thrown", {}, [], material="entity_emissive_alpha",
                         render="controller.render.shsky.default"))
    entity("shsky:gale_gust", "Gale Gust", spawnable=False,
           components={
               "minecraft:collision_box": {"width": 0.5, "height": 0.5},
               "minecraft:physics": {}, "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
               "minecraft:projectile": {"on_hit": {"impact_damage": {"damage": 3, "knockback": True}, "remove_on_hit": {}},
                                        "power": 1.1, "gravity": 0.0, "inertia": 1.0, "liquid_inertia": 1.0,
                                        "uncertainty_base": 4, "uncertainty_multiplier": 0, "anchor": 1, "offset": [0, 0, 0],
                                        "reflect_on_hurt": True}},
           client=client("gale_gust", anims("gale_gust", "spin"), ["spin"], material="entity_alphablend"))


# ----------------------------------------------------------------------------- writers
def render_controllers() -> dict:
    base = {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}
    whale = copy.deepcopy(base)
    whale["part_visibility"] = [{"*": True}, {"harness": "q.property('shsky:harnessed')"}]
    shardling = {"arrays": {"textures": {"Array.skins": ["Texture.default", "Texture.storm"]}},
                 "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Array.skins[q.variant]"]}
    return {"format_version": "1.8.0", "render_controllers": {
        "controller.render.shsky.default": base,
        "controller.render.shsky.skywhale": whale,
        "controller.render.shsky.shardling": shardling}}


def write_all(g) -> None:
    W = g.write_json
    BP, RP = g.BP, g.RP
    for folder in (BP / "entities", RP / "entity", BP / "spawn_rules", BP / "loot_tables" / "shsky" / "entities"):
        if folder.exists():
            shutil.rmtree(folder)
    for e in ENTITIES:
        short = e["id"].split(":", 1)[1]
        desc = {"identifier": e["id"], "is_spawnable": e["spawnable"], "is_summonable": True}
        if e["properties"]:
            desc["properties"] = e["properties"]
        events = dict(e["events"])
        events.setdefault("minecraft:entity_spawned", {})
        W(BP / "entities" / f"{short}.json", {"format_version": ENTITY_FV, "minecraft:entity": {
            "description": desc, "component_groups": e["groups"], "components": e["components"], "events": events}})
        cdesc = {"identifier": e["id"], **e["client"]}
        if e["spawnable"] and e["egg"]:
            cdesc["spawn_egg"] = {"base_color": e["egg"][0], "overlay_color": e["egg"][1]}
        W(RP / "entity" / f"{short}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": cdesc}})
        g.LANG[f"entity.{e['id']}.name"] = e["name"]
        if e["spawnable"]:
            g.LANG[f"item.spawn_egg.entity.{e['id']}.name"] = f"{e['name'].removeprefix('The ')} Spawn Egg"
    for eid, table in LOOT.items():
        W(BP / "loot_tables" / "shsky" / "entities" / f"{eid.split(':', 1)[1]}.json", table)
    for eid, rule in SPAWN_RULES.items():
        W(BP / "spawn_rules" / f"{eid.split(':', 1)[1]}.json", {"format_version": "1.8.0", "minecraft:spawn_rules": {
            "description": {"identifier": eid, "population_control": rule["population"]}, "conditions": rule["conditions"]}})
    W(RP / "render_controllers" / "shsky.render_controllers.json", render_controllers())
