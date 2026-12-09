// Server-only protected storage; automatic settlement remains opt-in.
import {expeditionOverflowSettlementEnabled} from "./resource-expedition-accounting.js";
import {canonicalExpeditionUnits,settleLoadedResourceExpedition} from "./resource-expeditions.js";
import {troopKeyTypeExpr,troopKeyTierExpr} from "./troop-tiers.js";
import {MAX_MARCH_CAPACITY} from "./march-capacity.js";
const RESOURCE=new Set(["food","wood","stone","iron"]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const changes=r=>Number(r?.meta?.changes||0);
const validId=id=>typeof id==="string"&&id.length>0&&id.length<=128;

// If the whole cargo cannot fit, preserve the whole shipment separately.
// The existing normal settlement remains the preferred path when it fits.
export async function settleExpeditionOverflow(db,{kingdomId,id,now=Math.floor(Date.now()/1000)}={}){
 if(!positive(kingdomId)||!validId(id)||!Number.isSafeInteger(now)||now<0)return {ok:false,code:"INVALID_RETURN"};
 const read=()=>db.prepare("SELECT * FROM resource_expeditions WHERE kingdom_id=? AND id=?").bind(kingdomId,id).first();
 const replay=async()=>{const entry=await db.prepare("SELECT resource,original_amount FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=?").bind(kingdomId,id).first();
  return entry?{ok:true,replayed:true,resource:entry.resource,amount:entry.original_amount}:null;};
 const row=await read();
 if(!row)return {ok:false,code:"NOT_FOUND"};
 if(row.phase==="completed")return await replay()||{ok:false,code:"RETURN_BLOCKED"};
 const resource=row.cargo_resource,amount=row.cargo_amount;
 if(row.phase!=="returning"||!RESOURCE.has(resource)||!positive(amount)||!Number.isSafeInteger(row.phase_due_at)||row.phase_due_at>now)return {ok:false,code:"RETURN_BLOCKED"};
 let formation;try{formation=canonicalExpeditionUnits(JSON.parse(row.units_json),MAX_MARCH_CAPACITY)}catch{}
 if(!formation)return {ok:false,code:"INVALID_FORMATION"};
 const result=await db.batch([
  db.prepare(`UPDATE resource_expeditions SET phase='completed',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
   WHERE id=? AND kingdom_id=? AND phase='returning' AND revision=? AND phase_due_at<=? AND cargo_resource=? AND cargo_amount=? AND units_json=?
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND typeof(${resource})='integer' AND ${resource}>=0 AND typeof(${resource}_capacity)='integer' AND ${resource}_capacity>=${resource} AND ${resource}_capacity-${resource}<?)
   AND NOT EXISTS(SELECT 1 FROM resource_nodes WHERE id=? AND reserved_by_rally=?)`)
   .bind(id,kingdomId,row.revision,now,resource,amount,row.units_json,kingdomId,amount,row.node_id,"expedition:"+id),
  db.prepare("INSERT INTO resource_expedition_overflow(expedition_id,kingdom_id,resource,original_amount,remaining) SELECT id,kingdom_id,cargo_resource,cargo_amount,cargo_amount FROM resource_expeditions WHERE id=? AND kingdom_id=? AND changes()=1").bind(id,kingdomId),
  db.prepare(`INSERT INTO army_units(kingdom_id,unit_type,tier,quantity)
   SELECT ?,${troopKeyTypeExpr("key")},${troopKeyTierExpr("key")},CAST(value AS INTEGER) FROM json_each(?) WHERE changes()=1
   ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity`).bind(kingdomId,formation.json)
 ]);
 if(changes(result[0])===1)return {ok:true,replayed:false,resource,amount};
 return await replay()||{ok:false,code:"RETURN_BLOCKED"};
}

// Explicit, idempotent partial transfer into a normal warehouse. Request IDs
// are scoped to authenticated kingdoms. The resource is selected by the server.
export async function claimExpeditionOverflow(db,{kingdomId,id,requestId,amount}={}){
 if(!positive(kingdomId)||!validId(id)||typeof requestId!=="string"||!UUID.test(requestId)||!positive(amount))return {ok:false,code:"INVALID_CLAIM"};
 requestId=requestId.toLowerCase();
 const replay=async()=>{const row=await db.prepare("SELECT expedition_id,amount FROM resource_expedition_overflow_claims WHERE kingdom_id=? AND request_id=?").bind(kingdomId,requestId).first();
  if(!row)return null;
  return row.expedition_id===id&&row.amount===amount?{ok:true,replayed:true,amount}:{ok:false,code:"REQUEST_CONFLICT"};};
 const prior=await replay();if(prior)return prior;
 const entry=await db.prepare("SELECT resource FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=?").bind(kingdomId,id).first();
 if(!entry||!RESOURCE.has(entry.resource))return {ok:false,code:"NOT_FOUND"};
 const resource=entry.resource;
 const result=await db.batch([
  db.prepare(`INSERT INTO resource_expedition_overflow_claims(kingdom_id,request_id,expedition_id,amount)
   SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM resource_expedition_overflow_claims WHERE kingdom_id=? AND request_id=?)
   AND EXISTS(SELECT 1 FROM resource_expedition_overflow WHERE kingdom_id=? AND expedition_id=? AND resource=? AND remaining>=?)
   AND EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND typeof(${resource})='integer' AND ${resource}>=0 AND ${resource}<=? AND typeof(${resource}_capacity)='integer' AND ${resource}_capacity>=${resource} AND ${resource}_capacity-${resource}>=?)`)
   .bind(kingdomId,requestId,id,amount,kingdomId,requestId,kingdomId,id,resource,amount,kingdomId,Number.MAX_SAFE_INTEGER-amount,amount),
  db.prepare("UPDATE resource_expedition_overflow SET remaining=remaining-? WHERE kingdom_id=? AND expedition_id=? AND changes()=1").bind(amount,kingdomId,id),
  db.prepare(`UPDATE kingdoms SET ${resource}=${resource}+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`).bind(amount,kingdomId),
  db.prepare("INSERT INTO resource_ledger(kingdom_id,resource,amount,reason) SELECT ?,?,?,? WHERE changes()=1").bind(kingdomId,resource,amount,"expedition-overflow:"+id+":"+requestId)
 ]);
 if(changes(result[0])===1)return {ok:true,replayed:false,amount};
 // Resolve the terminal refusal and idempotent replay in one database snapshot.
 // Remaining cargo only decreases, so an insufficient deposit cannot later
 // satisfy this exact amount. Never clear the client operation on a temporary
 // capacity refusal or on an ambiguous transport error.
 const final=await db.prepare(`SELECT c.expedition_id AS claimed_id,c.amount AS claimed_amount,o.remaining
  FROM (SELECT 1) AS anchor
  LEFT JOIN resource_expedition_overflow_claims c ON c.kingdom_id=? AND c.request_id=?
  LEFT JOIN resource_expedition_overflow o ON o.kingdom_id=? AND o.expedition_id=?`)
  .bind(kingdomId,requestId,kingdomId,id).first();
 if(final?.claimed_id!=null)return final.claimed_id===id&&final.claimed_amount===amount?{ok:true,replayed:true,amount}:{ok:false,code:"REQUEST_CONFLICT"};
 if(Number.isSafeInteger(final?.remaining)&&final.remaining<amount)return {ok:false,code:"CLAIM_EXHAUSTED"};
 return {ok:false,code:"CLAIM_BLOCKED"};
}

// Private, bounded keyset pagination. Fully claimed rows remain for replay but
// are not returned in the inventory. No other kingdom's data is exposed.
export async function listExpeditionOverflow(db,{kingdomId,after="",limit=20}={}){
 if(!positive(kingdomId)||typeof after!=="string"||after.length>128||!positive(limit)||limit>50)throw new RangeError("Invalid overflow list");
 const result=await db.prepare("SELECT expedition_id,resource,original_amount,remaining FROM resource_expedition_overflow WHERE kingdom_id=? AND remaining>0 AND expedition_id>? ORDER BY expedition_id LIMIT ?").bind(kingdomId,after,limit+1).all();
 const rows=result.results||[];
 const entries=rows.slice(0,limit).map(row=>({id:row.expedition_id,resource:row.resource,amount:row.original_amount,remaining:row.remaining}));
 return {entries,nextCursor:rows.length>limit?entries[entries.length-1].id:null};
}

// Standard settlement always has priority. A failed transaction is never
// converted into an overflow credit: only a clean conditional refusal can
// enter the independently guarded overflow transaction.
export function loadedSettlementForEnvironment(env){
 if(!expeditionOverflowSettlementEnabled(env))return settleLoadedResourceExpedition;
 return async (db,args)=>{
  const direct=await settleLoadedResourceExpedition(db,args);
  if(direct.ok||direct.code!=="RETURN_BLOCKED")return direct;
  const overflow=await settleExpeditionOverflow(db,args);
  return overflow.ok?overflow:direct;
 };
}
