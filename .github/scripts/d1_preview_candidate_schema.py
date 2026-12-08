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
RETRY_MIGRATION = "0065_march_scheduler_retry.sql"
CANDIDATE_WITH_RETRY = (*CANDIDATE, RETRY_MIGRATION)
# 0066 corrige as CHECKs da caça (0049/0050) para a escada completa até
# o nível 30; sem ela, nenhuma caçada Anciã acima de 18 pode ser
# despachada nem assentada. Terceiro perfil revisado, empilhado sobre
# o retry: a prévia pode estar em CANDIDATE, em CANDIDATE_WITH_RETRY
# (antes da 0066) ou no perfil completo.
LADDER_MIGRATION = "0066_monster_hunt_ladder_checks.sql"
CANDIDATE_WITH_LADDER = (*CANDIDATE_WITH_RETRY, LADDER_MIGRATION)
# 0067 cria map_exploration_claims, a fonte de verdade dos degraus de
# exploração do mapa (a fiação referenciava a tabela, que não existia).
# Quarto perfil revisado, empilhado sobre a escada.
EXPLORATION_MIGRATION = "0067_map_exploration_claims.sql"
CANDIDATE_WITH_EXPLORATION = (*CANDIDATE_WITH_LADDER, EXPLORATION_MIGRATION)
RETRY_TABLE = "march_scheduler_retry"
SKIP_SCHEMA = {"table:d1_migrations", "table:_cf_KV"}
EMPTY_TABLES = (
    "players", "kingdoms", "kingdom_buildings", "player_accounts", "army_units", "marches",
    "resource_ledger", "resource_expeditions", "resource_expedition_overflow",
    "purchase_requests", "mercadopago_orders", "vip_promo_purchases",
)
EMPTY_QUERIES = {name: "SELECT COUNT(*) AS total FROM " + name for name in EMPTY_TABLES}
RETRY_EMPTY_QUERY = "SELECT COUNT(*) AS total FROM " + RETRY_TABLE
pre.ALLOWED.update((*EMPTY_QUERIES.values(), RETRY_EMPTY_QUERY))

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

def checkout_profile():
    extra = tuple(sorted(f.name for f in (pre.ROOT / "migrations").glob("*.sql") if f.name[:4] > "0053"))
    free.require(extra in (CANDIDATE, CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION), "Candidate migration list no longer matches the reviewed profile")
    return extra

def apply_candidate_locally(db, profile=None):
    if profile is None:
        profile = checkout_profile()
    for name in profile:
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

def expected_full_profile(profile=None):
    target = checkout_profile()
    profile = target if profile is None else profile
    free.require(profile in (CANDIDATE, CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, target), "Unreviewed candidate profile")
    with connect_reference() as local:
        apply_candidate_locally(local, profile)
        q = reader(local)
        free.require(not q(recovery.FK), "Candidate reference has foreign-key violations")
        return schema_without_platform_tables(q), q(free.SEEDS)

def inspect_candidate(query):
    return inspect_profile(query, checkout_profile())

def inspect_profile(query, profile):
    expected_schema, expected_seeds = expected_full_profile(profile)
    history = [row["name"] for row in query(pre.HISTORY)]
    n = len(profile)
    free.require(tuple(history[-n:]) == profile and free.expected_history(history[:-n], True),
                 "Preview must contain the exact free baseline and all reviewed candidate migrations")
    free.require(not query(recovery.FK), "Foreign-key violations in Preview")
    actual = schema_without_platform_tables(query)
    drift = sorted(k for k in set(actual) | set(expected_schema) if actual.get(k) != expected_schema.get(k))
    free.require(not drift, "Preview schema drift: " + ", ".join(drift))
    free.require(query(free.SEEDS) == expected_seeds, "Preview monster seeds differ from candidate")
    counts = {name: query(sql)[0]["total"] for name, sql in EMPTY_QUERIES.items()}
    if profile in (CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION):
        counts[RETRY_TABLE] = query(RETRY_EMPTY_QUERY)[0]["total"]
    free.require(all(count == 0 for count in counts.values()), "Preview must not contain players or payment data")
    return {"history": history, "counts": counts, "profile": "candidate"}

def inspect_before_prepare(query):
    """Only reviewed, exact, empty profiles may proceed; no downgrade."""
    target = checkout_profile()
    history = [row["name"] for row in query(pre.HISTORY)]
    if not free.expected_history(history, True):
        n = len(CANDIDATE)
        if tuple(history[-n:]) == CANDIDATE and free.expected_history(history[:-n], True):
            if target in (CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION):
                result = inspect_profile(query, CANDIDATE)
                return {**result, "profile": "candidate-before-retry"}
        m = len(CANDIDATE_WITH_RETRY)
        if target in (CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION) and tuple(history[-m:]) == CANDIDATE_WITH_RETRY and free.expected_history(history[:-m], True):
            result = inspect_profile(query, CANDIDATE_WITH_RETRY)
            return {**result, "profile": "candidate-before-ladder"}
        p = len(CANDIDATE_WITH_LADDER)
        if target == CANDIDATE_WITH_EXPLORATION and tuple(history[-p:]) == CANDIDATE_WITH_LADDER and free.expected_history(history[:-p], True):
            result = inspect_profile(query, CANDIDATE_WITH_LADDER)
            return {**result, "profile": "candidate-before-exploration"}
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
        target = checkout_profile()
        apply_candidate_locally(db, CANDIDATE)
        if target in (CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION):
            reject("exact free baseline")
            assert inspect_before_prepare(q)["profile"] == "candidate-before-retry"
            db.execute("CREATE TABLE unexpected_table (id INTEGER PRIMARY KEY)")
            try:
                inspect_before_prepare(q)
            except RuntimeError as error:
                assert "schema drift" in str(error)
            else:
                raise AssertionError("Drift in seven-migration profile accepted")
            db.execute("DROP TABLE unexpected_table")
            apply_candidate_locally(db, (RETRY_MIGRATION,))
            if target in (CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-ladder"
                apply_candidate_locally(db, (LADDER_MIGRATION,))
            if target == CANDIDATE_WITH_EXPLORATION:
                assert inspect_before_prepare(q)["profile"] == "candidate-before-exploration"
                apply_candidate_locally(db, (EXPLORATION_MIGRATION,))
            # Even a synthetic retry record must be rejected before remote preparation.
            # (Só depois do perfil completo: antes disso, o histórico incompleto
            # falha primeiro e esconderia a violação de FK.)
            db.execute("PRAGMA foreign_keys=OFF")
            db.commit()
            db.execute("PRAGMA foreign_keys=OFF")
            db.execute("INSERT INTO march_scheduler_retry VALUES (999999, 1)")
            db.commit()
            db.execute("PRAGMA foreign_keys=ON")
            reject("Foreign-key violations")
            db.execute("DELETE FROM march_scheduler_retry")
            db.commit()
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
    print(f"Candidate Preview: exact {len(checkout_profile())}-migration schema accepted; unknown history, drift, mutated seeds and occupied DB rejected.")

if __name__ == "__main__":
    self_test()
