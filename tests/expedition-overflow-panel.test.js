import test from "node:test";
import assert from "node:assert/strict";
import {prepareOverflowClaim,readPendingOverflow,finishOverflowClaim,overflowClaimKey} from "../scripts/expedition-overflow-panel.js";
const requestId="00000000-0000-4000-8000-000000000001";
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test("overflow claim retains identical payload and ID after a reload or lost response",()=>{
 const store=memory();const first=prepareOverflowClaim(store,1,"1:e",900,()=>requestId);
 const retry=prepareOverflowClaim(store,1,"1:e",900,()=>{throw Error("must not generate again")});
 assert.deepEqual(retry,first);assert.deepEqual(readPendingOverflow(store,1),first);
 assert.throws(()=>prepareOverflowClaim(store,1,"1:e",1),/pendente/);
 assert.equal(readPendingOverflow(store,2),null);
 finishOverflowClaim(store,1,first);assert.equal(readPendingOverflow(store,1),null);
});
test("invalid ownership, quantity and unavailable local storage prevent submission",()=>{
 const store=memory();
 for(const [id,amount] of [["2:e",1],["1:e",0],["1:e",1.5]])assert.throws(()=>prepareOverflowClaim(store,1,id,amount,()=>requestId));
 assert.throws(()=>prepareOverflowClaim({...store,setItem(){throw Error("blocked")}},1,"1:e",1,()=>requestId),/blocked/);
 store.setItem(overflowClaimKey(1),JSON.stringify({id:"2:e",amount:1,requestId}));
 assert.throws(()=>readPendingOverflow(store,1),/inválido/);
});
