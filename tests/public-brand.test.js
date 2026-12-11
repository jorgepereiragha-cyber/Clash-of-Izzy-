import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("public Clash of Izzy brand replaces old and third-party game names",async()=>{
 const paths=["arena.html","alliance.html","equipment-ui.html","landing.js","email-system.js","portal.html","public-portal/portal.html","index.html","manifest.json","events.html","kingdom.html","world.html","market.html","account.html"];
 for(const path of paths){
  // O nome do arquivo CSS goat23-visual-padrao-cok.css é um identificador
  // técnico do pacote visual, não o nome do jogo CoK — ignorado aqui.
  const source=(await read(path)).replaceAll("goat23-visual-padrao-cok.css","");
  assert.doesNotMatch(source,/GOAT 23|Clash of Eldoria|Clash of Kings|\bCoK\b/i,path);
 }
 for(const path of ["arena.html","alliance.html","equipment-ui.html","portal.html","manifest.json"])
  assert.match(await read(path),/Clash of Izzy/i,path);
 const android=await read("android-sideload/app/build.gradle");
 assert.equal((android.match(/appLabel:\s*'Clash of Izzy Oficial'/g)||[]).length,2,'release and beta Android labels');
 assert.match(android,/applicationId\s+'com\.clashofizzy\.android'/);
 assert.equal(await read("favicon.svg"),await read("public-portal/favicon.svg"));
});


test("visible event and hero labels use Clash of Izzy without changing stable asset identifiers",async()=>{
 for(const path of ["events.html","event-catalog.js","hero-catalog.js","castle-science.js","dragon-catalog.js","equipment-system.js","assets/art/events/siege-of-eldoria.svg"]){
  assert.doesNotMatch(await read(path),/\b(?:de|do) Eldoria\b/,path);
 }
 assert.match(await read("event-catalog.js"),/key: "siege_of_eldoria"/);
 assert.match(await read("event-catalog.js"),/name: "Cerco do Reino"/);
});


test("mapa e novos registros usam os rótulos oficiais sem alterar chaves de persistência",async()=>{
 const world=await read("world.html"), kingdom=await read("kingdom.html"), worker=await read("worker.js");
 assert.match(world,/<h1>Mapa Mundial<\/h1>/);
 assert.doesNotMatch(world,/<h1>Mapa de Eldoria<\/h1>/);
 assert.doesNotMatch(kingdom,/k\.kingdom_name\|\|"Reino de Eldoria"/);
 assert.match(worker,/\x27welcome:v1\x27,\x27Boas-vindas ao Clash of Izzy\x27/);
 assert.match(worker,/\x27royal_throne_\x27\|\|realm_id,\x27Trono Imperial do Clash of Izzy\x27/);
 assert.match(worker,/\.bind\("Reino do Clash of Izzy",5000\+1000,5000\+500/);
 assert.doesNotMatch(await read("market.html"),/Mercador de Eldoria/);
 assert.doesNotMatch(await read("scripts/royal-journey-state.js"),/Explore o mapa de Eldoria/);
 assert.match(await read("apoie.html"),/Apoie a construção do Clash of Izzy/);
 assert.equal(await read("apoie.html"),await read("public-portal/apoie.html"));
});

test("public browser titles and navigation use only the official brand",async()=>{
 const pages=["admin.html","privacidade.html","reembolso.html","termos.html","account.html","alliance.html","apoie.html","arena.html","beta-access.html","equipment-ui.html","events.html","index.html","kingdom.html","market.html","offline.html","portal.html","public-portal/apoie.html","public-portal/portal.html","world.html","public-portal/termos.html","public-portal/privacidade.html","public-portal/reembolso.html"];
 for(const path of pages){
  const source=await read(path);
  assert.deepEqual([...source.matchAll(/<title>([^<]+)<\/title>/gi)].map(match=>match[1]),["Clash of Izzy Oficial"],path);
  assert.doesNotMatch(source,/chatgpt\.com|openai\.com|\bChatGPT\b|\bMuse\b/i,path);
 }
 assert.doesNotMatch(await read("offline.html"),/⚔/);
 const nav=await read("navigation.js");
 assert.match(nav,/aria-label="Clash of Izzy Oficial"/);
 assert.match(nav,/<b>Clash of Izzy Oficial<\/b>/);
 assert.doesNotMatch(nav,/chatgpt\.com|openai\.com|\bChatGPT\b|\bMuse\b/i);
});

test("public marketing pages clean campaign parameters without losing functional parameters",async()=>{
 const pages=["index.html","portal.html","public-portal/portal.html","apoie.html","public-portal/apoie.html","termos.html","privacidade.html","reembolso.html","public-portal/termos.html","public-portal/privacidade.html","public-portal/reembolso.html"];
 for(const path of pages){
  const html=await read(path);
  const script=html.match(/<script>\s*(\/\* Keep the public address clean[\s\S]*?)<\/script>/)?.[1];
  assert.ok(script,path);
  const {runInNewContext}=await import("node:vm");
  for(const [query,expected] of [["?utm_source=example.com&utm_campaign=x&ref=123#top","/portal.html?ref=123#top"],["?UTM_SOURCE=x&ref=1&ref=2","/portal.html?ref=1&ref=2"],["?ref=123#top",null]]){
   const state={preserve:true};
   let actual=null;
   runInNewContext(script,{URL,location:{href:"https://example.test/portal.html"+query},history:{state,replaceState(s,_,url){assert.equal(s,state);actual=url;}}});
   assert.equal(actual,expected,path);
  }
 }
});
