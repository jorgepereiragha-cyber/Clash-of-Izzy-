import runpy
import sqlite3
import json
import os
import subprocess
import sys
import unittest

m = runpy.run_path(".github/scripts/audit-d1-march-snapshot.py")

class FixedAudit(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)

    def read(self, sql):
        return [dict(r) for r in self.db.execute(sql)]

    def test_absent_is_not_zero_and_never_queries_counts(self):
        self.db.execute("CREATE TABLE marches(status TEXT)")
        calls = []
        def read(sql):
            calls.append(sql)
            return self.read(sql)
        self.assertEqual(m["audit"](read), {"status": "schema_missing", "invalid_snapshots": None, "n_affected": None})
        self.assertEqual(calls, [m["SCHEMA"]])

    def test_classifies_by_snapshot_and_status(self):
        self.db.execute("CREATE TABLE marches(status TEXT, hero_snapshot_json TEXT)")
        self.db.executemany("INSERT INTO marches VALUES (?,?)", [
            ("marching", '{bad'), ("marching", '[]'), ("marching", '"x"'), ("marching", '42'),
            ("marching", '{"hero_key":"h"}'),
            ("marching", '{"hero_key":"h","equipment":null}'),
            ("marching", '{"hero_key":"h","equipment":{}}'),
            ("marching", '{"hero_key":"h","equipment":[]}'),
            ("marching", '{"hero_key":null}'), ("marching", None),
            ("completed", '{"hero_key":"h"}'),
        ])
        self.assertEqual(m["audit"](self.read), {"status": "counted", "invalid_snapshots": 4, "n_affected": 3})

    def test_read_failure_does_not_report_zero(self):
        for failure_on, message in (("SCHEMA", "injected API failure"), ("COUNTS", "injected API failure"),
                                    ("COUNTS", "SQL outside fixed allowlist")):
            with self.subTest(failure_on=failure_on, message=message):
                calls = []
                def read(sql):
                    calls.append(sql)
                    if sql == m[failure_on]:
                        raise m["AuditReadError"](message)
                    return [{"name": "hero_snapshot_json"}]
                self.assertEqual(m["audit"](read), {"status": "error", "invalid_snapshots": None, "n_affected": None})
                self.assertEqual(calls, [m["SCHEMA"]] if failure_on == "SCHEMA" else [m["SCHEMA"], m["COUNTS"]])

    def test_missing_token_emits_error_line_and_fails_job(self):
        env = {**os.environ, "D1_AUDIT_TARGET": "preview", "CLOUDFLARE_ACCOUNT_ID": "a"*32,
               "D1_READ_TOKEN": "", "GITHUB_SHA": "b"*40}
        proc = subprocess.run([sys.executable, ".github/scripts/audit-d1-march-snapshot.py"],
                              env=env, capture_output=True, text=True, check=False, timeout=5)
        self.assertEqual(proc.returncode, 1)
        prefix, body = proc.stdout.strip().split("=", 1)
        self.assertEqual(prefix, "D1_MARCH_SNAPSHOT_AUDIT")
        result = json.loads(body)
        self.assertEqual(result["environment"], "preview")
        self.assertEqual(result["status"], "error")
        self.assertIsNone(result["invalid_snapshots"])
        self.assertIsNone(result["n_affected"])

    def test_empty_database_returns_confirmed_zeros(self):
        self.db.execute("CREATE TABLE marches(status TEXT, hero_snapshot_json TEXT)")
        self.assertEqual(m["audit"](self.read), {"status": "counted", "invalid_snapshots": 0, "n_affected": 0})

if __name__ == "__main__":
    unittest.main(verbosity=2)
