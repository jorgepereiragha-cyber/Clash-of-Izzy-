// Draft server primitive; not registered in the Worker or enabled for players.
// It uses the existing resource_nodes reservation gate so legacy occupy/rally
// operations see the same lock. Completion, return and global capacity integration
// must be implemented before enabling any endpoint.
import {rallyTravelSeconds} from "./rally.js";
import {parseTroopUnits,troopKeyTypeExpr,troopKeyTierExpr} from "./troop-tiers.js";
import {MAX_MARCH_CAPACITY} from "./march-capacity.js";
import {expeditionHarvestEnabled} from "./resource-expedition-accounting.js";
const TYPES=["militia","swordsman","spearman","archer","crossbowman","cavalry","knight","mage","catapult","ram","trebuchet"];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Formação de expedição por pilha canônica "tipo:tier" (issue #746).
// Chaves planas legadas valem T1; T20 é rejeitado. `types` é o número de
// pilhas, usado como contagem esperada do débito atômico.
export function canonicalExpeditionUnits(raw,capacity){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||!Number.isSafeInteger(capacity)||capacity<1||capacity>MAX_MARCH_CAPACITY)return null;
 const units=parseTroopUnits(raw,{maxPerStack:MAX_MARCH_CAPACITY,maxTotal:capacity});
 if(!units)return null;
 const quantity=Object.values(units).reduce((sum,n)=>sum+n,0);
 return {json:JSON.stringify(units),types:Object.keys(units).length,quantity};
}
export async function dispatchResourceExpedition(db,{kingdomId,nodeId,requestId,units,capacity,maxSlots,marchSpeedPercent=0,now=Math.floor(Date.now()/1000)}={}){
 // All capacity/speed arguments must come from the server, never the request body.
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||typeof nodeId!=="string"||!/^node_\d{3}$/.test(nodeId)||
  typeof requestId!=="string"||!UUID.test(requestId)||!Number.isSafeInteger(maxSlots)||maxSlots<1||
  !Number.isSafeInteger(now)||now<0)return {ok:false,code:"INVALID_DISPATCH"};
 // Canonicalize against the hard ceiling first so a retry can recover its original result
 // even when the hero or research capacity changed after the first dispatch.
 const formation=canonicalExpeditionUnits(units,MAX_MARCH_CAPACITY);
 if(!formation)return {ok:false,code:"INVALID_FORMATION"};
 requestId=requestId.toLowerCase();
 const id=kingdomId+":"+requestId, reservation="expedition:"+id;
 const replay=async()=>{
  const row=await db.prepare("SELECT id,node_id,units_json,phase FROM resource_expeditions WHERE kingdom_id=? AND request_id=?").bind(kingdomId,requestId).first();
  if(!row)return null;
  return row.node_id===nodeId&&row.units_json===formation.json?{ok:true,id:row.id,phase:row.phase,replayed:true}:{ok:false,code:"REQUEST_CONFLICT"};
 };
 const prior=await replay();if(prior)return prior;
 if(!Number.isSafeInteger(capacity)||capacity<1||capacity>MAX_MARCH_CAPACITY||formation.quantity>capacity)return {ok:false,code:"INVALID_FORMATION"};
 const [home,node]=await Promise.all([
  db.prepare("SELECT map_x,map_z FROM kingdoms WHERE id=?").bind(kingdomId).first(),
  db.prepare("SELECT map_x,map_y FROM resource_nodes WHERE id=?").bind(nodeId).first()
 ]);
 if(!home||!node||![home.map_x,home.map_z,node.map_x,node.map_y].every(Number.isSafeInteger))return {ok:false,code:"INVALID_COORDINATES"};
 const travel=rallyTravelSeconds({x:home.map_x,z:home.map_z},{x:node.map_x,z:node.map_y},marchSpeedPercent);
 if(travel===null||!Number.isSafeInteger(now+travel))return {ok:false,code:"INVALID_TRAVEL"};
 const {json,types}=formation;
 const results=await db.batch([
  db.prepare(`UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE ${troopKeyTypeExpr("key")}=unit_type AND ${troopKeyTierExpr("key")}=tier) AS INTEGER)
   WHERE kingdom_id=? AND EXISTS(SELECT 1 FROM json_each(?) req WHERE ${troopKeyTypeExpr("req.key")}=army_units.unit_type AND ${troopKeyTierExpr("req.key")}=army_units.tier)
   AND (SELECT COUNT(*) FROM json_each(?) r JOIN army_units a ON a.kingdom_id=? AND a.tier=${troopKeyTierExpr("r.key")} AND a.unit_type=${troopKeyTypeExpr("r.key")} WHERE a.quantity>=CAST(r.value AS INTEGER))=?
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND map_x=? AND map_z=?)
   AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND map_x=? AND map_y=? AND occupied_by IS NULL AND reserved_by_rally IS NULL)
   AND NOT EXISTS(SELECT 1 FROM resource_expeditions WHERE kingdom_id=? AND request_id=?)
   AND NOT EXISTS(SELECT 1 FROM resource_expeditions WHERE node_id=? AND phase IN ('outbound','gathering'))
   AND ((SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')+
        (SELECT COUNT(*) FROM resource_expeditions WHERE kingdom_id=? AND phase IN ('outbound','gathering','returning')))<?`)
   .bind(json,kingdomId,json,json,kingdomId,types,kingdomId,home.map_x,home.map_z,nodeId,node.map_x,node.map_y,kingdomId,requestId,nodeId,kingdomId,kingdomId,maxSlots),
  db.prepare(`INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at)
   SELECT ?,?,?,?,?,?,?,?,?,'outbound',?,? WHERE changes()=?`)
   .bind(id,kingdomId,nodeId,requestId,json,home.map_x,home.map_z,node.map_x,node.map_y,now,now+travel,types),
  db.prepare("UPDATE resource_nodes SET reserved_by_rally=? WHERE id=? AND occupied_by IS NULL AND reserved_by_rally IS NULL AND changes()=1").bind(reservation,nodeId)
 ]);
 if(Number(results[2]?.meta?.changes)===1)return {ok:true,id,phase:"outbound",replayed:false};
 return await replay()||{ok:false,code:"DISPATCH_BLOCKED"};
}

// Advance only due departures with an intact reservation. The node remains
// reserved until the future collection/return transaction. Missing reservations
// are left for reconciliation, never credited or refunded speculatively.
// Draft only: not wired into a scheduler or public endpoint.
export async function advanceResourceExpeditionArrivals(db,{now=Math.floor(Date.now()/1000),limit=10,kingdomId=null}={}){
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(limit)||limit<1||limit>50||(kingdomId!==null&&(!Number.isSafeInteger(kingdomId)||kingdomId<1)))throw new RangeError("Invalid arrival batch");
 const result=await db.prepare(`UPDATE resource_expeditions
 SET phase='gathering',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
 WHERE phase='outbound' AND id IN (
  SELECT e.id FROM resource_expeditions e JOIN resource_nodes n ON n.id=e.node_id
  WHERE e.phase='outbound' AND e.phase_due_at<=?
    AND (? IS NULL OR e.kingdom_id=?)
    AND n.reserved_by_rally='expedition:'||e.id AND n.occupied_by IS NULL
    AND n.map_x=e.target_x AND n.map_y=e.target_z
  ORDER BY e.phase_due_at,e.id LIMIT ?
 )`).bind(now,kingdomId,kingdomId,limit).run();
 return Number(result?.meta?.changes||0);
}

// Recall before collection. The return duration is computed on the server
// from the persisted route (conservative full route for a mid-march recall).
// No resources are granted and the army stays detached until return settlement.
export async function recallEmptyResourceExpedition(db,{kingdomId,id,now=Math.floor(Date.now()/1000),marchSpeedPercent=0}={}){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||typeof id!=="string"||!Number.isSafeInteger(now)||now<0)return {ok:false,code:"INVALID_RECALL"};
 const row=await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(!row)return {ok:false,code:"NOT_FOUND"};
 if(["returning","completed"].includes(row.phase)&&row.cargo_amount===0)return {ok:true,replayed:true,phase:row.phase};
 if(!["outbound","gathering"].includes(row.phase)||row.cargo_amount!==0||now<row.phase_started_at)return {ok:false,code:"RECALL_BLOCKED"};
 const seconds=rallyTravelSeconds({x:row.target_x,z:row.target_z},{x:row.origin_x,z:row.origin_z},marchSpeedPercent);
 if(!Number.isSafeInteger(seconds)||seconds<1||!Number.isSafeInteger(now+seconds))return {ok:false,code:"INVALID_TRAVEL"};
 const reservation="expedition:"+id;
 const result=await db.batch([
  db.prepare(`UPDATE resource_expeditions SET phase='returning',phase_started_at=?,phase_due_at=?,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase=? AND revision=? AND cargo_amount=0
   AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND occupied_by IS NULL AND reserved_by_rally=?)`)
   .bind(now,now+seconds,id,kingdomId,row.phase,row.revision,row.node_id,reservation),
  db.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id=? AND reserved_by_rally=? AND occupied_by IS NULL AND changes()=1").bind(row.node_id,reservation)
 ]);
 if(Number(result[1]?.meta?.changes)===1)return {ok:true,replayed:false,phase:"returning"};
 // A competing recall may already have released the reservation and committed.
 // Read only this authenticated kingdom's persisted state; never refund twice.
 const current=await db.prepare("SELECT phase,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(current&&["returning","completed"].includes(current.phase)&&current.cargo_amount===0)
  return {ok:true,replayed:true,phase:current.phase};
 return {ok:false,code:"RECALL_BLOCKED"};
}

// Settle only empty returns. Cargo-bearing expeditions require a separate
// transactional resource ledger path. The phase CAS prevents duplicate credits.
export async function settleEmptyResourceExpedition(db,{kingdomId,id,now=Math.floor(Date.now()/1000)}={}){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||typeof id!=="string"||!Number.isSafeInteger(now)||now<0)return {ok:false,code:"INVALID_RETURN"};
 const row=await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(!row)return {ok:false,code:"NOT_FOUND"};
 if(row.phase==="completed"&&row.cargo_amount===0)return {ok:true,replayed:true};
 if(row.phase!=="returning"||row.cargo_amount!==0||!Number.isSafeInteger(row.phase_due_at)||row.phase_due_at>now)return {ok:false,code:"RETURN_BLOCKED"};
 let formation;try{formation=canonicalExpeditionUnits(JSON.parse(row.units_json),MAX_MARCH_CAPACITY)}catch{}
 if(!formation)return {ok:false,code:"INVALID_FORMATION"};
 const result=await db.batch([
  db.prepare(`UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='returning' AND revision=? AND phase_due_at<=? AND cargo_amount=0 AND units_json=?
   AND NOT EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=?)`)
   .bind(id,kingdomId,row.revision,now,row.units_json,row.node_id,"expedition:"+id),
  db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
   SELECT ?,${troopKeyTypeExpr("key")},${troopKeyTierExpr("key")},CAST(value AS INTEGER) FROM json_each(?) WHERE changes()=1
   ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId,formation.json)
 ]);
 if(Number(result[0]?.meta?.changes)===1)return {ok:true,replayed:false};
 // Another authenticated request or the cron may have committed the same return.
 // Confirm the persisted terminal state; never perform another credit.
 const current=await db.prepare("SELECT phase,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(current?.phase==="completed"&&current.cargo_amount===0)return {ok:true,replayed:true};
 return {ok:false,code:"RETURN_BLOCKED"};
}

// Cargo settlement uses only the persisted cargo, never a client-provided amount.
// The D1 batch commits the phase, resource balance, ledger and troops together.
// Until overflow storage is integrated, reject insufficient space atomically rather
// than silently losing cargo to the migration 0025 warehouse triggers.
// Still a draft primitive: no route/scheduler invokes it until full integration.
export async function settleLoadedResourceExpedition(db,{kingdomId,id,now=Math.floor(Date.now()/1000)}={}){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||typeof id!=="string"||!Number.isSafeInteger(now)||now<0)return {ok:false,code:"INVALID_RETURN"};
 const row=await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(!row)return {ok:false,code:"NOT_FOUND"};
 const resource=row.cargo_resource, amount=row.cargo_amount;
 if(!["food","wood","stone","iron"].includes(resource)||!Number.isSafeInteger(amount)||amount<1)return {ok:false,code:"INVALID_CARGO"};
 if(row.phase==="completed")return {ok:true,replayed:true,resource,amount};
 if(row.phase!=="returning"||!Number.isSafeInteger(row.phase_due_at)||row.phase_due_at>now)return {ok:false,code:"RETURN_BLOCKED"};
 let formation;try{formation=canonicalExpeditionUnits(JSON.parse(row.units_json),MAX_MARCH_CAPACITY)}catch{}
 if(!formation)return {ok:false,code:"INVALID_FORMATION"};
 const result=await db.batch([
  db.prepare(`UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='returning' AND revision=? AND phase_due_at<=? AND cargo_resource=? AND cargo_amount=? AND units_json=?
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND typeof(${resource})='integer' AND ${resource}>=0 AND ${resource}<=? AND typeof(${resource}_capacity)='integer' AND ${resource}_capacity>=${resource} AND ${resource}_capacity-${resource}>=?)
   AND NOT EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=?)`)
   .bind(id,kingdomId,row.revision,now,resource,amount,row.units_json,kingdomId,Number.MAX_SAFE_INTEGER-amount,amount,row.node_id,"expedition:"+id),
  db.prepare(`UPDATE kingdoms SET ${resource}=${resource}+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`).bind(amount,kingdomId),
  db.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(kingdomId,resource,amount,"expedition:"+id),
  db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
   SELECT ?,${troopKeyTypeExpr("key")},${troopKeyTierExpr("key")},CAST(value AS INTEGER) FROM json_each(?) WHERE changes()=1
   ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId,formation.json)
 ]);
 if(Number(result[0]?.meta?.changes)===1)return {ok:true,replayed:false,resource,amount};
 // Distinguish a concurrent successful settlement from an actual blocked return.
 // The original cargo must match the persisted terminal state.
 const current=await db.prepare("SELECT phase,cargo_resource,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(current?.phase==="completed"&&current.cargo_resource===resource&&current.cargo_amount===amount)
  return {ok:true,replayed:true,resource,amount};
 return {ok:false,code:"RETURN_BLOCKED"};
}

// Draft manual harvest after arrival, preserving the existing accelerated
// beta node economy. No balance is credited until the loaded return settles.
export async function harvestResourceExpedition(env,{kingdomId,id,now=Math.floor(Date.now()/1000),marchSpeedPercent=0}={}){
 if(!expeditionHarvestEnabled(env))return {ok:false,code:"DISABLED"};
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||typeof id!=="string"||!Number.isSafeInteger(now)||now<0)return {ok:false,code:"INVALID_HARVEST"};
 const db=env.DB;
 const row=await db.prepare("SELECT * FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
 if(!row)return {ok:false,code:"NOT_FOUND"};
 if(["returning","completed"].includes(row.phase)&&row.cargo_amount>0)return {ok:true,replayed:true,resource:row.cargo_resource,amount:row.cargo_amount};
 if(row.phase!=="gathering"||row.cargo_amount!==0||now<row.phase_started_at)return {ok:false,code:"HARVEST_BLOCKED"};
 // A concurrent harvest can commit between the first read and our node read
 // or conditional batch. Report its persisted result without crediting again.
 const replayOrBlocked=async()=>{
  const current=await db.prepare("SELECT phase,cargo_resource,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=?").bind(id,kingdomId).first();
  if(current&&["returning","completed"].includes(current.phase)&&current.cargo_amount>0)
   return {ok:true,replayed:true,resource:current.cargo_resource,amount:current.cargo_amount};
  return {ok:false,code:"HARVEST_BLOCKED"};
 };
 const node=await db.prepare("SELECT * FROM resource_nodes WHERE id=?").bind(row.node_id).first();
 const resources={mine:"iron",forest:"wood",farm:"food",quarry:"stone"};
 if(!node||!Object.hasOwn(resources,node.node_type)||node.reserved_by_rally!=="expedition:"+id||node.occupied_by!==null||node.map_x!==row.target_x||node.map_y!==row.target_z)return await replayOrBlocked();
 const stock=node.current_resources, max=node.max_resources, rate=node.regen_rate, last=node.last_regen;
 if(![stock,max,rate,last].every(Number.isSafeInteger)||stock<0||max<1||stock>max||rate<0||last<0||last>now)return {ok:false,code:"INVALID_STOCK"};
 const regenerated=(now-last)*rate;
 if(!Number.isSafeInteger(regenerated)||!Number.isSafeInteger(stock+Math.floor(regenerated/3600)))return {ok:false,code:"INVALID_STOCK"};
 const available=Math.min(max,stock+Math.floor(regenerated/3600));
 if(available<Math.max(1,Math.floor(max*0.8)))return {ok:false,code:"NOT_READY"};
 const seconds=rallyTravelSeconds({x:row.target_x,z:row.target_z},{x:row.origin_x,z:row.origin_z},marchSpeedPercent);
 if(!Number.isSafeInteger(seconds)||seconds<1||!Number.isSafeInteger(now+seconds))return {ok:false,code:"INVALID_TRAVEL"};
 const resource=resources[node.node_type], amount=5000000, reservation="expedition:"+id;
 const result=await db.batch([
  db.prepare(`UPDATE resource_expeditions SET phase='returning',phase_started_at=?,phase_due_at=?,cargo_resource=?,cargo_amount=?,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='gathering' AND revision=? AND cargo_amount=0
   AND EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=? AND occupied_by IS NULL AND map_x=? AND map_y=?
    AND node_type=? AND current_resources=? AND max_resources=? AND regen_rate=? AND last_regen=?)`)
   .bind(now,now+seconds,resource,amount,id,kingdomId,row.revision,row.node_id,reservation,row.target_x,row.target_z,node.node_type,stock,max,rate,last),
  db.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL,current_resources=0,last_regen=? WHERE id=? AND reserved_by_rally=? AND changes()=1").bind(now,row.node_id,reservation)
 ]);
 return Number(result[1]?.meta?.changes)===1?{ok:true,replayed:false,resource,amount}:await replayOrBlocked();
}

// Recover orphaned outbound/gathering expeditions without collecting resources.
 // CAS the expedition and release only its own reservation in one D1 batch.
async function recoverOrphanedResourceExpedition(db,row,now){
 const seconds=rallyTravelSeconds({x:row.target_x,z:row.target_z},{x:row.origin_x,z:row.origin_z});
 if(!Number.isSafeInteger(seconds)||seconds<1||!Number.isSafeInteger(now+seconds))return false;
 const result=await db.batch([
  db.prepare(`UPDATE resource_expeditions SET phase='returning',phase_started_at=?,phase_due_at=?,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase=? AND revision=? AND cargo_amount=0
   AND phase_started_at<=? AND (phase='gathering' OR phase_due_at<=?)
   AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=resource_expeditions.node_id
    AND n.reserved_by_rally='expedition:'||resource_expeditions.id AND n.occupied_by IS NULL
    AND n.map_x=resource_expeditions.target_x AND n.map_y=resource_expeditions.target_z)`)
   .bind(now,now+seconds,row.id,row.kingdom_id,row.phase,row.revision,now,now),
  db.prepare("UPDATE resource_nodes SET reserved_by_rally=NULL WHERE id=? AND reserved_by_rally=? AND changes()=1")
   .bind(row.node_id,"expedition:"+row.id)
 ]);
 return Number(result[0]?.meta?.changes)===1;
}

// Bounded, realm-scoped reconciliation for an authenticated state read.
// Not called by any route or cron until the shared capacity and feature gates
// are integrated. A failed settlement leaves the original phase intact.
export async function reconcileKingdomResourceExpeditions(db,{kingdomId,now=Math.floor(Date.now()/1000),limit=5,settleLoaded=settleLoadedResourceExpedition}={}){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(limit)||limit<1||limit>10)throw new RangeError("Invalid expedition reconciliation batch");
 const arrivals=await advanceResourceExpeditionArrivals(db,{kingdomId,now,limit});
 const remaining=limit-arrivals;
 const summary={arrivals,completed:0,recovered:0,deferred:0,errors:0};
 if(remaining<=0)return summary;
 const due=await db.prepare("SELECT id,cargo_amount FROM resource_expeditions WHERE kingdom_id=? AND phase='returning' AND phase_due_at<=? ORDER BY phase_due_at,id LIMIT ?").bind(kingdomId,now,remaining).all();
 for(const row of due.results||[]){
  try{
   const settle=row.cargo_amount===0?settleEmptyResourceExpedition:settleLoaded;
   const result=await settle(db,{kingdomId,id:row.id,now});
   if(result.ok){if(!result.replayed)summary.completed++;}
   else summary.deferred++;
  }catch{summary.errors++;}
 }
 const orphanBudget=remaining-(due.results||[]).length;
 if(orphanBudget>0){
  const orphans=await db.prepare(`SELECT e.* FROM resource_expeditions e WHERE e.kingdom_id=? AND e.cargo_amount=0
   AND e.phase_started_at<=? AND (e.phase='gathering' OR (e.phase='outbound' AND e.phase_due_at<=?))
   AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=e.node_id AND n.reserved_by_rally='expedition:'||e.id
    AND n.occupied_by IS NULL AND n.map_x=e.target_x AND n.map_y=e.target_z)
   ORDER BY COALESCE(e.phase_due_at,e.phase_started_at),e.id LIMIT ?`).bind(kingdomId,now,now,orphanBudget).all();
  for(const row of orphans.results||[]){
   try{if(await recoverOrphanedResourceExpedition(db,row,now))summary.recovered++;else summary.deferred++;}
   catch{summary.errors++;}
  }
 }
 return summary;
}

// Read model for the future authenticated map/panel. Coordinates are absolute;
// returning journeys reverse the route. Never expose another kingdom's request
// keys, reservation tokens or troop composition through a public world snapshot.
export async function listKingdomResourceExpeditions(db,{kingdomId,limit=10}={}){
 if(!Number.isSafeInteger(kingdomId)||kingdomId<1||!Number.isSafeInteger(limit)||limit<1||limit>20)throw new RangeError("Invalid expedition list");
 const rows=await db.prepare(`SELECT id,node_id,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at,cargo_resource,cargo_amount,revision
  FROM resource_expeditions WHERE kingdom_id=? AND phase IN ('outbound','gathering','returning')
  ORDER BY phase_started_at,id LIMIT ?`).bind(kingdomId,limit).all();
 return (rows.results||[]).map(r=>{
  const home={x:r.origin_x,z:r.origin_z},node={x:r.target_x,z:r.target_z};
  const returning=r.phase==="returning",gathering=r.phase==="gathering";
  return {id:r.id,nodeId:r.node_id,phase:r.phase,origin:returning||gathering?node:home,destination:returning?home:node,
   startedAt:r.phase_started_at,dueAt:r.phase_due_at,cargoResource:r.cargo_resource,cargoAmount:r.cargo_amount,revision:r.revision};
 });
}

// Bounded recovery for scheduled invocations. Closed beta does not configure cron;
// the authenticated state/list requests are the primary progress mechanism there.
// A failed kingdom cannot abort reconciliation of the remaining selected kingdoms.
export async function reconcileDueResourceExpeditions(db,{now=Math.floor(Date.now()/1000),kingdomLimit=2,perKingdom=3,settleLoaded=settleLoadedResourceExpedition}={}){
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(kingdomLimit)||kingdomLimit<1||kingdomLimit>5||!Number.isSafeInteger(perKingdom)||perKingdom<1||perKingdom>5)throw new RangeError("Invalid scheduled expedition batch");
 const due=await db.prepare(`SELECT e.kingdom_id,MIN(COALESCE(e.phase_due_at,e.phase_started_at)) AS due_at FROM resource_expeditions e
 WHERE (e.phase IN ('outbound','returning') AND e.phase_due_at<=?)
 OR (e.phase='gathering' AND e.phase_started_at<=? AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.id=e.node_id AND n.reserved_by_rally='expedition:'||e.id AND n.occupied_by IS NULL AND n.map_x=e.target_x AND n.map_y=e.target_z))
 GROUP BY e.kingdom_id ORDER BY due_at,e.kingdom_id LIMIT ?`).bind(now,now,kingdomLimit).all();
 const total={kingdoms:0,arrivals:0,completed:0,recovered:0,deferred:0,errors:0};
 for(const row of due.results||[]){
  total.kingdoms++;
  try{const result=await reconcileKingdomResourceExpeditions(db,{kingdomId:row.kingdom_id,now,limit:perKingdom,settleLoaded});for(const key of ["arrivals","completed","recovered","deferred","errors"])total[key]+=result[key];}
  catch{total.errors++;}
 }
 return total;
}
