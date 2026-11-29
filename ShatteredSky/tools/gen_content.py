"""Generates Shattered Sky content files from the tables in this script.

    python3 tools/gen_content.py

This script is the single source of truth for repetitive content: blocks (including stairs, slabs and
walls), items (materials, tools, armor), recipes, block loot tables, Sky Fragment worldgen, the creative
item catalog, the RP lang file, texture atlases, block geometries, armor attachables and
scripts/data/content.js (the data the scripts read). Generated files are overwritten on every run; edit
the tables here instead. Hand-written files (manifests, scripts outside scripts/data, dimensions) are
never touched.

Run tools/build_textures.py first: atlas entries are created for the PNGs that exist, and the run fails
if a block or item references a texture that was not built.
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import content_skyshards  # noqa: E402  (Phase 3 tables: Skyshards blocks, items, atmosphere)
import entities  # noqa: E402  (entity definitions and writers)

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "ShatteredSky_BP"
RP = ROOT / "ShatteredSky_RP"
FV = "1.26.60"
NS = "shsky"

errors: list[str] = []
LANG: dict[str, str] = {}
RECIPE_HOOKS: list = []          # callables run inside build_recipes() (content modules add recipes here)
SCRIPT_DATA_EXTRA: dict = {}     # extra exports for scripts/data/content.js


def sid(name: str) -> str:
    return f"{NS}:{name}"


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n")


# ======================================================================================
# Tool tiers and tag sets
# ======================================================================================

ANY_PICKAXE = {"all": ["minecraft:is_tool", "minecraft:is_pickaxe"], "any": []}
STONE_PLUS = {"all": ["minecraft:is_tool", "minecraft:is_pickaxe"],
              "any": ["minecraft:stone_tier", "minecraft:iron_tier", "minecraft:diamond_tier", "minecraft:netherite_tier", "shsky:attuned_aurium"]}
IRON_PLUS = {"all": ["minecraft:is_tool", "minecraft:is_pickaxe"],
             "any": ["minecraft:iron_tier", "minecraft:diamond_tier", "minecraft:netherite_tier", "shsky:attuned_aurium"]}
ATTUNED_AURIUM = {"all": ["minecraft:is_tool", "minecraft:is_pickaxe", "shsky:attuned_aurium"], "any": []}
ATTUNED_GLIMMERITE = {"all": ["minecraft:is_tool", "minecraft:is_pickaxe", "shsky:attuned_glimmerite"], "any": []}

TIERS = {
    "aurium": dict(name="Aurium", durability=640, speed=10, sword=7, axe=6, enchant=18, repair="aurium_ingot",
                   rarity="common", tags=["minecraft:iron_tier", "shsky:attuned_aurium"],
                   kinds=["sword", "pickaxe", "axe", "shovel", "hoe"],
                   armor=dict(points=[2, 7, 5, 2], durability=[240, 350, 330, 285], enchant=18, dr=0.0)),
    "glimmerite": dict(name="Glimmerite", durability=1800, speed=9, sword=8, axe=7, enchant=12, repair="refined_glimmerite",
                       rarity="uncommon", tags=["minecraft:diamond_tier", "shsky:attuned_aurium", "shsky:attuned_glimmerite"],
                       kinds=["sword", "pickaxe", "axe", "shovel", "hoe"],
                       armor=dict(points=[3, 8, 6, 3], durability=[390, 570, 535, 465], enchant=12, dr=0.06)),
    "rotsteel": dict(name="Rotsteel", durability=1400, speed=9, sword=9, axe=8, enchant=10, repair="rotsteel_ingot",
                     rarity="uncommon", tags=["minecraft:diamond_tier", "shsky:attuned_aurium"],
                     kinds=["sword", "pickaxe", "axe"], armor=None),
    "voidglass": dict(name="Voidglass", durability=2600, speed=10, sword=10, axe=9, enchant=15, repair="voidglass_plate",
                      rarity="rare", tags=["minecraft:netherite_tier", "shsky:attuned_aurium", "shsky:attuned_glimmerite", "shsky:attuned_void"],
                      kinds=["sword", "pickaxe", "axe", "shovel", "hoe"],
                      armor=dict(points=[3, 8, 6, 3], durability=[450, 650, 610, 530], enchant=15, dr=0.15)),
    "starforged": dict(name="Starforged", durability=3600, speed=12, sword=12, axe=11, enchant=18, repair="starheart_shard",
                       rarity="epic", tags=["minecraft:netherite_tier", "shsky:attuned_aurium", "shsky:attuned_glimmerite", "shsky:attuned_void", "shsky:starforged"],
                       kinds=["sword", "pickaxe", "axe", "shovel", "hoe"],
                       armor=dict(points=[3, 8, 6, 3], durability=[520, 760, 710, 615], enchant=18, dr=0.25)),
}
# Which tiers are crafted at a table and which come from the smithing table (base tier, addition item).
SMITHING = {"voidglass": ("glimmerite", "voidglass_plate"), "starforged": ("voidglass", "starheart_shard")}
ARMOR_PIECES = [("helmet", "slot.armor.head", "armor_head", "Helmet"),
                ("chestplate", "slot.armor.chest", "armor_torso", "Chestplate"),
                ("leggings", "slot.armor.legs", "armor_legs", "Leggings"),
                ("boots", "slot.armor.feet", "armor_feet", "Boots")]
KIND_NAMES = {"sword": "Sword", "pickaxe": "Pickaxe", "axe": "Axe", "shovel": "Shovel", "hoe": "Hoe"}
KIND_TAGS = {"sword": ["minecraft:is_sword"], "pickaxe": ["minecraft:is_pickaxe"], "axe": ["minecraft:is_axe"],
             "shovel": ["minecraft:is_shovel"], "hoe": ["minecraft:is_hoe"]}
DIG_TAG = {"pickaxe": "minecraft:is_pickaxe_item_destructible", "axe": "minecraft:is_axe_item_destructible",
           "shovel": "minecraft:is_shovel_item_destructible", "hoe": "minecraft:is_hoe_item_destructible"}

# ======================================================================================
# Blocks
# ======================================================================================

BLOCKS: list[dict] = []          # every block definition (dicts, see block() below)
CATALOG: dict[str, dict] = {}    # group key -> {"category", "name", "icon", "items": []}
ORES: dict[str, dict] = {}       # ore block id -> script data
SLABS: list[str] = []
STAIRS: list[str] = []
WALLS: list[str] = []
STRIPPABLE: dict[str, str] = {}


def group(key: str, category: str, name: str, icon: str) -> str:
    gid = f"{NS}:itemGroup.name.{key}"
    CATALOG[gid] = {"category": category, "name": name, "icon": sid(icon), "items": []}
    return gid


G_SUN = group("sunstone", "construction", "Sunstone", "sunstone_bricks")
G_SKY = group("skystone", "construction", "Skystone", "skystone_bricks")
G_WOOD = group("goldwood", "construction", "Goldwood", "goldwood_planks")
G_UMB = group("umbral", "construction", "Umbral Stone", "umbral_bricks")
G_VOID = group("voidstone", "construction", "Voidstone", "voidstone_bricks")
G_MIN = group("mineral_blocks", "construction", "Lumenari Mineral Blocks", "aurium_block")
G_ORE = group("ores", "nature", "Shattered Sky Ores", "aurium_ore")
G_GROUND = group("realm_ground", "nature", "Realm Ground", "skygrass")
G_MAT = group("materials", "items", "Shattered Sky Materials", "sky_fragment")
GEAR_GROUPS = {t: group(f"{t}_gear", "equipment", f"{d['name']} Gear", f"{t}_pickaxe") for t, d in TIERS.items()}


def block(id_: str, name: str, *, tex, hardness: float, resistance: float, sound: str, cat_group: str | None,
          tool: str | None = "pickaxe", loot=None, light: int = 0, map_color: str = "#888888",
          shape: str = "full", render: str = "opaque", components: dict | None = None,
          flammable: dict | None = None, ore: dict | None = None, custom: dict | None = None) -> dict:
    """`cat_group=None` hides the block from the creative menu (technical blocks).
    `shape="custom"` takes `custom={"desc": {...}, "components": {...}, "perms": [...]}` verbatim
    (geometry included); `hardness < 0` makes the block unbreakable."""
    d = dict(id=id_, name=name, tex=tex, hardness=hardness, resistance=resistance, sound=sound, group=cat_group,
             tool=tool, loot=loot, light=light, map=map_color, shape=shape, render=render,
             components=components or {}, flammable=flammable, ore=ore, custom=custom or {})
    BLOCKS.append(d)
    if cat_group:
        CATALOG[cat_group]["items"].append(sid(id_))
    return d


def building_family(base: str, base_name: str, *, tex: str, hardness: float, resistance: float, sound: str,
                    cat_group: str, tool: str | None = "pickaxe", loot="self_pickaxe", light: int = 0,
                    map_color: str = "#888888", walls: bool = True, flammable: dict | None = None,
                    stonecutter_from: list[str] | None = None) -> None:
    """Stairs, slab and (optionally) wall variants that reuse `tex`."""
    common = dict(tex=tex, hardness=hardness, resistance=resistance, sound=sound, cat_group=cat_group, tool=tool,
                  loot=loot, light=light, map_color=map_color, flammable=flammable)
    block(f"{base}_stairs", f"{base_name} Stairs", shape="stairs", **common)
    block(f"{base}_slab", f"{base_name} Slab", shape="slab", **common)
    STAIRS.append(sid(f"{base}_stairs"))
    SLABS.append(sid(f"{base}_slab"))
    if walls:
        block(f"{base}_wall", f"{base_name} Wall", shape="wall", **common)
        WALLS.append(sid(f"{base}_wall"))
    FAMILY_SOURCES.append((base, walls, stonecutter_from or []))


FAMILY_SOURCES: list[tuple[str, bool, list[str]]] = []

# ---- Overworld ----
block("sky_fragment_ore", "Sky Fragment Ore", tex="sky_fragment_ore", hardness=3.0, resistance=3, sound="stone",
      cat_group=G_ORE, loot=("ore", "sky_fragment", IRON_PLUS), map_color="#8FC8F0",
      ore=dict(drop="sky_fragment", xp=[3, 7], fortune=True, hint="shsky.hint.iron_pickaxe"))
block("end_stone_sky_fragment_ore", "End Stone Sky Fragment Ore", tex="end_stone_sky_fragment_ore", hardness=3.0,
      resistance=9, sound="stone", cat_group=G_ORE, loot=("ore", "sky_fragment", IRON_PLUS), map_color="#DCD8A2",
      ore=dict(drop="sky_fragment", xp=[3, 7], fortune=True, hint="shsky.hint.iron_pickaxe"))
block("sunstone_bricks", "Sunstone Bricks", tex="sunstone_bricks", hardness=2.0, resistance=6, sound="stone",
      cat_group=G_SUN, loot="self_pickaxe", map_color="#E2C98A")
building_family("sunstone_brick", "Sunstone Brick", tex="sunstone_bricks", hardness=2.0, resistance=6, sound="stone",
                cat_group=G_SUN, map_color="#E2C98A", stonecutter_from=["sunstone_bricks"])
block("chiseled_sunstone", "Chiseled Sunstone", tex="chiseled_sunstone", hardness=2.0, resistance=6, sound="stone",
      cat_group=G_SUN, loot="self_pickaxe", map_color="#E2C98A")

# ---- Skyshards ----
block("skystone", "Skystone", tex="skystone", hardness=1.5, resistance=6, sound="stone", cat_group=G_SKY,
      loot=("drop", "cobbled_skystone", ANY_PICKAXE), map_color="#CFC8B8")
for base, name, tex in [("cobbled_skystone", "Cobbled Skystone", "cobbled_skystone"),
                        ("polished_skystone", "Polished Skystone", "polished_skystone"),
                        ("skystone_bricks", "Skystone Bricks", "skystone_bricks")]:
    block(base, name, tex=tex, hardness=2.0 if base.startswith("cobbled") else 1.5, resistance=6, sound="stone",
          cat_group=G_SKY, loot="self_pickaxe", map_color="#CFC8B8")
building_family("cobbled_skystone", "Cobbled Skystone", tex="cobbled_skystone", hardness=2.0, resistance=6,
                sound="stone", cat_group=G_SKY, map_color="#CFC8B8", stonecutter_from=["cobbled_skystone"])
building_family("polished_skystone", "Polished Skystone", tex="polished_skystone", hardness=1.5, resistance=6,
                sound="stone", cat_group=G_SKY, map_color="#CFC8B8", stonecutter_from=["polished_skystone", "skystone"])
building_family("skystone_brick", "Skystone Brick", tex="skystone_bricks", hardness=1.5, resistance=6, sound="stone",
                cat_group=G_SKY, map_color="#CFC8B8", stonecutter_from=["skystone_bricks", "polished_skystone", "skystone"])
block("skygrass", "Skygrass", tex={"*": "skygrass_side", "up": "skygrass_top", "down": "skygrass_bottom"},
      hardness=0.6, resistance=0.6, sound="grass", cat_group=G_GROUND, tool="shovel",
      loot=("drop_unless_silk", "sky_soil"), map_color="#C3D27A")
block("sky_soil", "Sky Soil", tex="sky_soil", hardness=0.5, resistance=0.5, sound="gravel", cat_group=G_GROUND,
      tool="shovel", map_color="#B39A72")
WOOD_FLAME = {"catch_chance_modifier": 5, "destroy_chance_modifier": 5}
block("goldwood_log", "Goldwood Log", tex={"*": "goldwood_log", "up": "goldwood_log_top", "down": "goldwood_log_top"},
      hardness=2.0, resistance=2, sound="wood", cat_group=G_WOOD, tool="axe", shape="log", map_color="#8A6A3A",
      flammable=WOOD_FLAME)
block("stripped_goldwood_log", "Stripped Goldwood Log",
      tex={"*": "stripped_goldwood_log", "up": "stripped_goldwood_log_top", "down": "stripped_goldwood_log_top"},
      hardness=2.0, resistance=2, sound="wood", cat_group=G_WOOD, tool="axe", shape="log", map_color="#D9B26A",
      flammable=WOOD_FLAME)
STRIPPABLE[sid("goldwood_log")] = sid("stripped_goldwood_log")
block("goldwood_planks", "Goldwood Planks", tex="goldwood_planks", hardness=2.0, resistance=3, sound="wood",
      cat_group=G_WOOD, tool="axe", map_color="#C9A15A", flammable={"catch_chance_modifier": 5, "destroy_chance_modifier": 20})
building_family("goldwood", "Goldwood", tex="goldwood_planks", hardness=2.0, resistance=3, sound="wood",
                cat_group=G_WOOD, tool="axe", loot=None, map_color="#C9A15A", walls=False,
                flammable={"catch_chance_modifier": 5, "destroy_chance_modifier": 20})
block("goldwood_leaves", "Goldwood Leaves", tex="goldwood_leaves", hardness=0.2, resistance=0.2, sound="grass",
      cat_group=G_GROUND, tool="hoe", shape="leaves", render="alpha_test", loot=("leaves",), map_color="#E2B93B",
      flammable={"catch_chance_modifier": 30, "destroy_chance_modifier": 60})
block("aurium_ore", "Aurium Ore", tex="aurium_ore", hardness=3.0, resistance=3, sound="stone", cat_group=G_ORE,
      loot=("ore", "raw_aurium", IRON_PLUS), map_color="#E3C25A",
      ore=dict(drop="raw_aurium", xp=[0, 0], fortune=True, hint="shsky.hint.iron_pickaxe"))
block("raw_aurium_block", "Block of Raw Aurium", tex="raw_aurium_block", hardness=5.0, resistance=6, sound="stone",
      cat_group=G_MIN, loot="self_stone_plus", map_color="#E3C25A")
block("aurium_block", "Block of Aurium", tex="aurium_block", hardness=5.0, resistance=6, sound="metal",
      cat_group=G_MIN, loot="self_stone_plus", map_color="#E3C25A")
block("aurium_bricks", "Aurium Bricks", tex="aurium_bricks", hardness=3.0, resistance=6, sound="metal",
      cat_group=G_MIN, loot="self_pickaxe", map_color="#EAD38C")
building_family("aurium_brick", "Aurium Brick", tex="aurium_bricks", hardness=3.0, resistance=6, sound="metal",
                cat_group=G_MIN, map_color="#EAD38C", stonecutter_from=["aurium_bricks"])
block("stormslate", "Stormslate", tex="stormslate", hardness=2.0, resistance=6, sound="deepslate",
      cat_group=G_GROUND, loot="self_pickaxe", map_color="#4A5268")
block("charged_stormslate", "Charged Stormslate", tex="charged_stormslate", hardness=2.5, resistance=6,
      sound="deepslate", cat_group=G_GROUND, loot="self_pickaxe", light=3, map_color="#5C8FE0")
block("stormglass_ore", "Stormglass Ore", tex="stormglass_ore", hardness=4.0, resistance=4, sound="deepslate",
      cat_group=G_ORE, loot=("ore", "stormglass_shard", ATTUNED_AURIUM, [1, 2]), light=4, map_color="#4F8CFF",
      ore=dict(drop="stormglass_shard", xp=[3, 7], fortune=True, hint="shsky.hint.attuned_aurium"))
block("stormglass_block", "Block of Stormglass", tex="stormglass_block", hardness=4.0, resistance=6,
      sound="amethyst_block", cat_group=G_MIN, loot="self_pickaxe", light=6, map_color="#4F8CFF")

# ---- Underglow ----
block("umbral_stone", "Umbral Stone", tex="umbral_stone", hardness=1.5, resistance=6, sound="stone", cat_group=G_UMB,
      loot=("drop", "cobbled_umbral_stone", ANY_PICKAXE), map_color="#3B4A53")
for base, name in [("cobbled_umbral_stone", "Cobbled Umbral Stone"), ("polished_umbral_stone", "Polished Umbral Stone"),
                   ("umbral_bricks", "Umbral Bricks")]:
    block(base, name, tex=base, hardness=2.0 if base.startswith("cobbled") else 1.5, resistance=6, sound="stone",
          cat_group=G_UMB, loot="self_pickaxe", map_color="#3B4A53")
building_family("cobbled_umbral_stone", "Cobbled Umbral Stone", tex="cobbled_umbral_stone", hardness=2.0,
                resistance=6, sound="stone", cat_group=G_UMB, map_color="#3B4A53", stonecutter_from=["cobbled_umbral_stone"])
building_family("polished_umbral_stone", "Polished Umbral Stone", tex="polished_umbral_stone", hardness=1.5,
                resistance=6, sound="stone", cat_group=G_UMB, map_color="#3B4A53",
                stonecutter_from=["polished_umbral_stone", "umbral_stone"])
building_family("umbral_brick", "Umbral Brick", tex="umbral_bricks", hardness=1.5, resistance=6, sound="stone",
                cat_group=G_UMB, map_color="#3B4A53", stonecutter_from=["umbral_bricks", "polished_umbral_stone", "umbral_stone"])
block("glimmerite_ore", "Glimmerite Ore", tex="glimmerite_ore", hardness=4.5, resistance=4.5, sound="stone",
      cat_group=G_ORE, loot=("ore", "glimmerite_shard", ATTUNED_AURIUM, [1, 2]), light=4, map_color="#3FE0D0",
      ore=dict(drop="glimmerite_shard", xp=[3, 7], fortune=True, hint="shsky.hint.attuned_aurium"))
block("glimmerite_cluster", "Glimmerite Cluster", tex="glimmerite_cluster", hardness=1.5, resistance=1.5,
      sound="amethyst_cluster", cat_group=G_GROUND, shape="cross", render="alpha_test_single_sided",
      loot=("ore", "glimmerite_shard", ATTUNED_AURIUM, [1, 4]), light=8, map_color="#3FE0D0",
      ore=dict(drop="glimmerite_shard", xp=[1, 3], fortune=True, hint="shsky.hint.attuned_aurium"))
block("glimmerite_block", "Block of Glimmerite", tex="glimmerite_block", hardness=5.0, resistance=6,
      sound="amethyst_block", cat_group=G_MIN, loot="self_pickaxe", light=12, map_color="#3FE0D0")
block("glimmerite_bricks", "Glimmerite Bricks", tex="glimmerite_bricks", hardness=3.0, resistance=6,
      sound="amethyst_block", cat_group=G_MIN, loot="self_pickaxe", light=10, map_color="#2FA79D")
building_family("glimmerite_brick", "Glimmerite Brick", tex="glimmerite_bricks", hardness=3.0, resistance=6,
                sound="amethyst_block", cat_group=G_MIN, light=10, map_color="#2FA79D",
                stonecutter_from=["glimmerite_bricks"])
block("rotsteel_ore", "Rotsteel Ore", tex="rotsteel_ore", hardness=3.5, resistance=3.5, sound="stone", cat_group=G_ORE,
      loot=("ore", "raw_rotsteel", ATTUNED_AURIUM), map_color="#6F7F4E",
      ore=dict(drop="raw_rotsteel", xp=[0, 0], fortune=True, hint="shsky.hint.attuned_aurium"))
block("raw_rotsteel_block", "Block of Raw Rotsteel", tex="raw_rotsteel_block", hardness=5.0, resistance=6,
      sound="stone", cat_group=G_MIN, loot="self_stone_plus", map_color="#6F7F4E")
block("rotsteel_block", "Block of Rotsteel", tex="rotsteel_block", hardness=5.0, resistance=6, sound="metal",
      cat_group=G_MIN, loot="self_stone_plus", map_color="#6F7F4E")
block("rotsteel_grate", "Rotsteel Grate", tex="rotsteel_grate", hardness=3.0, resistance=6, sound="copper",
      cat_group=G_MIN, loot="self_pickaxe", render="alpha_test", map_color="#6F7F4E",
      components={"minecraft:light_dampening": 0})

# ---- Hollow Throne ----
block("voidstone", "Voidstone", tex="voidstone", hardness=3.0, resistance=9, sound="stone", cat_group=G_VOID,
      loot="self_pickaxe", map_color="#1D1828")
block("polished_voidstone", "Polished Voidstone", tex="polished_voidstone", hardness=3.0, resistance=9, sound="stone",
      cat_group=G_VOID, loot="self_pickaxe", map_color="#1D1828")
block("voidstone_bricks", "Voidstone Bricks", tex="voidstone_bricks", hardness=3.0, resistance=9, sound="stone",
      cat_group=G_VOID, loot="self_pickaxe", map_color="#1D1828")
building_family("polished_voidstone", "Polished Voidstone", tex="polished_voidstone", hardness=3.0, resistance=9,
                sound="stone", cat_group=G_VOID, map_color="#1D1828", stonecutter_from=["polished_voidstone", "voidstone"])
building_family("voidstone_brick", "Voidstone Brick", tex="voidstone_bricks", hardness=3.0, resistance=9,
                sound="stone", cat_group=G_VOID, map_color="#1D1828",
                stonecutter_from=["voidstone_bricks", "polished_voidstone", "voidstone"])
block("starstone", "Starstone", tex="starstone", hardness=3.0, resistance=9, sound="stone", cat_group=G_VOID,
      loot="self_pickaxe", light=12, map_color="#C9C4FF")
block("voidglass_ore", "Voidglass Ore", tex="voidglass_ore", hardness=30.0, resistance=1200, sound="ancient_debris",
      cat_group=G_ORE, loot=("ore", "voidglass_shard", ATTUNED_GLIMMERITE), map_color="#2A2442",
      ore=dict(drop="voidglass_shard", xp=[5, 10], fortune=False, hint="shsky.hint.attuned_glimmerite"))
block("voidglass_block", "Block of Voidglass", tex="voidglass_block", hardness=20.0, resistance=1200,
      sound="amethyst_block", cat_group=G_MIN, loot="self_stone_plus", map_color="#2A2442")

# ======================================================================================
# Items
# ======================================================================================

ITEMS: list[dict] = []


def item(id_: str, name: str, *, cat_group: str, components: dict, category: str | None = None) -> None:
    ITEMS.append(dict(id=id_, name=name, group=cat_group, components=components,
                      category=category or CATALOG[cat_group]["category"]))
    CATALOG[cat_group]["items"].append(sid(id_))


def material(id_: str, name: str, *, stack: int = 64, rarity: str = "common", tags: list[str] | None = None) -> None:
    comps = {"minecraft:icon": sid(id_), "minecraft:max_stack_size": stack}
    if rarity != "common":
        comps["minecraft:rarity"] = rarity
    if tags:
        comps["minecraft:tags"] = {"tags": tags}
    item(id_, name, cat_group=G_MAT, components=comps)


material("sky_fragment", "Sky Fragment", rarity="uncommon")
material("raw_aurium", "Raw Aurium")
material("aurium_ingot", "Aurium Ingot")
material("aurium_nugget", "Aurium Nugget")
material("stormglass_shard", "Stormglass Shard", rarity="uncommon")
material("glimmerite_shard", "Glimmerite Shard", rarity="uncommon")
material("refined_glimmerite", "Refined Glimmerite", rarity="uncommon")
material("raw_rotsteel", "Raw Rotsteel")
material("rotsteel_ingot", "Rotsteel Ingot")
material("voidglass_shard", "Voidglass Shard", rarity="rare")
material("voidglass_plate", "Voidglass Plate", rarity="rare", tags=["minecraft:transform_materials"])
material("starheart", "Starheart", stack=16, rarity="epic")
material("starheart_shard", "Starheart Shard", rarity="epic", tags=["minecraft:transform_materials"])
material("void_upgrade_template", "Void Upgrade Template", rarity="rare", tags=["minecraft:transform_templates"])

TOOLS: dict[str, dict] = {}       # item id -> {tier, kind}
ARMOR_SETS: dict[str, list[str]] = {}


def tool_damage(t: dict, kind: str) -> int:
    return {"sword": t["sword"], "axe": t["axe"], "pickaxe": t["sword"] - 3,
            "shovel": max(1, t["sword"] - 4), "hoe": 1}[kind]


for tier, t in TIERS.items():
    for kind in t["kinds"]:
        iid = f"{tier}_{kind}"
        tags = ["minecraft:is_tool", *KIND_TAGS[kind], *t["tags"], f"shsky:tier_{tier}"]
        # Smithing bases (Glimmerite -> Voidglass -> Starforged) must carry this tag to fit the base slot.
        if tier in ("glimmerite", "voidglass") and kind in TIERS["voidglass"]["kinds"]:
            tags.append("minecraft:transformable_items")
        comps = {
            "minecraft:icon": sid(iid),
            "minecraft:max_stack_size": 1,
            "minecraft:hand_equipped": True,
            "minecraft:durability": {"max_durability": t["durability"]},
            "minecraft:damage": tool_damage(t, kind),
            "minecraft:enchantable": {"slot": kind, "value": t["enchant"]},
            "minecraft:repairable": {"repair_items": [{"items": [sid(t["repair"])], "repair_amount": "q.max_durability * 0.25"}]},
            "minecraft:tags": {"tags": tags},
            "shsky:tool": {"tier": tier, "kind": kind},
        }
        if t["rarity"] != "common":
            comps["minecraft:rarity"] = t["rarity"]
        if kind == "sword":
            comps["minecraft:can_destroy_in_creative"] = False
            comps["minecraft:digger"] = {"use_efficiency": False, "destroy_speeds": [
                {"block": "minecraft:web", "speed": 15}, {"block": "minecraft:bamboo", "speed": 15}]}
        else:
            comps["minecraft:digger"] = {"use_efficiency": True, "destroy_speeds": [
                {"block": {"tags": f"q.any_tag('{DIG_TAG[kind]}')"}, "speed": t["speed"]}]}
        item(iid, f"{t['name']} {KIND_NAMES[kind]}", cat_group=GEAR_GROUPS[tier], components=comps)
        TOOLS[sid(iid)] = {"tier": tier, "kind": kind}
    if t["armor"]:
        a = t["armor"]
        ids = []
        for i, (piece, slot, enchant_slot, piece_name) in enumerate(ARMOR_PIECES):
            iid = f"{tier}_{piece}"
            tags = ["minecraft:is_armor", "minecraft:trimmable_armors", f"shsky:armor_{tier}"]
            if tier in ("glimmerite", "voidglass"):
                tags.append("minecraft:transformable_items")
            comps = {
                "minecraft:icon": sid(iid),
                "minecraft:max_stack_size": 1,
                "minecraft:wearable": {"slot": slot, "protection": a["points"][i]},
                "minecraft:durability": {"max_durability": a["durability"][i]},
                "minecraft:enchantable": {"slot": enchant_slot, "value": a["enchant"]},
                "minecraft:repairable": {"repair_items": [{"items": [sid(t["repair"])], "repair_amount": "q.max_durability * 0.25"}]},
                "minecraft:tags": {"tags": tags},
            }
            if t["rarity"] != "common":
                comps["minecraft:rarity"] = t["rarity"]
            item(iid, f"{t['name']} {piece_name}", cat_group=GEAR_GROUPS[tier], components=comps)
            ids.append(sid(iid))
        ARMOR_SETS[tier] = ids

# ======================================================================================
# Writers: blocks
# ======================================================================================


def loot_path(id_: str) -> str:
    return f"loot_tables/shsky/blocks/{id_}.json"


def match_tool(filters: dict) -> dict:
    cond = {"condition": "match_tool", "minecraft:match_tool_filter_all": filters["all"]}
    if filters["any"]:
        cond["minecraft:match_tool_filter_any"] = filters["any"]
    return cond


def loot_table(b: dict) -> dict | None:
    spec = b["loot"]
    if spec is None:
        return None
    self_id = sid(b["id"])
    if spec == "self_pickaxe":
        return {"pools": [{"rolls": 1, "conditions": [match_tool(ANY_PICKAXE)], "entries": [{"type": "item", "name": self_id}]}]}
    if spec == "self_stone_plus":
        return {"pools": [{"rolls": 1, "conditions": [match_tool(STONE_PLUS)], "entries": [{"type": "item", "name": self_id}]}]}
    kind = spec[0]
    if kind == "drop":
        _, drop, filters = spec
        return {"pools": [{"rolls": 1, "conditions": [match_tool(filters)], "entries": [{"type": "item", "name": sid(drop)}]}]}
    if kind == "drop_unless_silk":
        return {"pools": [{"rolls": 1, "entries": [{"type": "item", "name": sid(spec[1])}]}]}
    if kind == "ore":
        drop, filters = spec[1], spec[2]
        count = spec[3] if len(spec) > 3 else [1, 1]
        entry = {"type": "item", "name": sid(drop)}
        if count != [1, 1]:
            entry["functions"] = [{"function": "set_count", "count": {"min": count[0], "max": count[1]}}]
        return {"pools": [{"rolls": 1, "conditions": [match_tool(filters)], "entries": [entry]}]}
    if kind == "leaves":
        return {"pools": [
            {"rolls": 1, "conditions": [{"condition": "match_tool", "item": "minecraft:shears"}],
             "entries": [{"type": "item", "name": self_id}]},
            {"rolls": 1, "entries": [{"type": "item", "name": "minecraft:stick", "weight": 1,
                                      "functions": [{"function": "set_count", "count": {"min": 1, "max": 2}}]},
                                     {"type": "empty", "weight": 24}]}]}
    raise ValueError(f"unknown loot spec {spec!r} for {b['id']}")


def material_instances(b: dict) -> dict:
    tex = b["tex"]
    render = b["render"]
    extra = {}
    custom_geo = b.get("custom", {}).get("components", {}).get("minecraft:geometry")
    if b["shape"] == "cross" or custom_geo == "minecraft:geometry.cross":
        extra = {"ambient_occlusion": 0.0, "face_dimming": False}
    if isinstance(tex, str):
        return {"*": {"texture": sid(tex), "render_method": render, **extra}}
    return {face: {"texture": sid(t), "render_method": render, **extra} for face, t in tex.items()}


def q(state: str) -> str:
    return f"q.block_state('{state}')"


HALF = "minecraft:vertical_half"
CORNER = "minecraft:corner"
CARDINAL = "minecraft:cardinal_direction"
DOUBLE = "shsky:double"
CONN = {d: f"minecraft:connection_{d}" for d in ("north", "east", "south", "west")}


def box(x0: float, y0: float, z0: float, x1: float, y1: float, z1: float) -> dict:
    return {"origin": [x0, y0, z0], "size": [x1 - x0, y1 - y0, z1 - z0]}


# Stair quarters in the canonical orientation (tall half at north, -z). Keys: corner state.
STAIR_QUARTERS = {
    "none": [("xn", "zn"), ("xp", "zn")],
    "inner_left": [("xn", "zn"), ("xp", "zn"), ("xn", "zp")],
    "inner_right": [("xn", "zn"), ("xp", "zn"), ("xp", "zp")],
    "outer_left": [("xn", "zn")],
    "outer_right": [("xp", "zn")],
}
SPAN = {"xn": (-8, 0), "xp": (0, 8), "zn": (-8, 0), "zp": (0, 8)}
STAIR_ROTATION = {"north": 0, "west": 90, "south": 180, "east": -90}


def shape_parts(b: dict) -> tuple[dict, dict, list]:
    """(description additions, components, permutations) for the block's shape."""
    shape = b["shape"]
    desc: dict = {}
    comps: dict = {}
    perms: list = []
    if shape == "custom":
        c = b["custom"]
        return dict(c.get("desc", {})), dict(c.get("components", {})), list(c.get("perms", []))
    if shape in ("full", "log"):
        comps["minecraft:geometry"] = "minecraft:geometry.full_block"
    if shape == "leaves":
        comps["minecraft:geometry"] = {"identifier": "minecraft:geometry.full_block",
                                       "culling_layer": "minecraft:culling_layer.leaves"}
    if shape == "log":
        desc["traits"] = {"minecraft:placement_position": {"enabled_states": ["minecraft:block_face"]}}
        perms = [
            {"condition": f"{q('minecraft:block_face')} == 'west' || {q('minecraft:block_face')} == 'east'",
             "components": {"minecraft:transformation": {"rotation": [0, 0, 90]}}},
            {"condition": f"{q('minecraft:block_face')} == 'north' || {q('minecraft:block_face')} == 'south'",
             "components": {"minecraft:transformation": {"rotation": [90, 0, 0]}}},
        ]
    if shape == "cross":
        comps["minecraft:geometry"] = "minecraft:geometry.cross"
        comps["minecraft:collision_box"] = False
        comps["minecraft:selection_box"] = {"origin": [-6, 0, -6], "size": [12, 12, 12]}
        comps["minecraft:light_dampening"] = 0
    if shape == "slab":
        desc["traits"] = {"minecraft:placement_position": {"enabled_states": [HALF]}}
        desc["states"] = {DOUBLE: [False, True]}
        comps["minecraft:geometry"] = {"identifier": "geometry.shsky.slab", "bone_visibility": {
            "bottom": f"{q(HALF)} == 'bottom' || {q(DOUBLE)}",
            "top": f"{q(HALF)} == 'top' || {q(DOUBLE)}"}}
        comps["minecraft:light_dampening"] = 0
        comps["shsky:slab"] = {}
        perms = [
            {"condition": f"!{q(DOUBLE)} && {q(HALF)} == 'bottom'",
             "components": {"minecraft:collision_box": [box(-8, 0, -8, 8, 8, 8)], "minecraft:selection_box": box(-8, 0, -8, 8, 8, 8)}},
            {"condition": f"!{q(DOUBLE)} && {q(HALF)} == 'top'",
             "components": {"minecraft:collision_box": [box(-8, 8, -8, 8, 16, 8)], "minecraft:selection_box": box(-8, 8, -8, 8, 16, 8)}},
            {"condition": q(DOUBLE), "components": {"minecraft:collision_box": True, "minecraft:selection_box": True,
                                                     "minecraft:light_dampening": 15}},
        ]
    if shape == "stairs":
        desc["traits"] = {
            "minecraft:placement_direction": {"enabled_states": ["minecraft:corner_and_cardinal_direction"],
                                              "blocks_to_corner_with": [{"tags": "q.any_tag('shsky:stairs')"}]},
            "minecraft:placement_position": {"enabled_states": [HALF]},
        }
        vis = {"base_bottom": f"{q(HALF)} == 'bottom'", "base_top": f"{q(HALF)} == 'top'"}
        for xs in ("xn", "xp"):
            for zs in ("zn", "zp"):
                corners = [c for c, qs in STAIR_QUARTERS.items() if (xs, zs) in qs]
                cond = " || ".join(f"{q(CORNER)} == '{c}'" for c in corners)
                vis[f"upper_{xs}_{zs}"] = f"{q(HALF)} == 'bottom' && ({cond})"
                vis[f"lower_{xs}_{zs}"] = f"{q(HALF)} == 'top' && ({cond})"
        comps["minecraft:geometry"] = {"identifier": "geometry.shsky.stairs", "bone_visibility": vis}
        comps["minecraft:support"] = {"shape": "stair"}
        comps["minecraft:light_dampening"] = 0
        for direction, rot in STAIR_ROTATION.items():
            perms.append({"condition": f"{q(CARDINAL)} == '{direction}'",
                          "components": {"minecraft:transformation": {"rotation": [0, rot, 0]}}})
        for half in ("bottom", "top"):
            base_y, step_y = ((0, 8), (8, 16)) if half == "bottom" else ((8, 16), (0, 8))
            for corner, quarters in STAIR_QUARTERS.items():
                boxes = [box(-8, base_y[0], -8, 8, base_y[1], 8)]
                for xs, zs in quarters:
                    boxes.append(box(SPAN[xs][0], step_y[0], SPAN[zs][0], SPAN[xs][1], step_y[1], SPAN[zs][1]))
                perms.append({"condition": f"{q(HALF)} == '{half}' && {q(CORNER)} == '{corner}'",
                              "components": {"minecraft:collision_box": boxes}})
    if shape == "wall":
        desc["traits"] = {"minecraft:connection": {"enabled_states": ["minecraft:cardinal_connections"]}}
        n, e, s, w = (q(CONN[d]) for d in ("north", "east", "south", "west"))
        straight = f"(({n} && {s} && !{e} && !{w}) || ({e} && {w} && !{n} && !{s}))"
        comps["minecraft:geometry"] = {"identifier": "geometry.shsky.wall", "bone_visibility": {
            "post": f"!{straight}", "arm_north": n, "arm_east": e, "arm_south": s, "arm_west": w}}
        comps["minecraft:light_dampening"] = 0
        comps["minecraft:selection_box"] = box(-8, 0, -8, 8, 16, 8)
        for mask in range(16):
            on = {d: bool(mask & (1 << i)) for i, d in enumerate(("north", "east", "south", "west"))}
            boxes = [box(-4, 0, -4, 4, 24, 4)]
            if on["north"]:
                boxes.append(box(-3, 0, -8, 3, 24, -4))
            if on["south"]:
                boxes.append(box(-3, 0, 4, 3, 24, 8))
            if on["west"]:
                boxes.append(box(-8, 0, -3, -4, 24, 3))
            if on["east"]:
                boxes.append(box(4, 0, -3, 8, 24, 3))
            cond = " && ".join((q(CONN[d]) if on[d] else f"!{q(CONN[d])}") for d in ("north", "east", "south", "west"))
            perms.append({"condition": cond, "components": {"minecraft:collision_box": boxes}})
    return desc, comps, perms


def write_blocks() -> None:
    out = BP / "blocks"
    if out.exists():
        shutil.rmtree(out)
    loot_dir = BP / "loot_tables" / "shsky" / "blocks"
    if loot_dir.exists():
        shutil.rmtree(loot_dir)
    for b in BLOCKS:
        desc_extra, shape_comps, perms = shape_parts(b)
        tags = []
        if b["tool"]:
            tags.append(DIG_TAG[b["tool"]])
        if b["shape"] == "stairs":
            tags.append("shsky:stairs")
        if b["sound"] in ("stone", "deepslate"):
            tags.append("stone")
        if b["sound"] == "metal":
            tags.append("metal")
        if b["tool"] == "axe":
            tags.append("wood")
        unbreakable = b["hardness"] < 0
        comps = {
            "minecraft:display_name": f"tile.{sid(b['id'])}.name",
            "minecraft:destructible_by_mining": False if unbreakable else {"seconds_to_destroy": b["hardness"]},
            "minecraft:destructible_by_explosion": False if unbreakable else {"explosion_resistance": b["resistance"]},
            "minecraft:material_instances": material_instances(b),
            "minecraft:sound": {"sound": b["sound"]},
            "minecraft:tags": tags,
            **shape_comps,
        }
        if b["map"]:
            comps["minecraft:map_color"] = b["map"]
        if b["light"]:
            comps["minecraft:light_emission"] = b["light"]
        if b["flammable"]:
            comps["minecraft:flammable"] = b["flammable"]
        if b["ore"]:
            o = b["ore"]
            comps["shsky:ore"] = {"drop": sid(o["drop"]), "xp": o["xp"], "fortune": o["fortune"],
                                  "loot_table": f"shsky/blocks/{b['id']}", "hint": o["hint"]}
            ORES[sid(b["id"])] = {"drop": sid(o["drop"]), "xp": o["xp"], "fortune": o["fortune"]}
        comps.update(b["components"])
        table = loot_table(b)
        if table:
            comps["minecraft:loot"] = loot_path(b["id"])
            write_json(BP / loot_path(b["id"]), table)
        category = CATALOG[b["group"]]["category"] if b["group"] else "none"
        description = {"identifier": sid(b["id"]), "menu_category": {"category": category}}
        description.update(desc_extra)
        doc = {"format_version": FV, "minecraft:block": {"description": description, "components": comps}}
        if perms:
            doc["minecraft:block"]["permutations"] = perms
        write_json(out / f"{b['id']}.json", doc)
        LANG[f"tile.{sid(b['id'])}.name"] = b["name"]


# ======================================================================================
# Writers: items, recipes, worldgen, catalog
# ======================================================================================


def write_items() -> None:
    out = BP / "items"
    if out.exists():
        shutil.rmtree(out)
    for it in ITEMS:
        doc = {"format_version": FV, "minecraft:item": {
            "description": {"identifier": sid(it["id"]), "menu_category": {"category": it["category"]}},
            "components": it["components"]}}
        write_json(out / f"{it['id']}.json", doc)
        LANG[f"item.{sid(it['id'])}"] = it["name"]


RECIPES: dict[str, dict] = {}


def shaped(rid: str, pattern: list[str], key: dict[str, str], result: str, count: int = 1,
           tags: list[str] | None = None, unlock: str | None = None) -> None:
    body = {"description": {"identifier": sid(rid)}, "tags": tags or ["crafting_table"], "pattern": pattern,
            "key": {k: {"item": v if ":" in v else sid(v)} for k, v in key.items()},
            "result": {"item": sid(result) if ":" not in result else result, "count": count}}
    first = unlock or next(iter(key.values()))
    body["unlock"] = [{"item": first if ":" in first else sid(first)}]
    RECIPES[rid] = {"format_version": FV, "minecraft:recipe_shaped": body}


def shapeless(rid: str, ingredients: list[tuple[str, int]], result: str, count: int = 1,
              tags: list[str] | None = None) -> None:
    body = {"description": {"identifier": sid(rid)}, "tags": tags or ["crafting_table"],
            "ingredients": [{"item": i if ":" in i else sid(i), "count": c} for i, c in ingredients],
            "result": {"item": sid(result) if ":" not in result else result, "count": count}}
    first = ingredients[0][0]
    body["unlock"] = [{"item": first if ":" in first else sid(first)}]
    RECIPES[rid] = {"format_version": FV, "minecraft:recipe_shapeless": body}


def furnace(rid: str, input_: str, output: str, blast: bool = True) -> None:
    tags = ["furnace", "blast_furnace"] if blast else ["furnace"]
    RECIPES[rid] = {"format_version": FV, "minecraft:recipe_furnace": {
        "description": {"identifier": sid(rid)}, "tags": tags,
        "input": input_ if ":" in input_ else sid(input_), "output": output if ":" in output else sid(output)}}


def stonecut(rid: str, input_: str, output: str, count: int = 1) -> None:
    shapeless(rid, [(input_, 1)], output, count, tags=["stonecutter"])


def smithing(rid: str, base: str, addition: str, result: str) -> None:
    RECIPES[rid] = {"format_version": FV, "minecraft:recipe_smithing_transform": {
        "description": {"identifier": sid(rid)}, "tags": ["smithing_table"],
        "template": sid("void_upgrade_template"), "base": sid(base), "addition": sid(addition), "result": sid(result)}}


def build_recipes() -> None:
    # Smelting. Silk Touch always drops the ore block itself (Bedrock can't prevent it), so ore blocks that
    # need an attuned pickaxe (Stormglass, Glimmerite, Rotsteel, Voidglass) deliberately have no smelting
    # recipe: otherwise a vanilla Silk Touch pickaxe plus a furnace would skip the tier gate.
    for raw, ingot in [("raw_aurium", "aurium_ingot"), ("raw_rotsteel", "rotsteel_ingot"), ("aurium_ore", "aurium_ingot")]:
        furnace(f"smelt_{raw}", raw, ingot)
    for ore_block, gem in [("sky_fragment_ore", "sky_fragment"), ("end_stone_sky_fragment_ore", "sky_fragment")]:
        furnace(f"smelt_{ore_block}", ore_block, gem)
    furnace("smelt_cobbled_skystone", "cobbled_skystone", "skystone", blast=False)
    furnace("smelt_cobbled_umbral_stone", "cobbled_umbral_stone", "umbral_stone", blast=False)
    furnace("smelt_goldwood_log", "goldwood_log", "minecraft:charcoal", blast=False)
    furnace("smelt_stripped_goldwood_log", "stripped_goldwood_log", "minecraft:charcoal", blast=False)
    # Storage and refining
    for small, big in [("aurium_ingot", "aurium_block"), ("rotsteel_ingot", "rotsteel_block"),
                       ("raw_aurium", "raw_aurium_block"), ("raw_rotsteel", "raw_rotsteel_block")]:
        shaped(f"{big}_from_{small}", ["XXX", "XXX", "XXX"], {"X": small}, big)
        shapeless(f"{small}_from_{big}", [(big, 1)], small, 9)
    shaped("aurium_ingot_from_nuggets", ["XXX", "XXX", "XXX"], {"X": "aurium_nugget"}, "aurium_ingot")
    shapeless("aurium_nuggets_from_ingot", [("aurium_ingot", 1)], "aurium_nugget", 9)
    for shard, blk in [("stormglass_shard", "stormglass_block"), ("glimmerite_shard", "glimmerite_block")]:
        shaped(blk, ["XX", "XX"], {"X": shard}, blk)
    shaped("voidglass_block", ["XX", "XX"], {"X": "voidglass_plate"}, "voidglass_block")
    shapeless("refined_glimmerite", [("glimmerite_shard", 4), ("aurium_ingot", 1)], "refined_glimmerite")
    shapeless("voidglass_plate", [("voidglass_shard", 3), ("refined_glimmerite", 1)], "voidglass_plate")
    shapeless("starheart_shards", [("starheart", 1)], "starheart_shard", 3)
    # Building blocks
    shaped("sunstone_bricks", ["SSS", "SGS", "SSS"], {"S": "minecraft:sandstone", "G": "minecraft:gold_ingot"},
           "sunstone_bricks", 8, unlock="minecraft:sandstone")
    shaped("chiseled_sunstone", ["X", "X"], {"X": "sunstone_brick_slab"}, "chiseled_sunstone")
    stonecut("chiseled_sunstone_stonecut", "sunstone_bricks", "chiseled_sunstone")
    for src, dst in [("skystone", "polished_skystone"), ("polished_skystone", "skystone_bricks"),
                     ("umbral_stone", "polished_umbral_stone"), ("polished_umbral_stone", "umbral_bricks"),
                     ("voidstone", "polished_voidstone"), ("polished_voidstone", "voidstone_bricks")]:
        shaped(f"{dst}_from_{src}", ["XX", "XX"], {"X": src}, dst, 4)
        stonecut(f"{dst}_from_{src}_stonecut", src, dst)
    shaped("aurium_bricks", ["BBB", "BIB", "BBB"], {"B": "skystone_bricks", "I": "aurium_ingot"}, "aurium_bricks", 8,
           unlock="aurium_ingot")
    shaped("glimmerite_bricks", ["BBB", "BIB", "BBB"], {"B": "umbral_bricks", "I": "glimmerite_shard"},
           "glimmerite_bricks", 8, unlock="glimmerite_shard")
    shaped("starstone", ["VVV", "VGV", "VVV"], {"V": "voidstone", "G": "minecraft:glowstone_dust"}, "starstone", 8)
    shaped("rotsteel_grate", ["XX", "XX"], {"X": "rotsteel_block"}, "rotsteel_grate", 4)
    stonecut("rotsteel_grate_stonecut", "rotsteel_block", "rotsteel_grate", 4)
    shapeless("goldwood_planks", [("goldwood_log", 1)], "goldwood_planks", 4)
    shapeless("goldwood_planks_from_stripped", [("stripped_goldwood_log", 1)], "goldwood_planks", 4)
    for base, walls, cut_from in FAMILY_SOURCES:
        full = {"sunstone_brick": "sunstone_bricks", "skystone_brick": "skystone_bricks", "goldwood": "goldwood_planks",
                "aurium_brick": "aurium_bricks", "umbral_brick": "umbral_bricks", "glimmerite_brick": "glimmerite_bricks",
                "voidstone_brick": "voidstone_bricks"}.get(base, base)
        shaped(f"{base}_stairs", ["X  ", "XX ", "XXX"], {"X": full}, f"{base}_stairs", 4)
        shaped(f"{base}_slab", ["XXX"], {"X": full}, f"{base}_slab", 6)
        if walls:
            shaped(f"{base}_wall", ["XXX", "XXX"], {"X": full}, f"{base}_wall", 6)
        for src in cut_from:
            stonecut(f"{base}_stairs_from_{src}_stonecut", src, f"{base}_stairs")
            stonecut(f"{base}_slab_from_{src}_stonecut", src, f"{base}_slab", 2)
            if walls:
                stonecut(f"{base}_wall_from_{src}_stonecut", src, f"{base}_wall")
    # Tools and armor
    patterns = {"sword": ["X", "X", "S"], "pickaxe": ["XXX", " S ", " S "], "axe": ["XX", "XS", " S"],
                "shovel": ["X", "S", "S"], "hoe": ["XX", " S", " S"]}
    armor_patterns = {"helmet": ["XXX", "X X"], "chestplate": ["X X", "XXX", "XXX"],
                      "leggings": ["XXX", "X X", "X X"], "boots": ["X X", "X X"]}
    for tier, t in TIERS.items():
        if tier in SMITHING:
            base_tier, addition = SMITHING[tier]
            for kind in t["kinds"]:
                if kind in TIERS[base_tier]["kinds"]:
                    smithing(f"{tier}_{kind}_smithing", f"{base_tier}_{kind}", addition, f"{tier}_{kind}")
            if t["armor"]:
                for piece, *_ in ARMOR_PIECES:
                    smithing(f"{tier}_{piece}_smithing", f"{base_tier}_{piece}", addition, f"{tier}_{piece}")
            continue
        for kind in t["kinds"]:
            shaped(f"{tier}_{kind}", patterns[kind], {"X": t["repair"], "S": "minecraft:stick"}, f"{tier}_{kind}",
                   unlock=t["repair"])
        if t["armor"]:
            for piece, *_ in ARMOR_PIECES:
                shaped(f"{tier}_{piece}", armor_patterns[piece], {"X": t["repair"]}, f"{tier}_{piece}")
    for hook in RECIPE_HOOKS:
        hook()
    out = BP / "recipes"
    if out.exists():
        shutil.rmtree(out)
    for rid, doc in RECIPES.items():
        write_json(out / f"{rid}.json", doc)


def write_worldgen() -> None:
    for folder in ("features", "feature_rules"):
        if (BP / folder).exists():
            shutil.rmtree(BP / folder)
    write_json(BP / "features" / "overworld_sky_fragment_ore.json", {"format_version": FV, "minecraft:ore_feature": {
        "description": {"identifier": sid("overworld_sky_fragment_ore")}, "count": 2,
        "replace_rules": [{"places_block": sid("sky_fragment_ore"),
                           "may_replace": ["minecraft:stone", "minecraft:andesite", "minecraft:diorite", "minecraft:granite"]}]}})
    write_json(BP / "features" / "end_sky_fragment_ore.json", {"format_version": FV, "minecraft:ore_feature": {
        "description": {"identifier": sid("end_sky_fragment_ore")}, "count": 2,
        "replace_rules": [{"places_block": sid("end_stone_sky_fragment_ore"), "may_replace": ["minecraft:end_stone"]}]}})
    write_json(BP / "feature_rules" / "overworld_sky_fragment_ore.json", {"format_version": FV, "minecraft:feature_rules": {
        "description": {"identifier": sid("overworld_sky_fragment_ore_rule"), "places_feature": sid("overworld_sky_fragment_ore")},
        "conditions": {"placement_pass": "underground_pass", "minecraft:biome_filter": [{"any_of": [
            {"test": "has_biome_tag", "operator": "==", "value": "mountains"},
            {"test": "has_biome_tag", "operator": "==", "value": "extreme_hills"}]}]},
        "distribution": {"iterations": 3, "scatter_chance": 40, "coordinate_eval_order": "zyx",
                         "x": {"distribution": "uniform", "extent": [0, 16]},
                         "y": {"distribution": "uniform", "extent": [110, 256]},
                         "z": {"distribution": "uniform", "extent": [0, 16]}}}})
    write_json(BP / "feature_rules" / "end_sky_fragment_ore.json", {"format_version": FV, "minecraft:feature_rules": {
        "description": {"identifier": sid("end_sky_fragment_ore_rule"), "places_feature": sid("end_sky_fragment_ore")},
        "conditions": {"placement_pass": "underground_pass", "minecraft:biome_filter": [
            {"test": "has_biome_tag", "operator": "==", "value": "the_end"}]},
        "distribution": {"iterations": 3, "scatter_chance": 25, "coordinate_eval_order": "zyx",
                         "x": {"distribution": "uniform", "extent": [0, 16]},
                         "y": {"distribution": "uniform", "extent": [30, 70]},
                         "z": {"distribution": "uniform", "extent": [0, 16]}}}})


def write_catalog() -> None:
    categories: dict[str, list] = {}
    for gid, g in CATALOG.items():
        if not g["items"]:
            continue
        categories.setdefault(g["category"], []).append(
            {"group_identifier": {"icon": g["icon"], "name": gid}, "items": g["items"]})
        LANG[gid] = g["name"]
    write_json(BP / "item_catalog" / "crafting_item_catalog.json", {"format_version": FV, "minecraft:crafting_items_catalog": {
        "categories": [{"category_name": c, "groups": gs} for c, gs in categories.items()]}})


# ======================================================================================
# Writers: resource pack
# ======================================================================================


def cube_uv(x0, y0, z0, x1, y1, z1) -> dict:
    """Per-face UVs that map each face to the matching region of a 16×16 texture."""
    w, h, d = x1 - x0, y1 - y0, z1 - z0
    v = 16 - y1
    return {
        "north": {"uv": [x0 + 8, v], "uv_size": [w, h]},
        "south": {"uv": [x0 + 8, v], "uv_size": [w, h]},
        "east": {"uv": [z0 + 8, v], "uv_size": [d, h]},
        "west": {"uv": [z0 + 8, v], "uv_size": [d, h]},
        "up": {"uv": [x0 + 8, z0 + 8], "uv_size": [w, d]},
        "down": {"uv": [x0 + 8, z0 + 8], "uv_size": [w, d]},
    }


def cube(x0, y0, z0, x1, y1, z1) -> dict:
    return {"origin": [x0, y0, z0], "size": [x1 - x0, y1 - y0, z1 - z0], "uv": cube_uv(x0, y0, z0, x1, y1, z1)}


def geometry(identifier: str, bones: dict[str, list]) -> dict:
    return {"format_version": FV, "minecraft:geometry": [{
        "description": {"identifier": identifier, "texture_width": 16, "texture_height": 16},
        "bones": [{"name": name, "pivot": [0, 0, 0], "cubes": cubes} for name, cubes in bones.items()]}]}


def write_geometries() -> None:
    out = RP / "models" / "blocks" / "shsky"
    write_json(out / "slab.geo.json", geometry("geometry.shsky.slab", {
        "bottom": [cube(-8, 0, -8, 8, 8, 8)], "top": [cube(-8, 8, -8, 8, 16, 8)]}))
    bones = {"base_bottom": [cube(-8, 0, -8, 8, 8, 8)], "base_top": [cube(-8, 8, -8, 8, 16, 8)]}
    for xs in ("xn", "xp"):
        for zs in ("zn", "zp"):
            (xa, xb), (za, zb) = SPAN[xs], SPAN[zs]
            bones[f"upper_{xs}_{zs}"] = [cube(xa, 8, za, xb, 16, zb)]
            bones[f"lower_{xs}_{zs}"] = [cube(xa, 0, za, xb, 8, zb)]
    write_json(out / "stairs.geo.json", geometry("geometry.shsky.stairs", bones))
    write_json(out / "wall.geo.json", geometry("geometry.shsky.wall", {
        "post": [cube(-4, 0, -4, 4, 16, 4)],
        "arm_north": [cube(-3, 0, -8, 3, 14, -4)], "arm_south": [cube(-3, 0, 4, 3, 14, 8)],
        "arm_west": [cube(-8, 0, -3, -4, 14, 3)], "arm_east": [cube(4, 0, -3, 8, 14, 3)]}))


def write_attachables() -> None:
    out = RP / "attachables"
    for old in out.glob("shsky_*.json") if out.exists() else []:
        old.unlink()
    geo = {"helmet": "geometry.humanoid.armor.helmet", "chestplate": "geometry.humanoid.armor.chestplate",
           "leggings": "geometry.humanoid.armor.leggings", "boots": "geometry.humanoid.armor.boots"}
    hide = {"helmet": "variable.helmet_layer_visible = 0.0;", "chestplate": "variable.chest_layer_visible = 0.0;",
            "leggings": "variable.leg_layer_visible = 0.0;", "boots": "variable.boot_layer_visible = 0.0;"}
    for tier, ids in ARMOR_SETS.items():
        for piece_id in ids:
            piece = piece_id.split("_")[-1]
            layer = 2 if piece == "leggings" else 1
            write_json(out / f"{piece_id.replace(':', '_')}.json", {"format_version": "1.10.0", "minecraft:attachable": {
                "description": {
                    "identifier": piece_id,
                    "materials": {"default": "armor", "enchanted": "armor_enchanted"},
                    "textures": {"default": f"textures/models/armor/shsky_{tier}_{layer}",
                                 "enchanted": "textures/misc/enchanted_actor_glint"},
                    "geometry": {"default": geo[piece]},
                    "scripts": {"parent_setup": hide[piece]},
                    "render_controllers": ["controller.render.armor"]}}})


def write_atlases() -> None:
    blocks_dir = RP / "textures" / "blocks" / "shsky"
    items_dir = RP / "textures" / "items" / "shsky"
    terrain = {f"shsky:{p.stem}": {"textures": f"textures/blocks/shsky/{p.stem}"} for p in sorted(blocks_dir.glob("*.png"))}
    items = {f"shsky:{p.stem}": {"textures": f"textures/items/shsky/{p.stem}"} for p in sorted(items_dir.glob("*.png"))}
    write_json(RP / "textures" / "terrain_texture.json", {"resource_pack_name": "shsky", "texture_name": "atlas.terrain",
                                                          "padding": 8, "num_mip_levels": 4, "texture_data": terrain})
    write_json(RP / "textures" / "item_texture.json", {"resource_pack_name": "shsky", "texture_name": "atlas.items",
                                                       "texture_data": items})
    for b in BLOCKS:
        texs = [b["tex"]] if isinstance(b["tex"], str) else list(b["tex"].values())
        for t in texs:
            if f"shsky:{t}" not in terrain:
                errors.append(f"block {b['id']} uses texture '{t}' but textures/blocks/shsky/{t}.png was not built")
    for it in ITEMS:
        icon = it["components"].get("minecraft:icon")
        if icon and icon not in items:
            errors.append(f"item {it['id']} uses icon '{icon}' but its PNG was not built")


STATIC_LANG = [
    ("Pack", [("pack.name", "Shattered Sky"),
              ("pack.description", "The sky cracked. Climb three lost realms toward the thing that broke it. (Resource Pack)")]),
    ("Realms", [("shsky.realm.overworld", "The Overworld"), ("shsky.realm.overworld.subtitle", "Home, under a cracked sky"),
                ("shsky.realm.skyshards", "The Skyshards"), ("shsky.realm.skyshards.subtitle", "Where the Lumenari lived"),
                ("shsky.realm.underglow", "The Underglow"), ("shsky.realm.underglow.subtitle", "Where the starlight rotted"),
                ("shsky.realm.hollow_throne", "The Hollow Throne"), ("shsky.realm.hollow_throne.subtitle", "Where it still waits")]),
    ("Hints and messages", [
        ("shsky.hint.iron_pickaxe", "This ore needs an iron pickaxe or better."),
        ("shsky.hint.attuned_aurium", "It shattered. Only a Lumenari-attuned pickaxe (Aurium or better) can keep it whole."),
        ("shsky.hint.attuned_glimmerite", "It shattered. Voidglass only yields to a Glimmerite pickaxe or better."),
        ("shsky.set.aurium", "Aurium set: Featherstep"),
        ("shsky.set.glimmerite", "Glimmerite set: Lumensight"),
        ("shsky.set.voidglass", "Voidglass set: Voidwalker"),
        ("shsky.set.starforged", "Starforged set: Second Dawn"),
        ("shsky.set.second_dawn", "Second Dawn! The stars refuse to let you fall."),
        ("shsky.set.dash_ready", "Void Dash ready")]),
]


def write_lang() -> None:
    lines = ["## Shattered Sky - English (US)",
             "## Generated by tools/gen_content.py. Edit STATIC_LANG or the content tables there, not this file.", ""]
    for title, entries in STATIC_LANG:
        lines.append(f"## ---------- {title} ----------")
        lines += [f"{k}={v}" for k, v in entries]
        lines.append("")
    sections = [("Blocks", "tile."), ("Items", "item."), ("Entities", "entity."), ("Creative groups", f"{NS}:itemGroup"),
                ("Gameplay text", f"{NS}.")]
    for title, prefix in sections:
        lines.append(f"## ---------- {title} ----------")
        lines += [f"{k}={v}" for k, v in sorted(LANG.items()) if k.startswith(prefix)]
        lines.append("")
    (RP / "texts" / "en_US.lang").write_text("\n".join(lines))


def write_script_data() -> None:
    data = {
        "ORES": ORES,
        "TOOLS": TOOLS,
        "ARMOR_SETS": ARMOR_SETS,
        "SET_DAMAGE_REDUCTION": {t: d["armor"]["dr"] for t, d in TIERS.items() if d["armor"]},
        "SLABS": SLABS,
        "STRIPPABLE": STRIPPABLE,
        **SCRIPT_DATA_EXTRA,
    }
    body = ["// Generated by tools/gen_content.py from its content tables. Do not edit by hand.", ""]
    for name, value in data.items():
        body.append(f"export const {name} = Object.freeze({json.dumps(value, indent=2)});")
        body.append("")
    out = BP / "scripts" / "data" / "content.js"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(body))


def main() -> int:
    this = sys.modules[__name__]
    content_skyshards.register(this)
    entities.register_skyshards(this)
    write_blocks()
    write_items()
    build_recipes()
    write_worldgen()
    write_catalog()
    write_geometries()
    write_attachables()
    content_skyshards.write_files(this)
    entities.write_all(this)
    write_atlases()
    write_lang()
    write_script_data()
    if errors:
        for e in errors:
            print("ERROR", e)
        return 1
    print(f"{len(BLOCKS)} blocks, {len(ITEMS)} items, {len(RECIPES)} recipes, "
          f"{sum(1 for b in BLOCKS if b['loot'])} loot tables, {len(CATALOG)} creative groups.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
