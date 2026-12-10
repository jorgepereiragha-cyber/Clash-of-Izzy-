const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");
const html=fs.readFileSync("kingdom.html","utf8"),css=fs.readFileSync("styles/kingdom-4x-command.css","utf8"),sw=fs.readFileSync("sw.js","utf8"),icons=fs.readFileSync("assets/art/hud/icons.svg","utf8");
test("dock usa icones dourados proprios sem emoji",()=>{const dock=html.match(/<nav class="coi-mobile-dock"[\s\S]*?<\/nav>/)[0];
 for(const id of ["castle","forge","battle","map","alliance"]){assert.ok(dock.includes(`/assets/art/hud/icons.svg#${id}`),id);assert.ok(icons.includes(`id="${id}"`),id)}
 for(const label of ["Castelo","Forja","Batalha","Mapa","Aliança"])assert.ok(dock.includes(`<span>${label}</span>`),label);
 assert.doesNotMatch(dock,/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);assert.equal((dock.match(/coi-dock-art/g)||[]).length,5)});
test("titulos de paineis sem emoji e hierarquia dourada",()=>{for(const h of html.match(/<h2>[^<]*<\/h2>/g))assert.doesNotMatch(h,/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u,h);
 assert.match(css,/\.panel h2::before/);assert.match(css,/\.coi-mobile-dock \.coi-dock-art\{[^}]*pointer-events:none/)});
test("cache v126 ou acima com sprite no precache",()=>{const v=Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);assert.ok(v>=126);assert.ok(sw.includes('"/assets/art/hud/icons.svg"'))});
