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
  const response=await portalWorker.fetch(req("/?utm_source=chatgpt.com&UTM_medium=referral&lang=pt-BR"),env);
  assert.equal(response.status,302);
  assert.equal(response.headers.get("location"),"https://promocao.example/portal.html?lang=pt-BR");
  assert.deepEqual(env.served,[]);
});

test("portal isolado só publica os arquivos essenciais de marketing",async()=>{
  const env=mockEnv();
  const allow=["/portal","/portal.html","/favicon.svg","/styles/coi-theme.css","/assets/brand/royal-king.webp","/assets/art/izzy-banner-site-oficial.webp","/assets/art/izzy-banner-site-oficial-leve.webp","/assets/art/izzy-banner-site-por-do-sol.webp","/assets/art/izzy-banner-site-por-do-sol-leve.webp","/assets/art/heroes/izzy-arthelion-aurendal.webp","/assets/art/heroes/izzy-meridran-astrolume.webp","/assets/art/heroes/izzy-kharzun-ventobravo.webp"];
  for(const path of allow){
    const response=await portalWorker.fetch(req(path),env);
    assert.equal(response.status,200,path);
  }
  assert.deepEqual(env.served,allow);
});

test("links antigos de apoio redirecionam ao portal sem propagar pedido", async()=>{
  const env=mockEnv();
  for(const path of ["/apoie", "/apoie.html"]){
    const response=await portalWorker.fetch(req(path+"?pacote=antigo&utm_source=old"),env);
    assert.equal(response.status,302);
    assert.equal(response.headers.get("location"),"https://promocao.example/portal.html");
    assert.equal(response.headers.get("cache-control"),"no-store");
  }
  assert.deepEqual(env.served,[]);
});

test("links diretos de jogo, API, loja e PWA não são entregues pelo portal público",async()=>{
  const env=mockEnv();
  const blocked=[
    "/kingdom.html","/world.html","/arena.html","/account.html","/admin.html",
    "/market.html","/events.html","/alliance.html","/sw.js","/manifest.json",
    "/api/game/state","/api/health","/api/store/checkout","/api/realtime/eldoria",
    "/worker.js","/hero-catalog.js","/assets/art/heroes/portraits.svg",
    "/assets/brand/hero-emblem.svg","/assets/brand/izzy-king.webp","/assets/brand/izzy-worldmap.webp","/assets/brand/izzy-city.webp","/assets/brand/izzy-hero.webp","/assets/brand/izzy-download-capa.webp",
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

test("identidade oficial usa banner pintado responsivo sem ativar download inexistente",async()=>{
  const main=await readFile(new URL("../portal.html",import.meta.url),"utf8");
  const publicHtml=await readFile(new URL("../public-portal/portal.html",import.meta.url),"utf8");
  const publicCss=await readFile(new URL("../public-portal/styles/coi-theme.css",import.meta.url),"utf8");
  const sharedCss=await readFile(new URL("../styles/coi-theme.css",import.meta.url),"utf8");
  assert.equal(main,publicHtml,"site oficial e site isolado devem ter a mesma apresentação");
  assert.equal(publicCss,sharedCss,"tokens da marca devem estar sincronizados");
  assert.match(publicHtml,/<title>Clash of Izzy Oficial<\/title>/);
  assert.match(publicHtml,/<h1>Clash of Izzy Oficial<\/h1>/);
  assert.match(publicHtml,/class="hero"/);
  assert.doesNotMatch(publicHtml,/class="gallery"/);
  assert.match(publicHtml,/@media\(max-width:44rem\)/);
  assert.ok(publicHtml.includes('src="/assets/art/izzy-banner-site-oficial-leve.webp"'));
  const banner=await readFile(new URL("../public-portal/assets/art/izzy-banner-site-oficial.webp",import.meta.url));
  assert.deepEqual(banner,await readFile(new URL("../assets/art/izzy-banner-site-oficial.webp",import.meta.url)));
  assert.equal(banner.subarray(8,12).toString(),"WEBP");
  assert.ok(banner.length < 600_000,"limite de transferência por imagem");
  for (const name of ["arthelion-aurendal","meridran-astrolume","kharzun-ventobravo"]) {
    const asset = "assets/art/heroes/izzy-"+name+".webp";
    assert.ok(publicHtml.includes('src="/'+asset+'"'));
    const bytes = await readFile(new URL("../public-portal/"+asset,import.meta.url));
    assert.deepEqual(bytes, await readFile(new URL("../assets/art/heroes/izzy-"+name+".webp",import.meta.url)));
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
    assert.ok(bytes.length < 160_000,"limite de transferência por imagem");
  }
  assert.match(publicHtml,/id="download-apk" aria-disabled="true"/);
  assert.doesNotMatch(publicHtml,/id="play-browser"|kingdom\.html/);
  assert.doesNotMatch(publicHtml,/id="download-invite"|findInviteApk|invite-checksum/);
  assert.doesNotMatch(publicHtml,/shot-placeholder|feature-card|gallery-grid/);
  assert.doesNotMatch(publicHtml,/<details|share-row|id="share-portal"|href="\/apoie\.html"/);
  assert.doesNotMatch(publicHtml,/id="checksum-link"|id="download-retry"|id="release-status-link"/);
  // Único link da página: contato oficial por WhatsApp.
  assert.deepEqual([...publicHtml.matchAll(/<a[^>]*href="([^"]+)"/g)].map(m=>m[1].split("?")[0]),
    ["https://wa.me/5547996531437"]);
  assert.ok(publicHtml.indexOf("<h1>") < publicHtml.indexOf('id="download-apk"'));
  assert.doesNotMatch(publicHtml,/class="tagline"/);
  assert.match(publicHtml,/function validAsset\(asset, expectedName\)/);
  assert.doesNotMatch(publicHtml,/href="\/(?:kingdom|world|arena)\.html"/);
  assert.match(publicHtml,/© 2026 Clash of Izzy Oficial/);
});

test("os heróis VIP usam apenas artes locais e ficam abaixo do download",async()=>{
  const html=await readFile(new URL("../public-portal/portal.html",import.meta.url),"utf8");
  const section=html.match(/<section class="vip-heroes"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section && html.indexOf('id="download-apk"') < html.indexOf('<section class="vip-heroes"'));
  assert.match(html,/width:min\(780px,/);
  assert.equal([...section.matchAll(/<article class="hero-card">/g)].length,3);
  assert.doesNotMatch(section,/<(?:a\s|script|iframe|form)|mailto:|https?:/i);
  for(const [name,title,skill] of [
    ["Arthelion de Aurendal","Soberano das Sete Lâminas","Lâmina do Juramento"],
    ["Meridran Astrolume","Arquiteto dos Arcanos","Meteoro Ancestral"],
    ["Kharzun Ventobravo","Senhor das Mil Selas","Horda Mongol"]]){
    assert.ok(section.includes(name),name);
    assert.ok(section.includes(title),title);
    assert.ok(section.includes(skill),skill);
  }
  for(const key of ["arthelion-aurendal","meridran-astrolume","kharzun-ventobravo"]){
    const asset="/assets/art/heroes/izzy-"+key+".webp";
    assert.match(section,new RegExp('src="'+asset+'"[^>]+loading="lazy"'));
    const bytes=await readFile(new URL("../public-portal"+asset,import.meta.url));
    assert.equal(bytes.subarray(8,12).toString(),"WEBP");
    assert.ok(bytes.length<160_000);
  }
});


test("Clash of Izzy preserves mirrored portals and official installer validation",async()=>{
 const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
 const [a,b,manifest,gradle,android,index,activity]=await Promise.all(["portal.html","public-portal/portal.html","manifest.json","android-sideload/app/build.gradle","android-sideload/app/src/main/AndroidManifest.xml","index.html","android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java"].map(read));
 assert.equal(a,b);
 assert.match(a,/<h1>Clash of Izzy Oficial<\/h1>/);
 assert.match(a,/typeof release\.tag_name !== "string"/);
 assert.doesNotMatch(a,/id="download-invite"|findInviteApk|invite-checksum/);
 assert.match(a,/clash-of-izzy-android\.apk/);
 assert.match(a,/aria-disabled="true"/);
 assert.equal(JSON.parse(manifest).name,"Clash of Izzy Oficial");
 assert.ok(android.includes('android:label="${appLabel}"'));
 assert.match(gradle,/appLabel: 'Clash of Izzy Oficial'/);
 assert.match(gradle,/applicationId 'com\.clashofizzy\.android'/);
 assert.match(a,/>Baixar APK Android<\/a>/);
 assert.match(index,/<h1>Clash of Izzy Oficial<\/h1>/);
 assert.match(await read("logo.svg"),/>CLASH OF<\/text>/);
 assert.match(activity,/loadingTitle\.setText\("Clash of Izzy Oficial"\)/);
});
