"""Protected Preview-only migration of original free 0047-0053 SQL."""
import datetime
import hashlib
import json
import os
import pathlib
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile

import d1_selective_recovery_0045_0046 as recovery
import d1_equipment_0045 as pre

ROOT = pre.ROOT
require = recovery.require
FILES = (
    "0047_special_city_buildings.sql",
    "0048_world_monsters.sql",
    "0049_monster_hunt_progress.sql",
    "0050_monster_hunt_marches.sql",
    "0051_resource_expeditions.sql",
    "0052_resource_expedition_return_due_index.sql",
    "0053_resource_expedition_overflow.sql",
)
TABLES = {"city_special_buildings", "world_monsters", "monster_hunt_progress",
          "monster_hunt_marches", "resource_expeditions", "resource_expedition_overflow",
          "resource_expedition_overflow_claims"}
INDEXES = {"idx_resource_expeditions_active_node", "idx_resource_expeditions_due",
           "idx_resource_expeditions_kingdom", "idx_expedition_return_due",
           "idx_expedition_overflow_kingdom"}
BASELINE = set(pre.BASELINE) | set(recovery.FILES)
SCHEMA = "SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type,name"
SEEDS = ("SELECT map_region,spawn_key,monster_key,name,level,x,z,max_hp,hp,respawn_at,generation "
         "FROM world_monsters ORDER BY map_region,spawn_key")
COUNT = {name: "SELECT COUNT(*) AS total FROM " + name for name in
         ("players", "kingdoms", "kingdom_buildings", "dragons", "kingdom_dragons",
          "kingdom_equipment", "equipment_fragments", "resource_nodes", "marches",
          "vip_packages", "purchase_requests", "mercadopago_orders")}
pre.ALLOWED.update({SCHEMA, SEEDS, *COUNT.values()})

def normalize(sql):
    # Preserve quoted literals; ignore formatting and SQLite's optional IF NOT EXISTS.
    tokens = re.findall(r"'(?:''|[^'])*'|[A-Za-z_][A-Za-z0-9_]*|[^\s]", sql)
    value = " ".join(t if t.startswith("'") else t.lower() for t in tokens)
    return re.sub(r"^create (unique )?(table|index) if not exists ",
                  lambda m: "create " + (m[1] or "") + m[2] + " ", value).removesuffix(" ;")

def schema(query):
    return {r["type"] + ":" + r["name"]: normalize(r["sql"]) for r in query(SCHEMA)}

def expected_history(names, applied):
    expected = BASELINE | (set(FILES) if applied else set())
    return (len(names) == len(expected) and set(names) == expected
            and names[-(len(FILES) if applied else 2):] == list(FILES if applied else recovery.FILES))

def hashes():
    return {name: hashlib.sha256((ROOT / "migrations" / name).read_bytes()).hexdigest() for name in FILES}

def read_state(query, applied, expected_schema, expected_seeds):
    history = [r["name"] for r in query(pre.HISTORY)]
    require(expected_history(history, applied), "Unexpected, duplicate, partial or commercial migration history")
    require(not query(recovery.FK), "Foreign key violations")
    observed = schema(query)
    targets = {kind + ":" + name for kind, names in (("table", TABLES), ("index", INDEXES)) for name in names}
    current = {k: v for k, v in observed.items() if k in targets}
    require(current == (expected_schema if applied else {}), "Unexpected free migration schema or partial application")
    counts = {name: query(sql)[0]["total"] for name, sql in COUNT.items()}
    if applied:
        require(query(SEEDS) == expected_seeds, "Unexpected initial monster seeds")
    else:
        recovery.inspect_state(query, True)
    return {"history": history, "counts": counts,
            "existing_schema": {k: v for k, v in observed.items() if k not in targets},
            "free_tables": len(TABLES) if applied else 0,
            "free_indexes": len(INDEXES) if applied else 0,
            "monster_seeds": len(expected_seeds) if applied else 0}

def local_reference():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
    def query(sql):
        require(sql in pre.ALLOWED, "Query not allowlisted")
        return [dict(r) for r in db.execute(sql)]
    for name in [*pre.BASELINE, *recovery.FILES]:
        db.executescript((ROOT / "migrations" / name).read_text(encoding="utf-8"))
        db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (name,))
    base = schema(query)
    before = read_state(query, False, {}, [])
    for name in FILES:
        db.executescript((ROOT / "migrations" / name).read_text(encoding="utf-8"))
        db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (name,))
    extended = schema(query)
    targets = {kind + ":" + name for kind, names in (("table", TABLES), ("index", INDEXES)) for name in names}
    new = {k: v for k, v in extended.items() if k not in base}
    require(set(new) == targets and all(extended.get(k) == v for k, v in base.items()),
            "Original SQL changes existing schema or unexpected objects")
    seeds = query(SEEDS)
    require(len(seeds) == 18 and len({(r["map_region"], r["spawn_key"]) for r in seeds}) == 18,
            "Invalid monster seed set")
    after = read_state(query, True, new, seeds)
    verify_transition(before, after)
    db.close()
    return new, seeds

def verify_transition(before, after):
    require(after["history"] == before["history"] + list(FILES), "Native ledger mismatch")
    require(after["counts"] == before["counts"], "Existing row counts changed")
    require(after["existing_schema"] == before["existing_schema"], "Existing schema changed")
    require((after["free_tables"], after["free_indexes"], after["monster_seeds"]) == (7, 5, 18),
            "Incomplete free schema")

def stage_config(folder, db):
    require(db["database_id"] == recovery.TARGETS["preview"][2] and db["binding"] == "PREVIEW_DB",
            "Only Preview binding authorized")
    staged = folder / "migrations"
    staged.mkdir()
    for name in FILES:
        shutil.copyfile(ROOT / "migrations" / name, staged / name)
    require(sorted(p.name for p in staged.iterdir()) == sorted(FILES), "Unexpected migration file")
    require(all(hashlib.sha256((staged / name).read_bytes()).hexdigest() == digest
                for name, digest in hashes().items()), "Staged SQL differs")
    config = folder / "wrangler.preview-free.json"
    config.write_text(json.dumps({"d1_databases": [{
        "binding": "PREVIEW_DB", "database_name": db["database_name"], "database_id": db["database_id"],
        "migrations_dir": "migrations", "migrations_table": "d1_migrations"}]}))
    return config

def remote(prepare):
    uuid = recovery.TARGETS["preview"][2]
    sha = os.environ.get("GITHUB_SHA", "")
    require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and os.environ.get("GITHUB_REF") == "refs/heads/main"
            and os.environ.get("CONFIRM_ID") == uuid
            and os.environ.get("CONFIRM_SHA") == sha and re.fullmatch(r"[a-f0-9]{40}", sha)
            and os.environ.get("CONFIRM_APPLY") == "true" and os.environ.get("CONFIRM_QUIESCENT") == "true",
            "Explicit Preview UUID/SHA/maintenance authorization required")
    prod = json.loads((ROOT / "wrangler.jsonc").read_text())
    for flag in ("COMMERCIAL_SALES_ENABLED", "MP_PAYMENTS_ENABLED", "LEVEL_PACKS_ENABLED",
                 "LEVEL_PACKS_PUBLIC_ENABLED", "LEVEL_PACKS_PROPOSED_PRICES_APPROVED", "NUBANK_PIX_ENABLED"):
        require(prod["vars"].get(flag) == "false", "Commercial flag must remain disabled")
    expected, seeds = local_reference()
    token, account = recovery.credentials()
    db, cf, query = recovery.remote_binding("preview", token, account)
    before = read_state(query, False, expected, seeds)
    evidence = pathlib.Path(os.environ["RUNNER_TEMP"]) / "eldoria-d1-free-preview"
    if prepare:
        bookmark = cf("/time_travel/bookmark").get("bookmark")
        require(isinstance(bookmark, str) and bool(bookmark.strip()), "Missing Preview Time Travel bookmark")
        evidence.mkdir(exist_ok=False)
        (evidence / "before.json").write_text(json.dumps({
            "target": "preview", "database_id": uuid, "sha": sha,
            "captured_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "bookmark": bookmark, "sql_sha256": hashes(), "before": before}, indent=2))
        print("Verified Preview identity, original SQL, baseline and fresh checkpoint; no writes", flush=True)
        return
    saved = json.loads((evidence / "before.json").read_text())
    require(saved["target"] == "preview" and saved["database_id"] == uuid and saved["sha"] == sha
            and saved["sql_sha256"] == hashes() and saved["before"] == before
            and isinstance(saved["bookmark"], str) and bool(saved["bookmark"].strip()),
            "Checkpoint does not match current state or SQL")
    age = datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(saved["captured_at"])
    require(0 <= age.total_seconds() <= 300, "Checkpoint expired; no migration")
    with tempfile.TemporaryDirectory(prefix="eldoria-free-preview-", dir=ROOT) as tmp:
        config = stage_config(pathlib.Path(tmp), db)
        cmd = ["npx", "--no-install", "wrangler", "--config", str(config), "d1", "migrations"]
        subprocess.run(cmd + ["list", "PREVIEW_DB", "--remote"], cwd=ROOT, check=True)
        require(read_state(query, False, expected, seeds) == before, "Preview state changed; no migration")
        require((datetime.datetime.now(datetime.timezone.utc) -
                 datetime.datetime.fromisoformat(saved["captured_at"])).total_seconds() <= 300,
                "Checkpoint expired before apply")
        subprocess.run(cmd + ["apply", "PREVIEW_DB", "--remote"], cwd=ROOT, check=True)
    after = read_state(query, True, expected, seeds)
    verify_transition(before, after)
    (evidence / "after.json").write_text(json.dumps({
        "target": "preview", "database_id": uuid, "sha": sha, "sql_sha256": hashes(),
        "after": after, "foreign_key_check": "passed", "production_writes": 0,
        "commercial_migrations_applied": False}, indent=2))
    print("Preview verified: 7 original free migrations, 7 tables, 5 indexes, 18 seeds, preserved row counts; no production deploy", flush=True)

def self_test():
    expected, seeds = local_reference()
    baseline = [*pre.BASELINE, *recovery.FILES]
    require(expected_history(baseline, False), "Baseline gate failed")
    require(expected_history(baseline + list(FILES), True), "Final gate failed")
    for invalid in (baseline + [FILES[0]], baseline + [baseline[0]],
                    baseline + sorted(pre.COMMERCIAL_GAPS), baseline[:-1]):
        require(not expected_history(invalid, False), "Unsafe history accepted")
    require(not expected_history(baseline + list(reversed(FILES)), True), "Wrong ordering accepted")
    cfg, binding, uuid = recovery.TARGETS["preview"]
    db = next(d for d in json.loads((ROOT / cfg).read_text())["d1_databases"] if d["binding"] == binding)
    with tempfile.TemporaryDirectory() as tmp:
        config = stage_config(pathlib.Path(tmp), db)
        require(json.loads(config.read_text())["d1_databases"][0]["database_id"] == uuid, "Binding mismatch")
        require(len(list((config.parent / "migrations").iterdir())) == 7, "Staging mismatch")
    require(len(expected) == 12 and len(seeds) == 18, "Unexpected local proof")
    print("Local proof passed: original free SQL, exact schema, ledger, foreign keys, seed set and commercial isolation")

if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--self-test"]:
            self_test()
        elif sys.argv[1:] in (["--prepare"], ["--apply"]):
            remote(sys.argv[1:] == ["--prepare"])
        else:
            raise RuntimeError("Explicit mode required")
    except Exception as exc:
        print("Preview migration stopped: " + (str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__), file=sys.stderr)
        sys.exit(1)
