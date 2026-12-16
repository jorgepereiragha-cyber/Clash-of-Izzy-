"""Release-only, authenticated D1 read. No migration, DDL, or player data export."""
import argparse
import json
import re
import urllib.request
from pathlib import Path

from audit_d1_profile import HISTORY_SQL, SCHEMA_SQL, parse
from d1_disposable_preflight import ACCOUNT

PRODUCTION_UUID = "7e63af59-d9ff-4159-a9cf-b02e35b92605"
PRODUCTION_NAME = "clash-of-izzy-db"
# Release rehearsal uses the already provisioned baseline clone. Keep the older,
# empty restoration candidate pinned independently in d1_disposable_preflight.py.
DISPOSABLE_UUID = "2bd6c499-0d2b-4d57-8e1a-3d841249944d"
DISPOSABLE_NAME = "clash-of-izzy-ensaio"
PROFILE_PATH = Path(".github/release/d1-production-profile.json")
PROOF_WORKFLOW = Path(".github/workflows/d1-release-profile-proof.yml")
FK_SQL = "PRAGMA foreign_key_check"
ALLOWED_SQL = frozenset((HISTORY_SQL, SCHEMA_SQL, FK_SQL))
GATE_PATHS = frozenset(("", "/query", "/time_travel/bookmark"))


def require(ok, message):
    if not ok:
        raise ValueError(message)


def load_target(path=PROFILE_PATH):
    target = json.loads(path.read_text(encoding="utf-8"))
    require(isinstance(target, dict) and set(target) == {
        "account_id", "environment", "production_db_uuid", "disposable_db_uuid", "manifest",
    }, "Perfil D1 aprovado ausente ou incompleto")
    require((target["account_id"], target["environment"], target["production_db_uuid"],
             target["disposable_db_uuid"]) == (ACCOUNT, "production", PRODUCTION_UUID, DISPOSABLE_UUID),
            "Perfil D1 com conta, ambiente ou banco incorreto")
    parse(target["manifest"])
    return target["manifest"]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def production_reader(account, token):
    require(account == ACCOUNT, "Conta de producao divergente")
    require(isinstance(token, str) and re.fullmatch(r"[A-Za-z0-9_-]+", token) is not None,
            "Token D1 de leitura ausente ou invalido")
    base = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/d1/database/{PRODUCTION_UUID}"
    opener = urllib.request.build_opener(NoRedirect())

    def read(path, sql=None):
        require(path in GATE_PATHS and ((path == "/query" and sql in ALLOWED_SQL) or
                (path != "/query" and sql is None)), "Operacao D1 nao autorizada")
        data = None if sql is None else json.dumps({"sql": sql}).encode()
        req = urllib.request.Request(base + path, data=data, headers={
            "Authorization": "Bearer " + token, "Content-Type": "application/json",
        })
        with opener.open(req, timeout=25) as response:
            payload = json.load(response)
        require(isinstance(payload, dict) and payload.get("success") is True and
                "result" in payload, "Resposta autenticada D1 invalida")
        return payload["result"]

    return read


def verify_production(expected, read):
    metadata = read("")
    require(isinstance(metadata, dict) and
            (metadata.get("uuid"), metadata.get("name")) == (PRODUCTION_UUID, PRODUCTION_NAME),
            "Identidade autenticada do D1 de producao divergente")

    def query(sql):
        result = read("/query", sql)
        require(isinstance(result, list) and len(result) == 1 and isinstance(result[0], dict)
                and result[0].get("success") is True and isinstance(result[0].get("results"), list),
                "Consulta D1 malsucedida ou resposta incompleta")
        return result[0]["results"]

    def manifest():
        rows = query(HISTORY_SQL)
        require(all(isinstance(row, dict) and set(row) == {"name"} for row in rows),
                "Resposta do historico D1 invalida")
        return parse({"history": [row["name"] for row in rows], "schema": query(SCHEMA_SQL)})

    reviewed = parse(expected)
    require(manifest() == reviewed, "Historico ordenado ou schema D1 diverge do perfil aprovado")
    require(query(FK_SQL) == [], "Violacoes de integridade referencial no D1 de producao")
    bookmark = read("/time_travel/bookmark")
    require(isinstance(bookmark, dict) and isinstance(bookmark.get("bookmark"), str)
            and bool(bookmark["bookmark"].strip()), "Bookmark de recuperacao D1 indisponivel")
    require(manifest() == reviewed, "Schema ou historico mudou durante a auditoria D1")


def main():
    import os
    cli = argparse.ArgumentParser()
    cli.add_argument("operation", choices=("check-config", "verify-production"))
    args = cli.parse_args()
    try:
        require(PROOF_WORKFLOW.is_file(), "Workflow remoto de homologacao D1 ainda nao integrado")
        profile = load_target()
        if args.operation == "verify-production":
            verify_production(profile, production_reader(os.environ.get("ACCOUNT_ID"),
                                                        os.environ.get("D1_READ_TOKEN")))
    except Exception:
        # Never log exception payloads from Cloudflare or credentials. The stage tells
        # the operator which evidence class to investigate.
        print(f"::error::Perfil D1 nao comprovado ({args.operation}); deploy bloqueado.")
        return 1
    print(f"Gate D1 concluido: {args.operation}; nenhuma escrita.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
