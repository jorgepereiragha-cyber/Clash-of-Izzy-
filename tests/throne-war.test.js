import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
 THRONE_SHIELD_DAYS,THRONE_PREPARATION_HOURS,THRONE_CONTEST_HOURS,THRONE_CYCLE_DAYS,THRONE_HOLD_MINUTES,
 throneTimeline,validateThroneArmy,throneCombat,mayCoronate,thronePublicView,assaultThrone
} from "../throne-war.js";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const origin="2026-11-01T00:00:00Z";
const day=86400000;
const at=(days,hours=0)=>new Date(Date.parse(origin)+days*day+hours*3600000);

test("escudo 60 dias por mapa; 24h de preparação ainda protegidas",()=>{
 assert.equal(THRONE_SHIELD_DAYS,60);
 assert.equal(THRONE_PREPARATION_HOURS,24);
 assert.equal(THRONE_CONTEST_HOURS,8);
 assert.equal(THRONE_CYCLE_DAYS,7);
 assert.equal(THRONE_HOLD_MINUTES,150);
 assert.deepEqual([at(0),at(58),at(59,0)].map(t=>throneTimeline(origin,t).phase),["shield","shield","preparation"]);
 assert.equal(throneTimeline(origin,at(59,23)).shielded,true);
 assert.equal(throneTimeline(origin,at(60)).phase,"contest");
 assert.equal(throneTimeline(origin,at(60)).shielded,false);
 assert.equal(throneTimeline(origin,at(60,8)).phase,"recovery");
 assert.equal(throneTimeline(origin,at(67)).phase,"contest");
 assert.equal(throneTimeline(origin,at(67)).cycle,1);
 assert.equal(throneTimeline(origin,at(60)).contestEndsAt,at(60,8).toISOString());
 assert.equal(throneTimeline(origin,at(60)).remainingSeconds,8*3600);
 assert.throws(()=>throneTimeline("invalid",at(60)));
});

test("reinos existentes mantêm a data já salva e a numeração da disputa",()=>{
 const saved=at(35).toISOString();
 assert.equal(throneTimeline(origin,at(35),saved).phase,"contest");
 assert.equal(throneTimeline(origin,at(42),saved).cycle,1);
 assert.equal(throneTimeline(origin,at(35),saved).shieldDays,35);
 assert.equal(throneTimeline(origin,at(35)).shieldDays,60);
 const row={occupied_since:at(42,1).toISOString(),occupying_alliance_id:7,occupation_cycle:1,shield_until:saved};
 assert.equal(mayCoronate(row,origin,at(42,3.5)),true);
 assert.throws(()=>throneTimeline(origin,at(35),"invalido"));
});

test("ocupação contínua de 150 minutos coroa apenas dentro da disputa",()=>{
 const row={occupation_cycle:0,occupying_alliance_id:7,occupied_since:at(60,1).toISOString(),crowned_cycle:null};
 assert.equal(mayCoronate(row,origin,at(60,1.4)),false);
 assert.equal(mayCoronate(row,origin,at(60,1.5)),false);
 assert.equal(mayCoronate(row,origin,at(60,3.5)),true);
 assert.equal(mayCoronate({...row,crowned_cycle:0},origin,at(60,2)),false);
 assert.equal(mayCoronate({...row,occupied_since:at(60,7.8).toISOString()},origin,at(60,8.5)),false);
 assert.equal(mayCoronate({...row,occupying_alliance_id:null},origin,at(60,2)),false);
});

test("formação usa somente tipos válidos e limites de 200-10000 tropas",()=>{
 const v=validateThroneArmy({militia:100,swordsman:100,knight:300});
 assert.equal(v.quantity,500);
 assert.equal(v.power,100+300+2400);
 for(const army of [{militia:199},{militia:10001},{fake_unit:1000},{militia:-100},
   {militia:100.5},[],{},null,{"__proto__":1}]){
  assert.throws(()=>validateThroneArmy(army));
 }
 const won=throneCombat(2400,1200);
 assert.equal(won.won,true);
 assert.equal(throneCombat(1100,1200).won,false);
 assert.throws(()=>throneCombat(NaN,1200));
});

test("estado público separa mapa protegido, ocupante e monarca sem revelar tokens",()=>{
 const view=thronePublicView({realm_id:2,unlocked_at:origin},{
   territory_id:12,occupation_cycle:0,occupying_alliance_id:4,
   occupant_alliance_tag:"IZZ",occupied_since:at(60,1).toISOString(),
   crowned_cycle:0,crowned_alliance_id:4,king_alliance_tag:"IZZ",
   kingdom_name:"Reino do Rei"
 },at(60,2));
 assert.equal(view.realmId,2);
 assert.equal(view.phase,"contest");
 assert.equal(view.shielded,false);
 assert.equal(view.occupantAllianceTag,"IZZ");
 assert.equal(view.kingAllianceId,4);
 assert.equal(view.holdRequiredMinutes,150);
 assert.equal(view.minimumCastleLevel,10);
 assert.equal(thronePublicView({realm_id:2,unlocked_at:origin},{},at(20)).status,"protected");
});

function fakeDb(row,membership={alliance_id:10},captureResult=true){
 const calls=[];
 const make=sql=>({
  bind(...args){return {
    first:async()=>sql.includes("SELECT castle_level FROM kingdoms")?{castle_level:10}:
      sql.includes("FROM kingdom_buildings")?{level:10}:
      sql.includes("FROM research")?{level:10}:
      sql.includes("FROM hero_inventory hi")?{level:40,stars:4,rarity:"purple"}:
      sql.includes("FROM realm_openings r JOIN realm_thrones t")?row:
      sql.includes("FROM alliance_members am")?membership:null,
    run:async()=>({meta:{changes:1}}),
    all:async()=>({results:[]}),
    args
   }},
   sql
 });
 return {calls,
  DB:{
   prepare(sql){calls.push(sql);return make(sql);},
   async batch(statements){calls.push("BATCH");
     return [{meta:{changes:1}},{meta:{changes:captureResult?1:0}},
       {meta:{changes:1}},{meta:{changes:1}}];
   }
  }
 };
}
test("cerco é bloqueado durante 60 dias e por requisitos de aliança, castelo e tropas",async()=>{
 const row={realm_id:1,unlocked_at:origin,territory_id:3,revision:0,crowned_cycle:null,
   crowned_alliance_id:null,occupation_cycle:null,occupying_alliance_id:null};
 const data={units:{militia:200},requestId:"00000000-0000-4000-8000-000000000001"};
 const shield=await assaultThrone(fakeDb(row),{id:8,map_region:1,castle_level:10},data,at(20));
 assert.equal(shield.ok,false);assert.equal(shield.status,409);
 assert.match(shield.error,/protegido/i);
 const low=await assaultThrone(fakeDb(row),{id:8,map_region:1,castle_level:9},data,at(60));
 assert.equal(low.ok,false);assert.match(low.error,/Castelo nível 10/);
 const noAlliance=await assaultThrone(fakeDb(row,null),{id:8,map_region:1,castle_level:10},data,at(60));
 assert.equal(noAlliance.ok,false);assert.match(noAlliance.error,/aliança/);
 const badId=await assaultThrone(fakeDb(row),{id:8,map_region:1,castle_level:10},{...data,requestId:"repeat"},at(60));
 assert.equal(badId.status,400);
 const occupied=await assaultThrone(fakeDb({...row,occupation_cycle:0,occupying_alliance_id:10}),
   {id:8,map_region:1,castle_level:10},data,at(60,1));
 assert.equal(occupied.ok,false);assert.match(occupied.error,/já ocupa/);
 const crowned=await assaultThrone(fakeDb({...row,crowned_cycle:0,crowned_alliance_id:11}),
   {id:8,map_region:1,castle_level:10},data,at(60,1));
 assert.equal(crowned.ok,false);assert.match(crowned.error,/já foi conquistado/);
});

test("cerco válido usa um D1 batch transacional de perda, tentativa, ocupação e relatório",async()=>{
 const row={realm_id:1,unlocked_at:origin,territory_id:3,revision:0,crowned_cycle:null,
   crowned_alliance_id:null,occupation_cycle:null,occupying_alliance_id:null};
 const db=fakeDb(row);
 const result=await assaultThrone(db,{id:8,map_region:1,castle_level:10},
   {units:{knight:200},requestId:"00000000-0000-4000-8000-000000000001"},at(60));
 assert.equal(result.ok,true);
 assert.equal(result.combat.won,true);
 assert.equal(result.combat.losses.knight,24);
 assert.equal(db.calls.filter(x=>x==="BATCH").length,1);
 assert.ok(db.calls.some(sql=>sql.includes("NOT EXISTS(SELECT 1 FROM throne_assaults WHERE kingdom_id=?")));
 assert.ok(db.calls.some(sql=>sql.includes("created_at>datetime('now','-5 minutes')")));
 assert.ok(db.calls.some(sql=>sql.includes("AND t.revision=?")));
 const guarded=await assaultThrone(fakeDb(row,{alliance_id:11},false),
   {id:8,map_region:1,castle_level:10},
   {units:{militia:200},requestId:"00000000-0000-4000-8000-000000000002"},at(60));
 assert.equal(guarded.ok,false);
 assert.equal(guarded.status,409);
});

test("modelo 3D e mapa exibem Trono sem liberar marcha comum ou captura de território",async()=>{
 const [worker,ui,three,migration,preflight,flow]=await Promise.all([
  read("worker.js"),read("world-map.js"),read("world-map-3d.js"),
  read("migrations/0035_throne_war.sql"),
  read("scripts/cloudflare-remote-audit.mjs"),read(".github/workflows/deploy-cloudflare.yml")
 ]);
 assert.match(worker,/\/api\/throne\/status/);
 assert.match(worker,/assaultThrone\(env,k,body\)/);
 assert.match(worker,/realm_thrones","throne_assaults/);
 assert.match(worker,/Trono Imperial exige Guerra do Trono/);
 assert.match(worker,/não pode ser reivindicado fora da Guerra do Trono/);
 // Exact literal prefix avoids LIKE's underscore wildcard and still excludes the throne.
 assert.match(worker,/territory_kind NOT IN \('castle','throne'\) AND substr\(territory_key,1,13\)<>'royal_throne_'/);
 assert.match(worker,/UPDATE alliances SET shared_food=shared_food-1000[^\n]+territory_kind NOT IN \('castle','throne'\) AND substr\(territory_key,1,13\)<>'royal_throne_'/);
 assert.match(worker,/CASE WHEN wt\.territory_key LIKE 'royal_throne_%' THEN 'throne'/);
 assert.match(ui,/id/); // Presence of module is checked below with meaningful patterns.
 assert.match(ui,/request\("\/throne\/status\?realm="/);
 assert.match(ui,/sendThroneAssault/);
 assert.match(three,/createRoyalThrone/);
 assert.match(migration,/realm_thrones/);
 assert.match(migration,/throne_assaults/);
 assert.match(migration,/'\+35 days'/);
 assert.match(migration,/royal_throne_/);
 assert.match(preflight,/allowPending0035/);
 assert.match(flow,/COI_ALLOW_PENDING_0035: "true"/);
 assert.doesNotMatch(migration,/DROP TABLE|DELETE FROM kingdoms/i);
});

test("replay de cerco não autoriza efeitos a partir de tentativa histórica", async () => {
 const row={realm_id:1,unlocked_at:origin,territory_id:3,revision:9,crowned_cycle:null,
   crowned_alliance_id:null,occupation_cycle:0,occupying_alliance_id:11,occupying_power:1200};
 const db=fakeDb(row,{alliance_id:10},false);
 const result=await assaultThrone(db,{id:8,map_region:1,castle_level:10},
   {units:{knight:200},requestId:"00000000-0000-4000-8000-000000000001"},at(60,1));
 assert.equal(result.status,409);
 const debit=db.calls.find(sql=>sql.startsWith("UPDATE army_units"));
 assert.match(debit,/EXISTS\(SELECT 1 FROM alliance_members WHERE kingdom_id=\? AND alliance_id=\?\)/);
 const statements=db.calls.filter(sql=>sql.startsWith("INSERT INTO throne_assaults")||sql.startsWith("INSERT INTO kingdom_events")||sql.startsWith("UPDATE realm_thrones SET occupying"));
 assert.equal(statements.length,3);
 assert.match(statements[1],/AND changes\(\)=1/);
 assert.match(statements[2],/WHERE changes\(\)=1 AND EXISTS/);
 const source=await read("throne-war.js");
 assert.match(source,/env\.DB\.batch\(\[debit,attempt,record,capture\]\)/);
});


test("coronation requires a real cycle and occupancy inside that contest",()=>{
 const row={occupation_cycle:0,occupying_alliance_id:7,occupied_since:at(60).toISOString(),crowned_cycle:null};
 assert.equal(mayCoronate(row,origin,at(60,2.5)),true);
 assert.equal(mayCoronate({...row,occupation_cycle:null},origin,at(60,3)),false);
 assert.equal(mayCoronate({...row,occupied_since:at(59,23).toISOString()},origin,at(60,3)),false);
 assert.equal(mayCoronate({...row,occupation_cycle:1},origin,at(67,3)),false);
 const last={...row,occupied_since:at(60,5.5).toISOString()};
 assert.equal(mayCoronate(last,origin,at(60,8)),true);
 assert.equal(mayCoronate({...last,occupied_since:new Date(at(60,5.5).getTime()+1).toISOString()},origin,at(60,9)),false);
});
test("map displays the authoritative duration rather than obsolete fixed text",async()=>{
 const ui=await read("world-map.js");
 assert.doesNotMatch(ui,/30 minutos/);
 assert.match(ui,/throneHoldLabel\(throne\.holdRequiredMinutes\)/);
 assert.match(ui,/throneHoldLabel\(outcome\.battle\.holdMinutes\?\?state\?\.throne\?\.holdRequiredMinutes\)/);
});


test("throne dates interpret D1 UTC and explicit offsets as the same instant",()=>{
 const formats=[origin,"2026-11-01 00:00:00","2026-10-31T21:00:00-03:00","2026-11-01T00:00:00.000"];
 for(const format of formats){
  assert.deepEqual(throneTimeline(format,at(60,1)),throneTimeline(origin,at(60,1)));
  assert.equal(mayCoronate({occupation_cycle:0,occupying_alliance_id:7,occupied_since:at(60,1).toISOString().slice(0,19).replace("T"," "),crowned_cycle:null},format,at(60,3.5)),true);
 }
 for(const malformed of [null,"","2026-11-01","not-a-date"])assert.throws(()=>throneTimeline(malformed,at(60)));
});
test("public throne state never treats null cycle as the first contest",()=>{
 const view=thronePublicView({realm_id:1,unlocked_at:origin},{occupation_cycle:null,occupying_alliance_id:7,crowned_cycle:null,crowned_alliance_id:7},at(60));
 assert.equal(view.occupantAllianceId,null);
 assert.equal(view.kingAllianceId,null);
});

test("arte do Trono tem fallback e painel usa dias de proteção do servidor",async()=>{
 const [ui,html,asset]=await Promise.all([read("world-map.js"),read("world.html"),
  readFile(new URL("../assets/art/landmarks/trono-coroa-partida.webp",import.meta.url))]);
 assert.match(ui,/image\.addEventListener\("error",\(\)=>image\.replaceWith/);
 assert.match(ui,/isThrone\?imperialThroneArt\(\)/);
 assert.match(ui,/Proteção inicial",throne\.shieldDays/);
 assert.match(html,/territory-pin\.throne \.imperial-throne-art\{width:55px;height:55px\}/);
 assert.equal(asset.subarray(8,12).toString(),"WEBP");
 assert.ok(asset.length<50*1024);
});
