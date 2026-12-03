-- Additive receipt storage. No runtime flag or data is changed.
CREATE TABLE hospital_heal_idempotency (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id),
  request_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL CHECK(length(payload_hash)=64),
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  attempt_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(kingdom_id,request_id)
);
