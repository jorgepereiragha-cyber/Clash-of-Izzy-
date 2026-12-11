import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {enhancedStats} from "../equipment-enhancement.js";
import {EQUIPMENT_CATALOG as data} from "../equipment-catalog.js";
test("legendary primary attributes and all equipment levels are bounded and monotonic",async()=>{
 assert.equal(Object.keys(data).length,21);
 const max=k=>enhancedStats(data[k],data[k].maxLevel,10);
 assert.ok(max("coroa_izzy").defense>=max("runic_helm").defense);
 assert.ok(max("aegis_asgard").defense>=max("warden_plate").defense);
 assert.ok(max("asgardian_greaves").march>=max("storm_boots").march);
 assert.ok(max("valkyrie_charm").attack>=max("moon_charm").attack);
 for(const d of Object.values(data)){
  let previous=enhancedStats(d,1,0);
  for(let level=1;level<=d.maxLevel;level++){
   const now=enhancedStats(d,level,0);
   for(const key of Object.keys(now))assert.ok(Number.isFinite(now[key])&&now[key]>=previous[key]);
   assert.ok(Object.entries(enhancedStats(d,level,10)).every(([key,v])=>v>=now[key]));
   previous=now;
  }
 }
});
