"""Static checks for the Shattered Sky packs. Run before every test build.

    python3 tools/validate.py

Checks:
  1. Every .json file in both packs parses as strict JSON.
  2. Manifests: format 3, unique UUIDs, matching versions and engine, BP<->RP dependency links,
     script module versions match scripts/config.js.
  3. Every definition identifier (blocks, items, entities, dimensions, biomes, ...) uses the shsky: namespace.
  4. Relative script imports resolve to real files.
  5. Lang files: well-formed key=value lines, no duplicate keys, and a display name for every
     block, item, entity and spawn egg defined in the behavior pack.
Exit code is non-zero when any check fails.
"""

from __future__ import annotations

import json
import re
import sys
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "ShatteredSky_BP"
RP = ROOT / "ShatteredSky_RP"
NAMESPACE = "shsky:"

PLACEHOLDERS = ROOT / "placeholders"
SPAWNABLE: set[str] = set()
errors: list[str] = []


def texture_exists(tex: str) -> bool:
    return (RP / f"{tex}.png").is_file() or (PLACEHOLDERS / "RP" / f"{tex}.png").is_file()
warnings: list[str] = []


def err(msg: str) -> None:
    errors.append(msg)


def rel(path: Path) -> str:
    return str(path.relative_to(ROOT))


def load_all_json() -> dict[Path, object]:
    docs: dict[Path, object] = {}
    for pack in (BP, RP):
        for path in sorted(pack.rglob("*.json")):
            try:
                docs[path] = json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError as exc:
                err(f"{rel(path)}: invalid JSON ({exc})")
    return docs


def check_manifests(docs: dict[Path, object]) -> None:
    bp = docs.get(BP / "manifest.json")
    rp = docs.get(RP / "manifest.json")
    if not isinstance(bp, dict) or not isinstance(rp, dict):
        err("Both packs need a manifest.json")
        return
    seen: dict[str, str] = {}
    for name, man in (("BP", bp), ("RP", rp)):
        if man.get("format_version") != 3:
            err(f"{name} manifest: format_version should be 3")
        ids = [man["header"]["uuid"]] + [m["uuid"] for m in man.get("modules", [])]
        for value in ids:
            try:
                uuid.UUID(value)
            except ValueError:
                err(f"{name} manifest: '{value}' is not a valid UUID")
            if value in seen:
                err(f"{name} manifest: UUID {value} is reused (also in {seen[value]})")
            seen[value] = name
    if bp["header"]["version"] != rp["header"]["version"]:
        err("BP and RP header versions differ")
    if bp["header"].get("min_engine_version") != rp["header"].get("min_engine_version"):
        err("BP and RP min_engine_version differ")

    def deps_uuid(man: dict) -> set[str]:
        return {d["uuid"] for d in man.get("dependencies", []) if "uuid" in d}

    if rp["header"]["uuid"] not in deps_uuid(bp):
        err("BP manifest must depend on the RP header UUID")
    if bp["header"]["uuid"] not in deps_uuid(rp):
        err("RP manifest must depend on the BP header UUID")

    config = (BP / "scripts" / "config.js").read_text(encoding="utf-8")
    declared = {d["module_name"]: d["version"] for d in bp.get("dependencies", []) if "module_name" in d}
    for module, key in (("@minecraft/server", "server"), ("@minecraft/server-ui", "serverUi")):
        match = re.search(rf'{key}:\s*"([^"]+)"', config)
        if module in declared and match and match.group(1) != declared[module]:
            err(f"config.js SCRIPT_MODULES.{key}={match.group(1)} but manifest declares {module} {declared[module]}")
    engine = re.search(r'TARGET_ENGINE\s*=\s*"([^"]+)"', config)
    if engine and engine.group(1) != bp["header"].get("min_engine_version"):
        err("config.js TARGET_ENGINE does not match manifest min_engine_version")


def definition_ids(docs: dict[Path, object]) -> dict[str, list[str]]:
    """Collects identifiers from minecraft:* definition objects, grouped by kind."""
    found: dict[str, list[str]] = {}
    for path, doc in docs.items():
        if not isinstance(doc, dict) or path.name == "manifest.json":
            continue
        for key, body in doc.items():
            if not key.startswith("minecraft:") or not isinstance(body, dict):
                continue
            ident = body.get("description", {}).get("identifier") if isinstance(body.get("description"), dict) else None
            if not ident:
                continue
            kind = key.split(":", 1)[1]
            found.setdefault(kind, []).append(ident)
            if kind == "entity" and body["description"].get("is_spawnable"):
                SPAWNABLE.add(ident)
            if not ident.startswith(NAMESPACE):
                # Client files may legitimately describe vanilla content (e.g. minecraft:client_biome overrides).
                err(f"{rel(path)}: identifier '{ident}' must use the {NAMESPACE} namespace")
    return found


def check_script_imports() -> None:
    scripts = BP / "scripts"
    pattern = re.compile(r"""^\s*(?:import|export)\s[^'"]*?from\s+['"](\.{1,2}/[^'"]+)['"]""", re.M)
    for path in scripts.rglob("*.js"):
        for target in pattern.findall(path.read_text(encoding="utf-8")):
            if not (path.parent / target).resolve().is_file():
                err(f"{rel(path)}: import '{target}' does not resolve to a file")


def read_lang(path: Path) -> dict[str, str]:
    entries: dict[str, str] = {}
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        stripped = line.strip()
        if not stripped or stripped.startswith("##"):
            continue
        if "=" not in stripped:
            err(f"{rel(path)}:{number}: not a key=value line")
            continue
        key, value = stripped.split("=", 1)
        if key in entries:
            err(f"{rel(path)}:{number}: duplicate key '{key}'")
        if not value.strip():
            err(f"{rel(path)}:{number}: empty value for '{key}'")
        entries[key] = value
    return entries


def check_lang(ids: dict[str, list[str]]) -> None:
    for pack in (BP, RP):
        lang = pack / "texts" / "en_US.lang"
        if not lang.is_file():
            err(f"{rel(lang)} is missing")
    rp_lang = read_lang(RP / "texts" / "en_US.lang")
    read_lang(BP / "texts" / "en_US.lang")
    expected: list[str] = []
    expected += [f"tile.{i}.name" for i in ids.get("block", [])]
    expected += [f"item.{i}" for i in ids.get("item", [])]
    for ent in ids.get("entity", []):
        expected.append(f"entity.{ent}.name")
        if ent in SPAWNABLE:
            expected.append(f"item.spawn_egg.entity.{ent}.name")
    for key in expected:
        if key not in rp_lang:
            err(f"RP en_US.lang has no display name for '{key}'")


def walk(node, path=()):
    """Yields (path, key, value) for every key in nested dicts/lists."""
    if isinstance(node, dict):
        for k, v in node.items():
            yield path, k, v
            yield from walk(v, path + (k,))
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk(v, path + (i,))


def check_references(docs: dict[Path, object], ids: dict[str, list[str]]) -> None:
    """Every texture, geometry, item, block, feature and custom component reference must resolve."""
    known_items = set(ids.get("item", [])) | set(ids.get("block", []))
    terrain = docs.get(RP / "textures" / "terrain_texture.json", {}) or {}
    item_atlas = docs.get(RP / "textures" / "item_texture.json", {}) or {}
    terrain_keys = set(terrain.get("texture_data", {})) if isinstance(terrain, dict) else set()
    item_keys = set(item_atlas.get("texture_data", {})) if isinstance(item_atlas, dict) else set()
    geometries: set[str] = set()
    animations: set[str] = set()
    features: set[str] = set(ids.get("ore_feature", [])) | set(ids.get("scatter_feature", []))
    sources = list(docs.items()) + [(p, json.loads(p.read_text())) for p in sorted(PLACEHOLDERS.rglob("*.json"))]
    for path, doc in sources:
        if isinstance(doc, dict) and isinstance(doc.get("minecraft:geometry"), list):
            geometries |= {g["description"]["identifier"] for g in doc["minecraft:geometry"]}
        if isinstance(doc, dict) and isinstance(doc.get("animations"), dict):
            animations |= set(doc["animations"])

    def item_ref(value: str, where: str) -> None:
        if value.startswith("minecraft:"):
            return
        if value not in known_items:
            err(f"{where}: unknown item or block '{value}'")

    for atlas, keys, folder in ((terrain, terrain_keys, "textures"), (item_atlas, item_keys, "textures")):
        if isinstance(atlas, dict):
            for key, entry in atlas.get("texture_data", {}).items():
                tex = entry.get("textures")
                if isinstance(tex, str) and not (RP / f"{tex}.png").is_file():
                    err(f"atlas entry '{key}' points at missing {tex}.png")
    for flip in docs.get(RP / "textures" / "flipbook_textures.json", []) or []:
        if not (RP / f"{flip['flipbook_texture']}.png").is_file():
            err(f"flipbook '{flip['atlas_tile']}' points at a missing texture")
        if flip["atlas_tile"] not in terrain_keys:
            err(f"flipbook atlas_tile '{flip['atlas_tile']}' is not in terrain_texture.json")

    sounds = docs.get(RP / "sounds.json") or {}
    for eid in (sounds.get("entity_sounds", {}).get("entities", {}) if isinstance(sounds, dict) else {}):
        if eid not in set(ids.get("entity", [])):
            err(f"sounds.json: entity sounds for unknown entity '{eid}'")

    scripts_text = "\n".join(p.read_text(encoding="utf-8") for p in (BP / "scripts").rglob("*.js"))
    registered = set(re.findall(r'registerCustomComponent\(\s*"([^"]+)"', scripts_text))
    # components/index.js registers from id -> component maps.
    registered |= set(re.findall(r'"(shsky:[a-z0-9_]+)":\s*[A-Z]\w*Component\b', scripts_text))

    for path, doc in docs.items():
        if not isinstance(doc, dict):
            continue
        where = rel(path)
        block = doc.get("minecraft:block")
        if isinstance(block, dict):
            for _, key, value in walk(block):
                if key == "texture" and isinstance(value, str) and value.startswith(NAMESPACE) and value not in terrain_keys:
                    err(f"{where}: texture '{value}' is not in terrain_texture.json")
                if key == "minecraft:geometry":
                    gid = value if isinstance(value, str) else value.get("identifier", "")
                    if not gid.startswith("minecraft:") and gid not in geometries:
                        err(f"{where}: geometry '{gid}' is not defined in the RP")
                if key.startswith(NAMESPACE) and isinstance(value, dict) and key not in registered and key != "shsky:double":
                    err(f"{where}: custom component '{key}' is never registered in scripts")
                if key == "minecraft:loot" and not (BP / value).is_file():
                    err(f"{where}: loot table {value} is missing")
        item = doc.get("minecraft:item")
        if isinstance(item, dict):
            comps = item.get("components", {})
            icon = comps.get("minecraft:icon")
            icon_key = icon if isinstance(icon, str) else (icon or {}).get("textures", {}).get("default")
            if icon_key and icon_key not in item_keys:
                err(f"{where}: icon '{icon_key}' is not in item_texture.json")
            for key, value in comps.items():
                if key.startswith(NAMESPACE) and key not in registered:
                    err(f"{where}: custom component '{key}' is never registered in scripts")
        for rtype in ("minecraft:recipe_shaped", "minecraft:recipe_shapeless", "minecraft:recipe_furnace",
                      "minecraft:recipe_smithing_transform"):
            recipe = doc.get(rtype)
            if not isinstance(recipe, dict):
                continue
            for _, key, value in walk(recipe):
                if key == "item" and isinstance(value, str):
                    item_ref(value, where)
                if key in ("input", "output", "template", "base", "addition", "result") and isinstance(value, str):
                    item_ref(value, where)
        if "pools" in doc and "loot_tables" in path.parts:
            for _, key, value in walk(doc):
                if key == "name" and isinstance(value, str):
                    item_ref(value, where)
        for ftype in ("minecraft:ore_feature",):
            feature = doc.get(ftype)
            if isinstance(feature, dict):
                for rule in feature.get("replace_rules", []):
                    item_ref(rule["places_block"], where)
        rule = doc.get("minecraft:feature_rules")
        if isinstance(rule, dict) and rule["description"]["places_feature"] not in features:
            err(f"{where}: places_feature '{rule['description']['places_feature']}' is not defined")
        catalog = doc.get("minecraft:crafting_items_catalog")
        if isinstance(catalog, dict):
            for _, key, value in walk(catalog):
                if key == "items":
                    for entry in value:
                        item_ref(entry, where)
        client = doc.get("minecraft:client_entity")
        if isinstance(client, dict):
            d = client["description"]
            item_ref_entity = d["identifier"]
            if item_ref_entity not in set(ids.get("entity", [])):
                err(f"{where}: client entity for unknown entity '{item_ref_entity}'")
            for gid in d.get("geometry", {}).values():
                if gid not in geometries:
                    err(f"{where}: geometry '{gid}' has no model (real or placeholder)")
            for aid in d.get("animations", {}).values():
                if not aid.startswith(("animation.common.", "controller.animation.common.")) and aid not in animations:
                    err(f"{where}: animation '{aid}' is not defined (real or placeholder)")
            for tex in d.get("textures", {}).values():
                if not texture_exists(tex):
                    err(f"{where}: texture {tex}.png is missing (real or placeholder)")
        rules = doc.get("minecraft:spawn_rules")
        if isinstance(rules, dict) and rules["description"]["identifier"] not in set(ids.get("entity", [])):
            err(f"{where}: spawn rules for unknown entity '{rules['description']['identifier']}'")
        attachable = doc.get("minecraft:attachable")
        if isinstance(attachable, dict):
            item_ref(attachable["description"]["identifier"], where)
            for tex in attachable["description"].get("textures", {}).values():
                if "/shsky_" in tex and not (RP / f"{tex}.png").is_file():
                    err(f"{where}: texture {tex}.png is missing")


def main() -> int:
    docs = load_all_json()
    check_manifests(docs)
    ids = definition_ids(docs)
    check_script_imports()
    check_lang(ids)
    check_references(docs, ids)
    total = sum(len(v) for v in ids.values())
    print(f"Checked {len(docs)} JSON files, {total} namespaced definitions.")
    for w in warnings:
        print(f"WARN  {w}")
    for e in errors:
        print(f"ERROR {e}")
    print("OK" if not errors else f"{len(errors)} error(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
