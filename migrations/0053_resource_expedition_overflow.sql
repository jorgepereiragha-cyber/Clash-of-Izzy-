-- Additive, inactive until the Worker explicitly adopts the overflow contract.
-- The original warehouse limits and all existing expedition rows remain unchanged.
CREATE TABLE resource_expedition_overflow (
 expedition_id TEXT PRIMARY KEY NOT NULL REFERENCES resource_expeditions(id) ON DELETE CASCADE,
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 resource TEXT NOT NULL CHECK(resource IN ('food','wood','stone','iron')),
 original_amount INTEGER NOT NULL CHECK(typeof(original_amount)='integer' AND original_amount BETWEEN 1 AND 9007199254740991),
 remaining INTEGER NOT NULL CHECK(typeof(remaining)='integer' AND remaining BETWEEN 0 AND original_amount)
);
CREATE INDEX idx_expedition_overflow_kingdom ON resource_expedition_overflow(kingdom_id,expedition_id) WHERE remaining>0;
CREATE TABLE resource_expedition_overflow_claims (
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL,
 expedition_id TEXT NOT NULL REFERENCES resource_expedition_overflow(expedition_id) ON DELETE CASCADE,
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),
 PRIMARY KEY(kingdom_id,request_id)
);
