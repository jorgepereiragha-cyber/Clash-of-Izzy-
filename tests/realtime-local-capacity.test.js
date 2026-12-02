import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { spawn } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtemp, rm } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const SESSION_SECRET = "clash-of-izzy-runtime-integration-secret";

function runCli(args, timeoutMs = 120_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [wrangler, ...args], {
      cwd: root,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const append = chunk => {
      output = (output + chunk.toString()).slice(-20_000);
    };
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Wrangler ultrapassou o tempo limite.\n" + output));
    }, timeoutMs);
    child.once("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error("Wrangler terminou com código " + code + ".\n" + output));
    });
  });
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function waitForWorker(baseUrl, child, getOutput) {
  const deadline = Date.now() + 45_000;
  let lastError = "O Worker ainda não respondeu.";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error("Wrangler encerrou antes de abrir a porta.\n" + getOutput());
    }
    try {
      const response = await fetch(baseUrl + "/api/health", { signal: AbortSignal.timeout(2500) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 200 && data.ok === true) return;
      lastError = "Health respondeu HTTP " + response.status + ": " + JSON.stringify(data);
    } catch (error) {
      lastError = String(error?.message || error);
    }
    await delay(350);
  }
  throw new Error("Worker local não ficou pronto: " + lastError + "\n" + getOutput());
}

function makeApi(baseUrl) {
  return async function api(route, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.token) headers.Authorization = "Bearer " + options.token;
    if (options.body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(baseUrl + route, {
      method: options.method || "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data, headers: response.headers };
  };
}


import { performance } from "node:perf_hooks";
import { shardForPlayerId } from "../scripts/eldoria-realtime-routing.js";

// Real local transport/DO/D1 test, never a remote stress test.
// Seed synthetic identities; replace six transport slots with complete game sessions.
test("local Worker + D1 + Durable Objects: 300 concurrent authenticated WebSockets", {timeout:300000}, async t=>{
 const persistDir=await mkdtemp(path.join(os.tmpdir(),"eldoria-realtime-capacity-"));
 let child=null,output="";
 const sockets=new Set(),live=new Set(),latencies=[],reconnectLatencies=[];
 const byPlayer=new Map();
 const heartbeatLatencies=[];
 const connectionStages={initial:[],reconnect:[]};
 const counts=Array(8).fill(0);
 const realTokens=new Map();
 const players=Array.from({length:300},(_,i)=>"izzy_"+i.toString(16).padStart(32,"0"));
 function tokenFor(sub){
  if(realTokens.has(sub))return realTokens.get(sub);
  const claims=Buffer.from(JSON.stringify({sub,scope:"game",exp:Math.floor(Date.now()/1000)+3600})).toString("base64url");
  return claims+"."+createHmac("sha256",SESSION_SECRET).update(claims).digest("base64url");
 }
 async function connect(baseUrl,api,player,{reconnect=false}={}){
  const start=performance.now();
  const response=await api("/api/realtime/eldoria/ticket",{method:"POST",token:tokenFor(player),headers:{"X-COI-Shard-Support":"1"}});
  const ticketReady=performance.now();
  assert.equal(response.status,201,"local authenticated ticket");
  assert.equal(response.data.room,shardForPlayerId(player));
  assert.match(response.data.ticket,/^[a-f0-9-]{72}$/i);
  const handshakeStart=performance.now();
  let openedAt=null;
  const ws=new WebSocket(baseUrl.replace(/^http:/,"ws:")+"/api/realtime/eldoria?room="+response.data.room,["coi-eldoria","coi-ticket."+response.data.ticket]);
  sockets.add(ws);
  ws.addEventListener("close",()=>live.delete(ws));
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>finish(new Error("local realtime heartbeat timeout")),15000);
   let done=false;
   function finish(error){if(done)return;done=true;clearTimeout(timeout);if(error)reject(error);else resolve();}
   ws.addEventListener("open",()=>{openedAt=performance.now();live.add(ws);try{ws.send('{"type":"ping"}');}catch(e){finish(e);}});
   ws.addEventListener("error",()=>finish(new Error("local WebSocket error")));
   ws.addEventListener("close",()=>finish(new Error("local WebSocket closed before pong")));
   ws.addEventListener("message",event=>{try{if(JSON.parse(event.data).type==="pong")finish();}catch(e){finish(e);}});
  });
  byPlayer.set(player,ws);
  const pongAt=performance.now();
  assert.ok(openedAt!==null,"handshake opens before first pong");
  connectionStages[reconnect?"reconnect":"initial"].push({ticketMs:ticketReady-start,handshakeMs:openedAt-handshakeStart,firstPongMs:pongAt-openedAt});
  (reconnect?reconnectLatencies:latencies).push(pongAt-start);
  if(!reconnect)counts[response.data.room]++;
 }
 try{
  await runCli(["--config","wrangler.jsonc","d1","migrations","apply","clash-of-izzy-db","--local","--persist-to",persistDir]);
  for(let offset=0;offset<players.length;offset+=50){
   const values=players.slice(offset,offset+50).map(id=>"('"+id+"','Synthetic realtime test',0)").join(",");
   await runCli(["--config","wrangler.jsonc","d1","execute","clash-of-izzy-db","--local","--persist-to",persistDir,"--command","INSERT INTO players(player_id,name,gems) VALUES "+values+";"]);
  }
  const port=await freePort();
  // Isolate the inspector from concurrent Wrangler dev processes in node --test.
  let inspectorPort = await freePort();
  while (inspectorPort === port) inspectorPort = await freePort();
  const baseUrl="http://127.0.0.1:"+port;
  child=spawn(process.execPath,[wrangler,"--config","wrangler.jsonc","dev","--local","--persist-to",persistDir,"--ip","127.0.0.1","--port",String(port),"--inspector-port",String(inspectorPort),"--var","SESSION_SECRET:"+SESSION_SECRET,"--log-level","error"],{cwd:root,env:{...process.env,CI:"1",WRANGLER_SEND_METRICS:"false",NO_COLOR:"1"},stdio:["ignore","pipe","pipe"]});
  const append=chunk=>{output=(output+chunk.toString()).slice(-20000);};
  child.stdout.on("data",append);child.stderr.on("data",append);
  await waitForWorker(baseUrl,child,()=>output);
  const api=makeApi(baseUrl);
  assert.equal((await api("/api/realtime/eldoria/ticket",{method:"POST"})).status,401);
  // Create discoverable kingdoms using the real public game flow before load.
  // Synthetic transport identities alone have neither nicknames nor kingdoms.
  const searchableNicknames=new Set();
  const gameplayFixtures=[];
  for(let i=0;i<6;i++){
   const nickname="SyntheticLord"+String(i).padStart(2,"0");
   const started=await api("/api/game/start",{method:"POST",body:{}});
   assert.equal(started.status,201,"create local search fixture kingdom");
   assert.ok(started.data.token);
   const kingdomId=Number(started.data.state?.kingdom?.id);
   assert.ok(Number.isSafeInteger(kingdomId)&&kingdomId>0);
   // Bind the actual issued game session to a slot in the 300-client cohort.
   const playerId=JSON.parse(Buffer.from(started.data.token.split(".")[0],"base64url").toString("utf8")).sub;
   assert.equal(typeof playerId,"string");
   assert.ok(playerId.length>0&&!players.includes(playerId)&&!realTokens.has(playerId));
   realTokens.set(playerId,started.data.token);
   players[290+i]=playerId; // Includes index 290 in the 10% reconnect cohort.
   gameplayFixtures.push({token:started.data.token,kingdomId,playerId});
   const named=await api("/api/game/action",{method:"POST",token:started.data.token,body:{type:"set_nickname",nickname}});
   assert.equal(named.status,200,"register indexed public nickname");
   searchableNicknames.add(nickname);
  }
  assert.equal(searchableNicknames.size,6);
  assert.equal(new Set(gameplayFixtures.map(f=>f.kingdomId)).size,6);

  for(let offset=0;offset<players.length;offset+=25){
   const outcomes=await Promise.allSettled(players.slice(offset,offset+25).map(player=>connect(baseUrl,api,player)));
   const failure=outcomes.find(x=>x.status==="rejected");
   if(failure)throw failure.reason;
  }
  assert.equal(live.size,300,"all 300 sockets simultaneously connected");
  assert.equal(latencies.length,300);
  assert.equal(new Set(players).size,300);
  for(const fixture of gameplayFixtures)assert.ok(live.has(byPlayer.get(fixture.playerId)),"real kingdom session has an open transport");
  assert.ok(counts.every(n=>n>0&&n<=200));
  // Verify every client after ramp and again after a realistic partial disconnect.
  async function verifyAllPongs(){
   assert.equal(live.size,300);
   await Promise.all([...live].map(ws=>new Promise((resolve,reject)=>{
   const started=performance.now();
   const timer=setTimeout(()=>finish(new Error("steady-state pong timeout")),15000);
   let done=false;
   const onMessage=e=>{try{if(JSON.parse(e.data).type==="pong")finish();}catch(err){finish(err);}};
   const onClose=()=>finish(new Error("socket closed during steady state"));
   function finish(error){if(done)return;done=true;clearTimeout(timer);ws.removeEventListener("message",onMessage);ws.removeEventListener("close",onClose);if(error)reject(error);else {heartbeatLatencies.push(performance.now()-started);resolve();}}
   ws.addEventListener("message",onMessage);ws.addEventListener("close",onClose);
   try{ws.send('{"type":"ping"}');}catch(e){finish(e);}
  })));
   assert.equal(live.size,300);
  }
  await verifyAllPongs();
  // Simulate 10% of clients losing transport; use fresh tickets on reconnect.
  const recovering=players.filter((_,i)=>i%10===0);
  await Promise.all(recovering.map(player=>new Promise((resolve,reject)=>{
   const ws=byPlayer.get(player);
   const timer=setTimeout(()=>{ws.removeEventListener('close',onClose);reject(new Error('disconnect timeout'));},10000);
   function onClose(){clearTimeout(timer);resolve();}
   ws.addEventListener('close',onClose,{once:true});
   try{ws.close(1000,'test network recovery');}catch(error){clearTimeout(timer);ws.removeEventListener('close',onClose);reject(error);}
  })));
  assert.equal(live.size,270,'unaffected connections survive partial disconnect');
  for(let offset=0;offset<recovering.length;offset+=10){
   const outcomes=await Promise.allSettled(recovering.slice(offset,offset+10).map(player=>connect(baseUrl,api,player,{reconnect:true})));
   const failure=outcomes.find(x=>x.status==='rejected');
   if(failure)throw failure.reason;
  }
  assert.equal(reconnectLatencies.length,30);
  assert.ok(recovering.includes(gameplayFixtures[0].playerId),"a complete kingdom session exercised reconnect");
  await verifyAllPongs();
  // Sustain all 300 sessions for 30 seconds after reconnect, with concurrent D1 health probes.
  const holdStart=performance.now(),roundLatencies=[],healthLatencies=[],searchLatencies=[],gameplayLatencies=[];
  for(let round=0;round<3;round++){
   await delay(10000);
   const roundStart=performance.now();
   const health=async()=>{
    const started=performance.now();
    const response=await api("/api/health");
    healthLatencies.push(performance.now()-started);
    assert.equal(response.status,200);
    assert.equal(response.data.ok,true);
    assert.equal(response.data.checks?.database,true);
   };
   // Thirty distinct authenticated players search per round while all 300
   // transports remain open. Stay below the shared 180/min network search quota.
   const search=async()=>{
    const cohort=players.slice(round*30,(round+1)*30);
    for(let offset=0;offset<cohort.length;offset+=10){
     const results=await Promise.allSettled(cohort.slice(offset,offset+10).map(async player=>{
      const started=performance.now();
      const response=await api("/api/game/search?type=players&q=Synthetic&limit=5",{token:tokenFor(player)});
      searchLatencies.push(performance.now()-started);
      assert.equal(response.status,200,"authenticated search under realtime load");
      assert.ok(Array.isArray(response.data.results));
      assert.equal(response.data.results.length,5,"search must return populated indexed results, not an empty HTTP 200");
      assert.equal(new Set(response.data.results.map(item=>item.nickname)).size,5,"unique public search matches");
      for(const item of response.data.results){
       assert.equal(item.type,"player");
       assert.ok(searchableNicknames.has(item.nickname),"expected seeded nickname");
       assert.ok(!("player_id" in item)&&!("email" in item),"no private account data");
      }
     }));
     const failed=results.find(result=>result.status==="rejected");
     if(failed)throw failed.reason;
    }
   };
   // Exercise full kingdom state, not only synthetic transport and search identities.
   const gameplay=async()=>{
    const reads=await Promise.allSettled(gameplayFixtures.map(async fixture=>{
     assert.ok(live.has(byPlayer.get(fixture.playerId)),"same kingdom session connected during state read");
     const started=performance.now();
     const response=await api("/api/game/state",{token:fixture.token});
     gameplayLatencies.push(performance.now()-started);
     assert.equal(response.status,200,"kingdom state under realtime load");
     const state=response.data.state;
     assert.equal(Number(state?.kingdom?.id),fixture.kingdomId,"session must retain its own kingdom");
     for(const key of ["food","wood","stone","iron","gold"])assert.ok(Number.isFinite(Number(state.kingdom[key]))&&Number(state.kingdom[key])>=0,"valid kingdom resource: "+key);
     assert.ok(Array.isArray(state.troops),"troops loaded");
     assert.ok(Array.isArray(state.heroInventory)&&state.heroInventory.length>=1,"initial hero loaded");
     assert.ok(live.has(byPlayer.get(fixture.playerId)),"same kingdom session remains connected after state read");
    }));
    const failed=reads.find(result=>result.status==="rejected");
    if(failed)throw failed.reason;
   };
   const outcomes=await Promise.allSettled([verifyAllPongs(),health(),search(),gameplay()]);
   const failed=outcomes.find(result=>result.status==="rejected");
   if(failed)throw failed.reason;
   roundLatencies.push(Math.round(performance.now()-roundStart));
  }
  assert.equal(live.size,300);
  assert.equal(heartbeatLatencies.length,1500,"five successful heartbeat rounds for every client");
  assert.ok(heartbeatLatencies.every(ms=>Number.isFinite(ms)&&ms>=0&&ms<15000));
  assert.equal(searchLatencies.length,90,"90 authenticated searches during sustained realtime");
  assert.ok(searchLatencies.every(ms=>Number.isFinite(ms)&&ms>=0&&ms<15000));
  assert.equal(gameplayLatencies.length,18,"six complete kingdoms across three rounds");
  assert.ok(gameplayLatencies.every(ms=>Number.isFinite(ms)&&ms>=0&&ms<15000));
  const sortedGameplay=[...gameplayLatencies].sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({environment:"local",scenario:"realtime+kingdom-state",samples:sortedGameplay.length,distinctKingdoms:gameplayFixtures.length,connectedKingdoms:gameplayFixtures.filter(f=>live.has(byPlayer.get(f.playerId))).length,openSockets:live.size,p95Ms:Math.round(sortedGameplay[Math.ceil(sortedGameplay.length*.95)-1]),maxMs:Math.round(sortedGameplay.at(-1))}));
  const sortedSearch=[...searchLatencies].sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({environment:"local",scenario:"realtime+authenticated-search",searchSamples:sortedSearch.length,searchP95Ms:Math.round(sortedSearch[Math.ceil(sortedSearch.length*.95)-1]),searchP99Ms:Math.round(sortedSearch[Math.ceil(sortedSearch.length*.99)-1]),searchMaxMs:Math.round(sortedSearch.at(-1))}));
  const sortedHeartbeat=[...heartbeatLatencies].sort((a,b)=>a-b);
  const heartbeatPercentile=p=>Math.round(sortedHeartbeat[Math.ceil(sortedHeartbeat.length*p)-1]);
  t.diagnostic(JSON.stringify({environment:"local",heartbeatSamples:heartbeatLatencies.length,heartbeatP50Ms:heartbeatPercentile(.5),heartbeatP95Ms:heartbeatPercentile(.95),heartbeatP99Ms:heartbeatPercentile(.99),heartbeatMaxMs:Math.round(sortedHeartbeat.at(-1)),sustainedConnections:live.size,holdMs:Math.round(performance.now()-holdStart),heartbeatRounds:roundLatencies.length,roundLatenciesMs:roundLatencies,healthLatenciesMs:healthLatencies.map(Math.round)}));
  // Break down the combined admission latency to identify the actual bottleneck
  // instead of optimizing D1 or WebSockets based on an aggregate alone.
  for(const [phase,samples] of Object.entries(connectionStages)){
   assert.equal(samples.length,phase==="initial"?300:30);
   const metrics={};
   for(const key of ["ticketMs","handshakeMs","firstPongMs"]){
    const values=samples.map(sample=>sample[key]).sort((a,b)=>a-b);
    assert.ok(values.every(value=>Number.isFinite(value)&&value>=0));
    metrics[key]={p50:Math.round(values[Math.ceil(values.length*.5)-1]),p95:Math.round(values[Math.ceil(values.length*.95)-1]),p99:Math.round(values[Math.ceil(values.length*.99)-1]),max:Math.round(values.at(-1))};
   }
   t.diagnostic(JSON.stringify({environment:"local",scenario:"connection-stage-latency",phase,samples:samples.length,metrics}));
  }
  reconnectLatencies.sort((a,b)=>a-b);
  latencies.sort((a,b)=>a-b);
  t.diagnostic(JSON.stringify({environment:"local",connections:live.size,shardCounts:counts,ticketAndPongP95Ms:Math.round(latencies[Math.ceil(latencies.length*.95)-1]),maxMs:Math.round(latencies.at(-1)),reconnected:reconnectLatencies.length,reconnectP95Ms:Math.round(reconnectLatencies[Math.ceil(reconnectLatencies.length*.95)-1]),postReconnectHoldMs:30000}));
 }finally{
  for(const ws of sockets){try{ws.close();}catch{}}
  if(child&&child.exitCode===null){const stopped=new Promise(resolve=>child.once("close",resolve));child.kill("SIGTERM");await Promise.race([stopped,delay(3000)]);if(child.exitCode===null){child.kill("SIGKILL");await Promise.race([stopped,delay(3000)]);}}
  await rm(persistDir,{recursive:true,force:true,maxRetries:5,retryDelay:250});
 }
});
