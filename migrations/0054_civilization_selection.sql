-- Additive, inactive by default. No combat modifiers or item grants.
CREATE TABLE kingdom_civilization (
 kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
 civilization_id TEXT NOT NULL CHECK(civilization_id IN ('aurendal','valeforte','celestia')),
 changed_at INTEGER NOT NULL CHECK(changed_at>=0),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1)
);
CREATE TABLE civilization_progress (
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 civilization_id TEXT NOT NULL CHECK(civilization_id IN ('aurendal','valeforte','celestia')),
 popularity INTEGER NOT NULL DEFAULT 0 CHECK(popularity>=0),
 PRIMARY KEY(kingdom_id,civilization_id)
);
