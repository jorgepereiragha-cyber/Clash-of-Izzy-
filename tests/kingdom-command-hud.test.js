import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { summarizeKingdomCommand, summarizeCommandIdentity } from "../scripts/kingdom-command-state.js";

const html = await readFile(new URL("../kingdom.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles/kingdom-4x-command.css", import.meta.url), "utf8");
const hud = await readFile(new URL("../scripts/kingdom-command-hud.js", import.meta.url), "utf8");

test("HUD mobile is a discoverable real navigation over existing authenticated screens", () => {
  for (const id of ['id="city"','id="buildings"','id="trainingForm"','id="queues"','id="coiHudPower"']) {
    assert.ok(html.includes(id), "missing " + id);
  }
  assert.match(html, /aria-label="Acesso rápido ao jogo"/);
  assert.match(html, /href="\/world\.html"/);
  assert.match(html, /href="\/alliance\.html"/);
  assert.match(html, /src="\/scripts\/kingdom-command-hud\.js"/);
  assert.match(html, /coi:command-state/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /min-height:56px/);
  assert.match(hud, /textContent = value/);
  assert.doesNotMatch(hud, /\.innerHTML/);
});
test("projected HUD displays only server-owned state and valid running queues", () => {
  const detail = {
    kingdom: {castle_level:15, power:780123},
    armyCount:430, troopCapacity:1000,
    marches:[{status:"marching"},{status:"traveling"},{status:"home"}],
    queues: [
      {queue_type:"training",target_key:"archer",status:"running",completes_at:"2027-01-02T10:00:00Z"},
      {queue_type:"construction",target_key:"castle",status:"running",completes_at:"2027-01-02T09:00:00Z"},
      {queue_type:"research",target_key:"military",status:"finished",completes_at:"2027-01-01T07:00:00Z"},
      {queue_type:"unknown",target_key:"evil",status:"running"}
    ]
  };
  const view = summarizeKingdomCommand(detail);
  assert.equal(view.power,780123);
  assert.equal(view.castleLevel,15);
  assert.equal(view.armyCount,430);
  assert.equal(view.troopCapacity,1000);
  assert.equal(view.activeMarches,2);
  assert.equal(view.activeOrderCount,2);
  assert.equal(view.nextOrderLabel,"Construção · Castelo");
});
test("untrusted server target is not reflected as markup or fake order", () => {
  const view = summarizeKingdomCommand({queues:[{
    queue_type:"construction",target_key:"<svg onload=alert(1)>",status:"running",completes_at:"2027-01-02T10:00:00Z"
  }]});
  assert.equal(view.nextOrderLabel,"Construção · Ordem em andamento");
  assert.equal(view.power,0);
});
test("CSS keeps the existing Three.js and 2D fallback interactive", () => {
  assert.match(html, /drawKingdomScene\(buildings,Number\(k\.equipped_skin_id\|\|0\)\)/);
  assert.match(html, /city\.querySelectorAll\(":scope > \.building"\)/);
  assert.match(html, /city\.insertAdjacentHTML\("beforeend"/);
  assert.doesNotMatch(html, /city\.append\(kingdom3d\)/);
  assert.match(html, /coi:kingdom-2d-fallback/);
  assert.match(html, /request\("\/game\/state"\)/);
  assert.doesNotMatch(css, /#city\s*\{[^}]*pointer-events:\s*none/);
});


test("HUD uses UTC D1 deadlines and finds the next order beyond the first forty", () => {
  const later = Array.from({length: 40}, () => ({
    queue_type:"training",target_key:"archer",status:"running",completes_at:"2027-01-02T10:00:00Z"
  }));
  const queues = [...later,
    {queue_type:"training",target_key:"ram",status:"running",completes_at:"2027-01-02 09:30:00"},
    {queue_type:"training",target_key:"trebuchet",status:"running",completes_at:"2027-01-02T09:45:00Z"}
  ];
  const snapshot = JSON.stringify(queues);
  const view = summarizeKingdomCommand({queues});
  assert.equal(view.activeOrderCount,42);
  assert.equal(view.nextOrderLabel,"Treinamento · Aríete");
  assert.equal(JSON.stringify(queues),snapshot);
  assert.equal(summarizeKingdomCommand({queues:[queues.at(-1)]}).nextOrderLabel,"Treinamento · Trabuquete");
});
test("HUD ignores inherited target labels and prefers valid deadlines", () => {
  const queues = [
    {queue_type:"training",target_key:"archer",status:"running",completes_at:"invalid"},
    {queue_type:"construction",target_key:"constructor",status:"running",completes_at:"2027-01-02T09:00:00Z"}
  ];
  assert.equal(summarizeKingdomCommand({queues}).nextOrderLabel,"Construção · Ordem em andamento");
  assert.equal(summarizeKingdomCommand({queues:[queues[0]]}).nextOrderLabel,"Treinamento · Arqueiro");
});

test("HUD pairs the actual server commander with local artwork and shows only the equipped skin's real combat modifiers",()=>{
 const detail={activeCommanderHeroKey:"kael_sunwarden",heroInventory:[
  {hero_key:"other",name:"Outro herói",level:30,portrait_symbol:"horus"},
  {hero_key:"kael_sunwarden",name:"Kael",level:12,portrait_symbol:"kael"}
 ],activeCastleSkin:{id:7,name:"Fortaleza Glacial",attackPercent:1.5,defensePercent:2.5}};
 assert.deepEqual(summarizeCommandIdentity(detail),{
  hero:{name:"Kael",title:null,rarityLabel:null,portraitWebp:null,level:12,portraitHref:"/assets/art/heroes/portraits.svg#kael"},
  skin:{name:"Fortaleza Glacial",attack:1.5,defense:2.5}
 });
 detail.heroInventory[1].portrait_symbol="https://outside.test#fake";
 assert.equal(summarizeCommandIdentity(detail).hero.portraitHref,null);
 assert.deepEqual(summarizeCommandIdentity({...detail,activeCommanderHeroKey:"unowned",activeCastleSkin:{id:null}}),{hero:null,skin:null});
 assert.equal(summarizeCommandIdentity({...detail,activeCastleSkin:{id:1,name:"Skin",attackPercent:99}}).skin.attack,null);
});


test("compact resource HUD preserves each resource label and uses local dock art", () => {
  for (const key of ["food","wood","stone","iron","gold","gems"]) {
    assert.match(html,new RegExp('data-entity-art-id="'+key+'"'));
  }
  for (const label of ["Comida","Madeira","Pedra","Ferro","Ouro","Diamantes"]) {
    assert.ok(html.includes('<span class="coi-resource-label">'+label+'</span>'));
  }
  assert.match(html,/esc\(label\)/);
  const dock=html.match(/<nav class="coi-mobile-dock"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(dock);
  assert.equal((dock.match(/class="coi-dock-art"/g)||[]).length,5);
  assert.doesNotMatch(dock,/https?:\/\//);
  assert.match(css,/grid-template-columns:22px minmax\(0,1fr\)/);
  assert.match(css,/\.coi-resource-label/);
  assert.match(css,/\.coi-dock-art\{[\s\S]*?pointer-events:none/);
});
