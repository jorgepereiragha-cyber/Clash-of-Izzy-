import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
const begin = html.indexOf("function readKingdomGameToken(){");
const end = html.indexOf("let kingdomConnectInFlight=false;", begin);
assert.ok(begin > 0 && end > begin, "token storage helpers must exist");
const helpers = html.slice(begin, end);

function storage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}
const denied = {
  getItem() { throw new Error("denied"); },
  setItem() { throw new Error("denied"); },
  removeItem() { throw new Error("denied"); }
};
function sandbox(local, session, memory = null) {
  const ctx = vm.createContext({ localStorage: local, sessionStorage: session, token: memory });
  vm.runInContext(helpers, ctx);
  return expr => vm.runInContext(expr, ctx);
}

test("reino retoma token do sessionStorage quando localStorage falha", () => {
  const session = storage({ coi_game_token: "existing-kingdom-session" });
  const run = sandbox(denied, session);
  assert.equal(run("readKingdomGameToken()"), "existing-kingdom-session");
  run('token = "existing-kingdom-session"');
  assert.equal(run("saveKingdomGameToken()"), true);
  assert.equal(session.getItem("coi_game_token"), "existing-kingdom-session");
  assert.equal(run("canPersistKingdomGameToken()"), true);
});

test("reino não cria conta anônima quando nenhum armazenamento funciona", () => {
  const run = sandbox(denied, denied);
  assert.throws(() => run("readKingdomGameToken()"), /bloqueou o armazenamento/);
  assert.equal(run("canPersistKingdomGameToken()"), false);
  const connect = html.slice(html.indexOf("async function connect(){"), html.indexOf("function drawKingdomScene(", html.indexOf("async function connect(){")));
  const preflight = connect.indexOf("if(!canPersistKingdomGameToken())");
  const createGuest = connect.indexOf('request("/game/start"');
  assert.ok(preflight >= 0 && createGuest > preflight, "storage must be writable before creating a guest account");
  assert.ok(!connect.includes('localStorage.getItem(') && !connect.includes('sessionStorage.getItem('), 'connect must use guarded readers');
});

test("retries on kingdom connection do not duplicate ambiguous anonymous creation", () => {
  const source=html.slice(html.indexOf("async function connect(){"),html.indexOf("function drawKingdomScene("));
  assert.match(source,/let guestCreationAttempted=false/);
  assert.match(source,/guestCreationAttempted=true/);
  assert.match(source,/if\(!guestCreationAttempted\|\|token\)\{/);
  assert.match(source,/guestCreationAttempted&&!token/);
  assert.match(source,/A criação pode ter sido processada/);
});

test("token em memória permanece disponível após bloqueio de ambos os armazenamentos", () => {
  const run = sandbox(denied, denied, "in-memory-kingdom-token");
  assert.equal(run("readKingdomGameToken()"), "in-memory-kingdom-token");
  assert.equal(run("saveKingdomGameToken()"), false);
});

function requestHarness(fetchImpl){
 const begin=html.indexOf("async function request(path,options={}){");
 const end=html.indexOf("const analyticsSessionId=",begin);
 assert.ok(begin>=0&&end>begin);
 let expire,cleared=false,signal;
 const sandbox={
  API:"/api",token:"existing-token",AbortController,
  fetch:(path,options)=>{signal=options.signal;return fetchImpl(path,options);},
  window:{setTimeout(fn,ms){assert.equal(ms,15000);expire=fn;return 1;},
   clearTimeout(id){assert.equal(id,1);cleared=true;}}
 };
 vm.createContext(sandbox);
 vm.runInContext(html.slice(begin,end),sandbox);
 return {request:sandbox.request,expire:()=>expire(),cleared:()=>cleared,signal:()=>signal};
}

test("kingdom request deadline releases synchronization even when fetch ignores abort",async()=>{
 const h=requestHarness(()=>new Promise(()=>{}));
 const pending=h.request("/game/state");
 h.expire();
 await assert.rejects(pending,/15 segundos/);
 assert.equal(h.signal().aborted,true);
 assert.equal(h.cleared(),true);
});

test("kingdom request deadline also bounds a stalled response body",async()=>{
 const h=requestHarness(async()=>({ok:true,json:()=>new Promise(()=>{})}));
 const pending=h.request("/game/state");
 await Promise.resolve();
 h.expire();
 await assert.rejects(pending,/15 segundos/);
 assert.equal(h.cleared(),true);
});

test("kingdom request retains session and bypasses stale HTTP cache",async()=>{
 const h=requestHarness(async(path,options)=>{
  assert.equal(path,"/api/game/state");
  assert.equal(options.headers.Authorization,"Bearer existing-token");
  assert.equal(options.cache,"no-store");
  return {ok:true,json:async()=>({state:{kingdom:{id:7}}})};
 });
 assert.equal((await h.request("/game/state")).state.kingdom.id,7);
 assert.equal(h.cleared(),true);
});

test("kingdom request preserves HTTP authentication failure",async()=>{
 const h=requestHarness(async()=>({ok:false,status:401,json:async()=>({error:"Sessão expirada"})}));
 await assert.rejects(h.request("/game/state"),error=>error.status===401&&error.message==="Sessão expirada");
 assert.equal(h.cleared(),true);
});
