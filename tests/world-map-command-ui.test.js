import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";

const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
test("map comes before filters, with permanent castle and target shortcuts",async()=>{
  const html=await read("world.html");
  assert.ok(html.indexOf('id="worldMap"')<html.indexOf('id="worldExplore"'));
  const links=html.match(/<nav class="world-shortcuts"[^>]*>(.*?)<\/nav>/s)?.[1];
  assert.ok(links);
  for(const href of ["/kingdom.html","#worldTargetHeading","#worldMarchHeading","#worldAllianceHeading"])
    assert.ok(links.includes('href="'+href+'"'));
  assert.match(html,/<details class="world-explore" id="worldExplore">/);
  assert.match(html,/67svh/);
});

test("Trono, castle and normal land show only context-appropriate actions",async()=>{
  const script=await read("world-map.js");
  const snippet=script.slice(script.indexOf("function updateActionButtons()"),script.indexOf("function huntRestriction()"));
  const nodes=new Map();
  const el=id=>{if(!nodes.has(id))nodes.set(id,{dataset:{},setAttribute(){},removeAttribute(){}});return nodes.get(id);};
  let selected=null;
  const scope={$:el,getSelectedTerritory:()=>selected,selectedUnits:{},state:{},busy:false,selectedHunt:null,
    selectedResourceNode:null,territoryOwner:()=>"Território neutro",legacyWorldGatherEnabled:()=>true};
  const update=runInNewContext(snippet+"\nupdateActionButtons",scope);
  update();assert.equal(el("attack").hidden,true);
  selected={name:"Trono",territory_kind:"throne"};update();
  assert.equal(el("attack").hidden,true);assert.equal(el("throneAssault").hidden,false);assert.equal(el("throneAssault").disabled,true);
  selected={name:"Castelo",territory_kind:"castle"};update();
  assert.equal(el("attack").hidden,true);assert.equal(el("throneAssault").hidden,true);
  selected={name:"Bosque",territory_kind:"resource",resource_type:"wood"};update();
  assert.equal(el("attack").hidden,false);assert.equal(el("attack").disabled,true);
  assert.equal(el("gather").hidden,false);assert.equal(el("worldTargetShortcut").dataset.selected,"true");
});
