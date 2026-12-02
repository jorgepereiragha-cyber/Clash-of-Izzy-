-- Expand existing civilization tables without resetting player progress.
-- Preserve historical migration 0054; run only through isolated D1 migration workflow.
ALTER TABLE kingdom_civilization RENAME TO kingdom_civilization_v3;
ALTER TABLE civilization_progress RENAME TO civilization_progress_v3;
CREATE TABLE kingdom_civilization (
 kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
 civilization_id TEXT NOT NULL CHECK(civilization_id IN ('aurendal','valeforte','celestia','drakoria','saharim')),
 changed_at INTEGER NOT NULL CHECK(changed_at>=0),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1)
);
CREATE TABLE civilization_progress (
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 civilization_id TEXT NOT NULL CHECK(civilization_id IN ('aurendal','valeforte','celestia','drakoria','saharim')),
 popularity INTEGER NOT NULL DEFAULT 0 CHECK(popularity>=0),
 PRIMARY KEY(kingdom_id,civilization_id)
);

INSERT INTO kingdom_civilization(kingdom_id,civilization_id,changed_at,revision) SELECT kingdom_id,civilization_id,changed_at,revision FROM kingdom_civilization_v3;
INSERT INTO civilization_progress(kingdom_id,civilization_id,popularity) SELECT kingdom_id,civilization_id,popularity FROM civilization_progress_v3;
DROP TABLE civilization_progress_v3;
DROP TABLE kingdom_civilization_v3;
