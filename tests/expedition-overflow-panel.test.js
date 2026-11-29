import test from "node:test";
import assert from "node:assert/strict";
import {prepareOverflowClaim,readPendingOverflow,finishOverflowClaim,overflowClaimKey,withOverflowClaimLock} from "../scripts/expedition-overflow-panel.js";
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


test("exclusive lock rejects overlapping same-kingdom browser operations",async()=>{
 const held=new Set();
 const locks={async request(key,opts,fn){
  assert.deepEqual(opts,{mode:"exclusive",ifAvailable:true});
  if(held.has(key))return await fn(null);
  held.add(key);try{return await fn({name:key});}finally{held.delete(key);}
 }};
 let release;const barrier=new Promise(resolve=>{release=resolve;});
 let count=0;
 const first=withOverflowClaimLock(locks,1,async()=>{count++;await barrier;return "done";});
 await assert.rejects(withOverflowClaimLock(locks,1,()=>{count++;}),/Outro painel/);
 assert.equal(await withOverflowClaimLock(locks,2,()=>42),42);
 release();assert.equal(await first,"done");assert.equal(count,1);
 assert.equal(await withOverflowClaimLock(locks,1,()=>7),7);
});
test("unsupported browsers fail closed without performing a transfer",async()=>{
 let called=false;
 await assert.rejects(withOverflowClaimLock(undefined,1,()=>{called=true;}),/navegador/);
 assert.equal(called,false);
});
