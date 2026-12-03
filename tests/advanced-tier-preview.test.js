import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {simulateAdvancedTierPreview,simulateCastlePvp,simulateBattle,planTierSettlement} from "../game-adapter.js";
import {getHeroCombatBonuses} from "../hero-catalog.js";
import {encodeMarchReservation,decodeMarchReservation} from "../march-reservation.js";

const unit=(unit_type,tier,quantity=100)=>({unit_type,tier,quantity});
const types=["militia","archer","cavalry","catapult"];

test("offline preview fights with all 19 tiers without collapsing mixed armies to T1 or T10",()=>{
 const attackerArmy=Array.from({length:19},(_,i)=>unit(types[i%4],i+1));
 const defenderArmy=[unit("spearman",19,240),unit("archer",13,200),unit("ram",1,50)];
 const attackerBonuses=getHeroCombatBonuses({hero_key:"kael_sunwarden",level:45,stars:3});
 const experimentalAttackerScience={attack:{science_infantry:10,science_archers:8},defense:{science_cavalry:7},health:{science_siege:9}};
 const opts={attackerArmy,defenderArmy,attackerBonuses,experimentalAttackerScience};
 const snapshot=JSON.stringify(opts);
 const battle=simulateAdvancedTierPreview(opts);
 assert.deepEqual(battle,simulateAdvancedTierPreview({...opts,attackerArmy:[...attackerArmy].reverse()}));
 assert.equal(JSON.stringify(opts),snapshot);
 assert.equal(battle.attacker.length,19);
 const persisted=decodeMarchReservation(encodeMarchReservation(attackerArmy,{maxTier:19}),{maxTier:19});
 assert.equal(persisted.version,2);
 const settled=planTierSettlement(persisted.troops,battle.attacker);
 assert.deepEqual(settled.map(r=>r.tier).sort((a,b)=>a-b),Array.from({length:19},(_,i)=>i+1));
 assert.equal(settled.reduce((sum,r)=>sum+r.returning+r.dead+r.wounded,0),1900);
 assert.equal(settled.find(r=>r.tier===19).unit_type,"cavalry");
});

test("advanced preview preserves baseline math for T1–T10 and rejects out-of-contract levels",()=>{
 const options={attackerArmy:[unit("militia",1),unit("archer",10)],defenderArmy:[unit("cavalry",10)]};
 assert.deepEqual(simulateAdvancedTierPreview(options),simulateCastlePvp(options));
 for(const tier of [0,20,19.5,"19"])assert.throws(()=>simulateAdvancedTierPreview({...options,attackerArmy:[unit("militia",tier)]}));
});

test("production combat entry points cannot be opted into experimental tiers",()=>{
 const T19=[unit("militia",19)];
 assert.throws(()=>simulateCastlePvp({attackerArmy:T19,defenderArmy:[],maxTier:19}));
 assert.throws(()=>simulateBattle({army:T19,maxTier:19}),/não homologado/);
 assert.throws(()=>simulateBattle({army:T19,rulesVersion:2,maxTier:19}));
 const worker=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
 assert.doesNotMatch(worker,/simulateAdvancedTierPreview/);
});
