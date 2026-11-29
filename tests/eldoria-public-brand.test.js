import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("Eldoria is the visible official identity on audited game and portal pages",async()=>{
 for(const path of ["index.html","kingdom.html","world.html","account.html","alliance.html","admin.html","apoie.html","arena.html","equipment-ui.html","events.html","beta-access.html","market.html","public-portal/apoie.html","public-portal/portal.html","portal.html","offline.html","siege-lab.html"]){
  const html=await read(path);
  assert.doesNotMatch(html,/<title[^>]*>[^<]*Clash of Izzy/i,path);
 }
 for(const path of ["alliance.html","admin.html","apoie.html","arena.html","equipment-ui.html","events.html","beta-access.html","market.html","public-portal/apoie.html","siege-lab.html"]){
  const html=await read(path);
  assert.match(html,/Clash of Eldoria/i,path);
  assert.doesNotMatch(html,/Clash of Izzy/i,path);
 }
});
test("official PWA and APK names match without changing installation identity",async()=>{
 const manifest=JSON.parse(await read("manifest.json"));
 assert.equal(manifest.name,"Clash of Eldoria");
 assert.equal(manifest.short_name,"Clash of Eldoria");
 const gradle=await read("android-sideload/app/build.gradle");
 assert.match(gradle,/applicationId 'com\.clashofizzy\.android'/);
 assert.match(gradle,/appLabel: 'Clash of Eldoria'/);
});
