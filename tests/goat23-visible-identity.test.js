import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const oldLabel=/\b(?:Clash of (?:Izzy|Eldoria|Ozzy)|Clash of|Izzy|Eldoria|Ozzy)\b/i;

test("GOAT 23 is visible and accessible in root and portal artwork",()=>{
 for(const path of ["logo.svg","favicon.svg","public-portal/favicon.svg","assets/art/landing-kingdom.svg","assets/art/events/siege-of-eldoria.svg","assets/art/heroes/portraits.svg"]){
  const text=read(path).match(/<(?:title|desc|text)\b[^>]*>[^<]+<\/(?:title|desc|text)>/g)||[];
  assert.ok(text.length,path);
  for(const tag of text) assert.doesNotMatch(tag.replace(/<[^>]*>/g,""),oldLabel,path);
 }
 assert.match(read("logo.svg"),/>GOAT<\/text>[\s\S]*>23<\/text>/);
});

test("native loading and recovery use GOAT 23 without changing the Android package",()=>{
 const native=read("android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java");
 for(const label of ["Preparando GOAT 23","sincronizando GOAT 23","GOAT 23 está fora de alcance"]) assert.ok(native.includes(label),label);
 assert.doesNotMatch(native,/setText\("[^"]*(?:Eldoria|Clash of Izzy|Clash of Ozzy)/);
 const gradle=read("android-sideload/app/build.gradle");
 assert.match(gradle,/applicationId 'com\.clashofizzy\.android'/);
 assert.match(gradle,/applicationIdSuffix '\.beta'/);
});

test("the realm and event labels change without renaming persisted game keys",()=>{
 assert.match(read("realm-progression.js"),/"GOAT 23 • Origem","GOAT 23 • Fronteira","GOAT 23 • Ascensão"/);
 assert.match(read("daily-event-calendar.js"),/\["supremacia_eldoria","Supremacia do Reino","pve_boss_defeated",5\]/);
 assert.match(read("worker.js"),/coroa_izzy:\{name:"Coroa Real"/);
 assert.match(read("hero-expansion.js"),/"key": "eldoria_white_01"/);
 assert.doesNotMatch(read("world-map.js"),/mundo principal de Eldoria/);
});
