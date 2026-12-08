"""Local SQLite backup/restore of the exact candidate Preview profile.
Never contacts Cloudflare, never opens production data, never authorizes launch.
"""
from contextlib import closing
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
import json
import sqlite3
import d1_preview_candidate_schema as candidate

def require(ok, msg):
    if not ok:
        raise RuntimeError(msg)

def fingerprint(db):
    # Logical comparison, not SQL export/import: backup uses SQLite's native API.
    return sha256("\n".join(db.iterdump()).encode("utf-8")).hexdigest()

def integrity(db):
    require([tuple(r) for r in db.execute("PRAGMA integrity_check")] == [("ok",)], "Integrity failure")
    require(not list(db.execute("PRAGMA foreign_key_check")), "Foreign-key failure")

def run():
    with TemporaryDirectory(prefix="izzy-restore-local-") as folder, closing(candidate.connect_reference()) as source:
        candidate.apply_candidate_locally(source)
        profile = candidate.inspect_candidate(candidate.reader(source))
        integrity(source)
        original = fingerprint(source)
        target = Path(folder) / "snapshot.sqlite"
        start = perf_counter()
        with closing(sqlite3.connect(target)) as saved:
            source.backup(saved)
            integrity(saved)
        backup_ms = round((perf_counter()-start)*1000, 2)
        backup_hash = sha256(target.read_bytes()).hexdigest()
        # Deliberately change a seeded monster in this disposable in-memory DB.
        row = source.execute("SELECT id,hp FROM world_monsters WHERE hp>0 ORDER BY id LIMIT 1").fetchone()
        require(row is not None, "No monster fixture")
        source.execute("UPDATE world_monsters SET hp=hp-1 WHERE id=?", (row[0],))
        source.commit()
        require(fingerprint(source) != original, "Fault injection did not change state")
        start = perf_counter()
        with closing(sqlite3.connect(target.as_uri()+"?mode=ro",uri=True)) as saved, closing(sqlite3.connect(":memory:")) as restored:
            saved.backup(restored)
            restored.row_factory = sqlite3.Row
            restored.execute("PRAGMA foreign_keys=ON")
            integrity(restored)
            require(fingerprint(restored) == original, "Restored logical contents differ")
            require(restored.execute("SELECT hp FROM world_monsters WHERE id=?", (row[0],)).fetchone()[0] == row[1], "Monster state not restored")
            require(candidate.inspect_candidate(candidate.reader(restored)) == profile, "Restored migration profile differs")
        restore_ms = round((perf_counter()-start)*1000, 2)
        require(sha256(target.read_bytes()).hexdigest() == backup_hash, "Backup was changed during restore")
        return {"scope":"local-sqlite-candidate-preview-only","remoteD1Restored":False,"launchAuthorized":False,
                "historyEntries":len(profile["history"]),"logicalStateExact":True,"integrity":True,
                "foreignKeys":True,"backupSha256":backup_hash,"backupMs":backup_ms,"restoreMs":restore_ms}

if __name__ == "__main__":
    print("LOCAL_RESTORE_PROOF="+json.dumps(run(),sort_keys=True))
