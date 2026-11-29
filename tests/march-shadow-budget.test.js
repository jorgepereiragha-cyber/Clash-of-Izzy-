import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {applyMarchShadowBudget} from "../scripts/march-visual-path.js";
const mesh=()=>({isMesh:true,castShadow:true,receiveShadow:true,visible:true});
const group=(nodes)=>({traverse(fn){fn(this);nodes.forEach(fn);}});
test("balanced keeps rider and mount silhouettes, not decorative shadow casters",()=>{
 const body=mesh(),mount=mesh(),weapon=mesh(),leg=mesh(),wheel=mesh();
 const nodes=[body,mount,weapon,leg,wheel];
 applyMarchShadowBudget(group(nodes),"balanced",[body,mount]);
 assert.deepEqual(nodes.map(x=>x.castShadow),[true,true,false,false,false]);
 assert.ok(nodes.every(x=>x.visible&&x.receiveShadow));
});
test("high preserves original shadows and low removes all troop shadows",()=>{
 const body=mesh(),weapon=mesh(); weapon.castShadow=false;
 const g=group([body,weapon]);
 applyMarchShadowBudget(g,"high",[body]);
 assert.deepEqual([body.castShadow,weapon.castShadow],[true,false]);
 applyMarchShadowBudget(g,"low",[body]);
 assert.deepEqual([body.castShadow,weapon.castShadow],[false,false]);
});
test("shadow budget is connected to both siege and infantry/mounted production paths",async()=>{
 const source=await readFile(new URL("../world-map-3d.js",import.meta.url),"utf8");
 assert.equal(source.split("applyMarchShadowBudget(soldier,quality,primaryCasters);").length-1,2);
 assert.match(source,/primaryCasters\.push\(body\)/);
 assert.match(source,/primaryCasters\.push\(box\(soldier,\.62,\.23,\.78/);
 assert.match(source,/primaryCasters\.push\(box\(soldier,\.4,\.36,\.72/);
});
