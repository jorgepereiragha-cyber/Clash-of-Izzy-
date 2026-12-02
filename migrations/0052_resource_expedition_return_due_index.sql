-- Optimize bounded per-kingdom return reconciliation; no gameplay or data changes.
CREATE INDEX IF NOT EXISTS idx_expedition_return_due
 ON resource_expeditions(kingdom_id,phase_due_at,id)
 WHERE phase='returning';
