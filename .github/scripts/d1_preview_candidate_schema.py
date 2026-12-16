"""Exact schema preflight for PR 820's disposable Preview. No writes to remote D1."""
import json
import shutil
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
# 0068 registra o herói da marcha/caçada (marches.hero_key) e trava o cargo
# 4X por posto no banco (trava de ocupação de heróis, PR #848). Quinto
# perfil revisado, empilhado sobre a exploração.
OCCUPANCY_MIGRATION = "0068_hero_occupancy.sql"
CANDIDATE_WITH_OCCUPANCY = (*CANDIDATE_WITH_EXPLORATION, OCCUPANCY_MIGRATION)
# 0069 grava o resultado da invocação por requestId (kingdom_id, request_id)
# e devolve o original em retries, sem novo débito nem novo sorteio. Sexto
# perfil revisado, empilhado sobre a ocupação.
SUMMON_IDEMPOTENCY_MIGRATION = "0069_hero_summon_idempotency.sql"
CANDIDATE_WITH_SUMMON_IDEMPOTENCY = (*CANDIDATE_WITH_OCCUPANCY, SUMMON_IDEMPOTENCY_MIGRATION)
# 0070 grava o snapshot do herói no despacho da marcha (marches.hero_snapshot_json):
# hero_key/nível/estrelas/raridade congelados; a liquidação usa o snapshot em
# vez de reler o herói atual. Oitavo perfil revisado, empilhado sobre a
# idempotência de invocação (0069, PR #858).
HERO_FREEZE_MIGRATION = "0070_march_hero_snapshot.sql"
CANDIDATE_WITH_HERO_FREEZE = (*CANDIDATE_WITH_SUMMON_IDEMPOTENCY, HERO_FREEZE_MIGRATION)
# 0071 prepara a loja sem ativar venda: estorno/chargeback idempotente
# (payment_reversals), status refunded/charged_back/cancelled e trava de
# maior de 18 anos/termos registrada no pedido. Nono perfil revisado,
# empilhado sobre o congelamento do heroi (0070). Flags comerciais e de
# pagamento continuam desligadas; a migracao so sai pelo fluxo protegido.
STORE_REVERSALS_MIGRATION = "0071_store_reversals_age_gate.sql"
CANDIDATE_WITH_STORE_REVERSALS = (*CANDIDATE_WITH_HERO_FREEZE, STORE_REVERSALS_MIGRATION)
RETRY_TABLE = "march_scheduler_retry"
MAIL_GIFTS_TABLE = "gift_code_redemptions"
MAIL_GIFTS_EMPTY_QUERY = "SELECT COUNT(*) AS total FROM " + MAIL_GIFTS_TABLE
# Production-only history, recovered 08/12/2026 (DV-10): applied directly to the
# production (and beta) D1 on 2026-12-06, never to the Preview. The files exist
# in the repo so production history is reproducible, but they are NOT candidate
# migrations and must never be staged for, or applied to, the Preview.
PRODUCTION_HISTORY = ("0054_civilizations.sql", "0055_mailbox_hunt_loot.sql")
# Preview-only baseline extension, recovered verbatim from commit 19c6cf6f
# (branch feat/eldoria-eight-equipment-slots): applied to the Preview D1 on
# 2026-12-02. The real Preview baseline is the free baseline 0001-0053 PLUS
# this file, applied right after 0053. The candidate reference must include it,
# and history checks must tolerate it exactly there — nowhere else.
PREVIEW_BASELINE_EXTRA = ("0057_hero_equipment_slots.sql",)
PREVIEW_BASELINE_ANCHOR = "0053_resource_expedition_overflow.sql"
SKIP_SCHEMA = {"table:d1_migrations", "table:_cf_KV"}
EMPTY_TABLES = (
    "players", "kingdoms", "kingdom_buildings", "player_accounts", "army_units", "marches",
    "resource_ledger", "resource_expeditions", "resource_expedition_overflow",
    "purchase_requests", "mercadopago_orders", "vip_promo_purchases",
)
EMPTY_QUERIES = {name: "SELECT COUNT(*) AS total FROM " + name for name in EMPTY_TABLES}
RETRY_EMPTY_QUERY = "SELECT COUNT(*) AS total FROM " + RETRY_TABLE
REVERSALS_TABLE = "payment_reversals"
REVERSALS_EMPTY_QUERY = "SELECT COUNT(*) AS total FROM " + REVERSALS_TABLE
pre.ALLOWED.update((*EMPTY_QUERIES.values(), RETRY_EMPTY_QUERY, REVERSALS_EMPTY_QUERY))

CHAT_REPORTS_MIGRATION = "0072_alliance_chat_reports.sql"
CANDIDATE_WITH_CHAT_REPORTS = (*CANDIDATE_WITH_STORE_REVERSALS, CHAT_REPORTS_MIGRATION)
REPORTS_TABLE = "alliance_chat_reports"
REPORTS_EMPTY_QUERY = "SELECT COUNT(*) AS total FROM " + REPORTS_TABLE
pre.ALLOWED.add(REPORTS_EMPTY_QUERY)

# 0073 cria presentes por correio (reward_key 'gift_package') e codigos de
# ativacao (gift_code_redemptions), atras de flags desligadas
# (VIP_MONTHLY_GIFT_ENABLED/GIFT_CODES_ENABLED). Perfil final empilhado
# sobre o chat (0072): ordem 0070 -> 0071 -> 0072 -> 0073, sem reaplicar
# a 0070. Pix/VIP/cobranca continuam desligados.
MAIL_GIFTS_MIGRATION = "0073_mail_gifts_activation_codes.sql"
CANDIDATE_WITH_MAIL_GIFTS = (*CANDIDATE_WITH_CHAT_REPORTS, MAIL_GIFTS_MIGRATION)
pre.ALLOWED.add(MAIL_GIFTS_EMPTY_QUERY)

def checkout_has_candidate():
    return (pre.ROOT / "migrations" / CANDIDATE[0]).is_file()

def connect_reference():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
    # The real Preview baseline is the free baseline 0001-0053 PLUS the
    # recovered Preview extension 0057, applied right after 0053 (DV-10).
    for name in (*pre.BASELINE, *recovery.FILES, *free.FILES, *PREVIEW_BASELINE_EXTRA):
        db.executescript((pre.ROOT / "migrations" / name).read_text(encoding="utf8"))
        db.execute("INSERT INTO d1_migrations(name) VALUES (?)", (name,))
    db.commit()
    return db

def checkout_profile():
    all_extra = sorted(f.name for f in (pre.ROOT / "migrations").glob("*.sql") if f.name[:4] > "0053")
    # Recovered history (DV-10) is not candidate work and must never be counted
    # as a candidate migration: production history (0054/0055) must never be
    # staged for the Preview, and the Preview baseline extension (0057) is
    # applied to the reference directly. The files must exist in the repo so
    # production/Preview history stays reproducible.
    for name in (*PRODUCTION_HISTORY, *PREVIEW_BASELINE_EXTRA):
        free.require((pre.ROOT / "migrations" / name).is_file(),
                     "Recovered migration missing from repo: " + name)
    extra = tuple(name for name in all_extra
                  if name not in PRODUCTION_HISTORY and name not in PREVIEW_BASELINE_EXTRA)
    # Merged with the catalog (273004ab): the candidate profile grows with
    # the ladder (0066), exploration (0067), hero occupancy (0068), hero
    # summon idempotency (0069) and march hero snapshot (0070) migrations,
    # stacked on retry.
    free.require(extra in (CANDIDATE, CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS), "Candidate migration list no longer matches the reviewed profile")
    return extra

def require_preview_baseline_extra(history):
    """The single real Preview D1 has baseline 0001-0053 PLUS 0057, applied
    right after 0053. The extension must appear exactly once, immediately
    after the anchor; missing, duplicated or misplaced means the history is
    not the reviewed Preview baseline — never silently repair it."""
    for name in PREVIEW_BASELINE_EXTRA:
        positions = [i for i, entry in enumerate(history) if entry == name]
        free.require(len(positions) == 1,
                     "Preview baseline extension missing or duplicated: " + name)
        free.require(positions[0] == history.index(PREVIEW_BASELINE_ANCHOR) + 1,
                     "Preview baseline extension must follow " + PREVIEW_BASELINE_ANCHOR + ": " + name)

def strip_preview_baseline_extra(history):
    require_preview_baseline_extra(history)
    return [name for name in history if name not in PREVIEW_BASELINE_EXTRA]

EMPTY_PREVIEW_SQL = (
    "SELECT COUNT(*) AS objects FROM sqlite_master WHERE NOT "
    "(type='table' AND name='_cf_KV' COLLATE BINARY AND tbl_name='_cf_KV' COLLATE BINARY)"
)
pre.ALLOWED.add(EMPTY_PREVIEW_SQL)


def require_empty_preview(db, query):
    """Require a new database, not a partial migration or a previously used ledger."""
    free.require((db.get("binding"), db.get("database_id"), db.get("database_name")) ==
                 ("PREVIEW_DB", recovery.TARGETS["preview"][2], "izzy-preview-16122026"),
                 "Unexpected Preview database")
    result = query(EMPTY_PREVIEW_SQL)
    free.require(result == [{"objects": 0}] and type(result[0]["objects"]) is int,
                 "Preview bootstrap requires a pristine database")


def stage_config(folder, db, *, baseline_only=False):
    """Stage exactly the reviewed Preview migration set — free baseline
    0001-0053, Preview extension 0057, candidate profile — into a fresh
    directory and generate a Wrangler config pointing at it. Production
    history (0054_civilizations, 0055_mailbox_hunt_loot) and beta-only files
    (0042/0043/0044) are never staged: the raw migrations/ directory would
    apply them to the Preview and corrupt the reviewed profile. Only the
    Preview binding is authorized."""
    free.require(db["database_id"] == recovery.TARGETS["preview"][2] and db["binding"] == "PREVIEW_DB",
            "Only Preview binding authorized")
    profile = checkout_profile()
    staged_files = [*pre.BASELINE, *recovery.FILES, *free.FILES, *PREVIEW_BASELINE_EXTRA]
    if baseline_only:
        # An empty DB must receive 0057 directly after 0053. A single
        # alphabetical apply would put 0054_hero_summon_pity in between.
        free.require(len(staged_files) == 54 and staged_files == sorted(set(staged_files)),
                     "Unexpected bootstrap migration order")
        require_preview_baseline_extra(staged_files)
    else:
        staged_files.extend(profile)
    staged = folder / "migrations"
    staged.mkdir(parents=True)
    for name in staged_files:
        shutil.copyfile(pre.ROOT / "migrations" / name, staged / name)
    free.require(sorted(p.name for p in staged.iterdir()) == sorted(staged_files),
            "Unexpected staged migration file")
    config = folder / "wrangler.preview-staged.json"
    config.write_text(json.dumps({"d1_databases": [{
        "binding": "PREVIEW_DB", "database_name": db["database_name"], "database_id": db["database_id"],
        "migrations_dir": "migrations", "migrations_table": "d1_migrations"}]}))
    return config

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
    # CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY e
    # CANDIDATE_WITH_SUMMON_IDEMPOTENCY são aceitos literalmente porque os
    # ramos candidate-before-occupancy, candidate-before-summon-idempotency e
    # candidate-before-hero-freeze inspecionam esses perfis intermediários.
    free.require(profile in (CANDIDATE, CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, target), "Unreviewed candidate profile")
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
    free.require(tuple(history[-n:]) == profile
                 and free.expected_history(strip_preview_baseline_extra(history[:-n]), True),
                 "Preview must contain the exact free baseline and all reviewed candidate migrations")
    free.require(not query(recovery.FK), "Foreign-key violations in Preview")
    actual = schema_without_platform_tables(query)
    drift = sorted(k for k in set(actual) | set(expected_schema) if actual.get(k) != expected_schema.get(k))
    free.require(not drift, "Preview schema drift: " + ", ".join(drift))
    free.require(query(free.SEEDS) == expected_seeds, "Preview monster seeds differ from candidate")
    counts = {name: query(sql)[0]["total"] for name, sql in EMPTY_QUERIES.items()}
    if profile in (CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
        counts[RETRY_TABLE] = query(RETRY_EMPTY_QUERY)[0]["total"]
    if profile in (CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
        counts[REVERSALS_TABLE] = query(REVERSALS_EMPTY_QUERY)[0]["total"]
    if profile in (CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
        counts[REPORTS_TABLE] = query(REPORTS_EMPTY_QUERY)[0]["total"]
    if profile == CANDIDATE_WITH_MAIL_GIFTS:
        counts[MAIL_GIFTS_TABLE] = query(MAIL_GIFTS_EMPTY_QUERY)[0]["total"]
    free.require(all(count == 0 for count in counts.values()), "Preview must not contain players or payment data")
    return {"history": history, "counts": counts, "profile": "candidate"}

def inspect_before_prepare(query):
    """Only reviewed, exact, empty profiles may proceed; no downgrade."""
    target = checkout_profile()
    history = [row["name"] for row in query(pre.HISTORY)]
    baseline = strip_preview_baseline_extra(history)
    if not free.expected_history(baseline, True):
        n = len(CANDIDATE)
        # Merged with the catalog (273004ab): intermediate states before the
        # ladder (0066) and exploration (0067) migrations. The prefix checks
        # use `baseline` (history without the 0057 Preview extension), as
        # the activation side already does for the before-retry branch: the
        # raw history contains 0057, which expected_history would reject.
        if tuple(baseline[-n:]) == CANDIDATE and free.expected_history(baseline[:-n], True):
            if target in (CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                result = inspect_profile(query, CANDIDATE)
                return {**result, "profile": "candidate-before-retry"}
        m = len(CANDIDATE_WITH_RETRY)
        if target in (CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-m:]) == CANDIDATE_WITH_RETRY and free.expected_history(baseline[:-m], True):
            result = inspect_profile(query, CANDIDATE_WITH_RETRY)
            return {**result, "profile": "candidate-before-ladder"}
        p = len(CANDIDATE_WITH_LADDER)
        if target in (CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-p:]) == CANDIDATE_WITH_LADDER and free.expected_history(baseline[:-p], True):
            result = inspect_profile(query, CANDIDATE_WITH_LADDER)
            return {**result, "profile": "candidate-before-exploration"}
        q = len(CANDIDATE_WITH_EXPLORATION)
        if target in (CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-q:]) == CANDIDATE_WITH_EXPLORATION and free.expected_history(baseline[:-q], True):
            result = inspect_profile(query, CANDIDATE_WITH_EXPLORATION)
            return {**result, "profile": "candidate-before-occupancy"}
        r = len(CANDIDATE_WITH_OCCUPANCY)
        if target in (CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-r:]) == CANDIDATE_WITH_OCCUPANCY and free.expected_history(baseline[:-r], True):
            result = inspect_profile(query, CANDIDATE_WITH_OCCUPANCY)
            return {**result, "profile": "candidate-before-summon-idempotency"}
        r = len(CANDIDATE_WITH_SUMMON_IDEMPOTENCY)
        if target in (CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-r:]) == CANDIDATE_WITH_SUMMON_IDEMPOTENCY and free.expected_history(baseline[:-r], True):
            result = inspect_profile(query, CANDIDATE_WITH_SUMMON_IDEMPOTENCY)
            return {**result, "profile": "candidate-before-hero-freeze"}
        r = len(CANDIDATE_WITH_HERO_FREEZE)
        if target in (CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-r:]) == CANDIDATE_WITH_HERO_FREEZE and free.expected_history(baseline[:-r], True):
            result = inspect_profile(query, CANDIDATE_WITH_HERO_FREEZE)
            return {**result, "profile": "candidate-before-store-reversals"}
        r = len(CANDIDATE_WITH_STORE_REVERSALS)
        if target in (CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS) and tuple(baseline[-r:]) == CANDIDATE_WITH_STORE_REVERSALS and free.expected_history(baseline[:-r], True):
            result = inspect_profile(query, CANDIDATE_WITH_STORE_REVERSALS)
            return {**result, "profile": "candidate-before-chat-reports"}
        r = len(CANDIDATE_WITH_CHAT_REPORTS)
        if target == CANDIDATE_WITH_MAIL_GIFTS and tuple(baseline[-r:]) == CANDIDATE_WITH_CHAT_REPORTS and free.expected_history(baseline[:-r], True):
            result = inspect_profile(query, CANDIDATE_WITH_CHAT_REPORTS)
            return {**result, "profile": "candidate-before-mail-gifts"}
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
        # DV-10: the reference baseline is free 0001-0053 PLUS the recovered
        # Preview extension 0057, applied right after 0053, with 8 equipment slots.
        reference_history = [row["name"] for row in q(pre.HISTORY)]
        assert reference_history[53] == "0057_hero_equipment_slots.sql"
        reference_schema = free.schema(q)
        assert "accessory" in reference_schema["table:hero_equipment"]
        assert "insignia" in reference_schema["table:hero_equipment"]
        # A missing or misplaced 0057 is drift, never silently repaired.
        anchor_id = db.execute(
            "SELECT id FROM d1_migrations WHERE name='0053_resource_expedition_overflow.sql'").fetchone()[0]
        extension_id = db.execute(
            "SELECT id FROM d1_migrations WHERE name='0057_hero_equipment_slots.sql'").fetchone()[0]
        db.execute("DELETE FROM d1_migrations WHERE name='0057_hero_equipment_slots.sql'")
        try:
            inspect_before_prepare(q)
        except RuntimeError as error:
            assert "Preview baseline extension missing" in str(error)
        else:
            raise AssertionError("Baseline without 0057 could be migrated")
        db.execute("INSERT INTO d1_migrations(id, name) VALUES (?, '0057_hero_equipment_slots.sql')",
                   (extension_id,))
        db.execute("UPDATE d1_migrations SET id=1000000 WHERE name='0057_hero_equipment_slots.sql'")
        db.execute("UPDATE d1_migrations SET id=? WHERE name='0053_resource_expedition_overflow.sql'",
                   (extension_id,))
        db.execute("UPDATE d1_migrations SET id=? WHERE name='0057_hero_equipment_slots.sql'",
                   (anchor_id,))
        try:
            inspect_before_prepare(q)
        except RuntimeError as error:
            assert "must follow 0053" in str(error)
        else:
            raise AssertionError("Misplaced 0057 accepted")
        db.execute("UPDATE d1_migrations SET id=1000000 WHERE name='0057_hero_equipment_slots.sql'")
        db.execute("UPDATE d1_migrations SET id=? WHERE name='0053_resource_expedition_overflow.sql'",
                   (anchor_id,))
        db.execute("UPDATE d1_migrations SET id=? WHERE name='0057_hero_equipment_slots.sql'",
                   (extension_id,))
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
        if target in (CANDIDATE_WITH_RETRY, CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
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
            if target in (CANDIDATE_WITH_LADDER, CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-ladder"
                apply_candidate_locally(db, (LADDER_MIGRATION,))
            if target in (CANDIDATE_WITH_EXPLORATION, CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-exploration"
                apply_candidate_locally(db, (EXPLORATION_MIGRATION,))
            if target in (CANDIDATE_WITH_OCCUPANCY, CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-occupancy"
                apply_candidate_locally(db, (OCCUPANCY_MIGRATION,))
            if target in (CANDIDATE_WITH_SUMMON_IDEMPOTENCY, CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-summon-idempotency"
                apply_candidate_locally(db, (SUMMON_IDEMPOTENCY_MIGRATION,))
            if target in (CANDIDATE_WITH_HERO_FREEZE, CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-hero-freeze"
                apply_candidate_locally(db, (HERO_FREEZE_MIGRATION,))
            if target in (CANDIDATE_WITH_STORE_REVERSALS, CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-store-reversals"
                apply_candidate_locally(db, (STORE_REVERSALS_MIGRATION,))
            if target in (CANDIDATE_WITH_CHAT_REPORTS, CANDIDATE_WITH_MAIL_GIFTS):
                assert inspect_before_prepare(q)["profile"] == "candidate-before-chat-reports"
                apply_candidate_locally(db, (CHAT_REPORTS_MIGRATION,))
            if target == CANDIDATE_WITH_MAIL_GIFTS:
                assert inspect_before_prepare(q)["profile"] == "candidate-before-mail-gifts"
                apply_candidate_locally(db, (MAIL_GIFTS_MIGRATION,))
                counts = inspect_candidate(q)["counts"]
                assert counts[MAIL_GIFTS_TABLE] == counts[REPORTS_TABLE] == counts[REVERSALS_TABLE] == 0
            elif target == CANDIDATE_WITH_CHAT_REPORTS:
                counts = inspect_candidate(q)["counts"]
                assert counts[REPORTS_TABLE] == counts[REVERSALS_TABLE] == 0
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
        candidate_result = inspect_candidate(q)
        assert candidate_result["profile"] == "candidate"
        if target == CANDIDATE_WITH_CHAT_REPORTS:
            # 0072 aplicada localmente: tabela de denuncias existe e vazia.
            assert candidate_result["counts"][REPORTS_TABLE] == 0
        if target == CANDIDATE_WITH_MAIL_GIFTS:
            # 0073 aplicada localmente: resgates e denuncias existem e vazios.
            assert candidate_result["counts"][MAIL_GIFTS_TABLE] == 0
            assert candidate_result["counts"][REPORTS_TABLE] == 0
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
    # DV-10: staging stages exactly the reviewed Preview set — never production
    # history (0054/0055) or beta-only files (0042/0043/0044).
    import tempfile
    from pathlib import Path
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp) / "preview-migrations"
        config = stage_config(folder, {
            "database_id": recovery.TARGETS["preview"][2],
            "binding": "PREVIEW_DB",
            "database_name": "izzy-preview-16122026",
        })
        staged = sorted(p.name for p in (folder / "migrations").iterdir())
        expected = sorted([*pre.BASELINE, *recovery.FILES, *free.FILES,
                           *PREVIEW_BASELINE_EXTRA, *checkout_profile()])
        assert staged == expected, staged
        assert "0054_civilizations.sql" not in staged
        assert "0055_mailbox_hunt_loot.sql" not in staged
        assert "0042_level_packs_p1_p8.sql" not in staged
        if checkout_profile() == CANDIDATE_WITH_CHAT_REPORTS:
            assert CHAT_REPORTS_MIGRATION in staged
        if checkout_profile() == CANDIDATE_WITH_MAIL_GIFTS:
            assert MAIL_GIFTS_MIGRATION in staged
            assert CHAT_REPORTS_MIGRATION in staged
        cfg = json.loads(config.read_text())
        assert cfg["d1_databases"][0]["database_id"] == recovery.TARGETS["preview"][2]
        assert cfg["d1_databases"][0]["migrations_dir"] == "migrations"
    print(f"Candidate Preview: exact {len(checkout_profile())}-migration schema accepted; unknown history, drift, mutated seeds and occupied DB rejected; staged profile excludes production history and beta-only files.")

if __name__ == "__main__":
    self_test()
