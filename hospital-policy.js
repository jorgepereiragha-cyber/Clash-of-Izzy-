// Beta-only hospital policy, using the existing wounded column.
export const hospitalEnabled=env=>env.ENVIRONMENT==="beta"&&env.GAME_4X_SYSTEMS_ENABLED==="true";
export const hospitalHealWritesEnabled=env=>hospitalEnabled(env)&&env.INVITE_ONLY==="true"&&env.HOSPITAL_IDEMPOTENT_WRITES_ENABLED==="true";
export const HOSPITAL_PER_LEVEL=100;
export const HOSPITAL_HEAL_MAX=100;
export function recoverableLosses(sent,survived){
 if(!Number.isSafeInteger(sent)||!Number.isSafeInteger(survived)||sent<0||survived<0||survived>sent)return 0;
 return Math.floor((sent-survived)/2);
}
export function hospitalHealCost(quantity,trainingFood){
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>HOSPITAL_HEAL_MAX||!Number.isSafeInteger(trainingFood)||trainingFood<1)return null;
 return quantity*Math.ceil(trainingFood/2);
}
// Guard is the unique march resolution token; capacity is checked at write time,
// after any earlier type in this same batch. No additional casualties are created.
export function hospitalAdmission(db,kingdomId,unit,quantity,guard,guardArgs,tier=1){
 if(!Number.isSafeInteger(tier)||tier<1||tier>19)throw Error("Nível de tropa inválido.");
 return db.prepare("INSERT INTO army_units(kingdom_id,unit_type,tier,quantity,wounded) SELECT ?,?,?,0,MIN(?,MAX(0,COALESCE((SELECT level*(?+2*MIN(10,MAX(0,COALESCE((SELECT level FROM research WHERE kingdom_id=kingdom_buildings.kingdom_id AND research_key='military_medicine'),0)))) FROM kingdom_buildings WHERE kingdom_id=? AND building_type='hospital'),0)-(SELECT COALESCE(SUM(wounded),0) FROM army_units WHERE kingdom_id=?))) WHERE "+guard+" ON CONFLICT(kingdom_id,unit_type,tier) DO UPDATE SET wounded=wounded+excluded.wounded").bind(kingdomId,unit,tier,quantity,HOSPITAL_PER_LEVEL,kingdomId,kingdomId,...guardArgs);
}


// Candidate receipt contract. Requires a separately authorized schema migration
// and cutover before enabling writes. Retain committed keys for safe replays.
export const receiptSchema = `
CREATE TABLE hospital_heal_idempotency (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id),
  request_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL CHECK(length(payload_hash)=64),
  result_json TEXT NOT NULL CHECK(json_valid(result_json)),
  attempt_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(kingdom_id,request_id)
);`;
const healUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const healGuard = `EXISTS(SELECT 1 FROM hospital_heal_idempotency
  WHERE kingdom_id=? AND request_id=? AND attempt_token=?)`;

// Call only after existing authorization and beta gate. Unit and food are
// server validated. T19 remains unavailable until all consumers are ready.
export async function healOnce(db,{kingdomId,requestId,unit,tier,quantity,expected,food}) {
  if(!Number.isSafeInteger(kingdomId)||kingdomId<1||typeof requestId!=="string"||!healUuid.test(requestId)||
    typeof unit!=="string"||!unit||!Number.isSafeInteger(tier)||tier<1||tier>10||
    !Number.isSafeInteger(quantity)||quantity<1||quantity>100||
    !Number.isSafeInteger(expected)||expected<quantity||
    !Number.isSafeInteger(food)||food<1) return {status:400,code:"INVALID_HEAL"};
  requestId=requestId.toLowerCase();
  const payload=JSON.stringify({unit,tier,quantity,expected});
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload));
  const payloadHash=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
  const result=JSON.stringify({unit,tier,quantity,food});
  const token=crypto.randomUUID();
  const g=[kingdomId,requestId,token];
  const stmt=(sql,...args)=>db.prepare(sql).bind(...args);
  // A zero-row update is not an SQL error; abort on a missed write after
  // receipt admission. Never complete the receipt in a separate transaction.
  const check=()=>stmt(`SELECT CASE WHEN ${healGuard} AND changes()<>1
    THEN abs(-9223372036854775808) ELSE 1 END AS verified`,...g);
  const batch=await db.batch([
    stmt(`INSERT INTO hospital_heal_idempotency(kingdom_id,request_id,payload_hash,result_json,attempt_token)
      SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM kingdoms WHERE id=? AND food>=?)
      AND EXISTS(SELECT 1 FROM kingdom_buildings WHERE kingdom_id=? AND building_type='hospital' AND level>=1)
      AND EXISTS(SELECT 1 FROM army_units WHERE kingdom_id=? AND unit_type=? AND tier=? AND wounded=? AND wounded>=?)
      ON CONFLICT(kingdom_id,request_id) DO NOTHING`,
      kingdomId,requestId,payloadHash,result,token,kingdomId,food,kingdomId,kingdomId,unit,tier,expected,quantity),
    stmt(`UPDATE kingdoms SET food=food-? WHERE id=? AND food>=? AND ${healGuard}`,food,kingdomId,food,...g),
    check(),
    stmt(`UPDATE army_units SET wounded=wounded-?,quantity=quantity+? WHERE kingdom_id=? AND unit_type=? AND tier=? AND wounded=? AND wounded>=? AND ${healGuard}`,
      quantity,quantity,kingdomId,unit,tier,expected,quantity,...g),
    check(),
    stmt(`INSERT INTO kingdom_events(kingdom_id,event_type,payload_json)
      SELECT ?,'hospital_healed',? WHERE ${healGuard}`,kingdomId,result,...g),
    check(),
    stmt(`SELECT payload_hash,result_json,attempt_token,strftime('%Y-%m-%dT%H:%M:%SZ',created_at) AS completed_at,created_at<=datetime('now','-30 days') AS expired
      FROM hospital_heal_idempotency WHERE kingdom_id=? AND request_id=?`,kingdomId,requestId)
  ]);
  if(batch.some(row=>row.success!==true))throw Error("D1 heal batch failed");
  const prior=batch.at(-1).results?.[0];
  if(!prior)return {status:409,code:"HEAL_STATE_CHANGED"};
  // Expiration is terminal even for a different valid payload. The key stays occupied.
  if(prior.expired)return {status:410,code:"HEAL_RECEIPT_EXPIRED",completed_at:prior.completed_at};
  if(prior.payload_hash!==payloadHash)return {status:409,code:"IDEMPOTENCY_PAYLOAD_MISMATCH"};
  return {status:200,replay:prior.attempt_token!==token,receipt:JSON.parse(prior.result_json)};
}
