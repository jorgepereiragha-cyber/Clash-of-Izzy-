CREATE TABLE valen_hunt (
  id TEXT PRIMARY KEY,
  hp INTEGER NOT NULL CHECK (hp BETWEEN 0 AND 120),
  participants TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(participants))
);
--> statement-breakpoint
CREATE TABLE valen_reward (
  hunt_id TEXT NOT NULL REFERENCES valen_hunt(id),
  actor TEXT NOT NULL,
  awarded_at INTEGER NOT NULL,
  PRIMARY KEY (hunt_id, actor)
);
