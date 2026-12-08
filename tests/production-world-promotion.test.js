import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalWorldEnabled} from "../shared-world-coordinates.js";
import {worldMonstersEnabled,monsterHuntAccountingEnabled} from "../world-monsters.js";
import {expeditionAccountingEnabled,expeditionDispatchEnabled,expeditionHarvestEnabled,expeditionOverflowAccessEnabled,expeditionOverflowSettlementEnabled,legacyGatherAdmissionBlocked} from "../resource-expedition-accounting.js";

const keys=["PRODUCTION_CANONICAL_WORLD_ENABLED","PRODUCTION_WORLD_COORDINATES_VERIFIED","PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED","PRODUCTION_GATHERING_5M_ENABLED","PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED","PRODUCTION_EXPEDITION_OVERFLOW_ACCESS_ENABLED","PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED"];
const full={ENVIRONMENT:"production",GAME_4X_SYSTEMS_ENABLED:"true",...Object.fromEntries(keys.map(k=>[k,"true"]))};
test("production flags match live state; new flags cannot leak into preview",()=>{
 const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 // DV-11 (08/12/2026): the file records live production, where these flags are on.
 for(const key of keys)assert.equal(config.vars[key],"true");
 for(const fn of [canonicalWorldEnabled,expeditionAccountingEnabled,expeditionHarvestEnabled,expeditionDispatchEnabled,expeditionOverflowAccessEnabled,expeditionOverflowSettlementEnabled]){
  assert.equal(fn(config.vars),true);
  assert.equal(fn({...full,ENVIRONMENT:"preview"}),false);
 }
});
test("production dispatch requires audited coordinates, 4X, accounting, gathering and protected storage",()=>{
 assert.equal(expeditionDispatchEnabled(full),true);
 for(const key of [...keys,"GAME_4X_SYSTEMS_ENABLED"]){
  for(const invalid of [undefined,false,"false",true,"TRUE"]){
   assert.equal(expeditionDispatchEnabled({...full,[key]:invalid}),false,key);
  }
 }
});
test("pausing new dispatch preserves settlement, claims and returning troops",()=>{
 const paused={...full,PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"false"};
 assert.equal(expeditionDispatchEnabled(paused),false);
 assert.equal(expeditionAccountingEnabled(paused),true);
 assert.equal(expeditionHarvestEnabled(paused),true);
 assert.equal(expeditionOverflowAccessEnabled(paused),true);
 assert.equal(expeditionOverflowSettlementEnabled(paused),true);
 const claimsOnly={...paused,PRODUCTION_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED:"false"};
 assert.equal(expeditionOverflowAccessEnabled(claimsOnly),true);
 assert.equal(expeditionOverflowSettlementEnabled(claimsOnly),false);
});

test("production hunts need audited world and independent settlement; pause keeps marches readable",()=>{
 const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 // DV-11 (08/12/2026): monster-hunt flags are live-on in the file.
 for(const key of ["PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED","PRODUCTION_MONSTER_HUNTS_ENABLED"])assert.equal(config.vars[key],"true");
 assert.equal(monsterHuntAccountingEnabled(config.vars),true);
 assert.equal(worldMonstersEnabled(config.vars),true);
 const active={...full,PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED:"true",PRODUCTION_MONSTER_HUNTS_ENABLED:"true"};
 assert.equal(worldMonstersEnabled(active),true);
 for(const key of ["PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED","PRODUCTION_MONSTER_HUNTS_ENABLED","PRODUCTION_WORLD_COORDINATES_VERIFIED","PRODUCTION_CANONICAL_WORLD_ENABLED","GAME_4X_SYSTEMS_ENABLED"]){
  for(const invalid of [undefined,false,"false",true,"TRUE"])assert.equal(worldMonstersEnabled({...active,[key]:invalid}),false,key);
 }
 const paused={...active,PRODUCTION_MONSTER_HUNTS_ENABLED:"false"};
 assert.equal(worldMonstersEnabled(paused),false);
 assert.equal(monsterHuntAccountingEnabled(paused),true);
 assert.equal(monsterHuntAccountingEnabled({...active,ENVIRONMENT:"preview"}),false);
 assert.equal(worldMonstersEnabled({...active,ENVIRONMENT:"preview"}),false);
 assert.equal(monsterHuntAccountingEnabled({ENVIRONMENT:"beta"}),true);
 assert.equal(worldMonstersEnabled({ENVIRONMENT:"beta",GAME_4X_SYSTEMS_ENABLED:"true"}),true);
});

 test("official accounting blocks new legacy gather admission even during dispatch pause",()=>{
 const cfg=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 // DV-11 (08/12/2026): city special buildings are live-on in the file.
 assert.equal(cfg.vars.CITY_SPECIAL_BUILDINGS_ENABLED,"true");
 assert.equal(legacyGatherAdmissionBlocked(cfg.vars),true);
 assert.equal(legacyGatherAdmissionBlocked(full),true);
 assert.equal(legacyGatherAdmissionBlocked({...full,PRODUCTION_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED:"false"}),true);
 assert.equal(legacyGatherAdmissionBlocked({...full,PRODUCTION_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED:"false"}),false);
 for(const ENVIRONMENT of ["beta","preview"])assert.equal(legacyGatherAdmissionBlocked({...full,ENVIRONMENT}),false);
 const worker=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
 const guard=worker.indexOf('if(marchType==="gather"&&legacyGatherAdmissionBlocked(env))');
 const debit=worker.indexOf("const marchDebitSql=",guard);
 assert.ok(guard>=0&&debit>guard);
 assert.ok(worker.slice(guard,debit).includes("LEGACY_GATHER_DISABLED"));
 });
