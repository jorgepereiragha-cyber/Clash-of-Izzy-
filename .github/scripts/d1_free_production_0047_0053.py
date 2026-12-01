"""Protected production-only free migration. Requires successful HTTP Preview on the same SHA."""
import datetime
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request

import d1_free_preview_0047_0053 as free
import d1_selective_recovery_0045_0046 as recovery

ROOT = free.ROOT
require = recovery.require
UUID = recovery.TARGETS["production"][2]
REPO = "jorgepereiragha-cyber/Clash-of-Izzy-"
SMOKE = ".github/workflows/4x-preview-http-smoke.yml"

def valid_run(run, jobs, sha, run_id):
    return (
        str(run.get("id")) == run_id
        and run.get("event") == "workflow_dispatch"
        and run.get("head_branch") == "main"
        and run.get("head_sha") == sha
        and run.get("status") == "completed"
        and run.get("conclusion") == "success"
        and run.get("path", "").split("@")[0] == SMOKE
        and any(j.get("name") == "live-preview" and j.get("conclusion") == "success"
                and any(s.get("name") == "Iniciar Worker remotamente, testar API real e encerrar o runner"
                        and s.get("conclusion") == "success" for s in j.get("steps", []))
                for j in jobs)
    )

def verify_http(sha, run_id):
    require(re.fullmatch(r"[0-9]+", run_id), "Explicit Preview HTTP run ID required")
    token = os.environ.get("GH_TOKEN", "")
    require(bool(token) and os.environ.get("GITHUB_REPOSITORY") == REPO, "GitHub evidence unavailable")
    base = f"https://api.github.com/repos/{REPO}/actions/runs/{run_id}"
    def get(url):
        req = urllib.request.Request(url, headers={"Authorization": "Bearer " + token,
            "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"})
        with urllib.request.urlopen(req, timeout=30) as response:
            return json.load(response)
    run = get(base)
    jobs = get(base + "/jobs?filter=latest&per_page=100")["jobs"]
    require(valid_run(run, jobs, sha, run_id), "Preview HTTP proof missing, skipped or stale")
    print("Verified successful Preview HTTP run for exact SHA", flush=True)

def stage_config(folder, db):
    require(db["database_id"] == UUID and db["binding"] == "DB", "Production binding required")
    staged = folder / "migrations"
    staged.mkdir()
    for name in free.FILES:
        shutil.copyfile(ROOT / "migrations" / name, staged / name)
    require(sorted(p.name for p in staged.iterdir()) == sorted(free.FILES), "Unexpected migration files")
    require(all(hashlib.sha256((staged / n).read_bytes()).hexdigest() == h
                for n, h in free.hashes().items()), "Staged SQL mismatch")
    config = folder / "wrangler.production-free.json"
    config.write_text(json.dumps({"d1_databases": [{
        "binding": "DB", "database_name": db["database_name"], "database_id": UUID,
        "migrations_dir": "migrations", "migrations_table": "d1_migrations"}]}))
    return config

def age_ok(saved):
    age = datetime.datetime.now(datetime.timezone.utc) - datetime.datetime.fromisoformat(saved["captured_at"])
    return 0 <= age.total_seconds() <= 300

def remote(prepare):
    sha = os.environ.get("GITHUB_SHA", "")
    run_id = os.environ.get("CONFIRM_HTTP_RUN", "")
    require(os.environ.get("GITHUB_EVENT_NAME") == "workflow_dispatch"
            and os.environ.get("GITHUB_REF") == "refs/heads/main"
            and os.environ.get("CONFIRM_ID") == UUID
            and os.environ.get("CONFIRM_SHA") == sha
            and re.fullmatch(r"[a-f0-9]{40}", sha)
            and os.environ.get("CONFIRM_APPLY") == "true"
            and os.environ.get("CONFIRM_QUIESCENT") == "true",
            "Explicit production UUID/SHA/maintenance authorization required")
    config = json.loads((ROOT / "wrangler.jsonc").read_text())
    for name, value in config["vars"].items():
        if name == "GAME_4X_SYSTEMS_ENABLED" or name == "CITY_SPECIAL_BUILDINGS_ENABLED" or name.startswith("PRODUCTION_") or name == "WORLD_REALTIME_INVALIDATION_ENABLED":
            require(value == "false", "Gameplay flags must remain closed before migration")
    require(config["vars"].get("GAME_4X_SYSTEMS_ENABLED") == "false", "4X gate missing")
    verify_http(sha, run_id)
    expected, seeds = free.local_reference()
    token, account = recovery.credentials()
    _, _, pq = recovery.remote_binding("preview", token, account)
    preview = free.read_state(pq, True, expected, seeds)
    require(all(preview["counts"][k] == 0 for k in ("players", "kingdoms", "purchase_requests", "mercadopago_orders")),
            "Preview synthetic data not cleaned up")
    db, cf, query = recovery.remote_binding("production", token, account)
    before = free.read_state(query, False, expected, seeds)
    evidence = pathlib.Path(os.environ["RUNNER_TEMP"]) / "eldoria-d1-free-production"
    if prepare:
        bookmark = cf("/time_travel/bookmark").get("bookmark")
        require(isinstance(bookmark, str) and bool(bookmark.strip()), "Production bookmark missing")
        evidence.mkdir(exist_ok=False)
        (evidence / "before.json").write_text(json.dumps({
            "target": "production", "database_id": UUID, "sha": sha,
            "http_run": run_id, "captured_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            "bookmark": bookmark, "sql_sha256": free.hashes(), "before": before}, indent=2))
        print("Production identity, Preview HTTP and fresh rollback checkpoint verified; no writes", flush=True)
        return
    saved = json.loads((evidence / "before.json").read_text())
    require(saved["target"] == "production" and saved["database_id"] == UUID
            and saved["sha"] == sha and saved["http_run"] == run_id
            and saved["sql_sha256"] == free.hashes() and saved["before"] == before
            and isinstance(saved["bookmark"], str) and bool(saved["bookmark"].strip())
            and age_ok(saved), "Production checkpoint mismatch or expired")
    with tempfile.TemporaryDirectory(prefix="eldoria-free-production-", dir=ROOT) as tmp:
        staged = stage_config(pathlib.Path(tmp), db)
        cmd = ["npx", "--no-install", "wrangler", "--config", str(staged), "d1", "migrations"]
        subprocess.run(cmd + ["list", "DB", "--remote"], cwd=ROOT, check=True)
        require(free.read_state(query, False, expected, seeds) == before and age_ok(saved),
                "Production state changed or checkpoint expired; no writes")
        subprocess.run(cmd + ["apply", "DB", "--remote"], cwd=ROOT, check=True)
    after = free.read_state(query, True, expected, seeds)
    free.verify_transition(before, after)
    (evidence / "after.json").write_text(json.dumps({
        "target": "production", "database_id": UUID, "sha": sha, "http_run": run_id,
        "sql_sha256": free.hashes(), "after": after, "foreign_key_check": "passed",
        "commercial_migrations_applied": False, "worker_deployed": False}, indent=2))
    print("Production verified: 7 original free migrations, preserved existing schema and counts, no Worker deploy", flush=True)

def self_test():
    free.self_test()
    sha = "a" * 40
    run = {"id": 1, "event": "workflow_dispatch", "head_branch": "main", "head_sha": sha,
           "status": "completed", "conclusion": "success", "path": SMOKE}
    job = {"name": "live-preview", "conclusion": "success", "steps": [
        {"name": "Iniciar Worker remotamente, testar API real e encerrar o runner", "conclusion": "success"}]}
    require(valid_run(run, [job], sha, "1"), "Valid HTTP proof rejected")
    for patch in ({"head_sha": "b" * 40}, {"event": "pull_request"}, {"conclusion": "failure"},
                  {"path": "other.yml"}, {"head_branch": "beta"}):
        require(not valid_run({**run, **patch}, [job], sha, "1"), "Unsafe HTTP proof accepted")
    require(not valid_run(run, [{**job, "conclusion": "skipped"}], sha, "1"), "Skipped proof accepted")
    require(not valid_run(run, [{**job, "steps": []}], sha, "1"), "Missing HTTP step accepted")
    require(not age_ok({"captured_at": (datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(seconds=301)).isoformat()}),
            "Expired checkpoint accepted")
    cfg, binding, uuid = recovery.TARGETS["production"]
    db = next(d for d in json.loads((ROOT / cfg).read_text())["d1_databases"] if d["binding"] == binding)
    with tempfile.TemporaryDirectory() as tmp:
        path = stage_config(pathlib.Path(tmp), db)
        require(json.loads(path.read_text())["d1_databases"][0]["database_id"] == uuid, "Binding mismatch")
        require(sorted(p.name for p in (path.parent / "migrations").iterdir()) == sorted(free.FILES),
                "Wrong staged migrations")
    print("Production free migration local proof passed; no remote calls")

if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--self-test"]:
            self_test()
        elif sys.argv[1:] in (["--prepare"], ["--apply"]):
            remote(sys.argv[1:] == ["--prepare"])
        else:
            raise RuntimeError("Explicit mode required")
    except Exception as exc:
        print("Production migration stopped: " + (str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__), file=sys.stderr)
        sys.exit(1)
