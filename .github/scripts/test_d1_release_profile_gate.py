import json
import os
import re
import textwrap
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import d1_release_profile_gate as g
import d1_disposable_preflight as blank_preflight

ROW = {"type": "table", "name": "players", "tbl_name": "players",
       "sql": "CREATE TABLE players(id INTEGER PRIMARY KEY)"}
TARGET = {"history": ["0001_initial.sql", "0071_store_reversals_age_gate.sql"], "schema": [ROW]}


class ProfileGate(unittest.TestCase):
    def snapshot(self, identity=None, history=None, schema=None, fk=None, bookmark="remote-bookmark",
                 failure=None):
        def reader(path, sql=None):
            if path == "":
                return {"uuid": g.PRODUCTION_UUID, "name": g.PRODUCTION_NAME} if identity is None else identity
            if path == "/time_travel/bookmark":
                return {"bookmark": bookmark}
            data = {
                g.HISTORY_SQL: [{"name": name} for name in (TARGET["history"] if history is None else history)],
                g.SCHEMA_SQL: TARGET["schema"] if schema is None else schema,
                g.FK_SQL: [] if fk is None else fk,
            }[sql]
            return [{"success": sql != failure, "results": data}]
        return reader

    def test_authentic_matching_contract(self):
        g.verify_production(TARGET, self.snapshot())

    def test_rejects_missing_wrong_or_drifted_evidence(self):
        cases = (
            {"identity": {"uuid": g.DISPOSABLE_UUID, "name": g.PRODUCTION_NAME}},
            {"history": list(reversed(TARGET["history"]))},
            {"history": TARGET["history"] + [TARGET["history"][-1]]},
            {"schema": [{**ROW, "sql": "CREATE TABLE players(id TEXT PRIMARY KEY)"}]},
            {"fk": [{"table": "players"}]},
            {"bookmark": ""},
            {"failure": g.HISTORY_SQL}, {"failure": g.FK_SQL},
        )
        for data in cases:
            with self.subTest(data=data), self.assertRaises(ValueError):
                g.verify_production(TARGET, self.snapshot(**data))

    def test_detects_change_after_health_or_bookmark(self):
        read = self.snapshot()
        count = 0
        def drift(path, sql=None):
            nonlocal count
            if sql == g.SCHEMA_SQL:
                count += 1
                if count > 1:
                    return self.snapshot(schema=[])(path, sql)
            return read(path, sql)
        with self.assertRaises(ValueError):
            g.verify_production(TARGET, drift)

    def test_requires_reviewed_profile_and_distinct_target(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "profile.json"
            with self.assertRaises(OSError):
                g.load_target(path)
            contents = {"account_id": g.ACCOUNT, "environment": "production",
                        "production_db_uuid": g.PRODUCTION_UUID, "disposable_db_uuid": g.DISPOSABLE_UUID,
                        "manifest": TARGET}
            path.write_text(json.dumps(contents))
            self.assertEqual(g.load_target(path), TARGET)
            self.assertEqual(g.DISPOSABLE_NAME, "clash-of-izzy-ensaio")
            self.assertNotEqual(g.DISPOSABLE_UUID, blank_preflight.UUID)
            for invalid in (g.PRODUCTION_UUID, blank_preflight.UUID,
                            "00000000-0000-4000-8000-000000000001"):
                with self.subTest(uuid=invalid), self.assertRaises(ValueError):
                    path.write_text(json.dumps({**contents, "disposable_db_uuid": invalid}))
                    g.load_target(path)

    def test_reader_refuses_unknown_paths_and_sql_without_network(self):
        with patch.object(g.urllib.request, "build_opener") as opener:
            read = g.production_reader(g.ACCOUNT, "read_only_example")
            for args in (("/query", "UPDATE players SET id=1"), ("/exports", None),
                         ("", "SELECT id FROM players")):
                with self.assertRaises(ValueError):
                    read(*args)
            opener.return_value.open.assert_not_called()

    def test_redirect_cannot_forward_credentials(self):
        self.assertIsNone(g.NoRedirect().redirect_request(None, None, 302, "", {}, "https://other.test"))


    def test_real_workflow_proof_rejects_wrong_or_skipped_runs(self):
        source = (Path(__file__).parent.parent / "workflows/eldoria-4x-code-only-promotion.yml").read_text()
        start = source.index("          def require_proof(")
        tail = source[start:source.index('          require_proof("PREVIEW_PROOF_RUN_ID"', start)]
        repo, sha, key = "example/izzy", "a" * 40, "D1_PROFILE_PROOF_RUN_ID"
        expected = [
            "Verificar SHA, isolamento e identidade do D1 descartavel",
            "Homologar historico e schema aprovados no D1 descartavel",
            "Provar integridade referencial, preservacao e recuperacao dos registros",
            "Verificar limpeza e isolamento final do D1 descartavel",
        ]
        run = {"id": 71, "status": "completed", "conclusion": "success", "head_sha": sha, "head_branch": "main",
               "head_repository": {"full_name": repo}, "event": "workflow_dispatch",
               "path": ".github/workflows/d1-release-profile-proof.yml@refs/heads/main", "run_attempt": 2}
        job = {"name": "prove-d1-profile", "conclusion": "success", "run_id": 71,
               "head_sha": sha, "status": "completed",
               "steps": [{"name": step, "conclusion": "success", "status": "completed", "number": number}
                         for number, step in enumerate(expected, 1)]}

        def verify(run_data, jobs):
            def api(path):
                self.assertEqual(path, "/actions/runs/71/attempts/2/jobs?per_page=100")
                return {"jobs": jobs}
            with patch.dict(os.environ, {"GITHUB_REPOSITORY": repo, key: "71"}):
                exec(textwrap.dedent(tail), {"re": re, "os": os, "target": sha, "get": lambda _: run_data,
                                             "api": api})
        verify(run, [job])
        for override in ({"head_sha": "b"*40}, {"head_branch": "feature"}, {"event": "push"},
                         {"head_repository": {"full_name": "other/izzy"}}, {"conclusion": "failure"},
                         {"path": ".github/workflows/ci.yml"}):
            with self.subTest(override=override), self.assertRaises(AssertionError):
                verify({**run, **override}, [job])
        for status in ("skipped", "failure", "cancelled"):
            steps = [{**step, "conclusion": status} if n == 0 else step for n, step in enumerate(job["steps"])]
            with self.subTest(status=status), self.assertRaises(AssertionError):
                verify(run, [{**job, "steps": steps}])
        with self.assertRaises(AssertionError):
            verify(run, [{**job, "steps": job["steps"][1:]}])
        for override in ({"id": 72}, {"run_attempt": -1}, {"run_attempt": "2"}):
            with self.subTest(run_override=override), self.assertRaises(AssertionError):
                verify({**run, **override}, [job])
        for override in ({"run_id": 72}, {"head_sha": "b"*40}, {"status": "in_progress"}):
            with self.subTest(job_override=override), self.assertRaises(AssertionError):
                verify(run, [{**job, **override}])
        for steps in (
            [{**job["steps"][0], "conclusion": "failure"}, *job["steps"]],
            [{**job["steps"][0], "status": "in_progress"}, *job["steps"][1:]],
            [{**job["steps"][0], "number": 2}, *job["steps"][1:]],
            [{**job["steps"][0], "number": 8}, *job["steps"][1:]],
            [{**job["steps"][0], "number": True}, *job["steps"][1:]],
        ):
            with self.subTest(steps=steps), self.assertRaises(AssertionError):
                verify(run, [{**job, "steps": steps}])


if __name__ == "__main__":
    unittest.main()
