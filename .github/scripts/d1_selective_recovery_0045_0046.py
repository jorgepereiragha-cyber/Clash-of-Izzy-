"""Protected, selective D1 recovery. No remote execution outside manual main workflow."""
import json
import os
import pathlib
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile

import d1_equipment_0045 as pre

ROOT = pre.ROOT
TARGETS = {
    "preview": ("wrangler.preview-migrations.jsonc", "PREVIEW_DB", "6674c0ac-3636-4e57-bff8-23cf60ab9637"),
    "production": ("wrangler.jsonc", "DB", "7e63af59-d9ff-4159-a9cf-b02e35b92605"),
}
FILES = (pre.MIG, pre.DRAGON_MIG)
FK = "PRAGMA foreign_key_check"
OWNED = "SELECT COUNT(*) AS total FROM kingdom_dragons"
EQUIP = "SELECT COUNT(*) AS total FROM kingdom_equipment"
FRAG = "SELECT COUNT(*) AS total FROM equipment_fragments"
DRAGON_SCHEMA = "SELECT sql FROM sqlite_master WHERE type='table' AND name='kingdom_dragons'"
MISMATCH = """SELECT COUNT(*) AS total FROM kingdom_dragons k JOIN dragons d
 ON d.kingdom_id=k.kingdom_id AND d.dragon_key=k.dragon_key
 WHERE k.level IS NOT d.level OR k.experience IS NOT d.experience OR k.bond IS NOT d.bond"""
DEFAULT_MISMATCH = """SELECT COUNT(*) AS total FROM kingdom_dragons k
 WHERE NOT EXISTS(SELECT 1 FROM dragons d WHERE d.kingdom_id=k.kingdom_id AND d.dragon_key=k.dragon_key)
 AND (k.level!=1 OR k.experience!=0 OR k.bond!=1)"""
pre.ALLOWED.update({FK, OWNED, EQUIP, FRAG, DRAGON_SCHEMA, MISMATCH, DEFAULT_MISMATCH})


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def history_valid(names, applied):
    # Historical filenames were recorded out of lexical order in production.
    # Require exact membership, uniqueness, and retain original order verbatim.
    expected = set(pre.BASELINE) | (set(FILES) if applied else set())
    return (len(names) == len(expected) and set(names) == expected
            and (not applied or names[-2:] == list(FILES)))


def inspect_state(query, applied, fresh=False):
    names = [r["name"] for r in query(pre.HISTORY)]
    require(history_valid(names, applied), "Unexpected migration history; no automatic repair of ledger")
    eq, dr = pre.inspect(query), pre.inspect_dragons(query)
    require(not query(FK), "Foreign-key violations")
    require(eq["baseTablesPresent"] and not eq["unknownHistory"] and not eq["duplicateHistory"],
            "Equipment base/history invalid")
    require(dr["baseTablesPresent"] and dr["legacyCounts"] is not None
            and dr["allLegacyCounts"] is not None, "Dragon base invalid")
    legacy, counts = dr["legacyCounts"], dr["allLegacyCounts"]
    require(not any([legacy["invalid_level"], counts["null_progress"],
                     counts["non_integer_progress"], counts["needs_normalization"],
                     counts["unmatched"], dr["duplicateLegacyGroups"]]), "Legacy dragon data requires review")
    require(set(eq["missingPriorMigrations"]) == pre.COMMERCIAL_GAPS,
            "Commercial migration gap changed")
    if applied:
        require(eq["migrationRecorded"] and eq["enhancementDefinitionMatches"] and eq["fragmentDefinitionMatches"],
                "0045 schema mismatch")
        require(dr["migrationRecorded"] and set(dr["progressColumnsPresent"]) == {"level", "experience", "bond"},
                "0046 schema mismatch")
        cols = {r["name"]: r for r in query(pre.DRAGON_COLUMNS)}
        for name, default in (("level", "1"), ("experience", "0"), ("bond", "1")):
            col = cols[name]
            require(col["type"].upper() == "INTEGER" and col["notnull"] == 1
                    and str(col["dflt_value"]) == default, "0046 column mismatch")
        schema = re.sub(r"\s+", "", query(DRAGON_SCHEMA)[0]["sql"]).lower()
        for check in ("check(levelbetween1and100andtypeof(level)='integer')",
                      "check(experience>=0andtypeof(experience)='integer')",
                      "check(bondbetween1and100andtypeof(bond)='integer')"):
            require(check in schema, "0046 constraint mismatch")
        if fresh:
            require(query(MISMATCH)[0]["total"] == 0 and query(DEFAULT_MISMATCH)[0]["total"] == 0,
                    "Dragon progression mismatch after migration")
            require(query(FRAG)[0]["total"] == 0, "Unexpected new fragment balances")
    else:
        require(not any([eq["migrationRecorded"], eq["equipmentFragmentsPresent"], eq["enhancementColumnPresent"],
                         dr["migrationRecorded"], dr["progressColumnsPresent"]]),
                "Partial or applied schema; do not replay")
    return {"history": names, "legacy": counts["total"], "matched": legacy["matched"],
            "owned": query(OWNED)[0]["total"], "equipment": query(EQUIP)[0]["total"]}


def credentials():
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    token = token.strip("'\"")
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip().strip("'\"")
    require(bool(token) and not any(c.isspace() for c in token)
            and re.fullmatch(r"[a-fA-F0-9]{32}", account), "Invalid Cloudflare credentials")
    print("::add-mask::" + token, flush=True)
    os.environ["CLOUDFLARE_API_TOKEN"] = token
    os.environ["CLOUDFLARE_ACCOUNT_ID"] = account
    return token, account


def remote_binding(target, token, account):
    config_name, binding, uuid = TARGETS[target]
    cfg = json.loads((ROOT / config_name).read_text())
    db = next(x for x in cfg["d1_databases"] if x["binding"] == binding)
    require(db["database_id"] == uuid and db.get("migrations_table", "d1_migrations") == "d1_migrations",
            "Unexpected database binding or ledger")
    if target == "production":
        for flag in ("COMMERCIAL_SALES_ENABLED", "MP_PAYMENTS_ENABLED", "LEVEL_PACKS_ENABLED",
                     "LEVEL_PACKS_PUBLIC_ENABLED", "LEVEL_PACKS_PROPOSED_PRICES_APPROVED", "NUBANK_PIX_ENABLED"):
            require(cfg["vars"].get(flag) == "false", "Unsafe commercial flag")
    base = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{uuid}"
    def cf(suffix, sql=None):
        _, payload = pre.request(base + suffix, token, sql)
        require(payload.get("success") is True, "Cloudflare request failed")
        return payload["result"]
    info = cf("")
    require((info.get("uuid") or info.get("id")) == uuid and info.get("name") == db["database_name"],
            "Remote database identity mismatch")
    def query(sql):
        require(sql in pre.ALLOWED, "Read query not permitted")
        rows = cf("/query", sql)
        require(isinstance(rows, list) and len(rows) == 1 and rows[0].get("success") is True
                and rows[0].get("meta", {}).get("changes", 0) == 0, "Metadata query failed")
        return rows[0]["results"]
    return db, cf, query


def stage_config(folder, db):
    migrations = folder / "migrations"
    migrations.mkdir()
    for name in FILES:
        shutil.copyfile(ROOT / "migrations" / name, migrations / name)
    require(sorted(p.name for p in migrations.iterdir()) == sorted(FILES), "Unexpected staged migration")
    config = folder / "wrangler.recovery.json"
    config.write_text(json.dumps({"d1_databases": [{
        "binding": db["binding"], "database_name": db["database_name"],
        "database_id": db["database_id"], "migrations_dir": "migrations",
        "migrations_table": "d1_migrations",
    }]}))
    return config


def recover(prepare):
    target = os.environ.get("RECOVERY_TARGET")
    require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and os.environ.get("GITHUB_REF") == "refs/heads/main" and target in TARGETS,
            "Manual main workflow required")
    require(os.environ.get("CONFIRM_ID") == TARGETS[target][2]
            and os.environ.get("CONFIRM_SHA") == os.environ.get("GITHUB_SHA")
            and re.fullmatch(r"[a-f0-9]{40}", os.environ.get("GITHUB_SHA", ""))
            and os.environ.get("CONFIRM_APPLY") == "true"
            and os.environ.get("CONFIRM_QUIESCENT") == "true", "Explicit target/SHA/maintenance confirmation required")
    token, account = credentials()
    if target == "production":
        require(os.environ.get("CONFIRM_PREVIEW") == "true", "Preview confirmation required")
        _, _, preview_query = remote_binding("preview", token, account)
        inspect_state(preview_query, True)
        print("Preview schema, ledger and FK independently verified", flush=True)
    db, cf, query = remote_binding(target, token, account)
    before = inspect_state(query, False)
    print("D1_RECOVERY_BEFORE=" + json.dumps(before), flush=True)
    # The workflow uploads this artifact in a separate successful step before apply.
    evidence = pathlib.Path(os.environ["RUNNER_TEMP"]) / "eldoria-d1-recovery"
    if prepare:
        bookmark = cf("/time_travel/bookmark").get("bookmark")
        require(isinstance(bookmark, str) and bool(bookmark.strip()), "Missing Time Travel bookmark")
        evidence.mkdir(exist_ok=False)
        (evidence / "before.json").write_text(json.dumps({
            "target": target, "database_id": db["database_id"], "sha": os.environ["GITHUB_SHA"],
            "bookmark": bookmark, "before": before}, indent=2))
        print("Time Travel bookmark saved for " + target, flush=True)
        return
    saved = json.loads((evidence / "before.json").read_text())
    require(saved["target"] == target and saved["database_id"] == db["database_id"]
            and saved["sha"] == os.environ["GITHUB_SHA"] and saved["before"] == before
            and isinstance(saved["bookmark"], str) and bool(saved["bookmark"].strip()),
            "Prepared checkpoint does not match current target or state")
    with tempfile.TemporaryDirectory(prefix="eldoria-recovery-", dir=ROOT) as tmp:
        config = stage_config(pathlib.Path(tmp), db)
        cmd = ["npx", "--no-install", "wrangler", "--config", str(config),
               "d1", "migrations"]
        subprocess.run(cmd + ["list", db["database_name"], "--remote"], cwd=ROOT, check=True)
        # Recheck immediately before writing; fail closed if state changed.
        require(inspect_state(query, False) == before, "Preflight changed; no apply")
        subprocess.run(cmd + ["apply", db["database_name"], "--remote"], cwd=ROOT, check=True)
    after = inspect_state(query, True, fresh=True)
    require(after["history"] == before["history"] + list(FILES), "Ledger unexpectedly changed")
    require(all(after[k] == before[k] for k in ("legacy", "matched", "owned", "equipment")),
            "Row counts changed; investigate with saved bookmark")
    (evidence / "after.json").write_text(json.dumps(after, indent=2))
    print("D1_RECOVERY_AFTER=" + json.dumps(after), flush=True)
    print("Only 0045/0046 applied; commercial migrations absent; no Worker deploy", flush=True)


def self_test():
    pre.local_proof()
    pre.baseline_proof()
    pre.dragon_proof()
    baseline = list(pre.BASELINE)
    assert history_valid(baseline, False)
    shuffled = baseline[:]
    shuffled[0], shuffled[1] = shuffled[1], shuffled[0]
    assert history_valid(shuffled, False)
    assert not history_valid(baseline[:-1], False)
    assert not history_valid(baseline + [baseline[0]], False)
    assert not history_valid(baseline + [pre.MIG], False)
    assert not history_valid(baseline + sorted(pre.COMMERCIAL_GAPS), False)
    assert history_valid(shuffled + list(FILES), True)
    assert not history_valid(shuffled + list(reversed(FILES)), True)
    # Exercise the actual gate and final verifier on the complete original baseline.
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
    for name in baseline:
        db.executescript((ROOT / "migrations" / name).read_text())
    db.executemany("INSERT INTO d1_migrations(name) VALUES(?)", [(n,) for n in shuffled])
    def query(sql):
        assert sql in pre.ALLOWED
        return [dict(row) for row in db.execute(sql)]
    before = inspect_state(query, False)
    assert before["history"] == shuffled
    db.executescript(pre.SQL)
    try:
        inspect_state(query, False)
    except RuntimeError:
        pass
    else:
        raise AssertionError("partial 0045 accepted")
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (pre.MIG,))
    db.executescript(pre.DRAGON_SQL)
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (pre.DRAGON_MIG,))
    after = inspect_state(query, True, fresh=True)
    assert after["history"] == shuffled + list(FILES)
    assert all(after[k] == before[k] for k in ("legacy", "matched", "owned", "equipment"))
    db.close()
    for target, (cfg, binding, uuid) in TARGETS.items():
        db = next(d for d in json.loads((ROOT / cfg).read_text())["d1_databases"] if d["binding"] == binding)
        assert db["database_id"] == uuid
        with tempfile.TemporaryDirectory() as tmp:
            config = stage_config(pathlib.Path(tmp), db)
            data = json.loads(config.read_text())["d1_databases"][0]
            assert data["database_id"] == uuid and data["migrations_dir"] == "migrations"
            assert data["migrations_table"] == "d1_migrations"
            for name in FILES:
                assert (config.parent / "migrations" / name).read_bytes() == (ROOT / "migrations" / name).read_bytes()
    print("Selective D1 recovery proof passed: exact membership, original SQL, isolated bindings, no commercial files")


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--self-test"]:
            self_test()
        elif sys.argv[1:] in (["--prepare"], ["--apply"]):
            recover(sys.argv[1:] == ["--prepare"])
        else:
            raise RuntimeError("Explicit mode required")
    except Exception as exc:
        # Avoid printing HTTP payloads or credentials.
        print("Recovery stopped: " + (str(exc) if isinstance(exc, RuntimeError) and not isinstance(exc, subprocess.CalledProcessError) else type(exc).__name__), file=sys.stderr)
        sys.exit(1)
