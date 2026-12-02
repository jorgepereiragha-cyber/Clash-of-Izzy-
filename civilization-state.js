import {CIVILIZATIONS,CIVILIZATION_CHANGE_ITEM,CIVILIZATION_COOLDOWN_SECONDS,civilizationSciencePreview} from "./civilization-catalog.js";
export const civilizationSelectionEnabled=env=>env?.ENVIRONMENT==="beta"&&env?.BETA_CIVILIZATION_SELECTION_ENABLED==="true";
const idleSQL=`NOT EXISTS(SELECT 1 FROM marches WHERE kingdom_id=? AND status='marching')
 AND NOT EXISTS(SELECT 1 FROM resource_expeditions WHERE kingdom_id=? AND phase IN ('outbound','gathering','returning'))
 AND NOT EXISTS(SELECT 1 FROM rallies r WHERE r.status IN ('gathering','marching') AND (r.leader_kingdom_id=? OR EXISTS(SELECT 1 FROM rally_reinforcements rr WHERE rr.rally_id=r.id AND rr.kingdom_id=?)))
 AND NOT EXISTS(SELECT 1 FROM resource_nodes n WHERE n.occupied_by IS NOT NULL AND (n.occupied_by=? OR EXISTS(SELECT 1 FROM json_each(n.garrison_json,'$.owners') o WHERE o.key=CAST(CAST(? AS INTEGER) AS TEXT))))`;
const idleArgs=kingdomId=>Array(6).fill(kingdomId);
export async function readCivilizationState(db,kingdomId,now=Math.floor(Date.now()/1000)){
 const [selected,progress,item,idle]=await Promise.all([
  db.prepare("SELECT civilization_id,changed_at,revision FROM kingdom_civilization WHERE kingdom_id=?").bind(kingdomId).first(),
  db.prepare("SELECT civilization_id,popularity FROM civilization_progress WHERE kingdom_id=?").bind(kingdomId).all(),
  db.prepare("SELECT quantity FROM inventory_items WHERE kingdom_id=? AND item_key=?").bind(kingdomId,CIVILIZATION_CHANGE_ITEM).first(),
  db.prepare("SELECT "+idleSQL+" AS idle").bind(...idleArgs(kingdomId)).first()
 ]);
 return {selected:selected?.civilization_id||null,revision:selected?.revision||0,decrees:Math.max(0,Number(item?.quantity)||0),idle:Number(idle?.idle)===1,
  nextChangeAt:selected?selected.changed_at+CIVILIZATION_COOLDOWN_SECONDS:0,serverTime:now,liveCombatEnabled:false,
  civilizations:CIVILIZATIONS.map(c=>({...c,popularity:progress.results?.find(r=>r.civilization_id===c.id)?.popularity||0,science:civilizationSciencePreview(c.id)}))};
}
export async function selectCivilization(db,kingdomId,body,now=Math.floor(Date.now()/1000)){
 const id=body?.civilizationId,revision=body?.expectedRevision;
 if(!CIVILIZATIONS.some(c=>c.id===id)||!Number.isSafeInteger(revision)||revision<0||body.confirm!==true)return {ok:false,status:400,error:"Escolha e confirme uma civilização válida."};
 const idle=idleArgs(kingdomId);
 if(revision===0){
  const result=await db.batch([
   db.prepare("INSERT INTO kingdom_civilization(kingdom_id,civilization_id,changed_at,revision) SELECT ?,?,?,1 WHERE "+idleSQL+" ON CONFLICT(kingdom_id) DO NOTHING").bind(kingdomId,id,now,...idle),
   db.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(kingdomId,"civilization_selected",JSON.stringify({civilizationId:id}))
  ]);
  return result[0]?.meta?.changes===1?{ok:true}:{ok:false,status:409,error:"Seleção já realizada ou operação militar ativa. Sincronize o reino."};
 }
 // Atomic batch. The previous revision is a CAS; the update authorizes exactly one debit.
 const old=await db.prepare("SELECT civilization_id,revision FROM kingdom_civilization WHERE kingdom_id=?").bind(kingdomId).first();
 if(!old||old.revision!==revision||old.civilization_id===id)return {ok:false,status:409,error:"Civilização atual ou revisão inválida. Sincronize o reino."};
 const result=await db.batch([
  db.prepare("UPDATE kingdom_civilization SET civilization_id=?,changed_at=?,revision=revision+1 WHERE kingdom_id=? AND revision=? AND civilization_id=? AND changed_at<=? AND "+idleSQL+" AND EXISTS(SELECT 1 FROM inventory_items WHERE kingdom_id=? AND item_key=? AND quantity>=1)").bind(id,now,kingdomId,revision,old.civilization_id,now-CIVILIZATION_COOLDOWN_SECONDS,...idle,kingdomId,CIVILIZATION_CHANGE_ITEM),
  db.prepare("UPDATE inventory_items SET quantity=quantity-1 WHERE kingdom_id=? AND item_key=? AND quantity>=1 AND changes()=1").bind(kingdomId,CIVILIZATION_CHANGE_ITEM),
  db.prepare("INSERT INTO kingdom_events(kingdom_id,event_type,payload_json) SELECT ?,?,? WHERE changes()=1").bind(kingdomId,"civilization_changed",JSON.stringify({from:old.civilization_id,to:id,decree:1}))
 ]);
 return result[0]?.meta?.changes===1?{ok:true}:{ok:false,status:409,error:"Troca indisponível: decreto, intervalo de sete dias, revisão ou operação militar ativa."};
}

// Check the actual canonical five-civilization schema after 0055, not merely the table names.
const civilizationTableContract = [
  [
    "kingdom_civilization",
    "CREATE TABLE kingdom_civilization (\n kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,\n civilization_id TEXT NOT NULL CHECK(civilization_id IN ('aurendal','valeforte','celestia','drakoria','saharim')),\n changed_at INTEGER NOT NULL CHECK(changed_at>=0),\n revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1)\n)"
  ],
  [
    "civilization_progress",
    "CREATE TABLE civilization_progress (\n kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,\n civilization_id TEXT NOT NULL CHECK(civilization_id IN ('aurendal','valeforte','celestia','drakoria','saharim')),\n popularity INTEGER NOT NULL DEFAULT 0 CHECK(popularity>=0),\n PRIMARY KEY(kingdom_id,civilization_id)\n)"
  ]
];
function normalizedCivilizationSql(sql){
 if(typeof sql!=="string")return null;
 const tokens=sql.match(/'(?:''|[^'])*'|[A-Za-z_][A-Za-z_0-9]*|[^\s]/g);
 return tokens?tokens.map(token=>token.startsWith("'")?token:token.toLowerCase()).join(" ").replace(/ ;$/,""):null;
}
export async function inspectCivilizationSchema(db){
 try{
  const rows=(await db.prepare("SELECT name,sql FROM sqlite_master WHERE type='table' AND name IN ('kingdom_civilization','civilization_progress')").all()).results||[];
  const definitions=new Map(rows.map(row=>[row.name,row.sql]));
  return civilizationTableContract.every(([name,sql])=>normalizedCivilizationSql(definitions.get(name))===normalizedCivilizationSql(sql));
 }catch{return false;}
}
