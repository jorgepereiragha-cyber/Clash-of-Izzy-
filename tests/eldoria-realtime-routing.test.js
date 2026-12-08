import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { ELDORIA_ROOM_SHARDS, shardForPlayerId, roomNameForShard, parseRealtimeShard }
  from "../scripts/eldoria-realtime-routing.js";

test("1,000 synthetic identities spread evenly across eight presence rooms", () => {
  assert.equal(ELDORIA_ROOM_SHARDS, 8);
  const distribution = Array.from({ length: 8 }, () => 0);
  for (let i = 0; i < 1000; i++) {
    const playerId = "izzy_" + i.toString(16).padStart(32, "0");
    distribution[shardForPlayerId(playerId)]++;
  }
  assert.deepEqual(distribution, [125, 125, 125, 125, 125, 125, 125, 125]);
  assert.ok(Math.max(...distribution) <= 200);
  // Synthetic routing only: 1,000 online sessions and Cloudflare Paid must be tested separately.
});

test("room routing validates identities and rejects unbounded shard names", () => {
  assert.equal(roomNameForShard(null), "eldoria");
  assert.equal(roomNameForShard(0), "eldoria-shard-0");
  assert.equal(roomNameForShard(7), "eldoria-shard-7");
  assert.equal(parseRealtimeShard(null), null);
  assert.equal(parseRealtimeShard("0"), 0);
  assert.equal(parseRealtimeShard("7"), 7);
  for (const v of ["8", "-1", "01", "0/../../x", "", "NaN", "null", "0&room=1"]) {
    assert.throws(() => parseRealtimeShard(v));
  }
  for (const bad of ["izzy_test", "izzy_" + "x".repeat(32), "izzy_" + "a".repeat(31), ""]) {
    assert.throws(() => shardForPlayerId(bad));
  }
  for (const bad of [-1, 8, 1000, NaN, "1", 0.5]) {
    assert.throws(() => roomNameForShard(bad));
  }
});

test("Worker binds only vetted rooms, protects tickets, and supports old clients", async () => {
  const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
  const client = await readFile(new URL("../scripts/eldoria-realtime-client.js", import.meta.url), "utf8");
  const ignore = await readFile(new URL("../.assetsignore", import.meta.url), "utf8");
  assert.match(worker, /gameIdentity\(request,env\)/);
  assert.match(worker, /X-COI-Shard-Support/);
  assert.match(worker, /shardForPlayerId\(playerId\)/);
  assert.match(worker, /parseRealtimeShard\(url\.searchParams\.get\("room"\)\)/);
  assert.match(worker, /getAll\("room"\)\.length>1/);
  assert.match(worker, /roomNameForShard\(shard\)/);
  assert.match(client, /"\?room=" \+ room/);
  assert.ok(ignore.split("\n").some(line => line.trim() === "scripts/eldoria-realtime-routing.js"));
});

test("committed rally mutations invalidate all beta rooms without leaking state",async()=>{
 const {notifyCommittedRallyMutation}=await import("../scripts/eldoria-world-notify.js");
 const calls=[];
 const env={ENVIRONMENT:"beta",ELDORIA_ROOM:{idFromName:name=>name,get:name=>({fetch:async req=>{calls.push({name,method:req.method,path:new URL(req.url).pathname,body:await req.text()});return new Response(null,{status:204});}})}};
 const success=new Response("receipt",{status:201});
 assert.equal(await notifyCommittedRallyMutation(env,"POST",success),success);
 assert.equal(calls.length,9);
 assert.ok(calls.every(call=>call.method==="POST"&&call.path==="/world-changed"&&call.body===""));
 await notifyCommittedRallyMutation(env,"POST",new Response(null,{status:409}));
 await notifyCommittedRallyMutation(env,"GET",new Response(null,{status:200}));
 await notifyCommittedRallyMutation({...env,ENVIRONMENT:"production"},"POST",success);
 assert.equal(calls.length,9);
 const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
 assert.match(worker,/return await notifyCommittedRallyMutation\(env,request.method,rallyResponse\)/);
});

test("a failed realtime room cannot turn a committed rally into a failed receipt", async () => {
 const {notifyCommittedRallyMutation}=await import("../scripts/eldoria-world-notify.js");
 const attempted=[];
 const env={ENVIRONMENT:"beta",ELDORIA_ROOM:{
  idFromName:name=>name,
  get:name=>({fetch:async()=>{
   attempted.push(name);
   if(name===roomNameForShard(0))throw new Error("simulated transport failure");
   return new Response(null,{status:204});
  }})
 }};
 const receipt=new Response(JSON.stringify({success:true,collected:5000000,returned:12}),{status:200});
 const response=await notifyCommittedRallyMutation(env,"POST",receipt);
 assert.equal(response,receipt);
 assert.deepEqual(new Set(attempted),new Set([roomNameForShard(null),...Array.from({length:ELDORIA_ROOM_SHARDS},(_,i)=>roomNameForShard(i))]));
 assert.deepEqual(await response.json(),{success:true,collected:5000000,returned:12});
 const withoutBinding=new Response("committed",{status:200});
 assert.equal(await notifyCommittedRallyMutation({ENVIRONMENT:"beta"},"POST",withoutBinding),withoutBinding);
});


test("300 simulated sockets receive one world invalidation each across eight shards",async()=>{
 const {EldoriaRoom}=await import("../eldoria-room.js");
 const {notifyWorldChanged}=await import("../scripts/eldoria-world-notify.js");
 const groups=new Map(Array.from({length:ELDORIA_ROOM_SHARDS},(_,i)=>[roomNameForShard(i),[]]));
 groups.set(roomNameForShard(null),[]);
 const received=Array.from({length:300},()=>[]);
 for(let i=0;i<300;i++){
  const id="izzy_"+i.toString(16).padStart(32,"0");
  groups.get(roomNameForShard(shardForPlayerId(id))).push({send:raw=>received[i].push(JSON.parse(raw))});
 }
 const rooms=new Map([...groups].map(([name,sockets])=>[name,new EldoriaRoom({getWebSockets:()=>sockets},{ENVIRONMENT:"beta"})]));
 const env={ENVIRONMENT:"beta",ELDORIA_ROOM:{idFromName:name=>name,get:name=>rooms.get(name)}};
 assert.ok([...groups.values()].every(sockets=>sockets.length<=200));
 await notifyWorldChanged(env);
 for(const messages of received)assert.deepEqual(messages,[{type:"world_changed"}]);
 // One room transport failing must not prevent deliveries to the others.
 const bad=roomNameForShard(0);
 const failing={...env,ELDORIA_ROOM:{...env.ELDORIA_ROOM,get:name=>{
  if(name===bad)throw Error("simulated shard unavailable");
  return rooms.get(name);
 }}};
 await notifyWorldChanged(failing);
 for(let i=0;i<300;i++)assert.equal(received[i].length,shardForPlayerId("izzy_"+i.toString(16).padStart(32,"0"))===0?1:2);
 // No HTTP traffic, authentication throughput or real WebSockets measured here.
});


test("production invalidation requires explicit opt-in on both sender and room",async()=>{
 const {worldInvalidationEnabled}=await import("../scripts/eldoria-realtime-routing.js");
 const {notifyWorldChanged}=await import("../scripts/eldoria-world-notify.js");
 const {EldoriaRoom}=await import("../eldoria-room.js");
 for(const [vars,enabled] of [[{ENVIRONMENT:"production"},false],[{ENVIRONMENT:"production",WORLD_REALTIME_INVALIDATION_ENABLED:"false"},false],[{ENVIRONMENT:"production",WORLD_REALTIME_INVALIDATION_ENABLED:true},false],[{ENVIRONMENT:"preview",WORLD_REALTIME_INVALIDATION_ENABLED:"true"},false],[{ENVIRONMENT:"preview"},false],[{ENVIRONMENT:"preview",PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED:"false"},false],[{ENVIRONMENT:"preview",PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED:true},false],[{ENVIRONMENT:"preview",PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED:"true"},true],[{ENVIRONMENT:"production",PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED:"true"},false],[{ENVIRONMENT:"production",WORLD_REALTIME_INVALIDATION_ENABLED:"true"},true],[{ENVIRONMENT:"beta"},true]]){
  assert.equal(worldInvalidationEnabled(vars),enabled);
  const messages=[];
  const room=new EldoriaRoom({getWebSockets:()=>[{send:raw=>messages.push(JSON.parse(raw))}]},vars);
  const direct=await room.fetch(new Request("https://eldoria.internal/world-changed",{method:"POST"}));
  assert.equal(direct.status,enabled?204:405);
  assert.equal(messages.length,enabled?1:0);
  messages.length=0;
  await notifyWorldChanged({...vars,ELDORIA_ROOM:{idFromName:n=>n,get:()=>room}});
  assert.equal(messages.length,enabled?9:0);
  assert.ok(messages.every(m=>JSON.stringify(m)==='{"type":"world_changed"}'));
  assert.equal((await room.fetch(new Request("https://external.example/world-changed",{method:"POST"}))).status,405);
 }
});
test("production keeps world invalidation enabled (live state)",async()=>{
 const config=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 // DV-11 (08/12/2026): the file records live production, where invalidation is on.
 assert.equal(config.vars.WORLD_REALTIME_INVALIDATION_ENABLED,"true");
});

test("preview world invalidation is disabled by default and does not configure production",async()=>{
 const config=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 assert.equal(config.previews.vars.PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED,"false");
 assert.equal(config.vars.PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED,undefined);
 assert.notEqual(config.previews.d1_databases[0].database_id,config.d1_databases[0].database_id);
 // DV-11 (08/12/2026): production invalidation is live-on in the file.
 assert.equal(config.vars.WORLD_REALTIME_INVALIDATION_ENABLED,"true");
});
