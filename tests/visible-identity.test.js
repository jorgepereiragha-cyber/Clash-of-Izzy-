import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const oldLabel=/\b(?:GOAT 23|Clash of (?:Eldoria|Ozzy)|Eldoria|Ozzy)\b/i;

test("Clash of Izzy is visible and accessible in root and portal artwork",()=>{
 for(const path of ["logo.svg","favicon.svg","public-portal/favicon.svg","assets/art/landing-kingdom.svg","assets/art/events/siege-of-eldoria.svg","assets/art/heroes/portraits.svg"]){
  const text=read(path).match(/<(?:title|desc|text)\b[^>]*>[^<]+<\/(?:title|desc|text)>/g)||[];
  assert.ok(text.length,path);
  for(const tag of text) assert.doesNotMatch(tag.replace(/<[^>]*>/g,""),oldLabel,path);
 }
 assert.match(read("logo.svg"),/>CLASH OF<\/text>[\s\S]*>IZZY<\/text>/);
});

test("native loading and recovery use Clash of Izzy without changing the Android package",()=>{
 const native=read("android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java");
 for(const label of ["Preparando Clash of Izzy","sincronizando Clash of Izzy","Clash of Izzy está fora de alcance"]) assert.ok(native.includes(label),label);
 assert.doesNotMatch(native,/setText\("[^"]*(?:Eldoria|GOAT 23|Clash of Ozzy)/);
 const gradle=read("android-sideload/app/build.gradle");
 assert.match(gradle,/applicationId 'com\.clashofizzy\.android'/);
 assert.match(gradle,/applicationIdSuffix '\.beta'/);
});

test("the realm and event labels change without renaming persisted game keys",()=>{
 assert.match(read("realm-progression.js"),/"Clash of Izzy • Origem","Clash of Izzy • Fronteira","Clash of Izzy • Ascensão"/);
 assert.match(read("daily-event-calendar.js"),/\["supremacia_eldoria","Supremacia do Reino","pve_boss_defeated",5\]/);
 assert.match(read("equipment-catalog.js"),/coroa_izzy:\{name:"Coroa Real"/);
 assert.match(read("hero-expansion.js"),/"key": "eldoria_white_01"/);
 assert.doesNotMatch(read("world-map.js"),/mundo principal de Eldoria/);
});
