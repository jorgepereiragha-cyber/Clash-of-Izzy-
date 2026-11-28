// Draft server primitive; not registered in the Worker or enabled for players.
// It uses the existing resource_nodes reservation gate so legacy occupy/rally
// operations see the same lock. Completion, return and global capacity integration
// must be implemented before enabling any endpoint.
import {rallyTravelSeconds} from "./rally.js";
import {MAX_MARCH_CAPACITY} from "./march-capacity.js";
const TYPES=["militia","swordsman","spearman","archer","crossbowman","cavalry","knight","mage","catapult","ram","trebuchet"];
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function canonicalExpeditionUnits(raw,capacity){
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||!Number.isSafeInteger(capacity)||capacity<1||capacity>MAX_MARCH_CAPACITY)return null;
 const keys=Object.keys(raw);
 if(!keys.length||keys.some(key=>!TYPES.includes(key)||!Number.isSafeInteger(raw[key])||raw[key]<1))return null;
 const units=Object.fromEntries(TYPES.filter(key=>Object.hasOwn(raw,key)).map(key=>[key,raw[key]]));
 const quantity=Object.values(units).reduce((sum,n)=>sum+n,0);
 return Number.isSafeInteger(quantity)&&quantity<=capacity?{json:JSON.stringify(units),types:keys.length,quantity}:null;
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
  db.prepare(`UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE key=unit_type) AS INTEGER)
   WHERE kingdom_id=? AND tier=1 AND unit_type IN (SELECT key FROM json_each(?))
   AND (SELECT COUNT(*) FROM json_each(?) r JOIN army_units a ON a.kingdom_id=? AND a.tier=1 AND a.unit_type=r.key WHERE a.quantity>=CAST(r.value AS INTEGER))=?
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
export async function advanceResourceExpeditionArrivals(db,{now=Math.floor(Date.now()/1000),limit=10}={}){
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(limit)||limit<1||limit>50)throw new RangeError("Invalid arrival batch");
 const result=await db.prepare(`UPDATE resource_expeditions
 SET phase='gathering',phase_started_at=phase_due_at,phase_due_at=NULL,revision=revision+1
 WHERE phase='outbound' AND id IN (
  SELECT e.id FROM resource_expeditions e JOIN resource_nodes n ON n.id=e.node_id
  WHERE e.phase='outbound' AND e.phase_due_at<=?
    AND n.reserved_by_rally='expedition:'||e.id AND n.occupied_by IS NULL
    AND n.map_x=e.target_x AND n.map_y=e.target_z
  ORDER BY e.phase_due_at,e.id LIMIT ?
 )`).bind(now,limit).run();
 return Number(result?.meta?.changes||0);
}
