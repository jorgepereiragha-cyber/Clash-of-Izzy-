"""Read-only validation of a D1 migration ledger against the checked-out files."""
from pathlib import Path


def validate_history(payload, migrations_dir):
    if not isinstance(payload, dict) or payload.get("success") is not True:
        raise ValueError("D1 history request unsuccessful")
    result = payload.get("result")
    if not isinstance(result, list) or len(result) != 1 or not isinstance(result[0], dict):
        raise ValueError("Invalid D1 history response")
    if result[0].get("success") is not True:
        raise ValueError("D1 history query unsuccessful")
    rows = result[0].get("results")
    if not isinstance(rows, list) or not rows:
        raise ValueError("Empty or invalid production migration ledger")
    if any(not isinstance(row, dict) or not isinstance(row.get("name"), str)
           or not row["name"] or row["name"] != row["name"].strip() for row in rows):
        raise ValueError("Malformed migration ledger entry")
    names = [row["name"] for row in rows]
    if len(names) != len(set(names)):
        raise ValueError("Duplicate migration ledger entries")
    local = {path.name for path in Path(migrations_dir).glob("*.sql") if path.is_file()}
    if not local:
        raise ValueError("No checked-out SQL migrations")
    applied = set(names)
    unknown = sorted(applied - local)
    if unknown:
        raise ValueError("Applied migration names absent from checkout: " + repr(unknown))
    return applied, sorted(local - applied)
