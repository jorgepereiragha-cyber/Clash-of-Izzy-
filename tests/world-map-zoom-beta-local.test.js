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

test("isolated beta World keeps a real rival castle selected across two zoom modes", {timeout:180000}, async()=>{
 const persist=await mkdtemp(path.join(os.tmpdir(),"coi-pvp-local-"));
 const cfgFile=path.join(root,"wrangler.zoom.local-"+randomUUID()+".jsonc");
 let worker,out="";
 try{
  const config=JSON.parse(await readFile(path.join(root,"wrangler.beta.jsonc"),"utf8"));
  assert.equal(config.name,"clash-of-izzy-beta");
  assert.equal(config.vars.ENVIRONMENT,"beta");
  assert.equal(config.vars.INVITE_ONLY,"true");
  config.d1_databases[0].database_id=testUuid;
  await writeFile(cfgFile,JSON.stringify(config));
  const cfg=path.basename(cfgFile), common=["--config",cfg,"d1"];
  const execute=(...suffix)=>command([...common,"execute","clash-of-izzy-beta-db","--local","--persist-to",persist,...suffix]);
  await command([...common,"migrations","apply","clash-of-izzy-beta-db","--local","--persist-to",persist]);
  await execute("--file","beta/schema.sql");
  const keys=["A","B"].map(x=>"IZZY-"+x.repeat(20));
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
  const a=await join(keys[0]),b=await join(keys[1]);
  const sa=await stateFor(a);
  const fortress=sa.territories.find(t=>t.territory_kind==="castle"&&Number(t.owner_kingdom_id)===b.id);
  assert.ok(fortress,"the beta returns the other realm as a real castle");
  const {chromium,devices}=await import("@playwright/test");
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({...devices["Pixel 7"]});
    const [name,value]=a.cookie.split("=");
    await ctx.addCookies([{name,value,url:base.replace(/^http:/,"https:")+"/",secure:true,httpOnly:true,sameSite:"Lax"}]);
    const page=await ctx.newPage();
    await page.addInitScript(token=>{
      localStorage.setItem("coi_game_token",token);
      Object.defineProperty(navigator,"deviceMemory",{get:()=>2});
    },a.bearer);
    await page.goto(base+"/world.html");
    const pin=page.locator('.territory-pin[data-territory-id="'+fortress.id+'"]');
    await pin.click({timeout:15000});
    assert.equal(await page.locator("#mapViewMode").textContent(),"Visão geral");
    assert.equal(await pin.getAttribute("aria-pressed"),"true");
    const selected=await pin.elementHandle();
    await page.getByRole("button",{name:"Aproximar no mapa",exact:true}).click();
    assert.equal(await page.locator("#mapViewMode").textContent(),"Detalhe");
    assert.equal(await pin.getAttribute("aria-pressed"),"true");
    assert.equal(await selected.evaluate(node=>node.isConnected&&node.getAttribute("aria-pressed")==="true"),true);
    await page.getByRole("button",{name:"Diminuir zoom",exact:true}).click();
    assert.equal(await page.locator("#mapViewMode").textContent(),"Detalhe");
    await page.getByRole("button",{name:"Diminuir zoom",exact:true}).click();
    assert.equal(await page.locator("#mapViewMode").textContent(),"Visão geral");
    assert.equal(await pin.getAttribute("aria-pressed"),"true");
    assert.equal(await page.locator("#attack").isDisabled(),true,"the visual port does not turn on rival castle attacks");
    await ctx.close();
  }finally{await browser.close();}
 }finally{
  if(worker&&worker.exitCode==null){worker.kill("SIGTERM");await new Promise(resolve=>{worker.once("close",resolve);setTimeout(resolve,1500).unref();});}
  await rm(cfgFile,{force:true});await rm(persist,{recursive:true,force:true});
 }
});
