import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  assertAndroidReleaseServer, assertInfrastructureOnlyServer,
  checkAndroidReleaseServer,
  LIVE_API_URL, REQUIRED_ANDROID_CONTRACT
} from "../scripts/check-android-release-server.mjs";

const ready = () => ({
  ok: true, status: "ready", androidApiContract: REQUIRED_ANDROID_CONTRACT,
  checks: { database: true, session: true, schema: true, expeditionSchema: true, overflowSchema: true },
  missingTables: [],
  gameplayReadiness: {advanced4x:true,canonicalWorld:true,specialCity:true,expeditionAccounting:true,expeditionDispatch:true,expeditionOverflow:true,monsterHunts:true,worldInvalidation:true}
});

test("release só aprova servidor Android com contrato atual e esquema D1 completo",()=>{
  assert.equal(LIVE_API_URL, "https://clash-of-izzy.jorgepereiragha.workers.dev/api/health");
  assert.deepEqual(assertAndroidReleaseServer(ready(),200),
    { compatible:true, contract:REQUIRED_ANDROID_CONTRACT });
  const before = ready();
  delete before.androidApiContract;
  assert.throws(()=>assertAndroidReleaseServer(before,200),/contrato de Eldoria/);
  assert.throws(()=>assertAndroidReleaseServer({...ready(),androidApiContract:"old-web"},200),/contrato de Eldoria/);
  assert.throws(()=>assertAndroidReleaseServer(ready(),503),/API de produção/);
  assert.throws(()=>assertAndroidReleaseServer(null,200),/API de produção/);
});

test("release bloqueia schema incompleto, segredo ausente e resposta sem tabelas",()=>{
  const notReady = {...ready(), checks:{ database:true, session:false, schema:true }};
  assert.throws(()=>assertAndroidReleaseServer(notReady,200),/não está pronto/);
  assert.throws(()=>assertAndroidReleaseServer({...ready(),missingTables:["kingdom_mailbox"]},200),/tabelas D1 ausentes/);
  assert.throws(()=>assertAndroidReleaseServer({...ready(),missingTables:undefined},200),/tabelas D1 ausentes/);
  assert.throws(()=>assertAndroidReleaseServer({...ready(),ok:false},200),/não está pronto/);
});

test("verificador lê exclusivamente health HTTPS do Worker real e rejeita JSON inválido",async()=>{
  let captured = null;
  const good = await checkAndroidReleaseServer(async (url,options)=>{
    captured={url,options};
    return new Response(JSON.stringify(ready()),{
      status:200,headers:{"Content-Type":"application/json"}
    });
  });
  assert.equal(good.compatible,true);
  assert.equal(captured.url,LIVE_API_URL);
  assert.equal(captured.options.method,"GET");
  assert.equal(captured.options.redirect,"error");
  assert.equal(captured.options.headers.Accept,"application/json");
  assert.equal(captured.options.cache,"no-store");
  assert.equal(captured.options.headers["Cache-Control"],"no-cache");
  await assert.rejects(checkAndroidReleaseServer(async()=>new Response("<html>fail</html>",{
    status:200, headers:{"Content-Type":"text/html"}
  })),/API de produção indisponível/);
});

test("Worker anuncia o contrato e APK oficial exige o health antes e depois do build",async()=>{
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const workflow=await readFile(new URL("../.github/workflows/publicar-apk-android.yml",import.meta.url),"utf8");
  const ignore=await readFile(new URL("../.assetsignore",import.meta.url),"utf8");
  const magic='androidApiContract:"'+REQUIRED_ANDROID_CONTRACT+'"';
  assert.ok(worker.includes(magic));
  assert.equal(workflow.split("node scripts/check-android-release-server.mjs").length-1,3);
  assert.ok(ignore.split(/\r?\n/).includes("scripts/check-android-release-server.mjs"));
  assert.ok(workflow.includes("Validar assinatura privada de release"));
  assert.ok(workflow.includes("ANDROID_RELEASE_CERT_SHA256"));
});

test("healthy legacy backend cannot authorize full gameplay release",()=>{
 const complete=ready();
 for(const key of Object.keys(complete.gameplayReadiness)){
  assert.throws(()=>assertAndroidReleaseServer({...complete,gameplayReadiness:{...complete.gameplayReadiness,[key]:false}},200),new RegExp(key));
  assert.throws(()=>assertAndroidReleaseServer({...complete,gameplayReadiness:{...complete.gameplayReadiness,[key]:"true"}},200),new RegExp(key));
 }
 const old={...complete};delete old.gameplayReadiness;
 assert.throws(()=>assertAndroidReleaseServer(old,200),/funcionalidades de jogo não confirmadas/);
});

test("release revalidates live backend and commercial gates after downloaded draft checksum", async () => {
  const workflow = await readFile(new URL("../.github/workflows/publicar-apk-android.yml", import.meta.url), "utf8");
  const start = workflow.indexOf('gh release create "$tag"');
  const end = workflow.indexOf('gh release edit "$tag"', start);
  assert.ok(start >= 0 && end > start);
  const draft = workflow.slice(start, end);
  assert.match(draft, /--draft/);
  const download = draft.indexOf('gh release download "$tag"');
  const checksum = draft.indexOf('sha256sum -c clash-of-izzy-android.apk.sha256');
  const backend = draft.indexOf("node scripts/check-android-release-server.mjs");
  const commercial = draft.indexOf("node scripts/check-commercial-store.mjs");
  assert.ok(download >= 0 && checksum > download && backend > checksum && commercial > backend);
  assert.match(workflow.slice(end), /--draft=false/);
});

test("official release requires verified expedition schema, not merely gameplay flags",()=>{
 for(const value of [undefined,false,1,"true",null]){
  const h=ready();h.checks.expeditionSchema=value;
  assert.throws(()=>assertAndroidReleaseServer(h,200),/schema D1 de expedições não confirmado/);
 }
});

test("official APK rejects unverified protected storage even with all gameplay flags",()=>{
 for(const value of [undefined,false,1,"true",null]){
  const h=ready();h.checks.overflowSchema=value;
  assert.throws(()=>assertAndroidReleaseServer(h,200),/schema D1 do depósito protegido não confirmado/);
 }
});

test("infrastructure-only success cannot authorize an APK",async()=>{
 const disabled=ready();
 disabled.gameplayReadiness=Object.fromEntries(Object.keys(disabled.gameplayReadiness).map(key=>[key,false]));
 const fetchMock=async()=>Response.json(disabled);
 assert.deepEqual(assertInfrastructureOnlyServer(disabled,200),{infrastructureReady:true,compatible:false,contract:REQUIRED_ANDROID_CONTRACT});
 assert.throws(()=>assertAndroidReleaseServer(disabled,200),/funcionalidades/);
 assert.equal((await checkAndroidReleaseServer(fetchMock,{infrastructureOnly:true})).compatible,false);
 await assert.rejects(checkAndroidReleaseServer(fetchMock),/funcionalidades/);
 for(const key of Object.keys(disabled.gameplayReadiness)){
  assert.throws(()=>assertInfrastructureOnlyServer({...disabled,gameplayReadiness:{...disabled.gameplayReadiness,[key]:true}},200),/desligadas/);
 }
 assert.throws(()=>assertInfrastructureOnlyServer({...disabled,checks:{...disabled.checks,schema:false}},200),/não está pronto/);
 const worker=await readFile(new URL("../.github/workflows/deploy-worker-only.yml",import.meta.url),"utf8");
 const commercial=await readFile(new URL("../.github/workflows/publicar-apk-android.yml",import.meta.url),"utf8");
 assert.match(worker,/check-android-release-server\.mjs --infrastructure-only/);
 assert.doesNotMatch(commercial,/--infrastructure-only/);
});

 test("Worker-only release requires exact deployed commit, independently of health",async()=>{
  const sha="a".repeat(40),other="b".repeat(40);
  const disabled=ready();disabled.gameplayReadiness=Object.fromEntries(Object.keys(disabled.gameplayReadiness).map(key=>[key,false]));
  const check=(releaseSha,expectedSha=sha)=>checkAndroidReleaseServer(async()=>Response.json({...disabled,releaseSha}),{infrastructureOnly:true,expectedSha});
  assert.equal((await check(sha)).compatible,false);
  for(const value of [undefined,null,other,sha.toUpperCase()])await assert.rejects(check(value),/SHA publicado/);
  await assert.rejects(check(sha,"not-a-sha"),/SHA esperado inválido/);
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  // Both beta and production must expose only a validated release SHA.
  assert.ok(worker.includes('releaseSha:typeof env.ELDORIA_RELEASE_SHA==="string"&&/^[a-f0-9]{40}$/.test(env.ELDORIA_RELEASE_SHA)?env.ELDORIA_RELEASE_SHA:null'));
  assert.doesNotMatch(worker,/env\.ENVIRONMENT==="production"&&typeof env\.ELDORIA_RELEASE_SHA/);
 });


test("commercial APK rejects a healthy server deployed from a different commit",async()=>{
 const sha="a".repeat(40),other="b".repeat(40);
 const check=releaseSha=>checkAndroidReleaseServer(async()=>Response.json({...ready(),releaseSha}),{expectedSha:sha});
 assert.equal((await check(sha)).compatible,true);
 for(const value of [undefined,null,other,sha.toUpperCase()])await assert.rejects(check(value),/SHA publicado/);
 const workflow=await readFile(new URL("../.github/workflows/publicar-apk-android.yml",import.meta.url),"utf8");
 const env=workflow.slice(workflow.indexOf("    env:"),workflow.indexOf("    steps:"));
 assert.ok(env.includes('EXPECTED_ELDORIA_SHA: ${{ github.sha }}'));
 assert.equal(workflow.split("node scripts/check-android-release-server.mjs").length-1,3);
});

test("reconciliação preserva o contrato SHA da main e da candidata",async()=>{
  const sha="a".repeat(40),old="b".repeat(40);
  const health={...ready(),releaseSha:sha};
  assert.equal(assertAndroidReleaseServer(health,200,sha).compatible,true);
  for(const releaseSha of [undefined,null,old,sha.slice(0,7),sha.toUpperCase()]){
    assert.throws(()=>assertAndroidReleaseServer({...health,releaseSha},200,sha),/SHA publicado/);
  }
  for(const invalid of ["",sha.slice(0,7),sha.toUpperCase(),null]){
    assert.throws(()=>assertAndroidReleaseServer(health,200,invalid),/SHA esperado inválido/);
    await assert.rejects(checkAndroidReleaseServer(async()=>{throw new Error("rede não deve ser chamada")},{expectedSha:invalid}),/SHA esperado inválido/);
  }
  assert.equal((await checkAndroidReleaseServer(async()=>Response.json(health),sha)).compatible,true);
  await assert.rejects(checkAndroidReleaseServer(async()=>Response.json({...health,releaseSha:old}),sha),/SHA publicado/);
  const workflow=await readFile(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
  assert.ok(workflow.includes('ref: ${{ github.sha }}'));
  assert.ok(workflow.includes('ELDORIA_RELEASE_SHA:$GITHUB_SHA'));
  assert.ok(workflow.includes('EXPECTED_ELDORIA_SHA="$GITHUB_SHA"'));
});

test("CLI de publicação falha antes de acessar rede sem SHA aprovado",async()=>{
  const {spawnSync}=await import("node:child_process");
  const {fileURLToPath}=await import("node:url");
  const env={...process.env};
  delete env.EXPECTED_ELDORIA_SHA;
  const script=fileURLToPath(new URL("../scripts/check-android-release-server.mjs",import.meta.url));
  for(const args of [[],["--infrastructure-only"]]){
    const result=spawnSync(process.execPath,[script,...args],{env,encoding:"utf8",timeout:5000});
    assert.equal(result.status,1);
    assert.match(result.stderr,/SHA aprovado obrigatório/);
  }
});

test("health 200 em manutenção não autoriza release nem preflight de jogo",async()=>{
  const sha="a".repeat(40);
  for (const maintenance of [true,"false",null]) {
    const health={...ready(),releaseSha:sha,maintenance};
    assert.throws(()=>assertAndroidReleaseServer(health,200,sha),/jogo em manutenção/);
    await assert.rejects(checkAndroidReleaseServer(async()=>new Response(JSON.stringify(health),{status:200}),{expectedSha:sha}),/jogo em manutenção/);
  }
  assert.equal(assertAndroidReleaseServer({...ready(),releaseSha:sha,maintenance:false},200,sha).compatible,true);
});

import { assertGameplayConfiguration } from "../scripts/check-android-release-server.mjs";
test("frozen gameplay configuration is not Android release authorization",()=>{
  const sha="a".repeat(40);
  const health={...ready(),releaseSha:sha,maintenance:true};
  assert.deepEqual(assertGameplayConfiguration(health,200,sha),{gameplayConfigured:true});
  assert.throws(()=>assertAndroidReleaseServer(health,200,sha),/jogo em manutenção/);
  assert.throws(()=>assertGameplayConfiguration({...health,gameplayReadiness:{}},200,sha),/funcionalidades/);
});
