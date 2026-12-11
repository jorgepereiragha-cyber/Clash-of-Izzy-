import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
const symbols=svg=>new Map([...svg.matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)].map(([,id,shape])=>[id,shape]));
test("the actual hunt species have their own lightweight portraits and keep their original keys",async()=>{
 const [sql,client,svg]=await Promise.all([read("migrations/0048_world_monsters.sql"),read("scripts/world-monster-preview.js"),read("assets/art/eldoria/monsters.svg")]);
 const keys=new Set([...sql.matchAll(/VALUES\(\d+,'[^']+','([^']+)'/g)].map(m=>m[1]));
 const art=symbols(svg);assert.equal(keys.size,6);assert.deepEqual(new Set(art.keys()),keys);
 assert.equal(new Set(art.values()).size,6);
 for(const id of keys)assert.ok(client.includes(JSON.stringify(id)),id);
 assert.match(client,/monsterArt\(monster\)/);assert.match(client,/monsterPresentation\(/);
 assert.doesNotMatch(svg,/<image|<script|https?:\/\/(?!www\.w3\.org)/);
});
test("the five live catalogue legendary forge items use distinct art in the forge and inventory",async()=>{
 const [worker,ui,svg,sw]=await Promise.all([read("equipment-catalog.js"),read("equipment-system.js"),read("assets/art/eldoria/legendary-forge.svg"),read("sw.js")]);
 const source=worker.slice(worker.indexOf("EQUIPMENT_CATALOG="),worker.indexOf("EQUIPMENT_CATALOG=")+16000).split(/\n\};/)[0];
 const ids=new Set([...source.matchAll(/^\s*(\w+):\{name:"[^"]+",slot:"[^"]+",rarity:"lendario"/gm)].map(m=>m[1]));
 const art=symbols(svg);assert.equal(ids.size,5);assert.deepEqual(new Set(art.keys()),ids);
 assert.equal(new Set(art.values()).size,5);
 for(const id of ids)assert.ok(ui.includes(JSON.stringify(id)),id);
 assert.match(ui,/gearArt\(stage\)/);assert.match(ui,/gearArt\(item\)/);assert.match(ui,/legendaryArt\(item\)/);
 for(const path of ["monsters.svg","legendary-forge.svg"])assert.ok(sw.includes("/assets/art/eldoria/"+path));
});
