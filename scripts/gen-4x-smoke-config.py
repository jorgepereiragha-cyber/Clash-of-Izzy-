#!/usr/bin/env python3
"""Generate wrangler.4x-smoke.generated.jsonc for the 4x live-preview smoke.

Mechanical extraction of the inline heredoc previously in the live-preview
workflow, step 6 ("Normalizar credenciais e gerar configuracao isolada e
efemera"). Logic unchanged; this exists so a local pre-check generates a
config with the same logic as CI.

Env in:
  RAW_TOKEN    CLOUDFLARE_API_TOKEN (normalized below)
  ACCOUNT_ID   CLOUDFLARE_ACCOUNT_ID (32 hex)
  GITHUB_ENV   append target for normalized creds (CI).
               Locally: GITHUB_ENV=/dev/null

Writes: wrangler.4x-smoke.generated.jsonc
"""
import json, os, re, secrets

raw = os.environ.get("RAW_TOKEN", "").strip()
if raw.lower().startswith("bearer "):
    raw = raw[7:].strip()
if len(raw) > 1 and raw[0] == raw[-1] and raw[0] in ("'", '"'):
    raw = raw[1:-1].strip()
account = os.environ.get("ACCOUNT_ID", "").strip()
if not raw or any(c.isspace() for c in raw) or not re.fullmatch(r"[0-9a-fA-F]{32}", account):
    raise SystemExit("Cloudflare credentials missing, no remote dev started.")

with open("wrangler.jsonc") as f:
    config = json.load(f)
with open("wrangler.preview-migrations.jsonc") as f:
    preview = json.load(f)["d1_databases"][0]

assert preview["binding"] == "PREVIEW_DB"
assert preview["database_id"] == "6674c0ac-3636-4e57-bff8-23cf60ab9637"
assert config["d1_databases"][0]["database_id"] == "7e63af59-d9ff-4159-a9cf-b02e35b92605"

config["name"] = "clash-of-izzy-4x-api-smoke"
config["main"] = "worker.js"
config["d1_databases"] = [{
    "binding": "DB",
    "database_name": preview["database_name"],
    "database_id": preview["database_id"],
    "migrations_dir": "migrations",
}]
config["vars"] = {
    "ENVIRONMENT": "preview",
    "GAME_4X_SYSTEMS_ENABLED": "true",
    "PREVIEW_CANONICAL_WORLD_ENABLED": "true",
    "PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED": "true",
    "PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED": "true",
    "PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED": "true",
    "PREVIEW_GATHERING_5M_ENABLED": "true",
    "PREVIEW_EXPEDITION_OVERFLOW_ACCESS_ENABLED": "true",
    "PREVIEW_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED": "true",
    "COMMERCIAL_SALES_ENABLED": "false",
    "MP_PAYMENTS_ENABLED": "false",
    "NUBANK_PIX_ENABLED": "false",
    "LEVEL_PACKS_ENABLED": "false",
    "LEVEL_PACKS_PUBLIC_ENABLED": "false",
    "PAYMENTS_LIVE_ENABLED": "false",
}
# Do not expose production credentials, databases, or payment flags.
config["triggers"] = {"crons": []}
config["workers_dev"] = False
config.pop("previews", None)

session = secrets.token_urlsafe(48)
config["vars"]["SESSION_SECRET"] = session

print("::add-mask::" + raw)
print("::add-mask::" + session)

with open(os.environ["GITHUB_ENV"], "a", encoding="utf8") as env:
    env.write("CLOUDFLARE_API_TOKEN=" + raw + "\n")
    env.write("CLOUDFLARE_ACCOUNT_ID=" + account + "\n")

with open("wrangler.4x-smoke.generated.jsonc", "w", encoding="utf8") as out:
    json.dump(config, out, indent=2)

print("STAGING_REMOTE_CONFIG=Preview-only, canonical world and expeditions enabled, commercial flags off.")
