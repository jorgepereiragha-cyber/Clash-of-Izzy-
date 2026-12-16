"""Exercise the two-stage Preview path entirely in memory."""
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

import d1_preview_candidate_schema as candidate

BINDING, = json.loads((candidate.pre.ROOT / "wrangler.preview-migrations.jsonc").read_text())["d1_databases"]


class Bootstrap(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        self.query = candidate.reader(self.db)

    def test_rejects_wrong_identity_and_untrusted_results(self):
        for field, value in (("database_name", "other"), ("binding", "DB"),
                             ("database_id", candidate.recovery.TARGETS["production"][2])):
            with self.subTest(field=field), self.assertRaises(RuntimeError):
                candidate.require_empty_preview({**BINDING, field: value}, self.query)
        for result in (None, [], [{}], [{"objects": False}], [{"objects": "0"}], [{"objects": 1}]):
            with self.subTest(result=result), self.assertRaises(RuntimeError):
                candidate.require_empty_preview(BINDING, lambda _: result)

    def test_no_repair_of_existing_objects(self):
        for name in ("d1_migrations", "players", "_cf_kv", "unrecognized"):
            self.db.execute(f'CREATE TABLE "{name}"(id INTEGER)')
            with self.assertRaises(RuntimeError):
                candidate.require_empty_preview(BINDING, self.query)
            self.db.execute(f'DROP TABLE "{name}"')

    def apply_staged(self, folder, first):
        config = candidate.stage_config(folder, BINDING, baseline_only=first)
        binding, = json.loads(config.read_text())["d1_databases"]
        self.assertEqual(binding["database_id"], BINDING["database_id"])
        self.assertEqual(binding["binding"], "PREVIEW_DB")
        files = sorted((folder / binding["migrations_dir"]).glob("*.sql"))
        history = [r["name"] for r in self.query(candidate.pre.HISTORY)]
        new = [p for p in files if p.name not in history]
        self.assertEqual(len(new), 54 if first else 16)
        for path in new:
            self.db.executescript("BEGIN;\n" + path.read_text(encoding="utf-8") + "\nCOMMIT;")
            self.db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (path.name,))
            self.db.commit()

    def test_bootstrap_and_candidate(self):
        candidate.require_empty_preview(BINDING, self.query)
        self.db.execute('CREATE TABLE _cf_KV(key TEXT PRIMARY KEY, value BLOB) WITHOUT ROWID')
        candidate.require_empty_preview(BINDING, self.query)
        self.db.execute("CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE)")
        with TemporaryDirectory() as root:
            self.apply_staged(Path(root) / "baseline", True)
            with self.assertRaises(RuntimeError):
                candidate.require_empty_preview(BINDING, self.query)
            baseline = candidate.inspect_before_prepare(self.query)
            self.assertEqual(baseline["profile"], "baseline-0053")
            self.assertEqual(baseline["history"][-1], "0057_hero_equipment_slots.sql")
            self.apply_staged(Path(root) / "candidate", False)
            result = candidate.inspect_candidate(self.query)
            self.assertEqual(len(result["history"]), 70)
            self.assertEqual(self.query(candidate.recovery.FK), [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
