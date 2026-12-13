import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { deploymentMaintenanceEnabled, deploymentMaintenanceResponse } from "../deployment-maintenance.js";

const origin = "https://example.invalid";
const production = { ENVIRONMENT: "production", PRODUCTION_MAINTENANCE_MODE: "true" };
const preview = { ENVIRONMENT: "preview", PREVIEW_DEPLOYMENT_MAINTENANCE_MODE: "true" };

test("P1: off by default and independent across environments", () => {
  assert.equal(deploymentMaintenanceEnabled(undefined), false);
  for (const ENVIRONMENT of ["production", "preview", "beta"]) {
    assert.equal(deploymentMaintenanceEnabled({ENVIRONMENT}), false);
    assert.equal(deploymentMaintenanceEnabled({ENVIRONMENT, BETA_MAINTENANCE_MODE:"true"}), false);
  }
  assert.equal(deploymentMaintenanceEnabled({...production, ENVIRONMENT:"preview"}), false);
  assert.equal(deploymentMaintenanceEnabled({...preview, ENVIRONMENT:"production"}), false);
  assert.equal(deploymentMaintenanceEnabled({...production, ENVIRONMENT:"beta"}), false);
  assert.equal(deploymentMaintenanceEnabled({...production, PRODUCTION_MAINTENANCE_MODE:true}), false);
  assert.equal(deploymentMaintenanceEnabled(production), true);
  assert.equal(deploymentMaintenanceEnabled(preview), true);
});

test("P2–P5: only exact health GET survives; blocked calls are retryable and uncacheable", async () => {
  for (const env of [production, preview]) {
    assert.equal(deploymentMaintenanceResponse(new Request(origin+"/api/health"),env), null);
    for (const [method,path,headers] of [
      ["GET","/api/game/state"], ["GET","/api/email/verify"], ["GET","/api/health/"],
      ["GET","/api/realtime/eldoria",{Upgrade:"websocket"}],
      ["POST","/api/realtime/eldoria/ticket"], ["POST","/api/health"],
      ["OPTIONS","/api/game/state"], ["HEAD","/api/health"],
      ["POST","/api/game/start"], ["POST","/api/webhook/mercadopago"],
      ["GET","/kingdom.html"]
    ]) {
      const result=deploymentMaintenanceResponse(new Request(origin+path,{method,headers}),env);
      assert.equal(result.status,503,method+" "+path);
      assert.equal(result.headers.get("cache-control"),"no-store");
      assert.equal(result.headers.get("retry-after"),"60");
      assert.equal((await result.json()).code,"GAME_MAINTENANCE");
    }
  }
});

const workerSource=readFileSync(new URL("../worker.js",import.meta.url),"utf8");

// Execute the real dispatch methods with a deliberately poisoned binding. No
// handler, asset access or cron routine can be called while maintenance is active.
test("P6–P7: the real Worker dispatch exits before any cron or HTTP write", async () => {
  const from=workerSource.indexOf("export default {");
  // O despacho real termina no "};" do objeto; o corpo do jogo vive em
  // handleFetch, fora do objeto, e é substituído aqui pelo throw de sempre.
  const through=workerSource.indexOf("\n};",from);
  assert.ok(from>=0 && through>from);
  const context={ deploymentMaintenanceEnabled, deploymentMaintenanceResponse,
    betaMaintenanceEnabled:()=>false, betaMaintenanceResponse:()=>null, Request, URL,
    recordRouteLatency:()=>{},
    handleFetch:async()=>{ throw Error("request reached game code"); } };
  const handlers=vm.runInNewContext("("+workerSource.slice(from,through).replace("export default ","")+"})",context);
  const env=new Proxy({...production},{get(obj,key) {
    assert.ok(Object.hasOwn(obj,key),"unexpected binding: "+String(key)); return obj[key];
  }});
  await handlers.scheduled({},env);
  const result=await handlers.fetch(new Request(origin+"/api/game/state"),env);
  assert.equal(result.status,503);
  const open={...env,PRODUCTION_MAINTENANCE_MODE:"false"};
  await assert.rejects(handlers.fetch(new Request(origin+"/api/game/state"),open),/reached game code/);
});

test("P8: health reports maintenance without weakening existing checks", () => {
  assert.match(workerSource,/maintenance:deploymentMaintenanceEnabled\(env\)/);
  assert.match(workerSource,/const ready=checks\.database&&checks\.session&&checks\.schema;/);
  assert.match(workerSource,/\}\},ready\?200:503\)/);
});

test("P8 realtime: maintenance closes existing sockets, disables automatic pong and blocks ticket storage", async()=>{
  const {EldoriaRoom}=await import("../realtime-room.js");
  const writes=[];
  const messages=[], closes=[], autoResponses=[];
  let listCalls=0;
  const socket={send:value=>messages.push(JSON.parse(value)),close:(...args)=>closes.push(args)};
  const storage={
    list:async()=>{listCalls++;return new Map([["expired",{expiresAt:1}]]);},
    delete:async key=>writes.push(["delete",key]),
    setAlarm:async at=>writes.push(["setAlarm",at]),
    put:async()=>assert.fail("unexpected ticket write"),
    transaction:async()=>assert.fail("unexpected ticket consume")
  };
  const env={...preview};
  const room=new EldoriaRoom({storage,getWebSockets:()=>[socket],setWebSocketAutoResponse:(...args)=>autoResponses.push(args)},env);
  await room.alarm();
  await room.alarm();
  const blocked=await room.fetch(new Request(origin+"/ticket",{method:"POST",headers:{"X-COI-Player-Id":"izzy_"+"a".repeat(32)}}));
  assert.equal(blocked.status,503);
  await room.webSocketMessage(socket,'{"type":"ping","nonce":1}');
  assert.deepEqual(messages,[],"a paused room must never acknowledge application liveness");
  assert.ok(closes.length>0,"existing sockets receive maintenance close");
  assert.ok(closes.every(([code])=>code===1012),"maintenance uses 1012, not a transient internal error");
  assert.ok(autoResponses.length>0);
  assert.ok(autoResponses.every(args=>args.length===0),"hibernation auto-pong must be disabled");
  assert.equal(listCalls,0,"maintenance must not scan ticket storage");
  assert.deepEqual(writes,[]);
  env.PREVIEW_DEPLOYMENT_MAINTENANCE_MODE="false";
  await room.alarm();
  assert.equal(listCalls,1);
  assert.deepEqual(writes,[["delete","expired"]]);
});
