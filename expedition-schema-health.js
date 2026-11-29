// Read-only readiness check for expedition migrations 0051 and 0052.
// Named indexes and accessible columns are a preflight, not a migration history audit.
const REQUIRED_INDEXES = [
  "idx_resource_expeditions_active_node",
  "idx_resource_expeditions_due",
  "idx_resource_expeditions_kingdom",
  "idx_expedition_return_due",
];
export async function inspectExpeditionSchema(db) {
  try {
    const result = await db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='resource_expeditions'").all();
    const names = new Set((result.results || []).map(row => row.name));
    if (!REQUIRED_INDEXES.every(name => names.has(name))) return false;
    await db.prepare("SELECT id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision FROM resource_expeditions LIMIT 0").all();
    return true;
  } catch {
    return false;
  }
}
