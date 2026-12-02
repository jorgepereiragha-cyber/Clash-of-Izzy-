"""Read-only production preflight for 0057. No migration, deploy or player row export."""
import json
import os
import re
import sqlite3
import sys

import d1_equipment_0045 as pre
import d1_free_preview_0047_0053 as free
import d1_preview_smoke_schema as smoke
import d1_selective_recovery_0045_0046 as recovery

require = recovery.require
MIG = smoke.MIGRATION
STATS = "SELECT COUNT(*) AS total, COALESCE(MAX(id),0) AS max_id FROM hero_equipment"
SEQ = "SELECT seq FROM sqlite_sequence WHERE name='hero_equipment'"
OBJECTS = "SELECT type,name FROM sqlite_master WHERE tbl_name='hero_equipment' AND type IN ('index','trigger') AND sql IS NOT NULL ORDER BY type,name"
pre.ALLOWED.update({STATS, SEQ, OBJECTS})

def inspect(query):
    history = [r["name"] for r in query(pre.HISTORY)]
    applied = bool(history and history[-1] == MIG)
    baseline = history[:-1] if applied else history
    require(free.expected_history(baseline, True), "Unapproved migration history")
    schema = free.schema(query)
    old, new = smoke.reference()
    require(schema.get("table:hero_equipment") == (new if applied else old),
            "Equipment schema and ledger disagree")
    require("table:hero_equipment_extended" not in schema, "Partial table rebuild")
    require(not query(recovery.FK), "Foreign key violations")
    require(not query(OBJECTS), "Explicit equipment index or trigger needs preservation review")
    for name, ddl in schema.items():
        if name != "table:hero_equipment":
            require(not re.search(r"\bhero_equipment\b", ddl, re.I),
                    "Dependent schema object requires review")
    stats = query(STATS)[0]
    seq = query(SEQ)
    require(len(seq) <= 1, "Duplicate equipment sequence")
    high = seq[0]["seq"] if seq else 0
    require(isinstance(high, int) and high >= stats["max_id"], "Invalid equipment sequence")
    # 0057 copies surviving IDs; a historical high-water mark above MAX(id)
    # would otherwise be lost by the rebuild. Stop rather than reuse IDs.
    require(applied or high == stats["max_id"], "0057 would lower equipment ID high-water mark")
    return {"ledger_0057": applied, "equipment_count": stats["total"],
            "sequence_preservation": "not_applicable_already_applied" if applied else "pass",
            "foreign_keys": "pass", "dependent_objects": "none"}

def self_test():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    old = re.search(r"CREATE TABLE IF NOT EXISTS hero_equipment\s*\([\s\S]*?\);",
                    (pre.ROOT / "migrations/0002_world.sql").read_text()).group()
    db.executescript("CREATE TABLE heroes(id INTEGER PRIMARY KEY); INSERT INTO heroes VALUES(1); "
                     "CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE);" + old)
    db.executemany("INSERT INTO d1_migrations(name) VALUES(?)",
                   [(name,) for name in [*pre.BASELINE,*recovery.FILES,*free.FILES]])
    query = lambda sql: [dict(row) for row in db.execute(sql)]
    def reject():
        try:
            inspect(query)
        except RuntimeError:
            return
        raise AssertionError("Unsafe state accepted")
    assert inspect(query)["equipment_count"] == 0
    db.execute("INSERT INTO hero_equipment(hero_id,slot,item_key) VALUES(1,'weapon','test')")
    assert inspect(query)["equipment_count"] == 1
    db.execute("CREATE INDEX test_equipment_item ON hero_equipment(item_key)")
    reject()
    db.execute("DROP INDEX test_equipment_item")
    db.execute("CREATE TABLE dependent(id INTEGER REFERENCES hero_equipment(id))")
    reject()
    db.execute("DROP TABLE dependent")
    db.execute("UPDATE sqlite_sequence SET seq=100 WHERE name='hero_equipment'")
    reject()
    db.execute("UPDATE sqlite_sequence SET seq=1 WHERE name='hero_equipment'")
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(MIG,))
    reject()
    db.executescript(smoke.EXTENSION)
    assert inspect(query)["ledger_0057"]
    db.execute("INSERT INTO d1_migrations(name) VALUES('9999_unapproved.sql')")
    reject()
    db.close()
    print("0057 read-only self-test passed")

def remote():
    sha = os.environ.get("GITHUB_SHA","")
    require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and os.environ.get("GITHUB_REF") == "refs/heads/main"
            and os.environ.get("CONFIRM_SHA") == sha
            and re.fullmatch(r"[a-f0-9]{40}",sha)
            and os.environ.get("CONFIRM_ID") == recovery.TARGETS["production"][2]
            and os.environ.get("CONFIRM_READ") == "true", "Explicit main SHA and production read authorization required")
    token, account = recovery.credentials()
    _, _, query = recovery.remote_binding("production",token,account)
    first = inspect(query)
    require(inspect(query) == first, "Observed state changed during inspection")
    print("0057_READONLY_PREFLIGHT=" + json.dumps({"sha":sha, **first, "writes":0}))
    print("Point-in-time preflight only; not migration authorization or proof of quiescence")

if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--self-test"]:
            self_test()
        elif sys.argv[1:] == ["--read-only"]:
            remote()
        else:
            raise RuntimeError("Explicit read-only or self-test mode required")
    except Exception as exc:
        print("0057 preflight stopped: " + (str(exc) if isinstance(exc,RuntimeError) else type(exc).__name__),file=sys.stderr)
        sys.exit(1)
