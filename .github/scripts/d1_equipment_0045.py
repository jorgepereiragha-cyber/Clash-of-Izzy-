"""0045 diagnosis only. Remote calls are restricted to fixed metadata reads."""
import json
import os
import pathlib
import re
import sqlite3
import sys
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
MIG = "0045_equipment_enhancement.sql"
CATALOG = sorted(p.name for p in (ROOT / "migrations").glob("*.sql"))
PRIOR = {p for p in CATALOG if int(p[:4]) < 45}
SQL = (ROOT / "migrations" / MIG).read_text(encoding="utf-8")
HISTORY = "SELECT name FROM d1_migrations ORDER BY id"
SCHEMA = "SELECT name, sql FROM sqlite_master WHERE type='table' AND name IN ('kingdoms','kingdom_equipment','equipment_fragments')"
COLUMN = 'PRAGMA table_info("kingdom_equipment")'
ALLOWED = {HISTORY, SCHEMA, COLUMN}
PUBLIC = "https://clash-of-izzy.jorgepereiragha.workers.dev/api/health"


def inspect(query):
    history = [r["name"] for r in query(HISTORY)]
    tables = {r["name"]: r["sql"] for r in query(SCHEMA)}
    columns = [r for r in query(COLUMN) if r["name"] == "enhancement"]
    known = set(history)
    prior_missing = sorted(PRIOR - known)
    later = sorted(p for p in known.intersection(CATALOG) if int(p[:4]) > 45)
    duplicate = len(history) != len(known)
    unknown = bool(known - set(CATALOG))
    present = "equipment_fragments" in tables
    recorded = MIG in known
    column = len(columns) == 1
    normalize = lambda s: re.sub(r"\s+", "", s or "").lower().rstrip(";")
    expected_table = SQL[SQL.index("CREATE TABLE"):]
    table_matches = present and normalize(tables["equipment_fragments"]) == normalize(expected_table)
    column_matches = column and columns[0]["type"].upper() == "INTEGER" and columns[0]["notnull"] == 1 and str(columns[0]["dflt_value"]) == "0" and "check(enhancementbetween0and10andtypeof(enhancement)='integer')" in normalize(tables.get("kingdom_equipment"))
    base = {"kingdoms", "kingdom_equipment"}.issubset(tables)
    if not base or duplicate or unknown:
        state = "history_or_base_invalid"
    elif recorded and present and column and table_matches and column_matches:
        state = "0045_present_review_history" if prior_missing else "0045_present"
    elif recorded or present or column:
        state = "partial_or_divergent_do_not_reapply"
    elif prior_missing or later:
        state = "history_gap_review_required"
    else:
        state = "unapplied_candidate_review_required"
    return {"state": state, "migrationRecorded": recorded,
            "equipmentFragmentsPresent": present, "enhancementColumnPresent": column,
            "fragmentDefinitionMatches": table_matches, "enhancementDefinitionMatches": column_matches,
            "missingPriorMigrations": prior_missing, "laterMigrationsRecorded": later,
            "duplicateHistory": duplicate, "unknownHistory": unknown, "baseTablesPresent": base}


def local_proof():
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.executescript("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); CREATE TABLE kingdom_equipment(id INTEGER PRIMARY KEY, kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id)); CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT); INSERT INTO kingdoms VALUES(1); INSERT INTO kingdom_equipment VALUES(7,1);")
    db.executemany("INSERT INTO d1_migrations(name) VALUES(?)", [(p,) for p in sorted(PRIOR)])
    def query(sql):
        if sql not in ALLOWED:
            raise RuntimeError("query not allowlisted")
        return [dict(r) for r in db.execute(sql)]
    assert inspect(query)["state"] == "unapplied_candidate_review_required"
    db.execute("DELETE FROM d1_migrations WHERE name='0044_reconcile_level_packs.sql'")
    assert inspect(query)["state"] == "history_gap_review_required"
    db.execute("INSERT INTO d1_migrations(name) VALUES('0044_reconcile_level_packs.sql')")
    db.executescript(SQL.split("CREATE TABLE")[0])
    assert inspect(query)["state"] == "partial_or_divergent_do_not_reapply"
    db.executescript("CREATE TABLE" + SQL.split("CREATE TABLE", 1)[1])
    assert inspect(query)["state"] == "partial_or_divergent_do_not_reapply"
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (MIG,))
    assert inspect(query)["state"] == "0045_present", inspect(query)
    assert tuple(db.execute("SELECT id, enhancement FROM kingdom_equipment").fetchone()) == (7, 0)
    for statement in ["UPDATE kingdom_equipment SET enhancement=11",
                      "INSERT INTO equipment_fragments VALUES(1,'comum',-1)",
                      "INSERT INTO equipment_fragments VALUES(999,'comum',1)"]:
        try:
            db.execute(statement)
        except sqlite3.IntegrityError:
            continue
        raise AssertionError("constraint failed to reject invalid synthetic input")
    db.execute("INSERT INTO equipment_fragments VALUES(1,'comum',2)")
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    print("0045 local SQLite proof passed: gaps, partial state, preservation, constraints, foreign keys")



def baseline_proof():
    """Replay actual checked-in baseline through 0041; do not apply 0042-0044."""
    db = sqlite3.connect(":memory:")
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)")
    baseline = [p for p in CATALOG if int(p[:4]) <= 41]
    commercial = {"0042_level_packs_p1_p8.sql", "0043_fix_vip_catalog.sql", "0044_reconcile_level_packs.sql"}
    assert PRIOR - set(baseline) == commercial
    for name in baseline:
        db.executescript((ROOT / "migrations" / name).read_text(encoding="utf-8"))
        db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (name,))
    def query(sql):
        if sql not in ALLOWED:
            raise RuntimeError("query not allowlisted")
        return [dict(r) for r in db.execute(sql)]
    before = inspect(query)
    assert before["state"] == "history_gap_review_required", before
    assert set(before["missingPriorMigrations"]) == commercial
    assert not before["equipmentFragmentsPresent"] and not before["enhancementColumnPresent"]
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    def commercial_snapshot():
        return {
            name: sorted(tuple(row) for row in db.execute("SELECT * FROM " + name))
            for name in ("vip_packages", "purchase_requests", "mercadopago_orders")
        }
    snapshot = commercial_snapshot()
    old_schema = {tuple(row) for row in db.execute("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'")}
    db.executescript(SQL)
    db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (MIG,))
    after = inspect(query)
    assert after["state"] == "0045_present_review_history", after
    assert after["enhancementDefinitionMatches"] and after["fragmentDefinitionMatches"]
    assert set(after["missingPriorMigrations"]) == commercial
    assert commercial_snapshot() == snapshot
    new_schema = {tuple(row) for row in db.execute("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'")}
    assert {row[1] for row in old_schema - new_schema} == {"kingdom_equipment"}
    assert {row[1] for row in new_schema - old_schema} == {"kingdom_equipment", "equipment_fragments"}
    assert db.execute("PRAGMA foreign_key_check").fetchall() == []
    print("0045 actual baseline proof passed: commercial 0042-0044 omitted, commercial catalog unchanged, schema changes restricted, foreign keys valid")

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(NoRedirect())
STAGE = "startup"


def stage(name):
    global STAGE
    STAGE = name
    print("0045 preflight stage: " + name, flush=True)


def safe_error(exc):
    # Only locally authored messages and bounded HTTP status codes are emitted.
    known = {"query not allowlisted", "Cloudflare credentials unavailable", "D1 isolation invalid",
             "Cloudflare did not confirm success", "remote database identity mismatch",
             "Time Travel unavailable", "D1 metadata query failed", "unexpected metadata mutation",
             "only explicit self-test or trusted main read-only audit allowed"}
    message = str(exc)
    if isinstance(exc, RuntimeError) and (message in known or re.fullmatch(r"HTTP [1-5][0-9]{2}", message)):
        return message
    return type(exc).__name__


def health_headers(status, headers):
    # Only bounded operational metadata; never log bodies, cookies or redirects.
    headers = headers or {}
    ray = headers.get("cf-ray", "")
    kind = headers.get("content-type", "").split(";", 1)[0].strip().lower()
    return {"status": status,
            "cfRay": ray if re.fullmatch(r"[0-9a-fA-F]{16,32}-[A-Z]{3}", ray) else None,
            "cfChallenge": headers.get("cf-mitigated", "").lower() == "challenge",
            "contentKind": kind if kind in {"application/json", "text/html"} else "other"}


def request(url, token=None, sql=None, allow_503=False, health_diagnostics=None):
    if health_diagnostics is not None and (url != PUBLIC or token or sql is not None):
        raise RuntimeError("query not allowlisted")
    headers = {"Accept": "application/json", "Cache-Control": "no-cache"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if sql is not None:
        if sql not in ALLOWED or not token:
            raise RuntimeError("query not allowlisted")
        headers["Content-Type"] = "application/json"
    data = json.dumps({"sql": sql}).encode() if sql is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method="POST" if data else "GET")
    try:
        response = OPENER.open(req, timeout=25)
    except urllib.error.HTTPError as exc:
        if health_diagnostics is not None:
            health_diagnostics.update(health_headers(exc.code, exc.headers))
        if not allow_503 or exc.code != 503:
            exc.close()
            raise RuntimeError("HTTP " + str(exc.code)) from None
        response = exc
    with response:
        if health_diagnostics is not None:
            health_diagnostics.update(health_headers(response.code, response.headers))
        return response.code, json.load(response)


def remote():
    stage("credentials")
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "").strip()
    if token.lower().startswith("bearer "):
        token = token[7:].strip()
    if len(token) >= 2 and token[0] == token[-1] and token[0] in ("'", '"'):
        token = token[1:-1].strip()
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "").strip().strip("'\"")
    if not token or any(c.isspace() for c in token) or not re.fullmatch(r"[a-fA-F0-9]{32}", account):
        raise RuntimeError("Cloudflare credentials unavailable")
    print("::add-mask::" + token)
    stage("local-binding-configuration")
    prod = json.loads((ROOT / "wrangler.jsonc").read_text())["d1_databases"]
    preview = json.loads((ROOT / "wrangler.preview-migrations.jsonc").read_text())["d1_databases"]
    p = next(x for x in prod if x["binding"] == "DB")
    t = next(x for x in preview if x["binding"] == "PREVIEW_DB")
    if p["database_id"] == t["database_id"] or not all(re.fullmatch(r"[a-f0-9-]{36}", x["database_id"]) for x in (p,t)):
        raise RuntimeError("D1 isolation invalid")
    base = "https://api.cloudflare.com/client/v4/accounts/" + account + "/d1/database/"
    def cf(url, sql=None):
        _, payload = request(url, token, sql)
        if payload.get("success") is not True:
            raise RuntimeError("Cloudflare did not confirm success")
        return payload["result"]
    for label, x in (("production",p),("preview",t)):
        stage(label + "-database-identity")
        info = cf(base+x["database_id"])
        if (info.get("uuid") or info.get("id")) != x["database_id"] or info.get("name") != x["database_name"]:
            raise RuntimeError("remote database identity mismatch")
    stage("production-time-travel")
    bookmark = cf(base+p["database_id"]+"/time_travel/bookmark")
    if not bookmark.get("bookmark"):
        raise RuntimeError("Time Travel unavailable")
    def for_db(label, x):
        def query(sql):
            names = {HISTORY:"migration-history", SCHEMA:"table-definitions", COLUMN:"equipment-column"}
            if sql not in names:
                raise RuntimeError("query not allowlisted")
            stage(label + "-" + names[sql])
            rows = cf(base+x["database_id"]+"/query", sql)
            if not isinstance(rows,list) or len(rows)!=1 or rows[0].get("success") is not True:
                raise RuntimeError("D1 metadata query failed")
            meta = rows[0].get("meta", {})
            if meta.get("changes",0) != 0:
                raise RuntimeError("unexpected metadata mutation")
            return rows[0]["results"]
        return inspect(query)
    # A public-edge denial must not suppress the independent read-only D1 evidence.
    production = for_db("production", p)
    preview = for_db("preview", t)
    stage("public-health")
    health_diagnostics = {}
    health_failure = None
    status, health = None, {}
    try:
        status, payload = request(PUBLIC, allow_503=True, health_diagnostics=health_diagnostics)
        if not isinstance(payload, dict):
            raise ValueError("Invalid health response")
        health = payload
    except Exception as exc:
        health_failure = exc
        status = health_diagnostics.get("status")
    sha = health.get("releaseSha")
    report = {"mode":"read-only", "production":production, "preview":preview,
              "httpStatus":status, "healthTransport":health_diagnostics,
              "healthProbeError":safe_error(health_failure) if health_failure is not None else None, "publishedSha":sha if isinstance(sha,str) and re.fullmatch(r"[a-f0-9]{40}",sha) else None,
              "checkoutSha":os.environ.get("GITHUB_SHA"),
              "healthMissingExactlyEquipmentFragments":health.get("missingTables")==["equipment_fragments"],
              "androidContractValid":health.get("androidApiContract")=="eldoria-android-v1",
              "timeTravelAvailable":True,"databaseIsolationVerified":True,
              "writesPerformed":0,"activationAuthorized":False}
    stage("report")
    print("D1_0045_PREFLIGHT="+json.dumps(report,sort_keys=True))
    with open(os.environ["GITHUB_STEP_SUMMARY"],"a",encoding="utf8") as out:
        out.write("## Equipment schema 0045 — read only\n\n" + "    " + json.dumps(report,sort_keys=True) + "\n\nNo migration, deploy or activation authorized.\n")
    if health_failure is not None:
        stage("public-health")
        raise health_failure


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--self-test"]:
            local_proof()
            baseline_proof()
            assert health_headers(403, {"cf-ray":"0123456789abcdef-GRU", "cf-mitigated":"challenge",
                                        "content-type":"text/html; charset=UTF-8", "set-cookie":"private"}) == {
                "status":403, "cfRay":"0123456789abcdef-GRU", "cfChallenge":True, "contentKind":"text/html"}
            assert health_headers(403, {"cf-ray":"private", "content-type":"private"}) == {
                "status":403, "cfRay":None, "cfChallenge":False, "contentKind":"other"}
            assert safe_error(RuntimeError("HTTP 403")) == "HTTP 403"
            assert safe_error(RuntimeError("Cloudflare credentials unavailable")) == "Cloudflare credentials unavailable"
            assert safe_error(RuntimeError("private response or token")) == "RuntimeError"
            assert safe_error(ValueError("private response")) == "ValueError"
        elif sys.argv[1:] == ["--remote"] and os.environ.get("GITHUB_REF") == "refs/heads/main":
            remote()
        else:
            raise RuntimeError("only explicit self-test or trusted main read-only audit allowed")
    except Exception as exc:
        # Do not echo arbitrary remote response bodies, credentials or row data.
        print("0045 preflight failed at " + STAGE + ": " + safe_error(exc), file=sys.stderr)
        sys.exit(1)
