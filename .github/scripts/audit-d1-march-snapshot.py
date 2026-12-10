"""Fixed read-only audit. No SQL or database target is accepted from dispatch inputs."""
import datetime
import json
import os
import re
import urllib.error
import urllib.request

TARGETS = {
    "preview": "6674c0ac-3636-4e57-bff8-23cf60ab9637",
    "production": "7e63af59-d9ff-4159-a9cf-b02e35b92605",
}
SCHEMA = "SELECT name FROM pragma_table_info('marches') WHERE name='hero_snapshot_json'"
COUNTS = """
WITH classified AS (
  SELECT CASE
    WHEN json_valid(hero_snapshot_json) <> 1 THEN 'invalid'
    WHEN json_type(hero_snapshot_json) <> 'object' THEN 'invalid'
    WHEN json_extract(hero_snapshot_json, '$.hero_key') IS NOT NULL
      AND json_type(hero_snapshot_json, '$.equipment') IS NOT 'array'
      THEN 'affected'
    ELSE 'other'
  END AS category
  FROM marches
  WHERE status = 'marching'
    AND hero_snapshot_json IS NOT NULL
)
SELECT
  COUNT(CASE WHEN category = 'invalid' THEN 1 END) AS invalid_snapshots,
  COUNT(CASE WHEN category = 'affected' THEN 1 END) AS n_affected
FROM classified
"""


class AuditReadError(RuntimeError):
    """A rejected, unavailable or malformed remote read."""


def audit(read):
    try:
        schema = read(SCHEMA)
        if schema == []:
            return {"status": "schema_missing", "invalid_snapshots": None, "n_affected": None}
        if schema != [{"name": "hero_snapshot_json"}]:
            raise AuditReadError("Unexpected schema response")
        rows = read(COUNTS)
        keys = ("invalid_snapshots", "n_affected")
        if not isinstance(rows, list) or len(rows) != 1 or not isinstance(rows[0], dict):
            raise AuditReadError("Unexpected counts response")
        if any(type(rows[0].get(k)) is not int or rows[0][k] < 0 for k in keys):
            raise AuditReadError("Unexpected counts response")
        return {"status": "counted", **{k: rows[0][k] for k in keys}}
    except (OSError, ValueError, AuditReadError):
        return {"status": "error", "invalid_snapshots": None, "n_affected": None}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def main():
    target = os.environ.get("D1_AUDIT_TARGET", "")
    account = os.environ["CLOUDFLARE_ACCOUNT_ID"].strip()
    token = os.environ.get("D1_READ_TOKEN", "").strip()
    sha = os.environ["GITHUB_SHA"]
    if target not in TARGETS or not re.fullmatch(r"[a-fA-F0-9]{32}", account):
        raise SystemExit("Invalid audit target or account")
    if not re.fullmatch(r"[a-f0-9]{40}", sha):
        raise SystemExit("Workflow SHA unavailable")
    endpoint = f"https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{TARGETS[target]}/query"
    opener = urllib.request.build_opener(NoRedirect)

    def read(sql):
        if sql not in (SCHEMA, COUNTS):
            raise AuditReadError("SQL outside fixed allowlist")
        request = urllib.request.Request(endpoint, method="POST",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            data=json.dumps({"sql": sql}).encode())
        try:
            with opener.open(request, timeout=25) as response:
                payload = json.load(response)
        except urllib.error.HTTPError as error:
            raise AuditReadError(f"D1 HTTP {error.code}") from None
        except (urllib.error.URLError, TimeoutError, ValueError):
            raise AuditReadError("No valid D1 response") from None
        if not isinstance(payload, dict):
            raise AuditReadError("Unexpected API response")
        result = payload.get("result")
        if payload.get("success") is not True or not isinstance(result, list) or len(result) != 1:
            raise AuditReadError("Query not confirmed")
        if not isinstance(result[0], dict) or result[0].get("success") is not True or not isinstance(result[0].get("results"), list):
            raise AuditReadError("Invalid query result")
        return result[0]["results"]

    report = audit(read) if token and not any(c.isspace() for c in token) else {
        "status": "error", "invalid_snapshots": None, "n_affected": None}
    evidence = {"environment": target, "database_id": TARGETS[target], "workflow_sha": sha,
                "observed_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(), **report}
    print("D1_MARCH_SNAPSHOT_AUDIT=" + json.dumps(evidence, sort_keys=True))
    if report["status"] != "counted" or report["invalid_snapshots"] or report["n_affected"]:
        raise SystemExit("This audit does not clear the deployment risk")


if __name__ == "__main__":
    main()
