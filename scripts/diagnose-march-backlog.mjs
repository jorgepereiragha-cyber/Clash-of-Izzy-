// Offline scheduler diagnostic: synthetic SQLite only, no remote credentials or writes.
// Run with Node 22+: node scripts/diagnose-march-backlog.mjs
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { resolveDueMarchKingdoms } from '../march-scheduler-policy.js';
const NOW = '2026-12-08T03:00:00.000Z';
const REALMS = 900, TICKS = 225;
for (const persistentFailures of [0, 1, 4]) {
  const sql = new DatabaseSync(':memory:');
  try {
    sql.exec("CREATE TABLE marches(id INTEGER PRIMARY KEY, kingdom_id INTEGER, status TEXT, arrives_at TEXT)");
    const insert = sql.prepare('INSERT INTO marches VALUES (?, ?, ?, ?)');
    for (let id = 1; id <= REALMS; id++) insert.run(id, id, 'marching', NOW);
    const db = { prepare: query => ({ bind: (...args) => ({ all: async () => ({ results: sql.prepare(query).all(...args) }) }) }) };
    const settled = new Set();
    const counts = {};
    for (let tick = 1; tick <= TICKS; tick++) {
      await resolveDueMarchKingdoms({db, now: NOW, resolveKingdom: async id => {
        if (id <= persistentFailures) throw new Error('synthetic permanent failure');
        assert.ok(!settled.has(id), 'duplicate synthetic settlement');
        const update = sql.prepare("UPDATE marches SET status='done' WHERE kingdom_id=? AND status='marching'").run(id);
        assert.equal(update.changes, 1);
        settled.add(id);
      }});
      if ([1, 15, 60, 225].includes(tick)) counts[tick] = settled.size;
    }
    const completed = sql.prepare("SELECT COUNT(*) AS n FROM marches WHERE status='done'").get().n;
    assert.equal(completed, settled.size);
    console.log(JSON.stringify({realms: REALMS, persistentFailures, completed, outstanding: REALMS-completed, counts}));
  } finally { sql.close(); }
}
