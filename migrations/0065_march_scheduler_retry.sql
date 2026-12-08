-- Persistent retry state for scheduled march settlement; no changes to gameplay ledgers.
CREATE TABLE IF NOT EXISTS march_scheduler_retry (
  kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
  retry_after_ms INTEGER NOT NULL CHECK(retry_after_ms >= 0)
);
