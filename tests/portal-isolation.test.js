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
  assert.equal(response.headers.get("location"),"https://promocao.example/portal.html?utm_source=campanha");
  assert.deepEqual(env.served,[]);
});

test("portal isolado só publica os arquivos essenciais de marketing",async()=>{
  const env=mockEnv();
  const allow=["/portal","/portal.html","/apoie","/apoie.html","/favicon.svg","/styles/coi-theme.css","/assets/brand/hero-emblem.svg","/assets/brand/royal-king.webp","/assets/brand/izzy-king.webp","/assets/brand/izzy-worldmap.webp","/assets/brand/izzy-city.webp","/assets/brand/izzy-hero.webp","/assets/brand/izzy-download-capa.webp"];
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
  assert.match(publicHtml,/class="hero"/);
  assert.doesNotMatch(publicHtml,/class="gallery"/);
  assert.match(publicHtml,/@media\(max-width:44rem\)/);
  for (const asset of ["assets/brand/izzy-download-capa.webp"]) {
    assert.ok(publicHtml.includes('srcset="/'+asset+'"'));
    const bytes = await readFile(new URL("../public-portal/"+asset,import.meta.url));
    assert.deepEqual(bytes, await readFile(new URL("../"+asset,import.meta.url)));
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
    assert.ok(bytes.length < 250_000,"limite de transferência por imagem");
  }
  for (const name of ["king"]) {
    const asset = "assets/brand/izzy-"+name+".webp";
    assert.ok(publicHtml.includes('src="/'+asset+'"'));
    const bytes = await readFile(new URL("../public-portal/"+asset,import.meta.url));
    assert.deepEqual(bytes, await readFile(new URL("../"+asset,import.meta.url)));
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
    assert.ok(bytes.length < 250_000,"limite de transferência por imagem");
  }
  assert.match(publicHtml,/id="download-apk" aria-disabled="true"/);
  assert.doesNotMatch(publicHtml,/id="play-browser"|kingdom\.html/);
  assert.doesNotMatch(publicHtml,/id="download-invite"|findInviteApk|invite-checksum/);
  assert.doesNotMatch(publicHtml,/shot-placeholder|feature-card|gallery-grid/);
  assert.doesNotMatch(publicHtml,/<details|share-row|id="share-portal"|href="\/apoie\.html"/);
  assert.ok(publicHtml.indexOf("<h1 ") < publicHtml.indexOf('id="download-apk"'));
  assert.doesNotMatch(publicHtml,/class="tagline"/);
  assert.match(publicHtml,/id="checksum-link" hidden/);
  assert.match(publicHtml,/function validAsset\(asset, expectedName\)/);
  assert.doesNotMatch(publicHtml,/href="\/(?:kingdom|world|arena)\.html"/);
});

test("os destaques usam apenas artes locais e ficam abaixo do download",async()=>{
  const html=await readFile(new URL("../public-portal/portal.html",import.meta.url),"utf8");
  const section=html.match(/<section class="highlights"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section && html.indexOf('id="download-apk"') < html.indexOf('<section class="highlights"'));
  assert.match(html,/width:min\(780px,/);
  assert.match(section,/As imagens são ilustrativas/);
  assert.equal([...section.matchAll(/<article class="highlight">/g)].length,3);
  assert.doesNotMatch(section,/<(?:a\s|script|iframe|form)|mailto:|https?:/i);
  for(const key of ["city","worldmap","hero"]){
    const asset="/assets/brand/goat23-"+key+".webp";
    assert.match(section,new RegExp('src="'+asset+'"[^>]+loading="lazy"'));
    const bytes=await readFile(new URL("../public-portal"+asset,import.meta.url));
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
    assert.ok(bytes.length<130_000);
  }
});


test("Clash of Izzy preserves mirrored portals and official installer validation",async()=>{
 const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
 const [a,b,manifest,gradle,android,index,activity]=await Promise.all(["portal.html","public-portal/portal.html","manifest.json","android-sideload/app/build.gradle","android-sideload/app/src/main/AndroidManifest.xml","index.html","android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java"].map(read));
 assert.equal(a,b);
 assert.match(a,/<h1 class="sr-only">Clash of <span class="golden">Izzy<\/span><\/h1>/);
 assert.match(a,/typeof release\.tag_name !== "string"/);
 assert.doesNotMatch(a,/id="download-invite"|findInviteApk|invite-checksum/);
 assert.match(a,/clash-of-izzy-android\.apk/);
 assert.match(a,/aria-disabled="true"/);
 assert.equal(JSON.parse(manifest).name,"Clash of Izzy");
 assert.ok(android.includes('android:label="\${appLabel}"'.replace("\\","")));
 assert.match(gradle,/appLabel: 'Clash of Izzy'/);
 assert.match(gradle,/applicationId 'com\.clashofizzy\.android'/);
 assert.match(a,/Baixar APK Android<\/span><\/a>/);
 assert.match(index,/<h1 class="sr-only">Clash of /);
 assert.match(await read("logo.svg"),/>CLASH OF<\/text>/);
 assert.match(activity,/loadingTitle\.setText\("Clash of Izzy"\)/);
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
