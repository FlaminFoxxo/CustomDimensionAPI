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

errors: list[str] = []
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
        expected += [f"entity.{ent}.name", f"item.spawn_egg.entity.{ent}.name"]
    for key in expected:
        if key not in rp_lang:
            err(f"RP en_US.lang has no display name for '{key}'")


def main() -> int:
    docs = load_all_json()
    check_manifests(docs)
    ids = definition_ids(docs)
    check_script_imports()
    check_lang(ids)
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
