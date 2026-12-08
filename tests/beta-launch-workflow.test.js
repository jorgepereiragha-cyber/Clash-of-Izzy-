import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(
  new URL("../.github/workflows/launch-isolated-beta.yml", import.meta.url), "utf8"
);

test("beta deployment is manual, gated and pinned to a checked isolated D1", () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /inputs\.confirm_beta_only == true/);
  assert.match(workflow, /inputs\.confirm_beta_migrations == true/);
  assert.match(workflow, /environment: beta-infrastructure/);
  assert.match(workflow, /git -C beta-source rev-parse HEAD/);
  assert.match(workflow, /git -C beta-source ls-remote origin refs\/heads\/beta/);
  assert.match(workflow, /Beta isolation checks \(no deploy\)/);
  assert.match(workflow, /body\.result\?\.uuid!==uuid/);
  assert.match(workflow, /body\.result\?\.name!=="clash-of-izzy-beta-db"/);
  assert.match(workflow, /wrangler\.beta\.jsonc d1 migrations apply clash-of-izzy-beta-db --remote/);
  assert.match(workflow, /wrangler\.beta\.jsonc d1 execute clash-of-izzy-beta-db --remote/);
  assert.doesNotMatch(workflow, /wrangler\.jsonc (?:deploy|d1)/);
});

test("beta Worker deploys with the session secret in one version, never as an exposed asset", () => {
  assert.match(workflow, /CLOUDFLARE_BETA_WORKER_TOKEN/);
  assert.match(workflow, /CLOUDFLARE_BETA_SESSION_SECRET/);
  assert.match(workflow, /secret_file="\$\(mktemp --suffix=\.json "\$RUNNER_TEMP\//);
  assert.match(workflow, /umask 077/);
  assert.match(workflow, /trap 'rm -f "\$secret_file"' EXIT/);
  assert.match(workflow, /json\.dump\(\{"SESSION_SECRET": secret\}, output\)/);
  assert.match(workflow, /wrangler --config wrangler\.beta\.jsonc deploy --secrets-file "\$secret_file"/);
  assert.doesNotMatch(workflow, /wrangler --config wrangler\.beta\.jsonc secret put SESSION_SECRET/);
  assert.match(workflow, /status==="ready"/);
  assert.match(workflow, /BETA_INVITE_REQUIRED/);
});

test("deployment with expedition accounting enabled requires live migration readiness and invite isolation",()=>{
  assert.match(workflow,/readFileSync\("beta-source\/wrangler\.beta\.jsonc","utf8"\)/);
  assert.ok(workflow.includes('const expectExpeditionSchema=config.vars?.BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED==="true"'));
  assert.ok(workflow.includes('(!expectExpeditionSchema||body.checks?.expeditionSchema===true)'));
  assert.ok(workflow.includes('get("/api/game/resource-expeditions/list")'));
  assert.ok(workflow.includes('expeditions.status!==403'));
  assert.ok(workflow.includes('teste autenticado ainda necessario'));
});

test("remote deployment requires latest successful push CI in all three suites on the exact beta SHA",async()=>{
 const section=workflow.split("      - name: Require approved beta isolation, gameplay and visual CI for the exact SHA")[1].split("      - name: Dry-run")[0];
 const code=section.split("<<'JS'\n")[1].split("\n          JS")[0];
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 const execute=new AsyncFunction("fetch","process","console",code);
 const sha="a".repeat(40);
 const names=["Beta isolation checks (no deploy)","Beta gameplay and economy checks (offline)","Beta troop visuals (offline)"];
 const good=names.map(name=>({name,head_sha:sha,head_branch:"beta",event:"push",run_number:10,status:"completed",conclusion:"success"}));
 const run=runs=>execute(async url=>{
  assert.match(url,/event=push&branch=beta/);
  return {ok:true,json:async()=>({workflow_runs:runs})};
 },{env:{EXPECTED_SHA:sha,GITHUB_REPOSITORY:"example/game",GITHUB_TOKEN:"test"}},{log(){}});
 await run(good);
 for(const name of names){
  const remaining=good.filter(r=>r.name!==name);
  await assert.rejects(run(remaining),/CI beta nao aprovada/);
  for(const changes of [{event:"pull_request"},{head_sha:"b".repeat(40)},{head_branch:"main"},{status:"in_progress"},{conclusion:"failure"}]){
   await assert.rejects(run([...remaining,{...good.find(r=>r.name===name),...changes}]),/CI beta nao aprovada/);
  }
  await assert.rejects(run([...good,{...good.find(r=>r.name===name),run_number:11,conclusion:"failure"}]),/CI beta nao aprovada/);
 }
});
test("deployment rejects off-origin or modified invitation redirects and rechecks beta head before deploy",()=>{
 assert.ok(workflow.includes('new URL(screen.headers.get("location")||"/",origin).href!==origin+"/beta-access.html"'));
 const deploy=workflow.split("      - name: Deploy beta Worker")[1].split("      - name: Require live beta")[0];
 assert.ok(deploy.includes('git ls-remote origin refs/heads/beta'));
});

test("5M beta launch requires protected overflow before remote writes and verifies live contract",()=>{
 const preflight=workflow.split("      - name: Validate exact branch head")[1].split("      - name: Require approved beta")[0];
 for(const key of ["BETA_GATHERING_5M_ENABLED","BETA_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED","BETA_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED","BETA_EXPEDITION_OVERFLOW_ACCESS_ENABLED","BETA_EXPEDITION_OVERFLOW_SETTLEMENT_ENABLED"]){
  assert.ok(preflight.includes('"'+key+'"'),key);
 }
 assert.ok(preflight.includes('b.vars?.[key]!=="true"'));
 assert.ok(workflow.indexOf(preflight)<workflow.indexOf("      - name: Apply migrations only"));
 const health=workflow.split("      - name: Require live beta health")[1].split("      - name: Publish verified status")[0];
 assert.ok(health.includes('body.checks?.overflowSchema===true'));
 assert.ok(health.includes('body.gameplayReadiness?.expeditionOverflow===true'));
 assert.ok(health.includes('body.gameplayReadiness?.expeditionDispatch===true'));
 assert.ok(health.includes('get("/api/game/resource-expeditions/overflow-list")'));
 assert.ok(health.includes('overflow.status!==403'));
 assert.ok(health.includes('body.releaseSha===process.env.EXPECTED_SHA'));
});

test("reconciled candidate preserves nickname asset isolation and SHA for beta",()=>{
 const worker=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
 for(const path of ["../.assetsignore","../.assetsignore.beta"]){
  const ignore=readFileSync(new URL(path,import.meta.url),"utf8");
  assert.ok(ignore.split(/\r?\n/).includes("eldoria-nickname-availability.js"));
 }
 assert.ok(worker.includes('if(url.pathname==="/api/game/nickname/availability")'));
 assert.ok(worker.includes('releaseSha:typeof env.ELDORIA_RELEASE_SHA==="string"'));
 assert.ok(workflow.includes("'beta/**' eldoria-nickname-availability.js; do"));
});

test("beta publication accepts the definitive brand and rejects a stale or mixed app label",()=>{
 const start=workflow.indexOf("          const appLabels=");
 const end=workflow.indexOf('          for(const key of', start);
 assert.ok(start>=0&&end>start);
 const verify=new Function("page","gradle",workflow.slice(start,end));
 const page="<title>Clash of Izzy | Acesso por convite</title><h1>Clash of Izzy</h1>";
 const newLabel="manifestPlaceholders = [appLabel: 'Clash of Izzy']";
 const oldLabel=newLabel.replace("Clash of Izzy","Clash of Eldoria");
 assert.doesNotThrow(()=>verify(page,newLabel+"\n"+newLabel));
 assert.throws(()=>verify(page,oldLabel),/Identidade publica legada/);
 assert.throws(()=>verify(page,newLabel+"\n"+oldLabel),/Identidade publica legada/);
 const labels=newLabel+"\n"+newLabel;
 assert.throws(()=>verify(page,newLabel),/Identidade publica legada/);
 assert.throws(()=>verify(page,newLabel+"\n"+newLabel.replace("Clash of Izzy","GOAT 23")),/Identidade publica legada/);
 for(const old of ["GOAT 23","Clash of Eldoria"])
  assert.throws(()=>verify(page.replaceAll("Clash of Izzy",old),labels),/Identidade publica legada/);
});


test("entradas com e sem .html exigem o mesmo convite local, sem aceitar 200 de uma tela pública",async()=>{
 const section=workflow.slice(workflow.indexOf("          const privatePages="),workflow.indexOf("          const expectedPage="));
 assert.ok(section.length>0);
 const origin="https://beta.example.invalid", invite=origin+"/beta-access.html";
 const routes=["/kingdom.html","/kingdom","/world.html","/world","/market.html","/market"];
 const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
 const run=new AsyncFunction("get","origin",section);
 const response=(status,location)=>({status,headers:{get:key=>key==="location"?location:null},json:async()=>({code:"BETA_INVITE_REQUIRED"})});
 const get=(badPath,bad)=>async path=>path===badPath?bad:
  path==="/beta-access.html"?response(200):path==="/api/game/state"?response(403):response(302,invite);
 await run(get(),origin);
 for(const route of routes){
  await assert.rejects(run(get(route,response(200)),origin),/Rota beta não isolada/);
  await assert.rejects(run(get(route,response(307,route.replace(".html",""))),origin),/Rota beta não isolada/);
  await assert.rejects(run(get(route,response(302,"https://other.example.invalid/beta-access.html")),origin),/Rota beta não isolada/);
 }
 await assert.rejects(run(get("/beta-access.html",response(404)),origin),/Página de convite/);
});
