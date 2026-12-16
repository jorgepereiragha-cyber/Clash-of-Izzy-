import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const source=readFileSync(new URL("../world-map.js",import.meta.url),"utf8");
const section=source.slice(source.indexOf("function updateMarchDragonButtons()"),source.indexOf("function render() {"));
function fixture(){
  const selected={disabled:false,getAttribute:()=>"true"};
  const other={disabled:false,getAttribute:()=>"false"};
  const notice={textContent:""};
  let liveToken="session-A", calls=0, applications=0, refreshInvalidations=0, finish;
  const context={
    busy:false,mapCoordinateSyncFailed:false,token:liveToken,state:{dragonCollection:[]},
    $:id=>id==="marchNotice"?notice:{querySelectorAll:()=>[selected,other]},
    readWorldSession:()=>({token:liveToken}),setStatus(){},
    worldRefreshGate:{invalidate(){refreshInvalidations++;}},
    applyWorldState(result){applications++;context.state=result.state;},
    request(){calls++;return new Promise(resolve=>{finish=resolve;});},
  };
  runInNewContext(section+"\nfunction updateActionButtons(){updateMarchDragonButtons();}",context);
  return {context,selected,other,notice,resolve:collection=>finish({state:{dragonCollection:collection}}),
    calls:()=>calls,applications:()=>applications,invalidations:()=>refreshInvalidations,changeSession:()=>{liveToken="session-B";}};
}

test("as opções refletem sincronização, operação em andamento e escolha atual",()=>{
  const f=fixture(), c=f.context;
  c.updateActionButtons();
  assert.equal(f.selected.disabled,true);
  assert.equal(f.other.disabled,false);
  c.mapCoordinateSyncFailed=true;c.updateActionButtons();
  assert.equal(f.other.disabled,true);
  c.mapCoordinateSyncFailed=false;c.busy=true;c.updateActionButtons();
  assert.equal(f.other.disabled,true);
  c.busy=false;c.updateActionButtons();
  assert.equal(f.other.disabled,false);
  assert.match(source,/function updateActionButtons\(\) \{\s+const unavailable=busy\|\|mapCoordinateSyncFailed;\s+updateMarchDragonButtons\(\)/);
});

test("confirma equipar só após resposta do servidor e invalida consultas antigas",async()=>{
  const f=fixture(), c=f.context;
  const pending=c.equipMarchDragon("storm_rune");
  assert.equal(f.other.disabled,true);
  await c.equipMarchDragon("storm_rune");
  assert.equal(f.calls(),1);
  f.resolve([{key:"storm_rune",equipped:true}]);await pending;
  assert.match(f.notice.textContent,/Dragão equipado/);
  assert.equal(f.invalidations(),2);
  assert.equal(f.other.disabled,false);
  const denied=c.equipMarchDragon("other");
  f.resolve([{key:"storm_rune",equipped:true}]);await denied;
  assert.match(f.notice.textContent,/não confirmou/);
});

test("resposta de outra sessão não substitui o reino nem confirma a escolha",async()=>{
  const f=fixture(), c=f.context;
  const pending=c.equipMarchDragon("storm_rune");
  f.changeSession();
  f.resolve([{key:"storm_rune",equipped:true}]);await pending;
  assert.equal(f.applications(),0);
  assert.equal(f.notice.textContent,"");
  await c.equipMarchDragon("storm_rune");
  assert.equal(f.calls(),1);
});
