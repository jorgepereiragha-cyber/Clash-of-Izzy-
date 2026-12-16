"""Run the Worker against the proposed free D1 schema, entirely offline."""
import json
import sqlite3
import subprocess
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

import d1_release_profile_gate as gate
import test_d1_922_rehearsal as lab


class GameProfile(unittest.TestCase):
    def test_worker_on_projected_schema(self):
        target = gate.load_target(lab.ROOT / gate.PROFILE_PATH)
        history = list(lab.OBS["baseline_history"])
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "game.sqlite"
            with closing(sqlite3.connect(path, isolation_level=None)) as db:
                lab.baseline(db)
                for name in lab.OBS["free"]["plan"]:
                    lab.apply_local(db, name)
                    history.append(name)
                actual = lab.manifest(db, history)
                self.assertEqual(lab.audit.parse(actual), lab.audit.parse(target))
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
                self.assertEqual(db.execute("SELECT COUNT(*) FROM players").fetchone(), (0,))
            subprocess.run(["node", str(lab.QA / "worker-smoke.mjs"), str(path)],
                           cwd=lab.ROOT, check=True, timeout=60)


if __name__ == "__main__":
    unittest.main()
