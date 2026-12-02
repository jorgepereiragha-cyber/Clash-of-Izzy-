"""Selective 0057 Preview proof. Never applies commercial migrations or targets production."""
import datetime
import hashlib
import json
import os
import pathlib
import re
import sqlite3
import subprocess
import sys
import tempfile

import d1_free_preview_0047_0053 as free
import d1_selective_recovery_0045_0046 as recovery
import d1_equipment_0045 as pre

ROOT = pre.ROOT
require = recovery.require
MIG = "0057_hero_equipment_slots.sql"
SQL = (ROOT / "migrations" / MIG).read_text(encoding="utf-8")
DIGEST = hashlib.sha256((ROOT / "migrations" / MIG).read_bytes()).hexdigest()
BRANCH = "refs/heads/feat/eldoria-eight-equipment-slots"
ROWS = "SELECT id,hero_id,slot,item_key,level FROM hero_equipment ORDER BY id"
COUNT = "SELECT COUNT(*) AS total FROM hero_equipment"
SEQ = "SELECT seq FROM sqlite_sequence WHERE name='hero_equipment'"
pre.ALLOWED.update({ROWS, COUNT, SEQ})

def reference():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    old = re.search(r"CREATE TABLE IF NOT EXISTS hero_equipment\s*\([\s\S]*?\);",
                    (ROOT / "migrations/0002_world.sql").read_text()).group()
    db.executescript("CREATE TABLE heroes(id INTEGER PRIMARY KEY); INSERT INTO heroes VALUES(1),(2);")
    db.executescript(old)
    q = lambda sql: [dict(r) for r in db.execute(sql)]
    old_schema = free.schema(q)["table:hero_equipment"]
    db.execute("INSERT INTO hero_equipment(id,hero_id,slot,item_key,level) VALUES(12,1,'weapon','iron_sword',7),(15,2,'accessory','copper_ring',4)")
    before = q(ROWS)
    db.executescript(SQL)
    new_schema = free.schema(q)["table:hero_equipment"]
    require(q(ROWS) == before, "Legacy rows changed")
    for slot in ("helmet","armor","boots","accessory","leggings","amulet","insignia"):
        db.execute("INSERT INTO hero_equipment(hero_id,slot,item_key) VALUES(1,?,?)",(slot,slot))
    require(len([r for r in q(ROWS) if r["hero_id"] == 1]) == 8, "Eight slots unavailable")
    saved = q(ROWS)
    db.executescript(SQL)
    require(q(ROWS) == saved and not q(recovery.FK), "Replay or FK failed")
    for hero, slot in ((1,"amulet"),(1,"unknown"),(999,"amulet")):
        try:
            db.execute("INSERT INTO hero_equipment(hero_id,slot,item_key) VALUES(?,?,'test')",(hero,slot))
        except sqlite3.IntegrityError:
            pass
        else:
            raise RuntimeError("Constraint did not reject invalid insert")
    db.execute("DELETE FROM heroes WHERE id=1")
    require(q(ROWS) == before[1:], "Cascade failed")
    db.close()
    return old_schema, new_schema

def inspect(query, old_schema, new_schema, expected, seeds):
    history = [r["name"] for r in query(pre.HISTORY)]
    applied = bool(history and history[-1] == MIG)
    baseline = history[:-1] if applied else history
    require(free.expected_history(baseline, True), "Unexpected Preview history; no commercial or unrelated migrations allowed")
    def baseline_query(sql):
        return [{"name": n} for n in baseline] if sql == pre.HISTORY else query(sql)
    state = free.read_state(baseline_query, True, expected, seeds)
    schema = free.schema(query)
    require(schema.get("table:hero_equipment") == (new_schema if applied else old_schema), "Unexpected equipment schema")
    require("table:hero_equipment_extended" not in schema, "Partial migration")
    for key in ("players","kingdoms","purchase_requests","mercadopago_orders"):
        require(state["counts"][key] == 0, "Preview is not empty: "+key)
    require(query(COUNT)[0]["total"] == 0, "Unexpected hero equipment in empty Preview")
    return {"applied":applied,"history":history,"counts":state["counts"],"schema":schema,"gear_count":0}

def verify(before, after, new_schema):
    require(after["applied"], "0057 not recorded")
    require(after["history"] == before["history"] + ([] if before["applied"] else [MIG]), "Ledger mismatch")
    require(before["counts"] == after["counts"] and before["gear_count"] == after["gear_count"], "Row counts changed")
    expected_schema = dict(before["schema"])
    expected_schema["table:hero_equipment"] = new_schema
    require(after["schema"] == expected_schema, "Unrelated schema changed")

def stage(folder, db):
    require(db["database_id"] == recovery.TARGETS["preview"][2] and db["binding"] == "PREVIEW_DB", "Preview only")
    migrations = folder / "migrations"
    migrations.mkdir()
    (migrations / MIG).write_bytes((ROOT / "migrations" / MIG).read_bytes())
    require(hashlib.sha256((migrations / MIG).read_bytes()).hexdigest() == DIGEST, "SQL mismatch")
    config = folder / "wrangler.preview-0057.json"
    config.write_text(json.dumps({"d1_databases":[{"binding":"PREVIEW_DB","database_name":db["database_name"],"database_id":db["database_id"],"migrations_dir":"migrations","migrations_table":"d1_migrations"}]}))
    return config

def self_test():
    old, new = reference()
    expected, seeds = free.local_reference()
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
    for name in [*pre.BASELINE, *recovery.FILES, *free.FILES]:
        db.executescript((ROOT / "migrations" / name).read_text())
        db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(name,))
    query = lambda sql: [dict(r) for r in db.execute(sql)]
    before = inspect(query,old,new,expected,seeds)
    require(not before["applied"], "Unexpected applied state")
    db.executescript(SQL)
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(MIG,))
    after = inspect(query,old,new,expected,seeds)
    verify(before,after,new)
    verify(after,after,new)
    db.close()
    print("Local proof: exact free baseline, 0057, eight slots, constraints, replay and preservation")

def remote(prepare):
    sha = os.environ.get("GITHUB_SHA","")
    uuid = recovery.TARGETS["preview"][2]
    require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch" and os.environ.get("GITHUB_REF") == BRANCH
            and re.fullmatch(r"[a-f0-9]{40}",sha) and os.environ.get("CONFIRM_SHA") == sha
            and os.environ.get("CONFIRM_ID") == uuid and os.environ.get("CONFIRM_APPLY") == "true"
            and os.environ.get("CONFIRM_QUIESCENT") == "true", "Explicit branch, SHA, Preview UUID and maintenance authorization required")
    for flag in ("COMMERCIAL_SALES_ENABLED","MP_PAYMENTS_ENABLED","NUBANK_PIX_ENABLED"):
        require(json.loads((ROOT / "wrangler.jsonc").read_text())["vars"].get(flag) == "false","Commercial flags must remain off")
    old,new = reference()
    expected,seeds = free.local_reference()
    token,account = recovery.credentials()
    db,cf,query = recovery.remote_binding("preview",token,account)
    before = inspect(query,old,new,expected,seeds)
    evidence = pathlib.Path(os.environ["RUNNER_TEMP"]) / "eldoria-0057-preview"
    now = datetime.datetime.now(datetime.timezone.utc)
    if prepare:
        bookmark = cf("/time_travel/bookmark").get("bookmark")
        require(isinstance(bookmark,str) and bool(bookmark.strip()),"Missing Time Travel checkpoint")
        evidence.mkdir(exist_ok=False)
        (evidence / "before.json").write_text(json.dumps({"sha":sha,"uuid":uuid,"digest":DIGEST,"bookmark":bookmark,"at":now.isoformat(),"state":before},indent=2))
        return
    saved = json.loads((evidence / "before.json").read_text())
    require(saved["sha"] == sha and saved["uuid"] == uuid and saved["digest"] == DIGEST and saved["state"] == before and bool(saved["bookmark"]),"Checkpoint mismatch")
    def fresh():
        age = (datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(saved["at"])).total_seconds()
        require(0 <= age <= 300,"Checkpoint expired")
    fresh()
    if not before["applied"]:
        with tempfile.TemporaryDirectory(prefix="eldoria-0057-preview-",dir=ROOT) as tmp:
            config = stage(pathlib.Path(tmp),db)
            cmd = ["npx","--no-install","wrangler","--config",str(config),"d1","migrations"]
            subprocess.run(cmd+["list","PREVIEW_DB","--remote"],cwd=ROOT,check=True)
            require(inspect(query,old,new,expected,seeds) == before,"Preview changed")
            fresh()
            subprocess.run(cmd+["apply","PREVIEW_DB","--remote"],cwd=ROOT,check=True)
    after = inspect(query,old,new,expected,seeds)
    verify(before,after,new)
    (evidence / "after.json").write_text(json.dumps({"sha":sha,"uuid":uuid,"digest":DIGEST,"already_applied":before["applied"],"state":after,"production_writes":0,"commercial_migrations_applied":False},indent=2))
    print("Remote Preview 0057 ledger/schema/FK verified; no production or commercial migration")

if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--self-test"]:
            self_test()
        elif sys.argv[1:] in (["--prepare"],["--apply"]):
            remote(sys.argv[1:] == ["--prepare"])
        else:
            raise RuntimeError("Explicit mode required")
    except Exception as exc:
        print("0057 Preview stopped: "+(str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__),file=sys.stderr)
        sys.exit(1)
