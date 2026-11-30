import assert from "node:assert/strict";
const origin=process.env.TEST_ORIGIN||"http://127.0.0.1:8789";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let health;
for(let i=0;i<45;i++){try{const r=await fetch(origin+"/api/health");if(r.ok){health=await r.json();break;}}catch{}await sleep(1000);}
assert.equal(health?.ok,true);assert.equal(health.database,true);assert.equal(health.registrationConfigured,true);
const page=await fetch(origin+"/");assert.equal(page.status,200);assert.match(await page.text(),/Clash of Eldoria/);assert.match(page.headers.get("content-security-policy")||"",/default-src 'self'/);
assert.equal((await fetch(origin+"/api/state")).status,401);
let cookie="";
async function post(path,a,originHeader=origin){const r=await fetch(origin+"/api/"+path,{method:"POST",headers:{Origin:originHeader,"Content-Type":"application/json",Cookie:cookie},body:JSON.stringify(a)});const sc=r.headers.get("set-cookie");if(sc&&r.ok)cookie=sc.split(";")[0];return {r,b:await r.json()};}
if(health.inviteRequired)assert.equal((await post("register",{name:"Smoke",invite:"wrong"})).r.status,403);
assert.equal((await post("register",{name:"Smoke",invite:"local-only-eldoria-smoke-2026"},"https://invalid.example")).r.status,403);
const reg=await post("register",{name:"Smoke Realm",invite:"local-only-eldoria-smoke-2026"});assert.equal(reg.r.status,200);assert.match(reg.b.recovery,/^[a-f0-9]{64}$/);assert.match(reg.r.headers.get("set-cookie"),/HttpOnly/);
const recovery=reg.b.recovery;
async function state(){const r=await fetch(origin+"/api/state",{headers:{Cookie:cookie}});assert.equal(r.status,200);return r.json();}
let s=await state();assert.equal(s.dragons.length,9);assert.equal(Object.keys(s.troops).length,11);assert.equal(s.state.castle,1);
const replay=await Promise.all([post("action",{type:"castle",revision:s.state.revision}),post("action",{type:"castle",revision:s.state.revision})]);assert.deepEqual(replay.map(x=>x.r.status).sort(),[200,409]);
s=await state();assert.equal(s.state.castle,2);assert.equal(s.state.resources.wood,900);
assert.equal((await post("action",{type:"train",key:"archer",count:10,revision:s.state.revision})).r.status,200);
s=await state();assert.equal(s.state.troops.archer,10);
const old=cookie;assert.equal((await post("logout",{})).r.status,200);assert.equal((await fetch(origin+"/api/state",{headers:{Cookie:old}})).status,401);
assert.equal((await post("login",{code:recovery})).r.status,200);s=await state();assert.equal(s.state.castle,2);assert.equal(s.state.troops.archer,10);
console.log("HTTP/SQLite smoke: assets, CSP, origin, invite, session, concurrent replay, persistence and login passed");
