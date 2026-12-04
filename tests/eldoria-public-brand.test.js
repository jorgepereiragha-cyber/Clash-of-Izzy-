import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("public Clash of Izzy brand replaces old and third-party game names",async()=>{
 const paths=["arena.html","alliance.html","equipment-ui.html","landing.js","email-system.js","favicon.svg","public-portal/favicon.svg","portal.html","public-portal/portal.html","index.html","manifest.json","events.html","kingdom.html","world.html","market.html","account.html"];
 for(const path of paths){
  const source=await read(path);
  assert.doesNotMatch(source,/Clash of Eldoria|Clash of Kings|\bCoK\b/i,path);
 }
 for(const path of ["arena.html","alliance.html","equipment-ui.html","favicon.svg","public-portal/favicon.svg","portal.html","manifest.json"])
  assert.match(await read(path),/Clash of Izzy/i,path);
 const android=await read("android-sideload/app/build.gradle");
 assert.match(android,/appLabel:\s*'Clash of Izzy'/);
 assert.match(android,/applicationId\s+'com\.clashofizzy\.android'/);
 assert.equal(await read("favicon.svg"),await read("public-portal/favicon.svg"));
});


test("visible event and hero labels use Izzy without changing stable asset identifiers",async()=>{
 for(const path of ["events.html","event-catalog.js","hero-catalog.js","castle-science.js","dragon-catalog.js","equipment-system.js","assets/art/events/siege-of-eldoria.svg"]){
  assert.doesNotMatch(await read(path),/\b(?:de|do) Eldoria\b/,path);
 }
 assert.match(await read("event-catalog.js"),/key: "siege_of_eldoria"/);
 assert.match(await read("event-catalog.js"),/name: "Cerco de Izzy"/);
});


test("mapa e novos registros usam os rótulos oficiais sem alterar chaves de persistência",async()=>{
 const world=await read("world.html"), kingdom=await read("kingdom.html"), worker=await read("worker.js");
 assert.match(world,/<h1 id="worldMapHeading">Mapa Mundial<\/h1>/);
 assert.doesNotMatch(world,/<h1>Mapa de Eldoria<\/h1>/);
 assert.doesNotMatch(kingdom,/k\.kingdom_name\|\|"Reino de Eldoria"/);
 assert.match(worker,/\x27welcome:v1\x27,\x27Boas-vindas ao Clash of Izzy\x27/);
 assert.match(worker,/\x27royal_throne_\x27\|\|realm_id,\x27Trono Imperial de Izzy\x27/);
 assert.match(worker,/\.bind\("Reino de Izzy",5000\+1000,5000\+500/);
 assert.doesNotMatch(await read("market.html"),/Mercador de Eldoria/);
 assert.doesNotMatch(await read("scripts/royal-journey-state.js"),/Explore o mapa de Eldoria/);
 assert.match(await read("apoie.html"),/Apoie a construção de Clash of Izzy/);
 assert.equal(await read("apoie.html"),await read("public-portal/apoie.html"));
});

test("Android startup, arena, support previews, journey and lore do not show the retired name",async()=>{
 const paths=["android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java","arena.html","apoie.html","public-portal/apoie.html","scripts/royal-journey-state.js","hero-expansion.js","hero-identities.js"];
 // Standalone visible word; stable source keys, paths and SVG fragments still work.
 for(const path of paths) assert.doesNotMatch(await read(path),/(?<![\w-])Eldoria(?![\w-])/,path);
 assert.equal(await read("apoie.html"),await read("public-portal/apoie.html"));
 const apk=await read("android-sideload/app/build.gradle");
 assert.match(apk,/applicationId\s+'com\.clashofizzy\.android'/);
 assert.match(await read("hero-expansion.js"),/"key": "eldoria_white_01"/);
});
