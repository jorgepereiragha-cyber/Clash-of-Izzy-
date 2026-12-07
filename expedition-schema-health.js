// Read-only preflight for expedition migrations 0051 and 0052.
// Check index definitions, not only names: a non-unique or differently filtered
// reservation index must not be mistaken for the active-node constraint.
const REQUIRED_INDEXES = {
  idx_resource_expeditions_active_node: "CREATE UNIQUE INDEX idx_resource_expeditions_active_node ON resource_expeditions(node_id) WHERE phase IN ('outbound','gathering')",
  idx_resource_expeditions_due: "CREATE INDEX idx_resource_expeditions_due ON resource_expeditions(phase,phase_due_at,id) WHERE phase IN ('outbound','returning')",
  idx_resource_expeditions_kingdom: "CREATE INDEX idx_resource_expeditions_kingdom ON resource_expeditions(kingdom_id,phase)",
  idx_expedition_return_due: "CREATE INDEX idx_expedition_return_due ON resource_expeditions(kingdom_id,phase_due_at,id) WHERE phase='returning'",
};
function normalizedIndexSql(sql) {
  if (typeof sql !== "string") return null;
  const tokens = sql.match(/'(?:''|[^'])*'|[A-Za-z_][A-Za-z0-9_]*|[^\s]/g);
  if (!tokens) return null;
  return tokens.map(t => t.startsWith("'") ? t : t.toLowerCase()).join(" ")
    .replace(/^create (unique )?index if not exists /, "create $1index ")
    .replace(/ ;$/, "");
}
export async function inspectExpeditionSchema(db) {
  try {
    const result = await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='resource_expeditions'").all();
    const definitions = new Map((result.results || []).map(row => [row.name, row.sql]));
    if (!Object.entries(REQUIRED_INDEXES).every(([name,sql]) =>
      normalizedIndexSql(definitions.get(name)) === normalizedIndexSql(sql))) return false;
    // The table-level UNIQUE(kingdom_id,request_id) is an automatic index.
    // Its absence would invalidate the dispatch idempotency contract.
    const listed = await db.prepare('PRAGMA index_list("resource_expeditions")').all();
    let requestUnique = false;
    for (const index of listed.results || []) {
      if (index.unique !== 1 || index.partial !== 0 || index.origin !== "u" ||
          typeof index.name !== "string" ||
          !/^sqlite_autoindex_resource_expeditions_[0-9]+$/.test(index.name)) continue;
      const info = await db.prepare(`PRAGMA index_info("${index.name}")`).all();
      const columns = [...(info.results || [])].sort((a,b) => a.seqno-b.seqno);
      if (columns.length === 2 && columns[0].seqno === 0 && columns[0].name === "kingdom_id" &&
          columns[1].seqno === 1 && columns[1].name === "request_id") {
        requestUnique = true;
        break;
      }
    }
    if (!requestUnique) return false;
    await db.prepare("SELECT id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision FROM resource_expeditions LIMIT 0").all();
    return true;
  } catch {
    return false;
  }
}

 // Read-only readiness contract for 0053. Table names and columns alone do not
 // prove idempotency: the primary keys must actually enforce unique operations.
export async function inspectExpeditionOverflowSchema(db) {
  try {
    // Fail closed on missing CHECK or foreign-key constraints as well as keys.
    // The canonical DDL below is migration 0053's immutable table contract.
    // An intentionally changed schema requires an explicit readiness update.
    const tableSql = new Map((await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN ('resource_expedition_overflow','resource_expedition_overflow_claims')").all()).results?.map(row => [row.name,row.sql]) || []);
    const canonicalTables = [
      [
        "resource_expedition_overflow",
        "CREATE TABLE resource_expedition_overflow (\n expedition_id TEXT PRIMARY KEY NOT NULL REFERENCES resource_expeditions(id) ON DELETE CASCADE,\n kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n resource TEXT NOT NULL CHECK(resource IN ('food','wood','stone','iron')),\n original_amount INTEGER NOT NULL CHECK(typeof(original_amount)='integer' AND original_amount BETWEEN 1 AND 9007199254740991),\n remaining INTEGER NOT NULL CHECK(typeof(remaining)='integer' AND remaining BETWEEN 0 AND original_amount)\n)"
      ],
      [
        "resource_expedition_overflow_claims",
        "CREATE TABLE resource_expedition_overflow_claims (\n kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n request_id TEXT NOT NULL,\n expedition_id TEXT NOT NULL REFERENCES resource_expedition_overflow(expedition_id) ON DELETE CASCADE,\n amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 9007199254740991),\n PRIMARY KEY(kingdom_id,request_id)\n)"
      ]
    ];
    if (!canonicalTables.every(([name,sql]) => normalizedIndexSql(tableSql.get(name)) === normalizedIndexSql(sql))) return false;
    const specs = [
      ["resource_expedition_overflow", ["expedition_id"], ["expedition_id","kingdom_id","resource","original_amount","remaining"]],
      ["resource_expedition_overflow_claims", ["kingdom_id","request_id"], ["kingdom_id","request_id","expedition_id","amount"]]
    ];
    for (const [table, keys, required] of specs) {
      const rows = (await db.prepare('PRAGMA table_info("' + table + '")').all()).results || [];
      const columns = new Map(rows.map(row => [row.name, row]));
      if (!required.every(name => columns.get(name)?.notnull === 1)) return false;
      const pk = rows.filter(row => row.pk > 0).sort((a,b) => a.pk-b.pk);
      if (pk.length !== keys.length || !keys.every((name,i) => pk[i].name === name && pk[i].pk === i+1)) return false;
    }
    const indexes = (await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='resource_expedition_overflow'").all()).results || [];
    const index = indexes.find(row => row.name === "idx_expedition_overflow_kingdom");
    if (normalizedIndexSql(index?.sql) !== normalizedIndexSql("CREATE INDEX idx_expedition_overflow_kingdom ON resource_expedition_overflow(kingdom_id,expedition_id) WHERE remaining>0")) return false;
    return true;
  } catch {
    return false;
  }
}
