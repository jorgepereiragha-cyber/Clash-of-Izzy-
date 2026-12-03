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
