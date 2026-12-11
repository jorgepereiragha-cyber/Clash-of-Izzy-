"""Read-only validation of a D1 migration ledger against an expected profile."""

from pathlib import Path


def validate_history(payload, migrations_dir, expected):
    """Validate an applied D1 migration ledger against an expected profile.

    ``expected`` is the set of migration filenames the target environment
    must have applied (for production deploys, the 55-file production
    profile: numeric prefix <= 53 except 0042/0043/0044, plus
    0054_civilizations.sql and 0055_mailbox_hunt_loot.sql).
    ``migrations_dir`` is still read so ledger names absent from the
    checkout are rejected. Returns ``(applied, pending)`` where ``pending``
    is the sorted list of expected migrations not yet applied.
    """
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
    if not isinstance(expected, (set, frozenset, list, tuple)) or not expected:
        raise ValueError("Expected migration profile is empty or invalid")
    expected = set(expected)
    local = {path.name for path in Path(migrations_dir).glob("*.sql") if path.is_file()}
    if not local:
        raise ValueError("No checked-out SQL migrations")
    missing_sources = sorted(expected - local)
    if missing_sources:
        raise ValueError("Expected migration sources absent from checkout: " + repr(missing_sources))
    applied = set(names)
    unknown = sorted(applied - local)
    if unknown:
        raise ValueError("Applied migration names absent from checkout: " + repr(unknown))
    unexpected = sorted(applied - expected)
    if unexpected:
        raise ValueError("Applied migrations outside the expected profile: " + repr(unexpected))
    return applied, sorted(expected - applied)
