import {castleShieldsEnabled} from "./castle-shield.js";
import {castlePvpEligibility,castlePvpAtomicGuard} from "./castle-pvp-policy.js";
import {simulateCastlePvp} from "./game-adapter.js";
import {withExpeditionSlotGuard} from "./resource-expedition-accounting.js";

const REQUEST=/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const PILOT_TAG=/^pvp:(\d+):([\da-f-]{36})$/i;
const RECEIPT="castle_pvp_dispatch";
export const castlePvpMarchesEnabled=env=>castleShieldsEnabled(env)&&env.CASTLE_PVP_MARCHES_ENABLED==="true";
export const isCastlePvpMarch=token=>typeof token==="string"&&PILOT_TAG.test(token);
const errors={
 SELF_ATTACK:"Você não pode atacar seu próprio castelo.", REALM_MISMATCH:"O alvo não está no seu reino.",
 ALLIED_CASTLE:"Castelos aliados não podem ser atacados.", ATTACKER_SHIELDED:"Seu castelo está protegido.",
 DEFENDER_SHIELDED:"O castelo rival está protegido.", CASTLE_NOT_FOUND:"Castelo não encontrado."
};
const fail=(code,status=409,error=errors[code]||"Marcha entre castelos indisponível.")=>({ok:false,status,code,error});
function armyFromPilotMarch(m){
 try{
  const u=JSON.parse(m.units_json);
  if(!u||typeof u!=="object"||Array.isArray(u)||!Object.keys(u).length)return null;
  return Object.entries(u).map(([unit_type,quantity])=>{
   if(!/^[a-z_]{1,40}$/.test(unit_type)||!Number.isSafeInteger(quantity)||quantity<1||quantity>10000)throw Error("Invalid pilot roster");
   return {unit_type,tier:1,quantity};
  });
 }catch{return null;}
}

export async function dispatchCastlePvp(env,{kingdomId,playerId,targetId,requestId,units,maxSlots,startedAt,arrivesAt}){
 if(!castlePvpMarchesEnabled(env))return fail("CASTLE_PVP_DISABLED");
 if(typeof requestId!=="string"||!REQUEST.test(requestId))return fail("INVALID_REQUEST_ID",400,"Identificador de marcha inválido.");
 const requestKey=requestId.toLowerCase();
 const unitsJson=JSON.stringify(Object.fromEntries(Object.entries(units).sort(([a],[b])=>a.localeCompare(b))));
 const unitCount=Object.keys(units).length;
 const receiptQuery="SELECT details_json FROM action_logs WHERE kingdom_id=? AND action_type=? AND json_extract(details_json,'$.requestId')=? LIMIT 1";
 async function receipt(){
  const row=await env.DB.prepare(receiptQuery).bind(kingdomId,RECEIPT,requestKey).first();
  if(!row)return null;
  const payload=JSON.parse(row.details_json);
  if(payload.targetId!==targetId||payload.unitsJson!==unitsJson)return fail("CASTLE_PVP_REQUEST_CONFLICT");
  return {ok:true,duplicate:true};
 }
 const previous=await receipt();if(previous)return previous;
 const eligibility=await castlePvpEligibility(env,kingdomId,targetId);
 if(!eligibility.ok)return fail(eligibility.code,eligibility.status);
 const guard=castlePvpAtomicGuard(env,eligibility);
 const tag="pvp:"+eligibility.defenderId+":"+requestKey;
 const debitSql="UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE key=army_units.unit_type) AS INTEGER) "+
  "WHERE kingdom_id=? AND tier=1 AND unit_type IN(SELECT key FROM json_each(?)) "+
  "AND (SELECT COUNT(*) FROM json_each(?) r JOIN army_units a ON a.kingdom_id=? AND a.tier=1 AND a.unit_type=r.key AND a.quantity>=CAST(r.value AS INTEGER))=? "+
  "AND (SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<? "+
  "AND NOT EXISTS(SELECT 1 FROM action_logs WHERE kingdom_id=? AND action_type=? AND json_extract(details_json,'$.requestId')=?) AND "+guard.sql;
 const result=await env.DB.batch([
  env.DB.prepare(withExpeditionSlotGuard(debitSql,env,"army_units.kingdom_id")).bind(unitsJson,kingdomId,unitsJson,unitsJson,kingdomId,
    unitCount,kingdomId,maxSlots,kingdomId,RECEIPT,requestKey,...guard.args),
  env.DB.prepare("INSERT INTO marches(kingdom_id,target_territory_id,march_type,units_json,status,started_at,arrives_at,resolution_token) "+
    "SELECT ?,?,'attack',?,'marching',?,?,? WHERE changes()=?").bind(kingdomId,targetId,unitsJson,startedAt,arrivesAt,tag,unitCount),
  env.DB.prepare("INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json) SELECT ?,?,?,? WHERE changes()=1")
    .bind(kingdomId,playerId,RECEIPT,JSON.stringify({requestId:requestKey,targetId,unitsJson}))
 ]);
 if(Number(result[1]?.meta?.changes)===1)return {ok:true,duplicate:false};
 return await receipt()||fail("CASTLE_PVP_CHANGED",409,"Alvo, proteção, tropas ou vagas mudaram. Atualize o mapa.");
}

export async function settleCastlePvp(env,m,kingdomId,now=new Date().toISOString()){
 const tag=PILOT_TAG.exec(m.resolution_token||"");
 if(!tag)return false;
 const defenderId=Number(tag[1]);
 const original=armyFromPilotMarch(m);
 if(!original?.length)throw Error("Invalid persisted castle PvP formation");
 const db=env.DB;
 const eligibility=castlePvpMarchesEnabled(env)?await castlePvpEligibility(env,kingdomId,Number(m.target_territory_id)):null;
 const canFight=eligibility?.ok===true&&eligibility.defenderId===defenderId;
 const resolutionId="pvp-done:"+crypto.randomUUID();
 const makeClaim=(status,where="",args=[])=>db.prepare(
  "UPDATE marches SET status=?,resolved_at=?,resolution_token=? WHERE id=? AND kingdom_id=? AND status='marching' "+
  "AND resolution_token=? AND arrives_at<=?"+where).bind(status,now,resolutionId,m.id,kingdomId,m.resolution_token,now,...args);
 const claimed="EXISTS(SELECT 1 FROM marches WHERE id=? AND kingdom_id=? AND resolution_token=?)";
 const claimArgs=[m.id,kingdomId,resolutionId];
 const restore=rows=>db.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity) "+
   "SELECT ?,json_extract(value,'$.unit_type'),json_extract(value,'$.tier'),json_extract(value,'$.survivors') FROM json_each(?) "+
   "WHERE json_extract(value,'$.survivors')>0 AND "+claimed+
   " ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET quantity=quantity+excluded.quantity")
  .bind(kingdomId,JSON.stringify(rows),...claimArgs);
 const notice=(k,type,data)=>db.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE "+claimed)
  .bind(k,type,JSON.stringify(data),...claimArgs);
 async function cancel(reason){
  const writes=await db.batch([makeClaim("cancelled"),restore(original.map(x=>({...x,survivors:x.quantity}))),
   notice(kingdomId,"castle_pvp_cancelled",{marchId:m.id,territoryId:m.target_territory_id,reason})]);
  return Number(writes[0]?.meta?.changes)===1;
 }
 if(!canFight)return cancel(eligibility?.code||"TARGET_CHANGED");
 const result=await db.prepare("SELECT unit_type,tier,quantity FROM army_units WHERE kingdom_id=? AND quantity>0 ORDER BY unit_type,tier").bind(defenderId).all();
 const garrison=result.results||[];
 // Beta pilot: explicit formations only. It does not seize castles, loot, or apply a PvE reward.
 let battle;
 try{battle=simulateCastlePvp({attackerArmy:original,defenderArmy:garrison});}
 catch{return cancel("UNSUPPORTED_GARRISON");}
 const snapshot=JSON.stringify(garrison);
 const guard=castlePvpAtomicGuard(env,eligibility);
 // Match the whole defender roster inside the same transaction; if it changed, retry with fresh data later.
 const snapshotGuard="(SELECT COUNT(*) FROM army_units WHERE kingdom_id=? AND quantity>0)=? AND "+
   "NOT EXISTS(SELECT 1 FROM json_each(?) r WHERE NOT EXISTS(SELECT 1 FROM army_units u WHERE u.kingdom_id=? "+
   "AND u.unit_type=json_extract(r.value,'$.unit_type') AND u.tier=json_extract(r.value,'$.tier') AND u.quantity=json_extract(r.value,'$.quantity')))";
 const defenderLosses=JSON.stringify(battle.defender.filter(x=>x.losses>0));
 const losses={attacker:battle.attacker.reduce((total,x)=>total+x.losses,0),defender:battle.defender.reduce((total,x)=>total+x.losses,0)};
 const winner=battle.winner==="attacker"?kingdomId:battle.winner==="defender"?defenderId:null;
 const summary={marchId:m.id,territoryId:m.target_territory_id,winnerKingdomId:winner,rounds:battle.rounds,losses};
 const writes=await db.batch([
  makeClaim("completed"," AND "+guard.sql+" AND "+snapshotGuard,[...guard.args,defenderId,garrison.length,snapshot,defenderId]),
  db.prepare("UPDATE army_units AS u SET quantity=quantity-(SELECT json_extract(r.value,'$.losses') FROM json_each(?) r "+
    "WHERE json_extract(r.value,'$.unit_type')=u.unit_type AND json_extract(r.value,'$.tier')=u.tier) WHERE kingdom_id=? "+
    "AND EXISTS(SELECT 1 FROM json_each(?) r WHERE json_extract(r.value,'$.unit_type')=u.unit_type AND json_extract(r.value,'$.tier')=u.tier) AND "+claimed)
   .bind(defenderLosses,defenderId,defenderLosses,...claimArgs),
  restore(battle.attacker),
  db.prepare("INSERT INTO battle_reports(attacker_kingdom_id,defender_kingdom_id,territory_id,winner_kingdom_id,battle_type,losses_json,rewards_json) "+
    "SELECT ?,?,?,?,'castle_pvp',?,'{}' WHERE "+claimed).bind(kingdomId,defenderId,m.target_territory_id,winner,JSON.stringify(losses),...claimArgs),
  notice(kingdomId,"castle_pvp_resolved",summary),
  notice(defenderId,"castle_pvp_resolved",summary)
 ]);
 return Number(writes[0]?.meta?.changes)===1;
}
