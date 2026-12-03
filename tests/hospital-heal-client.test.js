import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Script} from "node:vm";
import "../scripts/hospital-heal-client.js";

const scope={player:"p1",realm:7,session:"current"};
const body={type:"hospital_heal",unit:"militia",tier:1,quantity:5,expectedWounded:7};
const uuid="808e8259-f9ec-4001-af7b-d8f4e87dd61d";
const ack={success:true,replay:true,receipt:{unit:body.unit,tier:body.tier,quantity:body.quantity,food:15}};
const err=(status,retryAfterMs)=>Object.assign(Error("mock"),{status,retryAfterMs});
function harness(){
 const map=new Map(),calls=[],snapshots=[],queue=[];
 let current=scope,clock=0,refreshWorks=true,refreshes=0,canSave=true,uuidCalls=0,held=false;
 const deps={
  storage:{getItem:k=>map.get(k)??null,setItem(k,v){if(!canSave)throw Error("quota");map.set(k,v)},removeItem:k=>map.delete(k)},
  locks:{async request(_key,_settings,fn){if(held)return fn(null);held=true;try{return await fn({})}finally{held=false}}},
  uuid(){uuidCalls++;return uuid},now:()=>clock,wait:async()=>{},changed:()=>{},
  isCurrent:s=>current===s,
  refresh:async()=>{refreshes++;return refreshWorks},
  send:async(s,p)=>{
   assert.equal(s,current);calls.push(structuredClone(p));snapshots.push(JSON.parse([...map.values()][0]));
   const response=queue.shift();
   if(response instanceof Error)throw response;
   if(typeof response==="function")return response();
   return response;
  }
 };
 return {client:()=>globalThis.createHospitalHealClient(deps),deps,map,calls,snapshots,queue,
  clock:n=>clock=n,current:s=>current=s,refreshWorks:b=>refreshWorks=b,refreshes:()=>refreshes,canSave:b=>canSave=b,uuidCalls:()=>uuidCalls};
}
test("persists the frozen intent before network and retries timeout/503 with the same UUID",async()=>{
 const h=harness(),c=h.client();h.queue.push(Error("timeout"),err(503),ack);
 await c.start(scope,body);
 assert.deepEqual(h.calls,Array(3).fill({...body,requestId:uuid}));
 assert.deepEqual(h.snapshots.map(x=>[x.attempts,x.payload.requestId]),[[1,uuid],[2,uuid],[3,uuid]]);
 assert.equal(h.uuidCalls(),1);assert.equal(h.refreshes(),1);assert.equal(h.map.size,0);
});
test("restart resumes only the existing intent and shares the persisted retry budget",async()=>{
 const h=harness(),c=h.client();h.queue.push(err(401),ack);await c.start(scope,body);
 assert.equal(c.status(scope).phase,"session");assert.equal(h.calls.length,1);
 const other={player:"p2",realm:7,session:"other"};h.current(other);
 await h.client().resume(other);assert.equal(h.calls.length,1);
 h.current(scope);await h.client().resume(scope);
 assert.equal(h.calls.length,2);assert.deepEqual(h.calls[0],h.calls[1]);
 assert.equal(h.uuidCalls(),1);
 h.queue.push(err(503),err(503),err(503),ack);
 await c.start(scope,body);await h.client().resume(scope);
 assert.equal(h.calls.length,5);assert.equal(c.status(scope).phase,"hold");
});
for(const code of [400,409,410])test(`${code} persists a terminal result and reconciles by read only`,async()=>{
 const h=harness(),c=h.client();h.refreshWorks(false);h.queue.push(err(code));await c.start(scope,body);
 assert.equal(c.status(scope).phase,"verify");assert.equal(c.status(scope).outcome,code);
 h.refreshWorks(true);await h.client().resume(scope);assert.equal(h.calls.length,1);
 assert.equal(h.map.size,0);assert.equal(h.refreshes(),2);
});
test("426 pauses across reload and never retries the mutation",async()=>{
 const h=harness(),c=h.client();h.queue.push(err(426),ack);await c.start(scope,body);
 await h.client().resume(scope);await h.client().retry(scope);
 assert.equal(c.status(scope).phase,"upgrade");assert.equal(h.calls.length,1);assert.equal(h.map.size,1);
});
test("429 respects Retry-After and retries the same operation when the user asks",async()=>{
 const h=harness(),c=h.client();h.queue.push(err(429,60000),ack);
 await c.start(scope,body);await c.retry(scope);assert.equal(h.calls.length,1);
 h.clock(60000);await c.retry(scope);assert.deepEqual(h.calls,[{...body,requestId:uuid},{...body,requestId:uuid}]);
});
test("storage failure or missing cross-tab lock never sends",async()=>{
 const h=harness(),c=h.client();h.canSave(false);await c.start(scope,body);
 assert.equal(c.status(scope).phase,"storage");assert.equal(h.calls.length,0);
 const noLock=globalThis.createHospitalHealClient({...h.deps,locks:undefined});
 await noLock.start(scope,body);assert.equal(noLock.status(scope).phase,"storage");assert.equal(h.calls.length,0);
});
test("two tabs and double click cannot send a second fresh cure for the same scope",async()=>{
 const h=harness(),c=h.client(),tab=h.client();
 let release;h.queue.push(()=>new Promise(resolve=>{release=resolve}));
 const op=c.start(scope,body);
 await tab.start(scope,{...body,quantity:6});await c.start(scope,body);
 assert.equal(h.calls.length,1);
 release(ack);await op;
});
test("the real kingdom page uses the scoped controller only for hospital",()=>{
 const html=readFileSync(new URL("../kingdom.html",import.meta.url),"utf8");
 assert.doesNotThrow(()=>new Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]));
 assert.match(html,/<script src="\/scripts\/hospital-heal-client\.js"><\/script>/);
 assert.match(html,/hospitalHealClient\?\.start\(scope,\{type:"hospital_heal"/);
 assert.doesNotMatch(html,/runKingdomPanelAction\(\{type:"hospital_heal"/);
 assert.match(html,/hospitalHealClient\?\.resume\(hospitalScope\)/);
});
