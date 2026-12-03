"""Read-only compatibility proof for the isolated 4X Preview; never a production migration."""
import re
import sqlite3

import d1_free_preview_0047_0053 as free
import d1_selective_recovery_0045_0046 as recovery
import d1_equipment_0045 as pre

MIGRATION = "0057_hero_equipment_slots.sql"
COUNT = "SELECT COUNT(*) AS total FROM hero_equipment"
pre.ALLOWED.add(COUNT)
# Reference DDL only, matching the reviewed 0057 Preview candidate. Never sent remotely.
EXTENSION = """
CREATE TABLE hero_equipment_extended (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hero_id INTEGER NOT NULL REFERENCES heroes(id) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK (slot IN ('weapon','helmet','armor','boots','accessory','leggings','amulet','insignia')),
  item_key TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  UNIQUE (hero_id, slot)
);
INSERT INTO hero_equipment_extended(id,hero_id,slot,item_key,level)
SELECT id,hero_id,slot,item_key,level FROM hero_equipment;
DROP TABLE hero_equipment;
ALTER TABLE hero_equipment_extended RENAME TO hero_equipment;
"""

def reference():
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        ddl = re.search(r"CREATE TABLE IF NOT EXISTS hero_equipment\s*\([\s\S]*?\);",
                        (pre.ROOT / "migrations/0002_world.sql").read_text()).group()
        db.executescript("CREATE TABLE heroes(id INTEGER PRIMARY KEY);" + ddl)
        query = lambda sql: [dict(row) for row in db.execute(sql)]
        legacy = free.schema(query)["table:hero_equipment"]
        db.executescript(EXTENSION)
        extended = free.schema(query)["table:hero_equipment"]
        return legacy, extended

def inspect(query, expected, seeds):
    history = [row["name"] for row in query(pre.HISTORY)]
    extended = bool(history and history[-1] == MIGRATION)
    baseline = history[:-1] if extended else history
    free.require(free.expected_history(baseline, True),
                 "Preview history must be exact free baseline or baseline plus 0057 only")
    # Only project the ledger after validating its exact permitted suffix.
    def baseline_query(sql):
        if sql == pre.HISTORY:
            return [{"name": name} for name in baseline]
        return query(sql)
    state = free.read_state(baseline_query, True, expected, seeds)
    schema = free.schema(query)
    legacy, expanded = reference()
    free.require(schema.get("table:hero_equipment") == (expanded if extended else legacy),
                 "Hero equipment schema does not match the verified ledger")
    free.require("table:hero_equipment_extended" not in schema, "Partial equipment migration")
    for name in ("players", "kingdoms", "purchase_requests", "mercadopago_orders"):
        free.require(state["counts"][name] == 0, "Preview not disposable: " + name)
    free.require(query(COUNT)[0]["total"] == 0, "Unexpected equipment in empty Preview")
    state["history"] = history
    return state

def self_test():
    expected, seeds = free.local_reference()
    with sqlite3.connect(":memory:") as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
        for name in [*pre.BASELINE, *recovery.FILES, *free.FILES]:
            db.executescript((pre.ROOT / "migrations" / name).read_text())
            db.execute("INSERT INTO d1_migrations(name) VALUES (?)", (name,))
        query = lambda sql: [dict(row) for row in db.execute(sql)]
        def reject():
            try:
                inspect(query, expected, seeds)
            except RuntimeError:
                return
            raise AssertionError("Invalid Preview accepted")
        assert inspect(query, expected, seeds)["history"][-1] == free.FILES[-1]
        db.execute("INSERT INTO d1_migrations(name) VALUES (?)", (MIGRATION,))
        reject()  # Ledger alone is insufficient.
        db.executescript(EXTENSION)
        assert inspect(query, expected, seeds)["history"][-1] == MIGRATION
        db.execute("INSERT INTO d1_migrations(name) VALUES ('0058_unapproved.sql')")
        reject()
        db.execute("DELETE FROM d1_migrations WHERE name='0058_unapproved.sql'")
        db.execute("DELETE FROM d1_migrations WHERE name=?", (MIGRATION,))
        reject()  # Extended schema without the corresponding ledger is invalid.
        db.execute("INSERT INTO d1_migrations(name) VALUES (?)", (MIGRATION,))
        db.execute("CREATE TABLE hero_equipment_extended(id INTEGER PRIMARY KEY)")
        reject()
    print("Preview proof: legacy and 0057 accepted; mismatched ledger/schema and partial migration rejected.")

if __name__ == "__main__":
    self_test()
