import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("official Izzy brand excludes previous and third-party game names",async()=>{
 const paths=["arena.html","alliance.html","equipment-ui.html","landing.js","email-system.js","favicon.svg","public-portal/favicon.svg","portal.html","public-portal/portal.html","index.html","manifest.json","events.html","kingdom.html","world.html","market.html","account.html","beta-access.html","logo.svg","public-portal/apoie.html","apoie.html"];
 for(const path of paths){
  const source=await read(path);
  assert.doesNotMatch(source,/Clash of Eldoria|Clash of Ozzy|Clash of Kings|\bCoK\b/i,path);
 }
 for(const path of ["arena.html","alliance.html","equipment-ui.html","favicon.svg","public-portal/favicon.svg","portal.html","manifest.json"])
  assert.match(await read(path),/Clash Of Izzy/i,path);
 const android=await read("android-sideload/app/build.gradle");
 assert.match(android,/appLabel:\s*'Clash Of Izzy'/);
 assert.match(android,/applicationId\s+'com\.clashofizzy\.android'/);
 assert.equal(await read("favicon.svg"),await read("public-portal/favicon.svg"));
});
