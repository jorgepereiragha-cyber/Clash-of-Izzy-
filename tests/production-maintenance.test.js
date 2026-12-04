import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";
import { EldoriaRoom } from "../eldoria-room.js";
import { productionMaintenanceEnabled, productionMaintenanceResponse } from "../production-maintenance.js";

const active = { ENVIRONMENT: "production", PRODUCTION_MAINTENANCE_MODE: "true" };
const request = (path, method = "GET", headers = undefined) => new Request("https://izzy-test.invalid" + path, { method, headers });
const denied = [
  request("/api/game/state"), request("/api/public/stats"), request("/api/world/state"),
  request("/api/territory/status"), request("/api/email/verify?token=fixture"),
  request("/api/game/action", "POST"), request("/api/realtime/eldoria/ticket", "POST"),
  request("/api/realtime/eldoria", "GET", { Upgrade: "websocket" }),
  request("/api/MERCADOPAGO/webhook", "POST"), request("/api/health", "POST"),
  request("/api/health", "HEAD"), request("/api/health", "GET", { Upgrade: "websocket" }),
  request("/api/health?x=1"), request("/api/health/"), request("/api/game/state", "OPTIONS"),
];

test("trava exige valor explícito de produção e não ativa no beta ou preview", () => {
 for (const env of [{ ENVIRONMENT: "beta" }, { ENVIRONMENT: "preview" }, { ...active, PRODUCTION_MAINTENANCE_MODE: "false" }, { ENVIRONMENT: "production" }]) {
   assert.equal(productionMaintenanceEnabled(env), false);
   assert.equal(productionMaintenanceResponse(request("/api/game/state"),env),null);
 }
 assert.equal(productionMaintenanceEnabled(active),true);
});

test("Worker retorna 503 em GET, POST, upgrade e preflight antes de acessar D1 ou a sala", async () => {
 let accessed=0;
 const env={...active,get DB(){accessed++;throw Error("D1 fora da janela");},get ELDORIA_ROOM(){accessed++;throw Error("sala fora da janela");}};
 for(const req of denied){
  const response=await worker.fetch(req,env);
  assert.equal(response.status,503,req.method+" "+req.url);
  assert.equal(response.headers.get("Retry-After"),"60");
  assert.equal(response.headers.get("Cache-Control"),"no-store");
  assert.equal((await response.json()).code,"PRODUCTION_MAINTENANCE");
 }
 assert.equal(accessed,0);
});

test("health usa o verificador existente em leitura e publica o estado da trava", async () => {
 const statements=[];
 const env={...active,SESSION_SECRET:"fixture-session-secret",DB:{prepare(sql){
   statements.push(sql);assert.match(sql,/^SELECT /i);
   return {first:async()=>({ready:1}),all:async()=>({results:[]})};
 }}};
 const result=await worker.fetch(request("/api/health"),env);
 const x=await result.json();
 assert.equal(x.maintenance,true);
 assert.equal(x.checks.database,true);
 assert.equal(x.status,"not_ready"); // D1 é deliberadamente incompleto; nunca inventar 'ready'.
 assert.ok(statements.length>=3);
 assert.equal(productionMaintenanceResponse(request("/api/health"),env),null);
});

test("cron com a trava ativa não dispara banco, filas nem notificações", async () => {
 let accessed=0;
 const env={...active,get DB(){accessed++;throw Error("cron acessou D1");},get ELDORIA_ROOM(){accessed++;throw Error("cron acessou sala");}};
 await worker.scheduled({scheduledTime:Date.now()},env);
 assert.equal(accessed,0);
});

test("sala realtime não emite ticket nem consome estado enquanto a trava estiver ativa", async () => {
 let accessed=0;
 const room=new EldoriaRoom({get storage(){accessed++;throw Error("sala tentou armazenar");}},active);
 for(const [path,method] of [["/ticket","POST"],["/world-changed","POST"],["/","GET"]]){
  const r=await room.fetch(new Request("https://eldoria.internal"+path,{method}));
  assert.equal(r.status,503);
 }
 assert.equal(accessed,0);
});
