// The draft accounting switch is independent of new dispatch permission.
// Once real expeditions exist, accounting must remain enabled until they settle.
// Disabled environments never reference migration 0051, preserving legacy schemas.
export function expeditionAccountingEnabled(env){
 return env?.ENVIRONMENT==="beta"&&env.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED==="true";
}
const ACTIVE="('outbound','gathering','returning')";
function column(name){
 if(!["kingdoms.id","army_units.kingdom_id","?"].includes(name))throw new RangeError("Invalid expedition accounting correlation");
 return name;
}
export function expeditionSlotSuffix(env,kingdomColumn){
 if(!expeditionAccountingEnabled(env))return "";
 return "+(SELECT COUNT(*) FROM resource_expeditions e WHERE e.kingdom_id="+column(kingdomColumn)+" AND e.phase IN "+ACTIVE+")";
}
export function expeditionTroopSuffix(env,kingdomColumn){
 if(!expeditionAccountingEnabled(env))return "";
 return "+(SELECT COALESCE(SUM(CAST(j.value AS INTEGER)),0) FROM resource_expeditions e,json_each(e.units_json) j WHERE e.kingdom_id="+column(kingdomColumn)+" AND e.phase IN "+ACTIVE+")";
}

// Preserve the legacy debit SQL unless accounting is enabled.
export function withExpeditionSlotGuard(sql,env,kingdomColumn){
 if(!expeditionAccountingEnabled(env))return sql;
 const predicate="(SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<?";
 if(sql.split(predicate).length!==2)throw new Error("Missing or ambiguous legacy march slot guard");
 return sql.replace(predicate,"("+predicate.slice(0,-2)+expeditionSlotSuffix(env,kingdomColumn)+")<?");
}

export function expeditionDispatchEnabled(env){
 return expeditionAccountingEnabled(env)&&env.GAME_4X_SYSTEMS_ENABLED==="true"&&env.BETA_GATHERING_5M_ENABLED==="true"&&env.BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED==="true";
}

// Read-only readiness contract for migration 0051. A table alone is not enough:
// the partial unique index prevents two expeditions from reserving one node.
export async function expeditionSchemaReady(db){
 const expected={
  idx_resource_expeditions_active_node:"createuniqueindexidx_resource_expeditions_active_nodeonresource_expeditions(node_id)wherephasein('outbound','gathering')",
  idx_resource_expeditions_due:"createindexidx_resource_expeditions_dueonresource_expeditions(phase,phase_due_at,id)wherephasein('outbound','returning')",
  idx_resource_expeditions_kingdom:"createindexidx_resource_expeditions_kingdomonresource_expeditions(kingdom_id,phase)"
 };
 const rows=await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='index' AND tbl_name='resource_expeditions'").all();
 const found=new Map((rows.results||[]).map(row=>[row.name,String(row.sql||"").split(/('(?:''|[^'])*')/g).map((part,i)=>i%2?part:part.toLowerCase().replace(/\s+/g,"")).join("").replace(/;$/,"")]));
 if(!Object.entries(expected).every(([name,sql])=>found.get(name)===sql))return false;
 await db.prepare("SELECT id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision FROM resource_expeditions LIMIT 0").all();
 return true;
}

// Protected storage is beta-only; never inherit production or preview flags.
export function expeditionOverflowAccessEnabled(env){
 return expeditionAccountingEnabled(env)&&env.BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED==="true";
}
export function expeditionOverflowSettlementEnabled(env){
 return expeditionOverflowAccessEnabled(env)&&env.BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED==="true";
}
