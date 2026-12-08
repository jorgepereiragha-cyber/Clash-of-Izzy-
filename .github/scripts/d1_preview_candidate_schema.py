"""Exact schema preflight for PR 820's disposable Preview. No writes to remote D1."""
import sqlite3
import re

import d1_equipment_0045 as pre
import d1_free_preview_0047_0053 as free
import d1_selective_recovery_0045_0046 as recovery

CANDIDATE = (
    "0054_hero_summon_pity.sql", "0058_christmas_event.sql", "0059_monster_levels_30.sql",
    "0060_new_player_founder.sql", "0061_vip_promotion_50.sql", "0062_troop_tiers_t11_t19.sql",
    "0064_founder_eligibility_start.sql",
)
SKIP_SCHEMA = {"table:d1_migrations", "table:_cf_KV"}
EMPTY_TABLES = (
    "players", "kingdoms", "kingdom_buildings", "player_accounts", "army_units", "marches",
    "resource_ledger", "resource_expeditions", "resource_expedition_overflow",
    "purchase_requests", "mercadopago_orders", "vip_promo_purchases",
)
EMPTY_QUERIES = {name: "SELECT COUNT(*) AS total FROM " + name for name in EMPTY_TABLES}
pre.ALLOWED.update(EMPTY_QUERIES.values())

def checkout_has_candidate():
    return (pre.ROOT / "migrations" / CANDIDATE[0]).is_file()

def connect_reference():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
    for name in (*pre.BASELINE, *recovery.FILES, *free.FILES):
        db.executescript((pre.ROOT / "migrations" / name).read_text(encoding="utf8"))
        db.execute("INSERT INTO d1_migrations(name) VALUES (?)", (name,))
    db.commit()
    return db

def apply_candidate_locally(db):
    for name in CANDIDATE:
        sql = (pre.ROOT / "migrations" / name).read_text(encoding="utf8")
        # D1 keeps SQLite FK checks enabled inside transactions.
        sql = re.sub(r"(?im)^\s*PRAGMA\s+foreign_keys\s*=\s*(?:OFF|ON)\s*;", "", sql)
        db.executescript("BEGIN IMMEDIATE;\n" + sql + "\nCOMMIT;")
        db.execute("INSERT INTO d1_migrations(name) VALUES (?)", (name,))
    db.commit()

def reader(db):
    def read(sql):
        free.require(sql in pre.ALLOWED, "Query not allowlisted")
        return [dict(row) for row in db.execute(sql)]
    return read

def schema_without_platform_tables(query):
    return {key: value for key, value in free.schema(query).items() if key not in SKIP_SCHEMA}

def expected_full_profile():
    # A different or newly extended checkout must receive a new reviewed profile.
    extra = sorted(f.name for f in (pre.ROOT / "migrations").glob("*.sql") if f.name[:4] > "0053")
    free.require(tuple(extra) == CANDIDATE, "Candidate migration list no longer matches the reviewed profile")
    with connect_reference() as local:
        apply_candidate_locally(local)
        q = reader(local)
        free.require(not q(recovery.FK), "Candidate reference has foreign-key violations")
        return schema_without_platform_tables(q), q(free.SEEDS)

def inspect_candidate(query):
    expected_schema, expected_seeds = expected_full_profile()
    history = [row["name"] for row in query(pre.HISTORY)]
    n = len(CANDIDATE)
    free.require(tuple(history[-n:]) == CANDIDATE and free.expected_history(history[:-n], True),
                 "Preview must contain the exact free baseline and all seven candidate migrations")
    free.require(not query(recovery.FK), "Foreign-key violations in Preview")
    actual = schema_without_platform_tables(query)
    drift = sorted(k for k in set(actual) | set(expected_schema) if actual.get(k) != expected_schema.get(k))
    free.require(not drift, "Preview schema drift: " + ", ".join(drift))
    free.require(query(free.SEEDS) == expected_seeds, "Preview monster seeds differ from candidate")
    counts = {name: query(sql)[0]["total"] for name, sql in EMPTY_QUERIES.items()}
    free.require(all(count == 0 for count in counts.values()), "Preview must not contain players or payment data")
    return {"history": history, "counts": counts, "profile": "candidate"}

def inspect_before_prepare(query):
    """Only an exact, empty 0053 baseline or exact candidate may proceed."""
    history = [row["name"] for row in query(pre.HISTORY)]
    if not free.expected_history(history, True):
        return inspect_candidate(query)
    with connect_reference() as baseline:
        reference = reader(baseline)
        free.require(schema_without_platform_tables(query) == schema_without_platform_tables(reference),
                     "Preview baseline schema drift: refusing migration")
        free.require(query(free.SEEDS) == reference(free.SEEDS), "Preview baseline seeds differ")
    free.require(not query(recovery.FK), "Foreign-key violations in Preview baseline")
    counts = {name: query(sql)[0]["total"] for name, sql in EMPTY_QUERIES.items() if name != "vip_promo_purchases"}
    free.require(all(count == 0 for count in counts.values()), "Preview must not contain players or payment data")
    return {"history": history, "counts": counts, "profile": "baseline-0053"}

def self_test():
    if not checkout_has_candidate():
        print("Candidate profile unavailable in this checkout; legacy coverage runs separately.")
        return
    with connect_reference() as db:
        q = reader(db)
        def reject(reason):
            try:
                inspect_candidate(q)
            except RuntimeError as error:
                assert reason in str(error), str(error)
            else:
                raise AssertionError("Unsafe Preview accepted: " + reason)
        reject("exact free baseline")
        assert inspect_before_prepare(q)["profile"] == "baseline-0053"
        db.execute("INSERT INTO players(player_id,name) VALUES ('fixture','synthetic')")
        try:
            inspect_before_prepare(q)
        except RuntimeError as error:
            assert "players or payment" in str(error)
        else:
            raise AssertionError("Occupied baseline could be migrated")
        db.execute("DELETE FROM players")
        db.execute("CREATE TABLE unexpected_table (id INTEGER PRIMARY KEY)")
        try:
            inspect_before_prepare(q)
        except RuntimeError as error:
            assert "schema drift" in str(error)
        else:
            raise AssertionError("Altered baseline could be migrated")
        db.execute("DROP TABLE unexpected_table")
        apply_candidate_locally(db)
        assert inspect_before_prepare(q)["profile"] == "candidate"
        assert inspect_candidate(q)["profile"] == "candidate"
        db.execute("CREATE TABLE unexpected_table (id INTEGER PRIMARY KEY)")
        reject("schema drift")
        db.execute("DROP TABLE unexpected_table")
        db.execute("UPDATE world_monsters SET hp=hp-1 WHERE id=(SELECT min(id) FROM world_monsters)")
        reject("monster seeds")
        db.execute("UPDATE world_monsters SET hp=max_hp")
        db.execute("INSERT INTO players(player_id,name) VALUES ('fixture','synthetic')")
        reject("players or payment")
        db.execute("DELETE FROM players")
        db.execute("DELETE FROM d1_migrations WHERE name=?", (CANDIDATE[0],))
        reject("exact free baseline")
    print("Candidate Preview: exact 7-migration schema accepted; legacy, drift, mutated seeds and occupied DB rejected.")

if __name__ == "__main__":
    self_test()
