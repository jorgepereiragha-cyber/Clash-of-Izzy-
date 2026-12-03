import test from "node:test";
import assert from "node:assert/strict";
import {createWorldRefreshGate,createWorldInvalidationScheduler,worldPollInterval} from "../scripts/world-state-refresh.js";
function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
test("old polling cannot revert a newer action snapshot",async()=>{
 const gate=createWorldRefreshGate(),old=deferred(),seen=[];
 const first=gate.run(()=>old.promise,x=>seen.push(x),{background:true});
 gate.invalidate();
 assert.equal(await gate.run(async()=>({marches:1}),x=>seen.push(x)),true);
 old.resolve({marches:0});
 assert.equal(await first,false);
 assert.deepEqual(seen,[{marches:1}]);
});
test("background updates are deduplicated while a request is pending",async()=>{
 const gate=createWorldRefreshGate(),d=deferred();let calls=0;
 const first=gate.run(()=>{calls++;return d.promise},()=>{},{background:true});
 assert.equal(await gate.run(()=>{calls++;return 2},()=>{},{background:true}),false);
 d.resolve(1);assert.equal(await first,true);assert.equal(calls,1);
 assert.equal(await gate.run(async()=>3,()=>{},{background:true}),true);
});
test("stale errors ignored but current network failures propagate",async()=>{
 const gate=createWorldRefreshGate(),d=deferred();
 const old=gate.run(()=>d.promise,()=>{});
 gate.invalidate();d.reject(new Error("old"));
 assert.equal(await old,false);
 await assert.rejects(gate.run(async()=>{throw new Error("network")},()=>{}),/network/);
 assert.equal(await gate.run(async()=>1,()=>{}),true);
});

test("a delayed throne poll cannot overwrite the post-assault status",async()=>{
 const gate=createWorldRefreshGate(),old=deferred(),seen=[];
 const poll=gate.run(()=>old.promise,x=>seen.push(x),{background:true});
 gate.invalidate();
 await gate.run(async()=>({realmId:1,phase:"contest",owner:"new"}),x=>seen.push(x));
 old.resolve({realmId:1,phase:"contest",owner:"old"});
 assert.equal(await poll,false);
 assert.deepEqual(seen,[{realmId:1,phase:"contest",owner:"new"}]);
});
test("changing realms invalidates an in-flight throne response",async()=>{
 const gate=createWorldRefreshGate(),old=deferred(),seen=[];
 const poll=gate.run(()=>old.promise,x=>seen.push(x),{background:true});
 gate.invalidate();
 old.resolve({realmId:1});
 assert.equal(await poll,false);
 assert.deepEqual(seen,[]);
});


test("300 clients spread a broadcast across 1500ms instead of refreshing synchronously",()=>{
 const times=[];
 for(let i=0;i<300;i++){
  const scheduler=createWorldInvalidationScheduler({now:()=>0,random:()=>i/299,
   schedule:(_fn,ms)=>{times.push(ms);return i;},cancel:()=>{},onRefresh:()=>{}});
  assert.equal(scheduler.notify(),true);
  for(let n=0;n<20;n++)assert.equal(scheduler.notify(),false);
 }
 assert.equal(times.length,300);
 assert.equal(Math.min(...times),250);
 assert.equal(Math.max(...times),1750);
 const bins=new Map();
 for(const t of times){const b=Math.floor(t/100);bins.set(b,(bins.get(b)||0)+1);}
 assert.ok(Math.max(...bins.values())<=21);
});
test("invalidation bursts are coalesced, throttled and cancelled when hidden",()=>{
 let now=0,callback,delay,cancelled=0,refreshes=0;
 const s=createWorldInvalidationScheduler({now:()=>now,random:()=>0,
  schedule:(fn,ms)=>{callback=fn;delay=ms;return 1;},
  cancel:()=>{cancelled++;callback=null;},onRefresh:()=>refreshes++});
 assert.equal(s.notify(),true);assert.equal(delay,250);
 assert.equal(s.notify(),false);
 now=250;callback();assert.equal(refreshes,1);
 now=300;assert.equal(s.notify(),true);assert.equal(delay,5200);
 s.cancel();assert.equal(cancelled,1);assert.equal(callback,null);
 assert.equal(s.notify(),true);
});


test("300 simultaneous map loads stagger fallback polls without increasing their frequency",()=>{
 for(const [base,jitter] of [[15000,3000],[60000,12000]]){
  const times=Array.from({length:300},(_,i)=>worldPollInterval(base,jitter,()=>i/299));
  assert.equal(Math.min(...times),base);assert.equal(Math.max(...times),base+jitter);
  const bins=new Map();for(const time of times){const bin=Math.floor((time-base)/100);bins.set(bin,(bins.get(bin)||0)+1);}
  assert.ok(Math.max(...bins.values())<=11);
 }
});
test("poll interval bounds invalid samples and rejects invalid configurations",()=>{
 assert.equal(worldPollInterval(15000,3000,()=>NaN),16500);
 assert.equal(worldPollInterval(15000,3000,()=>-1),15000);
 assert.equal(worldPollInterval(15000,3000,()=>2),18000);
 assert.throws(()=>worldPollInterval(0,3000),RangeError);
 assert.throws(()=>worldPollInterval(15000,-1),RangeError);
});

test("300 map clients spread recurring resource-node checks instead of firing together",async()=>{
 const {readFile}=await import("node:fs/promises");
 const src=await readFile(new URL("../rally-ui.js",import.meta.url),"utf8");
 assert.match(src,/setInterval\(\(\)=>\{if\(!document\.hidden&&!busy&&navigator\.onLine!==false\)refresh\(\);\},worldPollInterval\(12000,3000\)\)/);
 const initialDistribution=new Map();
 for(let i=0;i<300;i++){
  const delay=worldPollInterval(12000,3000,()=>i/299);
  const bucket=Math.floor(delay/250);
  initialDistribution.set(bucket,(initialDistribution.get(bucket)??0)+1);
 }
 assert.equal(initialDistribution.size,13);
 assert.equal(Math.max(...initialDistribution.values()),25);
});
