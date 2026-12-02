import test from "node:test";
import assert from "node:assert/strict";
import {visibleResourceMarkerIds} from "../world-map-viewport.js";
test("dense 100-node map avoids overlaps and preserves selection",()=>{
 const markers=Array.from({length:100},(_,i)=>({id:i,x:20+(i%10)*12,y:20+Math.floor(i/10)*12,priority:i===55}));
 const shown=visibleResourceMarkerIds(markers,{width:320,height:320});
 assert.ok(shown.has(55));assert.ok(shown.size<100&&shown.size>1);
 const visible=markers.filter(m=>shown.has(m.id));
 for(const a of visible)for(const b of visible)if(a.id!==b.id)assert.ok(Math.abs(a.x-b.x)>=44||Math.abs(a.y-b.y)>=44);
 assert.equal(markers.length,100);
});
test("zoom reveals additional nodes; invalid and offscreen projections are excluded",()=>{
 const markers=[{id:1,x:10,y:10},{id:2,x:30,y:30},{id:3,x:-1,y:10},{id:4,x:NaN,y:0}];
 assert.deepEqual([...visibleResourceMarkerIds(markers,{width:100,height:100})],[1]);
 assert.deepEqual([...visibleResourceMarkerIds(markers.slice(0,2).map(m=>({...m,x:m.x*3,y:m.y*3})),{width:100,height:100})],[1,2]);
});
