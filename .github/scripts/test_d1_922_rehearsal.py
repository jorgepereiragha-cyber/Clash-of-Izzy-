"""Offline #922 rehearsal. No credentials, remote calls, ledger edits or release approval."""
import hashlib
import json
from pathlib import Path
import sqlite3
import unittest
import sys
from contextlib import closing

import audit_d1_profile as audit

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / ".github/qa/d1-922"
OBS = json.loads((QA / "observation.json").read_text(encoding="utf-8"))
MIGRATIONS = ROOT / "migrations"
FIXTURE = (QA / "fixture.sql").read_text(encoding="utf-8")
TABLES = (
    "players player_accounts kingdoms army_units heroes hero_equipment resource_ledger "
    "monster_hunt_progress kingdom_mailbox purchase_requests mercadopago_orders "
    "master_bonus_claims support_orders"
).split()
PROBES = {
    "0057": ("hero_equipment", "INSERT INTO hero_equipment(hero_id,slot,item_key) "
             "VALUES(98765,'boots','QA')"),
    "0062": ("army_units", "INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) "
             "VALUES(98765,'mage',19,5)"),
    "0073": ("kingdom_mailbox", "INSERT INTO kingdom_mailbox(kingdom_id,source_key,title,body) "
             "VALUES(98765,'probe','QA','QA')"),
}


def digest(value):
    data = json.dumps(value, ensure_ascii=True, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(data.encode()).hexdigest()


def manifest(db, history):
    fields = ("type", "name", "tbl_name", "sql")
    return {"history": list(history), "schema": [
        dict(zip(fields, row)) for row in db.execute(audit.SCHEMA_SQL)
    ]}


def hashes(profile):
    history, objects = audit.parse(profile)
    canonical = [[kind, name, table, tokens]
                 for (kind, name), (table, tokens) in sorted(objects.items())]
    return digest(history), digest(canonical)


def pending_sql(name):
    data = (MIGRATIONS / name).read_bytes()
    if hashlib.sha256(data).hexdigest() != OBS["pending_sha256"][name]:
        raise ValueError("Pending migration changed: " + name)
    return data.decode()


def baseline(db):
    # Reconstruct legacy DDL in memory only. Three current 0001 CHECKs are
    # absent remotely. Never weaken an existing DB or add 0062 to the ledger.
    history = OBS["baseline_history"]
    for name in history:
        sql = (MIGRATIONS / name).read_text(encoding="utf-8")
        if name == "0001_init.sql":
            for suffix in (" CHECK (gems >= 0)", " CHECK (price_brl >= 50 AND price_brl <= 1000)",
                           " CHECK (price_brl > 0)"):
                if sql.count(suffix) != 1:
                    raise ValueError("Unexpected 0001 definition")
                sql = sql.replace(suffix, "")
        db.executescript(sql)
    # T19 is already present. The DDL is a fixture, not a historical claim.
    db.executescript(pending_sql("0062_troop_tiers_t11_t19.sql"))
    db.execute("PRAGMA foreign_keys=ON")
    if hashes(manifest(db, history)) != (OBS["baseline_history_sha256"], OBS["baseline_schema_sha256"]):
        raise ValueError("Observed D1 baseline not reproduced")


def columns(db, names):
    return {t: ",".join('"' + row[1] + '"' for row in db.execute(f'PRAGMA table_info("{t}")'))
            for t in names}


def records(db, fields):
    return {t: db.execute(f'SELECT {cols} FROM "{t}" ORDER BY 1,2').fetchall()
            for t, cols in fields.items()}


def sequences(db):
    return dict(db.execute("SELECT name,seq FROM sqlite_sequence"))


def apply_local(db, name):
    # Like a D1 migration, the SQL runs inside an existing transaction.
    try:
        db.executescript("BEGIN;\n" + pending_sql(name) + "\nCOMMIT;")
    except sqlite3.Error:
        db.rollback()
        raise


class Rehearsal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = sqlite3.connect(":memory:", isolation_level=None)
        cls.addClassCleanup(cls.source.close)
        baseline(cls.source)

    def connection(self):
        db = sqlite3.connect(":memory:", isolation_level=None)
        self.source.backup(db)
        db.execute("PRAGMA foreign_keys=ON")
        return db

    def check_database(self, db):
        self.assertEqual(db.execute("PRAGMA foreign_keys").fetchone(), (1,))
        self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(db.execute("PRAGMA integrity_check").fetchall(), [("ok",)])

    def test_plan_coverage(self):
        history = OBS["baseline_history"]
        pending = OBS["all"]["plan"]
        self.assertEqual(len(history), 55)
        self.assertEqual(len(pending), 20)
        self.assertEqual(set(pending), set(OBS["pending_sha256"]))
        self.assertEqual(set(pending), {p.name for p in MIGRATIONS.glob("*.sql")} - set(history))
        self.assertEqual(OBS["free"]["plan"], [n for n in pending
                         if n[:4] not in {"0042", "0043", "0044", "0058", "0062"}])

    def test_sequences(self):
        for code, (table, insert) in PROBES.items():
            name = next(n for n in OBS["all"]["plan"] if n.startswith(code))
            for case in ("fresh", "normal", "deleted_last", "empty"):
                with self.subTest(file=name, scenario=case), closing(self.connection()) as db:
                    if case == "fresh":
                        db.executescript("""
                            INSERT INTO players(id,player_id) VALUES(98765,'QA');
                            INSERT INTO kingdoms(id,player_id) VALUES(98765,98765);
                            INSERT INTO heroes(id,kingdom_id,hero_key,hero_name)
                              VALUES(98765,98765,'QA','QA');
                        """)
                    else:
                        db.executescript(FIXTURE)
                        if case in ("deleted_last", "empty"):
                            deleted = db.execute(insert).lastrowid
                            db.execute(f"DELETE FROM {table} WHERE id=?", (deleted,))
                        if case == "empty":
                            db.execute(f"DELETE FROM {table}")
                    old = sequences(db).get(table, 0)
                    rows = f"SELECT * FROM {table} ORDER BY id"
                    previous = db.execute(rows).fetchall()
                    apply_local(db, name)
                    self.assertEqual(db.execute(rows).fetchall(), previous)
                    self.assertEqual(db.execute(insert).lastrowid, old + 1)
                    self.assertEqual(db.execute("SELECT seq FROM sqlite_sequence WHERE name=?",
                                                (table,)).fetchall(), [(old + 1,)])
                    self.check_database(db)

    def rehearse(self, profile):
        db = self.connection()
        self.addCleanup(db.close)
        db.executescript(FIXTURE)
        # Synthetic high-water marks cover historic gaps in all five tables.
        db.execute("""UPDATE sqlite_sequence SET seq=seq+10 WHERE name IN
                      ('army_units','hero_equipment','kingdom_mailbox','purchase_requests','support_orders')""")
        self.check_database(db)
        history = OBS["baseline_history"].copy()
        before = manifest(db, history)
        fields = columns(db, TABLES)
        original = records(db, fields)
        expected = original.copy()
        prior_seq = sequences(db)
        with closing(sqlite3.connect(":memory:")) as backup:
            db.backup(backup)
            for name in profile["plan"]:
                if name.startswith("0071"):
                    if "0042_level_packs_p1_p8.sql" in history:
                        db.execute("INSERT INTO level_pack_claims(request_id,kingdom_id,pack_level) "
                                   "VALUES(98765,98765,10)")
                        fields.update(columns(db, ["level_pack_claims"]))
                    db.execute("UPDATE purchase_requests SET price_snapshot='{}' WHERE id=98765")
                    fields.update(columns(db, ["purchase_requests"]))
                    expected = records(db, fields)
                previous_seq = sequences(db)
                apply_local(db, name)
                history.append(name)
                self.check_database(db)
                self.assertEqual(records(db, fields), expected, name)
                after_seq = sequences(db)
                for key, value in previous_seq.items():
                    self.assertGreaterEqual(after_seq.get(key, 0), value, (name, key))
            target = manifest(db, history)
            self.assertEqual(hashes(target), (profile["expected_history_sha256"],
                                              profile["expected_schema_sha256"]))
            self.assertEqual(db.execute("SELECT count(*) FROM vip_promotions WHERE status='ativa'").fetchone(), (0,))
            self.assertEqual(db.execute("SELECT hero_key,hero_snapshot_json FROM marches").fetchall(), [])
            backup.backup(db)
        self.check_database(db)
        self.assertEqual(manifest(db, OBS["baseline_history"]), before)
        self.assertEqual(sequences(db), prior_seq)
        self.assertEqual(records(db, columns(db, TABLES)), original)
        return target

    def test_all_pending_local_only(self):
        self.rehearse(OBS["all"])

    def test_free_proposal_local_only(self):
        self.rehearse(OBS["free"])


def export_review():
    """Only the manifest, deliberately not a production config or proof."""
    Rehearsal.setUpClass()
    test = Rehearsal("test_free_proposal_local_only")
    try:
        test.test_plan_coverage()
        target = test.rehearse(OBS["free"])
        print(json.dumps(target, ensure_ascii=False, indent=2))
    finally:
        test.doCleanups()
        Rehearsal.doClassCleanups()


if __name__ == "__main__":
    if sys.argv[1:] == ["--export-free-proposal"]:
        export_review()
    else:
        unittest.main(verbosity=2)
