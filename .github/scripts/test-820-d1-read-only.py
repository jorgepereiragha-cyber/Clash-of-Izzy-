#!/usr/bin/env python3
"""Exercise the preflight on SQLite built from the checked out migration files."""
import sqlite3
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
sql=(ROOT/".github/sql/audit-820-d1-read-only.sql").read_text()
migrations=sorted((ROOT/"migrations").glob("*.sql"))
with sqlite3.connect(":memory:") as db:
    db.execute("CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY,name TEXT NOT NULL)")
    for f in migrations:
        if f.name[:4] <= "0053":
            db.executescript(f.read_text())
            db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(f.name,))
    def report():
        before=db.total_changes
        rows=db.execute(sql).fetchall()
        assert db.total_changes == before, "Audit wrote to D1 fixture"
        return {f:state for f,_,_,state in rows}
    assert len(report()) == 7 and set(report().values()) == {"not_proven"}
    pity="0054_hero_summon_pity.sql"
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(pity,))
    assert report()[pity] == "history_without_expected_schema"
    db.execute("DELETE FROM d1_migrations WHERE name=?",(pity,))
    db.executescript((ROOT/"migrations"/pity).read_text())
    assert report()[pity] == "schema_without_history"
    for f in migrations:
        if f.name[:4] > "0053":
            db.executescript(f.read_text())
            db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(f.name,))
    assert set(report().values()) == {"recorded_and_schema_present"}
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)",(pity,))
    assert report()[pity] == "duplicate_history"
    print("PASS: seven migrations; missing, drift, present and duplicate states; zero audit writes.")
