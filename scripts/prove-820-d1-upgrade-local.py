#!/usr/bin/env python3
"""Offline SQLite rehearsal for the candidate migrations. No input DB or network."""
import hashlib
import json
import re
import sqlite3
import tempfile
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / "migrations"
TAIL = [
    "0054_hero_summon_pity.sql", "0058_christmas_event.sql",
    "0059_monster_levels_30.sql", "0060_new_player_founder.sql",
    "0061_vip_promotion_50.sql", "0062_troop_tiers_t11_t19.sql",
    "0064_founder_eligibility_start.sql",
]
TABLES = ("players", "kingdoms", "kingdom_buildings", "army_units",
          "heroes", "marches", "resource_ledger", "player_accounts")
FK_SWITCH = re.compile(r"(?im)^\s*PRAGMA\s+foreign_keys\s*=\s*(?:OFF|ON)\s*;")

def baseline_columns(db):
    return {t: tuple(r[1] for r in db.execute(f'PRAGMA table_info("{t}")')) for t in TABLES}

def snapshot(db, columns):
    result = {}
    for table, names in columns.items():
        projection = ", ".join('"' + name.replace('"', '""') + '"' for name in names)
        result[table] = db.execute(f'SELECT {projection} FROM "{table}" ORDER BY 1').fetchall()
    return result

def fingerprint(rows):
    return hashlib.sha256(json.dumps(rows, sort_keys=True, separators=(",", ":")).encode()).hexdigest()

def run(db, filename):
    # D1 enforces its foreign keys. Exercise each new migration in a transaction
    # without allowing its local SQLite foreign_keys toggle to weaken this check.
    sql = FK_SWITCH.sub("", (MIGRATIONS / filename).read_text())
    try:
        db.executescript("BEGIN IMMEDIATE;\n" + sql + "\nCOMMIT;")
    except sqlite3.Error:
        db.rollback()
        raise
    assert db.execute("PRAGMA foreign_keys").fetchone()[0] == 1
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []

def reject(db, sql, args=()):
    try:
        db.execute(sql, args)
    except sqlite3.IntegrityError:
        return
    raise AssertionError("Invalid data accepted: " + sql)

def seed(db):
    for i in range(1, 121):
        db.execute("INSERT INTO players(id,player_id,name,gems) VALUES(?,?,?,?)",
                   (i, "izzy_" + format(i, "032x"), "Jogador sintético", i))
        db.execute("INSERT INTO player_accounts(player_id,username,username_key,password_salt,password_hash,session_version) VALUES(?,?,?,?,?,?)",
                   (i, f"local_{i}", f"local_{i}", "synthetic-placeholder-salt", "synthetic-placeholder-hash", 3))
        db.execute("INSERT INTO kingdoms(id,player_id,castle_level,food,wood,map_x,map_z) VALUES(?,?,?,?,?,?,?)",
                   (i, i, 1 + i % 30, 15000 + i, 16000 + i, 5000 + i, 5200 + i))
        db.execute("INSERT INTO kingdom_buildings(kingdom_id,building_type,level) VALUES(?,?,?)",
                   (i, "castle", 1 + i % 30))
        db.execute("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity,wounded) VALUES(?,?,?,?,?)",
                   (i, "militia", 1, 100 + i, i % 7))
        db.execute("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity,wounded) VALUES(?,?,?,?,?)",
                   (i, "knight", 10, 20 + i, i % 5))
        db.execute("INSERT INTO heroes(kingdom_id,hero_key,hero_name,level) VALUES(?,?,?,?)",
                   (i, "fixture_hero", "Herói sintético", 3))
        db.execute("INSERT INTO marches(kingdom_id,march_type,units_json,arrives_at) VALUES(?,?,?,?)",
                   (i, "attack", '{"knight_10":1}', "2026-12-09T03:00:00Z"))
        db.execute("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) VALUES(?,?,?,?)",
                   (i, "wood", i, "fixture"))
    db.commit()

def main():
    files = sorted(p.name for p in MIGRATIONS.glob("*.sql"))
    assert [f for f in files if f[:4] > "0053"] == TAIL, "Candidate migrations changed; review before claiming this proof"
    with tempfile.TemporaryDirectory(prefix="izzy-schema-proof-") as d:
        with sqlite3.connect(Path(d) / "synthetic.sqlite") as db:
            for f in files:
                if f[:4] <= "0053":
                    db.executescript((MIGRATIONS / f).read_text())
            db.execute("PRAGMA foreign_keys=ON")
            seed(db)
            columns = baseline_columns(db)
            before = snapshot(db, columns)
            try:
                db.execute("SELECT since_gold FROM hero_summon_pity WHERE kingdom_id=?",(1,)).fetchall()
            except sqlite3.OperationalError as error:
                assert "no such table" in str(error)
            else:
                raise AssertionError("Expected the 0054 table to be absent from the 0053 fixture")
            with sqlite3.connect(Path(d) / "backup.sqlite") as backup:
                db.backup(backup)
                assert snapshot(backup, columns) == before
                for f in TAIL:
                    run(db, f)
                    assert snapshot(db, columns) == before, f + " changed existing player progress"
                    if f == TAIL[0]:
                        assert db.execute("SELECT since_gold FROM hero_summon_pity WHERE kingdom_id=?",(1,)).fetchall() == []
                assert db.execute("SELECT COUNT(*) FROM kingdoms WHERE winter_stars=0").fetchone()[0] == 120
                assert db.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
                assert db.execute("SELECT name FROM sqlite_schema WHERE type='index' AND name='idx_units_kingdom'").fetchone()
                assert db.execute("SELECT COUNT(*) FROM vip_promotions WHERE status='ativa'").fetchone()[0] == 0
                assert "price_snapshot" in [r[1] for r in db.execute("PRAGMA table_info(purchase_requests)")]
                assert db.execute("SELECT count(*) FROM founder_eligibility").fetchone()[0] == 1
                db.execute("SAVEPOINT tier_checks")
                db.execute("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) VALUES(1,'knight',19,1)")
                reject(db, "INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) VALUES(1,'knight',20,1)")
                reject(db, "INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) VALUES(9999,'knight',19,1)")
                db.execute("ROLLBACK TO tier_checks")
                db.execute("RELEASE tier_checks")
                assert snapshot(db, columns) == before
                with sqlite3.connect(Path(d) / "restore.sqlite") as restore:
                    backup.backup(restore)
                    assert snapshot(restore, columns) == before
                    assert restore.execute("PRAGMA integrity_check").fetchall() == [("ok",)]
                    assert restore.execute("SELECT name FROM sqlite_schema WHERE name='hero_summon_pity'").fetchall() == []
                    reject(restore,"INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) VALUES(1,'knight',19,1)")
                print(json.dumps({"mode":"synthetic-local-SQLite", "base_through":"0053",
                    "migrations":TAIL,"unchanged_rows":{t:len(rows) for t,rows in before.items()},
                    "data_fingerprint":fingerprint(before),"foreign_key_violations":0,
                    "restore_matches_original":True,"live_production_access":False},indent=2))

if __name__ == "__main__":
    main()
