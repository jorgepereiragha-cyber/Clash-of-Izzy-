import sqlite3
import unittest

from d1_disposable_preflight import EMPTY_SQL, NAME, UUID, verify_database, verify_empty


class TestDisposablePreflight(unittest.TestCase):
    def test_schema_cases(self):
        for sql, allowed in [
            ("", True),
            ("CREATE TABLE _cf_KV(x)", True),
            ("CREATE TABLE players(x)", False),
            ("CREATE TABLE _cf_KV_test(x)", False),
            ("CREATE TABLE _cf_kv(x)", False),
            ("CREATE TABLE _cf_KV(x);CREATE INDEX extra ON _cf_KV(x)", False),
            ("CREATE TABLE _cf_KV(x);CREATE TRIGGER extra AFTER INSERT ON _cf_KV BEGIN SELECT 1; END", False),
            ("CREATE VIEW _cf_KV AS SELECT 1", False),
            ("CREATE VIEW extra AS SELECT 1", False),
            ("CREATE TABLE d1_migrations(x)", False),
            ("CREATE TABLE t(id INTEGER PRIMARY KEY AUTOINCREMENT);DROP TABLE t", False),
        ]:
            with self.subTest(sql=sql), sqlite3.connect(":memory:") as db:
                db.executescript(sql)
                self.assertEqual(not db.execute(EMPTY_SQL).fetchall(), allowed)

    def test_wrong_or_ambiguous_database(self):
        verify_database([{"uuid": UUID, "name": NAME}])
        for rows in ([], [{"uuid": UUID, "name": "wrong"}],
                     [{"uuid": "wrong", "name": NAME}],
                     [{"uuid": UUID, "name": NAME}] * 2):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                verify_database(rows)

    def test_unknown_or_failed_query_is_not_empty(self):
        verify_empty([{"success": True, "results": []}])
        for result in ([], [{"success": False, "results": []}],
                       [{"success": True}], [{"success": True, "results": [{"name": "players"}]}]):
            with self.subTest(result=result), self.assertRaises(ValueError):
                verify_empty(result)


if __name__ == "__main__":
    unittest.main()
