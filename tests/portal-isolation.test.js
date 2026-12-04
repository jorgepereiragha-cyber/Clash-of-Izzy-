import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import portalWorker from "../portal-worker.js";

function mockEnv(){
  const served = [];
  return {
    served,
    ASSETS: {
      async fetch(request){
        const path = new URL(request.url).pathname;
        served.push(path);
        return new Response("static asset: " + path, { status: 200 });
      }
    }
  };
}
const req = (path, method="GET") => new Request("https://promocao.example" + path, {method});

test("portal isolado redireciona a raiz para a propaganda, sem abrir o jogo", async ()=>{
  const env=mockEnv();
  const response=await portalWorker.fetch(req("/?utm_source=campanha"),env);
  assert.equal(response.status,302);
  assert.equal(response.headers.get("location"),"https://promocao.example/portal?utm_source=campanha");
  assert.deepEqual(env.served,[]);
});

test("portal isolado só publica os arquivos essenciais de marketing",async()=>{
  const env=mockEnv();
  const allow=["/portal","/portal.html","/apoie","/apoie.html","/favicon.svg","/styles/coi-theme.css","/assets/brand/hero-emblem.svg","/assets/brand/royal-king.webp","/assets/brand/eldoria-keep.webp","/assets/brand/eldoria-keep-cinematic.webp"];
  for(const path of allow){
    const response=await portalWorker.fetch(req(path),env);
    assert.equal(response.status,200,path);
  }
  assert.deepEqual(env.served,allow);
});

test("links diretos de jogo, API, loja e PWA não são entregues pelo portal público",async()=>{
  const env=mockEnv();
  const blocked=[
    "/kingdom.html","/world.html","/arena.html","/account.html","/admin.html",
    "/market.html","/events.html","/alliance.html","/sw.js","/manifest.json",
    "/api/game/state","/api/health","/api/store/checkout","/api/realtime/eldoria",
    "/worker.js","/hero-catalog.js","/assets/art/heroes/portraits.svg",
    "/.git/config","/%2e%2e/kingdom.html"
  ];
  for(const path of blocked){
    const response=await portalWorker.fetch(req(path),env);
    assert.equal(response.status,404,path);
    assert.equal(response.headers.get("cache-control"),"no-store",path);
  }
  assert.deepEqual(env.served,[]);
});

test("portal rejeita métodos de escrita, inclusive endpoints e checkout",async()=>{
  const env=mockEnv();
  for(const method of ["POST","PUT","PATCH","DELETE","OPTIONS"]){
    const response=await portalWorker.fetch(req("/api/store/checkout",method),env);
    assert.equal(response.status,405,method);
  }
  const head=await portalWorker.fetch(req("/portal.html","HEAD"),env);
  assert.equal(head.status,200);
  assert.deepEqual(env.served,["/portal.html"]);
});

test("configuração deploy isola assets sem D1, Durable Objects e segredo do jogo",async()=>{
  const config=JSON.parse(await readFile(new URL("../wrangler.portal.jsonc",import.meta.url),"utf8"));
  const portal=await readFile(new URL("../public-portal/portal.html",import.meta.url),"utf8");
  assert.equal(config.name,"clash-of-izzy-portal");
  assert.equal(config.main,"portal-worker.js");
  assert.equal(config.assets.directory,"./public-portal");
  assert.equal(config.assets.run_worker_first,true);
  assert.ok(!Object.hasOwn(config,"d1_databases"));
  assert.ok(!Object.hasOwn(config,"durable_objects"));
  assert.ok(!Object.hasOwn(config,"vars"));
  assert.match(portal,/id="download-apk"/);
  assert.match(portal,/releases\/latest/);
  assert.doesNotMatch(portal,/href="\/(?:kingdom|world|arena|account|admin)\.html"/);
});

test("identidade rei guerreiro usa capa real responsiva sem ativar download inexistente",async()=>{
  const main=await readFile(new URL("../portal.html",import.meta.url),"utf8");
  const publicHtml=await readFile(new URL("../public-portal/portal.html",import.meta.url),"utf8");
  const publicCss=await readFile(new URL("../public-portal/styles/coi-theme.css",import.meta.url),"utf8");
  const sharedCss=await readFile(new URL("../styles/coi-theme.css",import.meta.url),"utf8");
  assert.equal(main,publicHtml,"site oficial e site isolado devem ter a mesma apresentação");
  assert.equal(publicCss,sharedCss,"tokens da marca devem estar sincronizados");
  assert.match(publicHtml,/class="royal-hero"/);
  assert.match(publicHtml,/class="royal-art"/);
  assert.match(publicHtml,/--gold:#f1c467/);
  assert.match(publicHtml,/@media\(max-width:800px\)/);
  assert.match(publicHtml,/\.royal-copy\{text-align:center/);
  assert.match(publicHtml,/src="\/assets\/brand\/royal-king\.webp"/);
  assert.match(publicHtml,/class="eldoria-cover" src="\/assets\/brand\/eldoria-keep-cinematic\.webp"/);
  const hero = await readFile(new URL("../public-portal/assets/brand/eldoria-keep-cinematic.webp",import.meta.url));
  assert.deepEqual(hero,await readFile(new URL("../assets/brand/eldoria-keep-cinematic.webp",import.meta.url)));
  assert.ok(hero.length < 250_000, "manter a capa abaixo de 250 kB");
  assert.match(publicHtml,/id="download-apk" aria-disabled="true"/);
  assert.doesNotMatch(publicHtml,/id="play-browser"|kingdom\.html/);
  assert.doesNotMatch(publicHtml,/id="download-invite"|findInviteApk|invite-checksum/);
  assert.doesNotMatch(publicHtml,/shot-placeholder|feature-card|gallery-grid/);
  assert.doesNotMatch(publicHtml,/<details|share-row|id="share-portal"|href="\/apoie\.html"/);
  assert.ok(publicHtml.indexOf("<h1>") < publicHtml.indexOf('class="crest"'));
  assert.doesNotMatch(publicHtml,/class="tagline"/);
  assert.match(publicHtml,/id="checksum-link" hidden/);
  assert.match(publicHtml,/function validAsset\(asset, expectedName\)/);
  assert.doesNotMatch(publicHtml,/href="\/(?:kingdom|world|arena)\.html"/);
});


test("Eldoria 2.0 preserves mirrored portals and official installer validation",async()=>{
 const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
 const [a,b,manifest,gradle,android,index,activity,logo]=await Promise.all(["portal.html","public-portal/portal.html","manifest.json","android-sideload/app/build.gradle","android-sideload/app/src/main/AndroidManifest.xml","index.html","android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java","logo.svg"].map(read));
 assert.equal(a,b);
 assert.match(a,/<h1>CLASH OF <span class="golden">IZZY<\/span><\/h1>/);
 assert.match(a,/typeof release\.tag_name !== "string"/);
 assert.doesNotMatch(a,/id="download-invite"|findInviteApk|invite-checksum/);
 assert.match(a,/clash-of-izzy-android\.apk/);
 assert.match(a,/aria-disabled="true"/);
 assert.equal(JSON.parse(manifest).name,"Clash of Izzy");
 assert.ok(android.includes('android:label="\${appLabel}"'.replace("\\","")));
 assert.match(gradle,/appLabel: 'Clash of Izzy'/);
 assert.match(gradle,/applicationId 'com\.clashofizzy\.android'/);
 assert.match(a,/Baixar APK Android<\/a>/);
 assert.match(index,/CLASH OF IZZY/);
 assert.match(activity,/loadingTitle\.setText\("CLASH OF IZZY"\)/);
 assert.match(logo,/>IZZY<\/text>/);
});

test("HTML promocional sobrescreve cache dos assets para GET, HEAD e redirects",async()=>{
  const htmlPaths=["/portal","/portal.html","/apoie","/apoie.html"];
  for(const path of htmlPaths){
    for(const method of ["GET","HEAD"]){
      const env={ASSETS:{fetch:async()=>new Response(method==="HEAD"?null:"<html>Eldoria</html>",{
        status:200,headers:{"Cache-Control":"public, max-age=3600","Content-Type":"text/html; charset=utf-8","ETag":"fixture"}
      })}};
      const response=await portalWorker.fetch(req(path,method),env);
      assert.equal(response.status,200);
      assert.equal(response.headers.get("cache-control"),"no-store");
      assert.equal(response.headers.get("x-content-type-options"),"nosniff");
      assert.equal(response.headers.get("content-type"),"text/html; charset=utf-8");
      assert.equal(response.headers.get("etag"),"fixture");
      assert.equal(await response.text(),method==="GET"?"<html>Eldoria</html>":"");
    }
  }
  const redirectEnv={ASSETS:{fetch:async()=>new Response(null,{
    status:308,headers:{"Location":"/portal","Cache-Control":"public, max-age=3600"}
  })}};
  const redirect=await portalWorker.fetch(req("/portal.html"),redirectEnv);
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get("location"),"/portal");
  assert.equal(redirect.headers.get("cache-control"),"no-store");
  const conditionalEnv={ASSETS:{fetch:async()=>new Response(null,{
    status:304,headers:{"Cache-Control":"public, max-age=3600","ETag":"fixture"}
  })}};
  const conditional=await portalWorker.fetch(req("/portal"),conditionalEnv);
  assert.equal(conditional.status,304);
  assert.equal(conditional.headers.get("cache-control"),"no-store");
  const assetEnv={ASSETS:{fetch:async()=>new Response("css",{
    headers:{"Cache-Control":"public, max-age=3600"}
  })}};
  const asset=await portalWorker.fetch(req("/styles/coi-theme.css"),assetEnv);
  assert.equal(asset.headers.get("cache-control"),"public, max-age=3600");
});

test("portal canonicaliza links antigos e tira só a atribuição do ChatGPT",async()=>{
 const env=mockEnv();
 for(const [path,expected] of [
  ["/portal?utm_source=chatgpt.com","/portal"],
  ["/portal.html?utm_source=chatgpt.com","/portal"],
  ["/?utm_source=CHATGPT.COM","/portal"],
  ["/index.html?utm_source=chatgpt.com&utm_source=campanha&utm_medium=email","/portal?utm_medium=email&utm_source=campanha"],
  ["/portal?utm_source=www.chatgpt.com&ref=android","/portal?ref=android"]
 ]){
  const res=await portalWorker.fetch(req(path),env);
  assert.equal(res.status,302,path);
  assert.equal(res.headers.get("location"),"https://promocao.example"+expected,path);
  assert.equal(res.headers.get("cache-control"),"no-store");
 }
 assert.deepEqual(env.served,[]);
 for(const path of ["/portal","/portal?utm_source=campanha"]){
  const res=await portalWorker.fetch(req(path),env); assert.equal(res.status,200,path);
 }
 const res=await portalWorker.fetch(req("/api/game/state?utm_source=chatgpt.com"),env);
 assert.equal(res.status,404);
});

test("portal não envia o endereço de origem e não habilita recursos sensíveis",async()=>{
 const env=mockEnv();
 for(const uri of ["/portal","/portal?utm_source=chatgpt.com","/api/game/state"]){
  const result=await portalWorker.fetch(req(uri),env);
  assert.equal(result.headers.get("Referrer-Policy"),"no-referrer");
  assert.equal(result.headers.get("Permissions-Policy"),"camera=(), microphone=(), geolocation=(), payment=()");
  assert.equal(result.headers.get("Set-Cookie"),null);
 }
 const portal=await readFile(new URL("../portal.html",import.meta.url),"utf8");
 assert.match(portal,/<meta name="referrer" content="no-referrer">/);
 assert.match(portal,/referrerPolicy: "no-referrer"/);
});

test("contato de compras expõe só o número de atendimento validado e não recebe pedidos",async()=>{
 const env=mockEnv();
 const address="/contato-compras.json";
 const missing=await portalWorker.fetch(req(address),env);
 assert.equal(missing.status,404);
 env.PORTAL_PURCHASE_WHATSAPP="55 11 0000-0000";
 assert.equal((await portalWorker.fetch(req(address),env)).status,404);
 env.PORTAL_PURCHASE_WHATSAPP="5511900000000"; // número sintético, nunca usado para enviar mensagem
 const result=await portalWorker.fetch(req(address),env);
 assert.equal(result.status,200);
 assert.deepEqual(await result.json(),{number:env.PORTAL_PURCHASE_WHATSAPP});
 assert.equal(result.headers.get("cache-control"),"no-store");
 assert.equal(result.headers.get("referrer-policy"),"no-referrer");
 assert.equal((await portalWorker.fetch(req(address,"HEAD"),env)).body,null);
 assert.equal((await portalWorker.fetch(req(address,"POST"),env)).status,405);
 assert.equal((await portalWorker.fetch(req(address+"?player=test"),env)).status,404);
 assert.equal((await portalWorker.fetch(req("/api/game/state"),env)).status,404);
 assert.deepEqual(env.served,[]);
});
