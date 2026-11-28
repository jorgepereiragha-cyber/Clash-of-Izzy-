-- Foundation for individual resource expeditions; no dispatch or credit is enabled.
-- Existing resource_nodes and rallies remain authoritative until the integration is complete.
CREATE TABLE resource_expeditions (
  id TEXT PRIMARY KEY NOT NULL,
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  node_id TEXT NOT NULL REFERENCES resource_nodes(id),
  request_id TEXT NOT NULL,
  units_json TEXT NOT NULL CHECK (json_valid(units_json) AND json_type(units_json)='object'),
  origin_x INTEGER NOT NULL,
  origin_z INTEGER NOT NULL,
  target_x INTEGER NOT NULL,
  target_z INTEGER NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('outbound','gathering','returning','completed','cancelled')),
  phase_started_at INTEGER NOT NULL CHECK (phase_started_at>=0),
  phase_due_at INTEGER,
  cargo_resource TEXT CHECK (cargo_resource IN ('food','wood','stone','iron')),
  cargo_amount INTEGER NOT NULL DEFAULT 0 CHECK (cargo_amount>=0),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0),
  UNIQUE (kingdom_id,request_id),
  CHECK ((phase IN ('outbound','returning') AND phase_due_at IS NOT NULL AND phase_due_at>phase_started_at)
    OR (phase IN ('gathering','completed','cancelled') AND phase_due_at IS NULL)),
  CHECK ((cargo_amount=0 AND cargo_resource IS NULL) OR
    (cargo_amount>0 AND cargo_resource IS NOT NULL AND phase IN ('returning','completed')))
);
-- Returning troops no longer occupy the node. This index only protects against
-- duplicate reservations by the future individual expedition subsystem.
CREATE UNIQUE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id)
  WHERE phase IN ('outbound','gathering');
CREATE INDEX idx_resource_expeditions_due ON resource_expeditions(phase,phase_due_at,id)
  WHERE phase IN ('outbound','returning');
CREATE INDEX idx_resource_expeditions_kingdom ON resource_expeditions(kingdom_id,phase);
