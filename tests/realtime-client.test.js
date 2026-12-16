import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readGameToken, readRealtimePacket, requestRealtimeTicket, startRealtimePresence, realtimeRetryDelay, realtimeHeartbeatDelay, realtimeRetryAfterMs } from "../scripts/realtime-client.js";

test("realtime client reads only existing game session storage", () => {
  const fail = { getItem() { throw new Error("storage blocked"); } };
  const good = { getItem(key) { return key === "coi_game_token" ? "valid-session" : null; } };
  assert.equal(readGameToken(fail, good), "valid-session");
  assert.equal(readGameToken(null, null), "");
});

test("presence messages are restricted to aggregate Eldoria counts", () => {
  assert.deepEqual(readRealtimePacket('{"type":"presence","room":"eldoria","online":13}'), { type: "presence", online: 13 });
  assert.deepEqual(readRealtimePacket('{"type":"connected","playerId":"private"}'), { type: "connected" });
  for (const raw of ['{"type":"presence","room":"other","online":2}', '{"type":"presence","room":"eldoria","online":1000}',
    '{"type":"admin","command":"grant-gems"}', '{', "z".repeat(513)]) {
    assert.equal(readRealtimePacket(raw), null);
  }
});

test("ticket request uses same-origin POST and Bearer, and rejects malformed tickets", async () => {
  const expectedTicket = "a".repeat(72);
  let observed;
  const fetchImpl = async (url, options) => {
    observed = { url, options };
    return new Response(JSON.stringify({ ticket: expectedTicket }), {
      status: 201, headers: { "content-type": "application/json" }
    });
  };
  assert.deepEqual(await requestRealtimeTicket({ token: "private-token", fetchImpl }), { ticket: expectedTicket, room: null });
  assert.equal(observed.url, "/api/realtime/eldoria/ticket");
  assert.equal(observed.options.method, "POST");
  assert.equal(observed.options.redirect, "error");
  assert.equal(observed.options.credentials, "same-origin");
  assert.equal(observed.options.headers.Authorization, "Bearer private-token");
  assert.equal(observed.options.headers["X-COI-Shard-Support"], "1");
  await assert.rejects(requestRealtimeTicket({ token: "", fetchImpl }));
  await assert.rejects(requestRealtimeTicket({
    token: "valid", fetchImpl: async () => new Response('{"ticket":"bad"}', { status: 201 })
  }));
  await assert.rejects(requestRealtimeTicket({
    token: "valid", fetchImpl: async () => new Response('{"error":"missing"}', { status: 503 })
  }));
  assert.deepEqual(await requestRealtimeTicket({ token: "valid", fetchImpl: async () =>
    new Response(JSON.stringify({ ticket: expectedTicket, room: 7 }), { status: 201, headers: {"Content-Type":"application/json"} })
  }), { ticket: expectedTicket, room: 7 });
  await assert.rejects(requestRealtimeTicket({ token: "valid", fetchImpl: async () =>
    new Response(JSON.stringify({ ticket: expectedTicket, room: 8 }), { status: 201 })
  }));
});

test("kingdom displays realtime status without exposing principal token in a URL", async () => {
  const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
  const client = await readFile(new URL("../scripts/realtime-client.js", import.meta.url), "utf8");
  assert.match(html, /id="eldoriaPresence"/);
  assert.match(html, /startRealtimePresence\(\)/);
  assert.match(client, /"wss:\/\/" \+ windowRef\.location\.host/);
  assert.doesNotMatch(client, /new WebSocketImpl\([^;\n]*\+ token/);
});

function mockPresenceEnvironment(fetchImpl, configureWindow = () => {}, options = {}) {
  const events = (target => ({
    target,
    handlers: new Map(),
    addEventListener(name, callback) { this.handlers.set(name, callback); },
    removeEventListener(name) { this.handlers.delete(name); },
    emit(name, event = {}) { this.handlers.get(name)?.(event); }
  }));
  const documentRef = events();
  documentRef.hidden = false;
  const status = { textContent: "" };
  documentRef.getElementById = id => id === "eldoriaPresence" ? status : null;
  const windowRef = events();
  windowRef.navigator = { onLine: true };
  windowRef.location = { protocol: "https:", host: "play.example" };
  windowRef.localStorage = { getItem: () => "valid-game-token" };
  windowRef.sessionStorage = { getItem: () => null };
  configureWindow(windowRef);
  const sockets = [];
  class FakeWebSocket {
    static OPEN = 1;
    constructor(url, protocols) {
      this.url = url;
      this.protocols = protocols;
      this.listeners = new Map();
      this.readyState = 0;
      this.closed = false;
      sockets.push(this);
    }
    addEventListener(name, handler) { this.listeners.set(name, handler); }
    close() { this.closed = true; }
    send() {}
  }
  const stop = startRealtimePresence({ documentRef, windowRef, fetchImpl, WebSocketImpl: FakeWebSocket, ...options });
  return { documentRef, windowRef, status, sockets, stop };
}

const validTicketResponse = (ticket = "a".repeat(72)) => new Response(
  JSON.stringify({ ticket, room: 0 }), { status: 201, headers: { "content-type": "application/json" } }
);
const flushMicrotasks = async () => {
  for (let n = 0; n < 8; n++) await Promise.resolve();
};

test("restricted WebView storage getters recover using the alternate session", async () => {
  let calls = 0;
  const env = mockPresenceEnvironment(async (_url, options) => {
    calls++;
    assert.equal(options.headers.Authorization, "Bearer fallback-session");
    return validTicketResponse();
  }, windowRef => {
    Object.defineProperty(windowRef, "localStorage", { get() { throw new Error("SecurityError"); } });
    windowRef.sessionStorage = { getItem: () => "fallback-session" };
  });
  try {
    await flushMicrotasks();
    assert.equal(calls, 1);
    assert.equal(env.sockets.length, 1);
  } finally { env.stop(); }
});

test("both blocked storage getters fail closed without requesting a ticket", async () => {
  let calls = 0;
  const env = mockPresenceEnvironment(async () => {
    calls++;
    return validTicketResponse();
  }, windowRef => {
    for (const key of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(windowRef, key, { get() { throw new Error("SecurityError"); } });
    }
  });
  try {
    await flushMicrotasks();
    assert.equal(calls, 0);
    assert.equal(env.sockets.length, 0);
    assert.match(env.status.textContent, /Entre na conta/);
  } finally { env.stop(); }
});

test("realtime client permits only one ticket request when multiple resume events race", async () => {
  let resolveTicket;
  let count = 0;
  const fetchImpl = () => {
    count++;
    return new Promise(resolve => { resolveTicket = resolve; });
  };
  const client = mockPresenceEnvironment(fetchImpl);
  try {
    client.windowRef.emit("online");
    client.documentRef.emit("visibilitychange");
    assert.equal(count, 1, "parallel triggers cannot create two pending tickets");
    resolveTicket(validTicketResponse());
    await flushMicrotasks();
    assert.equal(client.sockets.length, 1, "only one WebSocket created");
  } finally { client.stop(); }
});

test("realtime client cancels stale ticket completions during hide and reconnect", async () => {
  const pending = [];
  const fetchImpl = (_url, options) => new Promise(resolve => pending.push({ resolve, signal: options.signal }));
  const client = mockPresenceEnvironment(fetchImpl);
  try {
    assert.equal(pending.length, 1);
    client.documentRef.hidden = true;
    client.documentRef.emit("visibilitychange");
    assert.equal(pending[0].signal.aborted, true);
    client.documentRef.hidden = false;
    client.documentRef.emit("visibilitychange");
    assert.equal(pending.length, 2);
    pending[0].resolve(validTicketResponse("b".repeat(72)));
    await flushMicrotasks();
    assert.equal(client.sockets.length, 0, "stale credential must never open a socket");
    pending[1].resolve(validTicketResponse());
    await flushMicrotasks();
    assert.equal(client.sockets.length, 1, "only latest credential is usable");
  } finally { client.stop(); }
});

test("bfcache pageshow restores WebSocket presence and shutdown removes listeners", async () => {
  const client = mockPresenceEnvironment(async () => validTicketResponse());
  try {
    await flushMicrotasks();
    assert.equal(client.sockets.length, 1);
    client.windowRef.emit("pagehide");
    assert.equal(client.sockets[0].closed, true, "pagehide closes original socket");
    client.windowRef.emit("pageshow", { persisted: true });
    await flushMicrotasks();
    assert.equal(client.sockets.length, 2, "restored page must reconnect");
  } finally { client.stop(); }
  assert.equal(client.windowRef.handlers.has("pageshow"), false, "cleanup detaches pageshow listener");
});


test("reconnect delay uses bounded exponential equal jitter", () => {
  for (const [attempt, cap] of [[1,1000],[2,2000],[3,4000],[4,8000],[5,16000],[6,30000],[99,30000]]) {
    assert.equal(realtimeRetryDelay(attempt,()=>0),cap/2);
    assert.equal(realtimeRetryDelay(attempt,()=>1),cap);
    assert.ok(realtimeRetryDelay(attempt,()=>0.4)<realtimeRetryDelay(attempt,()=>0.8));
  }
  assert.equal(realtimeRetryDelay(NaN,()=>NaN),750);
});


test("socket error closes the faulty connection and ignores late errors from old sessions",async()=>{
 const client=mockPresenceEnvironment(async()=>validTicketResponse());
 try{
  await flushMicrotasks();
  const first=client.sockets[0];
  assert.ok(first);
  first.listeners.get("error")();
  assert.equal(first.closed,false);
  assert.match(client.status.textContent,/aguardando encerramento/);
  first.listeners.get("close")({code:1006});
  client.documentRef.hidden=true;
  client.documentRef.emit("visibilitychange");
  client.documentRef.hidden=false;
  client.documentRef.emit("visibilitychange");
  await flushMicrotasks();
  assert.equal(client.sockets.length,2);
  const second=client.sockets[1];
  second.listeners.get("open")();
  const status=client.status.textContent;
  first.listeners.get("error")();
  first.listeners.get("close")({code:4002});
  assert.equal(client.status.textContent,status);
  assert.equal(second.closed,false);
 }finally{client.stop();}
});

function manualTimers() {
 let next=0; const tasks=new Map();
 const add=(fn,ms,repeat)=>{const id=++next;tasks.set(id,{fn,ms,repeat});return id;};
 return {setTimeout:(fn,ms)=>add(fn,ms,false),setInterval:(fn,ms)=>add(fn,ms,true),clearTimeout:id=>tasks.delete(id),clearInterval:id=>tasks.delete(id),
  fire(ms){const item=[...tasks].find(([,task])=>typeof ms==="function"?ms(task.ms):task.ms===ms);assert.ok(item,"timer exists: "+ms);const [id,task]=item;if(!task.repeat)tasks.delete(id);task.fn();},size:()=>tasks.size,has:ms=>[...tasks.values()].some(task=>task.ms===ms)};
}
test("ticket and handshake deadlines release stalled connections",async()=>{
 const timers=manualTimers();const pending=[];
 const env=mockPresenceEnvironment((_url,options)=>new Promise(resolve=>pending.push({resolve,signal:options.signal})),undefined,{timers});
 try{
  timers.fire(15000);assert.equal(pending[0].signal.aborted,true);assert.match(env.status.textContent,/expirou/);
  env.documentRef.hidden=true;env.documentRef.emit("visibilitychange");env.documentRef.hidden=false;env.documentRef.emit("visibilitychange");
  pending[0].resolve(validTicketResponse());pending[1].resolve(validTicketResponse());await flushMicrotasks();assert.equal(env.sockets.length,1);
  timers.fire(15000);assert.equal(env.sockets[0].closed,true);assert.match(env.status.textContent,/expirou/);
 }finally{env.stop();assert.equal(timers.size(),0);}
});
test("heartbeat pong keeps connection alive; missing pong reconnects and refreshes state",async()=>{
 const timers=manualTimers();let refresh=0;const env=mockPresenceEnvironment(async()=>validTicketResponse(),undefined,{timers,onWorldChanged:()=>refresh++});
 try{
  await flushMicrotasks();const socket=env.sockets[0];socket.readyState=1;socket.listeners.get("open")();assert.equal(refresh,1);
  timers.fire(ms => ms >= 27000 && ms <= 33000);
  assert.equal(timers.has(10000),true);
  socket.listeners.get("message")({data:'{"type":"pong","nonce":1}'});
  assert.equal(timers.has(10000),false);
  timers.fire(ms => ms >= 27000 && ms <= 33000);
  assert.equal(socket.closed,false);
  timers.fire(10000);assert.equal(socket.closed,true);assert.match(env.status.textContent,/sem resposta/);
  socket.listeners.get("message")({data:'{"type":"world_changed"}'});assert.equal(refresh,1);
  timers.fire(ms=>ms>=500&&ms<=1000);await flushMicrotasks();
  assert.equal(env.sockets.length,2);
  env.sockets[1].listeners.get("open")();
  assert.equal(refresh,2);
  assert.equal(timers.has(10000),false);
 }finally{env.stop();assert.equal(timers.size(),0);}
});


test("prolonged transient outage retries after staggered cooldown without reload", async()=>{
 const timers=manualTimers(); let calls=0;
 const env=mockPresenceEnvironment(async()=>++calls<=6?new Response("unavailable",{status:503}):validTicketResponse(),undefined,{timers});
 try{
  await flushMicrotasks();
  for(let i=0;i<5;i++){timers.fire(ms=>ms>=500&&ms<=16000);await flushMicrotasks();}
  assert.equal(calls,6);
  assert.match(env.status.textContent,/tentativa automática/);
  timers.fire(ms=>ms>=75000&&ms<=90000);await flushMicrotasks();
  assert.equal(calls,7);assert.equal(env.sockets.length,1);
 }finally{env.stop();assert.equal(timers.size(),0);}
});
test("rejected session stops automatic retries until credential changes",async()=>{
 const timers=manualTimers();let calls=0;
 const env=mockPresenceEnvironment(async()=>{calls++;return new Response("denied",{status:401});},undefined,{timers});
 try{
  await flushMicrotasks();assert.equal(calls,1);assert.equal(timers.size(),0);assert.match(env.status.textContent,/Sessão não autorizada/);
  env.windowRef.emit("online"); env.documentRef.emit("visibilitychange"); await flushMicrotasks();assert.equal(calls,1);
  env.windowRef.localStorage={getItem:()=>"new-session"};env.windowRef.emit("online");await flushMicrotasks();assert.equal(calls,2);
 }
 finally{env.stop();}
});


test("heartbeat period is staggered and bounded around 30 seconds", () => {
  assert.equal(realtimeHeartbeatDelay(() => 0), 27000);
  assert.equal(realtimeHeartbeatDelay(() => 1), 33000);
  assert.equal(realtimeHeartbeatDelay(() => 0.5), 30000);
  assert.equal(realtimeHeartbeatDelay(() => NaN), 30000);
  assert.equal(realtimeHeartbeatDelay(() => -1), 27000);
  assert.equal(realtimeHeartbeatDelay(() => 2), 33000);
});

test("Retry-After parsing accepts delta seconds and HTTP dates, rejects malformed values",()=>{
 const now=Date.parse("2026-11-29T00:00:00Z");
 assert.equal(realtimeRetryAfterMs("60",now),60000);
 assert.equal(realtimeRetryAfterMs("Sun, 29 Nov 2026 00:01:00 GMT",now),60000);
 for(const bad of [null,"","-1","0","NaN","1.5","Sat, 28 Nov 2026 23:59:00 GMT"])assert.equal(realtimeRetryAfterMs(bad,now),0);
 assert.equal(realtimeRetryAfterMs("999999999",now),86400000);
});
test("ticket backpressure survives background and online events without early retry",async()=>{
 const timers=manualTimers();let time=1000,calls=0;
 const env=mockPresenceEnvironment(async()=>++calls===1?new Response("limited",{status:429,headers:{"Retry-After":"60"}}):validTicketResponse(),undefined,{timers,now:()=>time});
 try{
  await flushMicrotasks();assert.equal(calls,1);
  env.documentRef.hidden=true;env.documentRef.emit("visibilitychange");
  time+=1000;env.documentRef.hidden=false;env.documentRef.emit("visibilitychange");env.windowRef.emit("online");
  assert.equal(calls,1);
  time+=61000;timers.fire(ms=>ms>=59500&&ms<=60000);await flushMicrotasks();
  assert.equal(calls,2);assert.equal(env.sockets.length,1);
 }finally{env.stop();assert.equal(timers.size(),0);}
});

test("automatic or stale pong cannot mask a zombie connection", async () => {
  const timers=manualTimers();
  const env=mockPresenceEnvironment(async()=>validTicketResponse(),undefined,{timers});
  try {
    await flushMicrotasks();
    const socket=env.sockets[0], sent=[];
    socket.send=value=>sent.push(JSON.parse(value));
    socket.readyState=1;
    socket.listeners.get("open")();
    timers.fire(ms=>ms>=27000&&ms<=33000);
    assert.deepEqual(sent,[{type:"ping",nonce:1}]);
    socket.listeners.get("message")({data:'{"type":"pong"}'});
    socket.listeners.get("message")({data:'{"type":"pong","nonce":2}'});
    assert.equal(timers.has(10000),true);
    socket.listeners.get("message")({data:'{"type":"pong","nonce":1}'});
    assert.equal(timers.has(10000),false);
    timers.fire(ms=>ms>=27000&&ms<=33000);
    assert.deepEqual(sent[1],{type:"ping",nonce:2});
    socket.listeners.get("message")({data:'{"type":"pong","nonce":1}'});
    socket.listeners.get("message")({data:'{"type":"pong"}'});
    assert.equal(timers.has(10000),true);
    timers.fire(10000);
    assert.equal(socket.closed,true);
    assert.match(env.status.textContent,/sem resposta/);
  } finally { env.stop(); assert.equal(timers.size(),0); }
});

test("ticket HTTP responses distinguish incompatible clients, Access HTML and transient failures", async () => {
  const request = (status, body, headers={}) => requestRealtimeTicket({
    token:"test-token",fetchImpl:async()=>new Response(body,{status,headers})
  });
  await assert.rejects(request(403,'{"code":"CLIENT_INCOMPATIBLE"}',{"Content-Type":"application/json"}),/client-incompatible/);
  await assert.rejects(request(403,'<html>Access</html>',{"Content-Type":"text/html"}),/access-denied/);
  await assert.rejects(request(403,'{"code":"CLIENT_INCOMPATIBLE"}',{"Content-Type":"text/html"}),/access-denied/);
  await assert.rejects(request(403,'{',{"Content-Type":"application/json"}),/access-denied/);
  await assert.rejects(request(403,'{}',{"Content-Type":"application/json"}),/access-denied/);
  await assert.rejects(request(401,'denied'),/session-rejected/);
  await assert.rejects(request(404,'not found'),/protocol-rejected/);
  await assert.rejects(request(201,'<html>Login</html>',{"Content-Type":"text/html"}),/protocol-rejected/);
  await assert.rejects(request(502,'unavailable',{"Retry-After":"5"}),e=>e.message==="ticket-unavailable"&&e.retryAfter==="5");
});

test("terminal close codes persist across network and WebView resume", async () => {
  for (const [code,message] of [[1008,/negado/],[4002,/Atualize/],[4003,/negado/],[4999,/incompatível/],[1000,/encerrado/]]) {
    const timers=manualTimers();let calls=0;
    const env=mockPresenceEnvironment(async()=>{calls++;return validTicketResponse();},undefined,{timers});
    try {
      await flushMicrotasks();const socket=env.sockets[0];
      socket.listeners.get("error")();
      socket.listeners.get("close")({code});
      assert.match(env.status.textContent,message);
      env.windowRef.emit("online");env.documentRef.hidden=true;env.documentRef.emit("visibilitychange");
      env.documentRef.hidden=false;env.documentRef.emit("visibilitychange");env.windowRef.emit("pageshow",{persisted:true});
      await flushMicrotasks();assert.equal(calls,1);assert.equal(timers.size(),0);
    } finally {env.stop();}
  }
});

test("expired WebSocket session requires a different credential", async () => {
  const timers=manualTimers();let calls=0;
  const env=mockPresenceEnvironment(async()=>{calls++;return validTicketResponse();},undefined,{timers});
  try {
    await flushMicrotasks();env.sockets[0].listeners.get("close")({code:4001});
    env.windowRef.emit("online");await flushMicrotasks();assert.equal(calls,1);assert.equal(timers.size(),0);
    env.windowRef.localStorage={getItem:()=>"renewed-session"};env.windowRef.emit("online");await flushMicrotasks();
    assert.equal(calls,2);assert.equal(env.sockets.length,2);
  } finally {env.stop();}
});

test("maintenance close delays reconnect even after visibility and online events", async () => {
  const timers=manualTimers();let calls=0;let time=1000;
  const env=mockPresenceEnvironment(async()=>{calls++;return validTicketResponse();},undefined,{timers,now:()=>time});
  try {
    await flushMicrotasks();env.sockets[0].listeners.get("close")({code:1012});
    assert.match(env.status.textContent,/manutenção/);
    env.documentRef.hidden=true;env.documentRef.emit("visibilitychange");env.documentRef.hidden=false;env.documentRef.emit("visibilitychange");env.windowRef.emit("online");
    assert.equal(calls,1);
    time+=62000;timers.fire(ms=>ms>=60500&&ms<=61000);await flushMicrotasks();assert.equal(calls,2);
  } finally {env.stop();}
});

test("socket error without close falls back to bounded recovery", async () => {
  const timers=manualTimers();const env=mockPresenceEnvironment(async()=>validTicketResponse(),undefined,{timers});
  try {
    await flushMicrotasks();const socket=env.sockets[0];socket.listeners.get("error")();
    assert.equal(socket.closed,false);timers.fire(1000);assert.equal(socket.closed,true);
    assert.match(env.status.textContent,/tentando reconectar/);
  } finally {env.stop();}
});
