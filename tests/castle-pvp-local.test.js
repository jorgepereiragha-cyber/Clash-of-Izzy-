// Offline runtime smoke: deploys nothing and never connects to Cloudflare.
// Runs the actual Worker and beta-only D1 migrations using Wrangler's local emulator.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
const testUuid = "0ef0ef0e-0000-4000-8000-000000000001"; // synthetic, local only

async function command(args, deadlineMs = 120_000) {
  // Explicit local-only argument policy. A failed check aborts before any CLI is called.
  if (args.some(arg => /--remote|deploy|secret|publish|delete|create/i.test(String(arg)))) {
    throw new Error("Remote, deployment or destructive command forbidden in beta smoke");
  }
  return await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [wrangler, ...args], {
      cwd: root,
      env: { ...process.env, CI: "1", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const capture = bytes => { output = (output + String(bytes)).slice(-25000); };
    child.stdout.on("data", capture);
    child.stderr.on("data", capture);
    const timer = setTimeout(() => child.kill("SIGKILL"), deadlineMs);
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error("Local Wrangler failed (code " + code + "): " + output));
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
async function ready(base, child, output) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("Local Worker exited early: " + output());
    try {
      const res = await fetch(base + "/api/health", { signal: AbortSignal.timeout(3000) });
      const data = await res.json();
      if (res.status === 200 && data.status === "ready") return data;
      if (res.status === 503) throw new Error("Beta local schema not ready: " + JSON.stringify(data));
    } catch (e) {
      if (String(e.message || "").includes("schema not ready")) throw e;
    }
    await delay(300);
  }
  throw new Error("Local beta Worker did not start: " + output());
}
async function http(base, endpoint, { method = "GET", body, cookie, bearer, origin, redirect = "manual" } = {}) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (bearer) headers.Authorization = "Bearer " + bearer;
  if (origin) headers.Origin = origin;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(base + endpoint, {
    method, headers, redirect,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000)
  });
  return { status: response.status, headers: response.headers,
    data: await response.json().catch(() => ({})) };
}

test("real local castle-to-castle journey resumes safely after going offline", {timeout:180000}, async()=>{
 const persist=await mkdtemp(path.join(os.tmpdir(),"coi-pvp-local-"));
 const cfgFile=path.join(root,"wrangler.pvp.local-"+randomUUID()+".jsonc");
 let worker,out="";
 try{
  const config=JSON.parse(await readFile(path.join(root,"wrangler.beta.jsonc"),"utf8"));
  assert.equal(config.name,"clash-of-izzy-beta");
  assert.equal(config.vars.ENVIRONMENT,"beta");
  assert.equal(config.vars.INVITE_ONLY,"true");
  config.d1_databases[0].database_id=testUuid;
  Object.assign(config.vars,{CASTLE_PVP_MARCHES_ENABLED:"true",CASTLE_PVP_ENABLED:"true",CASTLE_SHIELDS_ENABLED:"true"});
  await writeFile(cfgFile,JSON.stringify(config));
  const cfg=path.basename(cfgFile), common=["--config",cfg,"d1"];
  const execute=(...suffix)=>command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,...suffix]);
  await command([...common,"migrations","apply","clash-of-izzy-beta-db","--local","--persist-to",persist]);
  await execute("--file","beta/schema.sql");
  const keys=["A","B","D"].map(x=>"IZZY-"+x.repeat(20));
  await execute("--command","INSERT INTO beta_invites(code_hash,max_uses) VALUES "+keys.map(x=>"('"+createHash("sha256").update(x).digest("hex")+"',1)").join(","));
  const port=await freePort(),inspector=await freePort(),base="http://127.0.0.1:"+port;
  worker=spawn(process.execPath,[wrangler,"--config",cfg,"dev","--local","--persist-to",persist,
   "--ip","127.0.0.1","--port",String(port),"--inspector-port",String(inspector),
   "--var","SESSION_SECRET:offline-two-real-castles-test-secret","--log-level","error"],
   {cwd:root,env:{...process.env,CI:"1",NO_COLOR:"1",WRANGLER_SEND_METRICS:"false"},stdio:["ignore","pipe","pipe"]});
  const append=x=>{out=(out+String(x)).slice(-16000)};
  worker.stdout.on("data",append);worker.stderr.on("data",append);
  await ready(base,worker,()=>out);
  async function join(code){
   const r=await http(base,"/api/beta/invite/redeem",{method:"POST",body:{code},origin:base});
   assert.equal(r.status,200,JSON.stringify(r.data));
   const cookie=r.headers.get("set-cookie").split(";")[0];
   const s=await http(base,"/api/game/start",{cookie,method:"POST",body:{}});
   assert.equal(s.status,201,JSON.stringify(s.data).slice(0,500));
   return {cookie,bearer:s.data.token,id:s.data.state.kingdom.id};
  }
  async function stateFor(p){
   const r=await http(base,"/api/game/state",p);assert.equal(r.status,200,JSON.stringify(r.data).slice(0,500));return r.data.state;
  }
  const a=await join(keys[0]),b=await join(keys[1]),observer=await join(keys[2]);
  const sa=await stateFor(a),sb=await stateFor(b);
  assert.equal(sa.castlePvpEnabled,true);
  const fortress=sa.territories.find(t=>t.territory_kind==="castle"&&Number(t.owner_kingdom_id)===b.id);
  assert.ok(fortress,"target castle is public to the rival");
  const total=s=>s.troops.reduce((n,row)=>n+Number(row.quantity),0);
  const preA=total(sa),preB=total(sb);
  const {chromium,devices}=await import("@playwright/test");
  const browser=await chromium.launch({headless:true});
  let order;
  try{
   const ctx=await browser.newContext({...devices["Pixel 7"]});
   const [name,value]=a.cookie.split("=");
   await ctx.addCookies([{name,value,url:base.replace(/^http:/,"https:")+"/",secure:true,httpOnly:true,sameSite:"Lax"}]);
   const page=await ctx.newPage();
   await page.addInitScript(token=>{
    if(!sessionStorage.getItem("pvp_fixture_initialized")){
     localStorage.setItem("coi_game_token",token);
     sessionStorage.setItem("pvp_fixture_initialized","yes");
    }
    Object.defineProperty(navigator,"deviceMemory",{get:()=>2});
   },a.bearer);
   await page.goto(base+"/kingdom.html");
   await Promise.all([
    page.waitForURL("**/world.html"),
    page.locator("#goMap").click({timeout:15000})
   ]);
   const pin=page.locator('.territory-pin[data-territory-id="'+fortress.id+'"]');
   assert.equal(await page.locator("#worldTargetPreview").isVisible(),false);
   const drake=page.locator('.world-monster-pin[aria-label^="Draco das Brasas"]');
   await drake.waitFor({state:"attached",timeout:15000});
   const sprite=drake.locator(".monster-map-sprite");
   await page.waitForFunction(()=>Boolean(document.querySelector(".monster-map-sprite")?.naturalWidth));
   assert.equal(await sprite.isVisible(),false,"overview stays a tactical marker");
   await drake.evaluate(async pin=>{
    const {focusMapMarker}=await import("/world-map.js");
    focusMapMarker(pin);
   });
   await sprite.waitFor({state:"visible"});
   assert.equal(await sprite.evaluate(el=>getComputedStyle(el).width),"44px");
   assert.equal(await drake.locator(".monster-portrait").isVisible(),false);
   await drake.click({timeout:15000});
   assert.match(await page.locator("#territoryDetails").textContent(),/Draco das Brasas/);
   const thronePin=page.locator(".territory-pin.throne");
   if(await thronePin.count()) assert.match(await thronePin.first().getAttribute("aria-label"),/Trono Imperial de Izzy/);
   await page.getByRole("button",{name:"Centralizar no castelo",exact:true}).click();
   assert.equal(await sprite.isVisible(),false,"returning to overview restores the icon");

   await pin.click({timeout:15000});
   assert.equal(await page.locator("#worldTargetPreviewName").textContent(),fortress.name);
   assert.match(await page.locator("#worldTargetPreviewMeta").textContent(),/Castelo rival/);
   await page.getByRole("button",{name:"Preparar ataque",exact:true}).click();
   assert.equal(await page.locator("#worldTargetHeading").evaluate(el=>document.activeElement===el),true);
   assert.equal((await stateFor(a)).marches.filter(m=>m.march_type==="attack").length,0,"opening the target must not send troops");
   assert.equal(await page.locator("#worldMap").getAttribute("data-presentation"),"overview");
   assert.equal(await pin.getAttribute("aria-pressed"),"true");
   const originalViewport=page.viewportSize();
   for(const width of [360,390,430]){
    await page.setViewportSize({width,height:850});
    const readable=await page.locator("#marchNotice").evaluate(el=>{
     const old=el.textContent;
     el.textContent="Não foi possível confirmar esta marcha. Confira os relatórios antes de enviar outra ordem. "+("ReforçosImperiais".repeat(5));
     const fits=el.scrollWidth<=el.clientWidth+1&&el.clientHeight>20;
     el.textContent=old;
     return fits;
    });
    assert.equal(readable,true,"Portuguese status wraps without horizontal overflow at "+width);
   }
   await page.setViewportSize(originalViewport);
   const originalPin=await pin.elementHandle();
   const targetLabel=await pin.getAttribute("aria-label");
   await page.getByRole("button",{name:"Aproximar no mapa",exact:true}).click();
   assert.equal(await page.locator("#mapViewMode").textContent(),"Detalhe");
   assert.equal(await pin.getAttribute("aria-pressed"),"true");
   assert.equal(await pin.getAttribute("aria-label"),targetLabel);
   assert.equal(await originalPin.evaluate(node=>node.isConnected),true,"zoom keeps same target button mounted");
   await page.getByRole("button",{name:"Diminuir zoom",exact:true}).click();
   assert.equal(await page.locator("#mapViewMode").textContent(),"Detalhe");
   await page.getByRole("button",{name:"Diminuir zoom",exact:true}).click();
   assert.equal(await page.locator("#mapViewMode").textContent(),"Visão geral");
   await page.getByRole("button",{name:"Aproximar no mapa",exact:true}).click();
   assert.equal(await page.locator("#mapViewMode").textContent(),"Detalhe");
   const beforeDispatch=await stateFor(a);
   const activeAttacks=s=>s.marches.filter(m=>m.march_type==="attack"&&m.status==="marching");
   assert.equal(activeAttacks(beforeDispatch).length,0);
   const actionPattern="**/api/game/action";
   let dropped=null, firstServerStatus=null;
   const loseResponse=async route=>{
    // Forward the real request to the isolated Worker, then drop only its reply.
    dropped=route.request().postDataJSON();
    try{
     const processed=await route.fetch({timeout:10000});
     firstServerStatus=processed.status();
    }finally{await route.abort("connectionreset");}
   };
   await page.route(actionPattern,loseResponse,{times:1});
   await page.locator("#march-unit-militia").fill("15");
   const attack=page.getByRole("button",{name:"⚔ Atacar castelo",exact:true});
   page.once("dialog",dialog=>dialog.accept());
   await attack.click({timeout:15000});
   await page.waitForFunction(()=>document.getElementById("marchNotice").textContent.includes("Não foi possível confirmar o ataque"));
   assert.equal(firstServerStatus,200,"Worker accepted before the phone lost the response");
   assert.equal(dropped.targetId,fortress.id);
   assert.match(dropped.requestId,/^[a-f0-9-]{36}$/i);
   const committed=await stateFor(a);
   assert.equal(activeAttacks(committed).length,1);
   assert.equal(total(committed),total(beforeDispatch)-15);
   const beforeStack=beforeDispatch.troops.find(t=>t.unit_type==="militia"&&t.tier===1);
   const committedStack=committed.troops.find(t=>t.unit_type==="militia"&&t.tier===1);
   assert.equal(Number(committedStack.quantity),Number(beforeStack.quantity)-15);
   assert.equal(committedStack.wounded,beforeStack.wounded);
   const committedId=activeAttacks(committed)[0].id;
   const [ack]=await Promise.all([
    page.waitForResponse(r=>r.url().endsWith("/api/game/action")&&r.request().method()==="POST",{timeout:15000}),
    attack.click({timeout:15000})
   ]);
   order=ack.request().postDataJSON();
   assert.deepEqual(order,dropped,"the UI retries the same formation using the same key");
   assert.equal(ack.status(),200);
   assert.equal(activeAttacks((await ack.json()).state)[0].id,committedId);
   await page.waitForFunction(()=>document.getElementById("marchNotice").textContent.includes("Marcha registrada"));
   const confirmed=await stateFor(a);
   assert.deepEqual(activeAttacks(confirmed).map(m=>m.id),[committedId]);
   assert.deepEqual(confirmed.troops,committed.troops);
   console.log("Resposta perdida: antes 0 marchas; após gravação 1 marcha e 15 milícias reservadas; reenvio confirmou a mesma marcha sem novo débito.");
   const post=(actor,body)=>http(base,"/api/game/action",{...actor,method:"POST",body});
  const replayed=await Promise.all([post(a,order),post(a,order)]);
  assert.deepEqual(replayed.map(x=>x.status),[200,200],replayed.map(x=>JSON.stringify(x.data).slice(0,300)).join("\n"));
  const inFlight=await stateFor(a);
  assert.equal(total(inFlight),preA-15);
  const active=inFlight.marches.filter(x=>x.march_type==="attack"&&x.status==="marching");
  assert.equal(active.length,1,"retry must not debit or dispatch twice");
  // Lose the mobile browser connection only; this isolated Worker and its clock keep running.
  await ctx.setOffline(true);
  await page.waitForFunction(()=>navigator.onLine===false);
  await execute("--command","UPDATE marches SET arrives_at='2000-01-01T00:00:00.000Z' WHERE id="+Number(active[0].id));
  await Promise.all([stateFor(a),stateFor(a)]);
  const afterA=await stateFor(a),afterB=await stateFor(b);
  const reportsA=afterA.battleReports.filter(r=>r.battle_type==="castle_pvp"),reportsB=afterB.battleReports.filter(r=>r.battle_type==="castle_pvp");
  assert.equal(reportsA.length,1);
  assert.deepEqual(reportsB,reportsA);
  assert.equal(reportsA[0].attacker_kingdom_id,a.id);assert.equal(reportsA[0].defender_kingdom_id,b.id);
  assert.equal((await stateFor(observer)).battleReports.filter(r=>r.battle_type==="castle_pvp").length,0);
  const losses=JSON.parse(reportsA[0].losses_json);
  assert.ok(losses.attacker+losses.defender>0);
  assert.equal(total(afterA)+losses.attacker,preA);
  assert.equal(total(afterB)+losses.defender,preB);
  assert.equal(reportsA[0].rewards_json,"{}");
  const reconnected=page.waitForResponse(r=>r.url().endsWith("/api/game/state")&&r.ok(),{timeout:20000});
  await ctx.setOffline(false);
  await reconnected;
  await page.getByRole("link",{name:"Relatórios de batalha",exact:true}).click();
  await page.waitForURL("**/kingdom.html#kingdomBattleHeading");
  const report=page.locator("#battleReplayList .event").filter({hasText:"Guerra de Castelos · Ataque"});
  await report.waitFor({state:"visible",timeout:15000});
  assert.equal(await report.count(),1);
  await page.waitForFunction(()=>document.activeElement?.id==="kingdomBattleHeading");
  assert.equal((await post(a,order)).status,200,"retry after settlement returns same dispatch receipt");
  assert.equal((await stateFor(a)).battleReports.filter(r=>r.battle_type==="castle_pvp").length,1);
  if(total(afterA)>0){
   const beforeCancel=await stateFor(a);
   const stack=beforeCancel.troops.find(x=>x.tier===1&&x.quantity>0);
   const second={...order,units:{[stack.unit_type]:1},requestId:randomUUID()};
   const next=await post(a,second);
   assert.equal(next.status,200);
   const march=(await stateFor(a)).marches.find(x=>x.status==="marching");
   await execute("--command","UPDATE world_territories SET shield_until='2099-01-01T00:00:00Z' WHERE id="+Number(fortress.id)+"; "+
      "UPDATE marches SET arrives_at='2000-01-01T00:00:00.000Z' WHERE id="+Number(march.id));
   const returned=await stateFor(a);
   assert.equal(total(returned),total(beforeCancel));
   assert.equal((await post(a,{...second,requestId:randomUUID()})).status,409);
   assert.equal(returned.marches.find(x=>x.id===march.id).status,"cancelled");
   assert.equal(returned.battleReports.filter(r=>r.battle_type==="castle_pvp").length,1);
  }
  console.log("PvP local proof: city → map → attack → offline → reconnect → one authoritative report; three authenticated realms, conservation and receipts.");
  await ctx.close();
  }finally{await browser.close();}
 }finally{
  if(worker&&worker.exitCode==null){worker.kill("SIGTERM");await new Promise(resolve=>{worker.once("close",resolve);setTimeout(resolve,1500).unref();});}
  await rm(cfgFile,{force:true});await rm(persist,{recursive:true,force:true});
 }
});
