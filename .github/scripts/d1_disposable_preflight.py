"""Read-only D1 preflight for the explicitly named disposable restoration DB."""
import json
import subprocess
import sys
from pathlib import Path

NAME = "izzy-qa-sql01-15-20261212-2144"
UUID = "728288d0-1ea2-4d60-a465-199bf38b8086"
ACCOUNT = "ed443802b956d175409db190a0fe8d0e"
EMPTY_SQL = """SELECT type, name, tbl_name FROM sqlite_master
WHERE NOT (type = 'table' AND name = '_cf_KV' COLLATE BINARY
AND tbl_name = '_cf_KV' COLLATE BINARY) ORDER BY type, name;"""


def verify_database(databases):
    if not isinstance(databases, list) or any(
        not isinstance(db, dict) or not isinstance(db.get("name"), str)
        or not isinstance(db.get("uuid"), str) for db in databases
    ):
        raise ValueError("Inventário D1 inválido")
    matches = [db for db in databases if db["name"] == NAME or db["uuid"] == UUID]
    if len(matches) != 1 or matches[0]["uuid"] != UUID or matches[0]["name"] != NAME:
        raise ValueError("Nome e UUID do descartável não confirmados")


def verify_empty(response):
    if not isinstance(response, list) or len(response) != 1 or not isinstance(response[0], dict):
        raise ValueError("Resposta D1 incompleta")
    if response[0].get("success") is not True or response[0].get("results") != []:
        raise ValueError("Consulta malsucedida ou esquema não vazio")


def main():
    try:
        # Disposable config pins account and binding; never load a project production config.
        import tempfile
        with tempfile.TemporaryDirectory(prefix="izzy-d1-preflight-") as directory:
            config = Path(directory) / "wrangler.json"
            config.write_text(json.dumps({
                "name": "izzy-d1-preflight",
                "account_id": ACCOUNT,
                "d1_databases": [{"binding": "DB", "database_name": NAME, "database_id": UUID}],
            }), encoding="utf-8")
            def run(args):
                return json.loads(subprocess.run(
                    ["npx", "--no-install", "wrangler", "--config", str(config), *args],
                    capture_output=True, check=True, text=True, timeout=45,
                ).stdout)
            verify_database(run(["d1", "list", "--json"]))
            verify_empty(run(["d1", "execute", "DB", "--remote", "--command", EMPTY_SQL, "--json"]))
    except subprocess.CalledProcessError as e:
        print(f"Pré-voo bloqueado: Wrangler falhou (código {e.returncode}). Confira a autenticação da conta.", file=sys.stderr)
        return 1
    except (OSError, ValueError, subprocess.TimeoutExpired) as e:
        print(f"Pré-voo bloqueado: {e}", file=sys.stderr)
        return 1
    print(f"PASS somente leitura: UUID {UUID}, nenhum objeto fora _cf_KV.")
    print("Não comprova exclusividade, ausência de escritores ou restauração.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
