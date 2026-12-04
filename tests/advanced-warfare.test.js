import {travelTimeRemaining} from "../scripts/march-visual-path.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("migration avançada cria nós, rallies e pesquisa com escopo de reino", async () => {
 const sql=await read("migrations/0021_advanced_warfare.sql");
 for(const table of ["resource_nodes","rallies","rally_reinforcements","kingdom_tech","tech_catalog"])
  assert.match(sql,new RegExp("CREATE TABLE IF NOT EXISTS "+table+"\\b"));
 assert.match(sql,/WITH RECURSIVE seq\(n\)/);
 assert.match(sql,/n<99/);
 assert.match(sql,/reserved_by_rally/);
 assert.match(sql,/FOREIGN KEY|REFERENCES kingdoms/);
 assert.match(sql,/INSERT OR IGNORE INTO tech_catalog/);
});

test("módulo de guerra usa a identidade autenticada e valida tropas do catálogo permanente", async () => {
 const source=await read("rally.js");
 for(const marker of ["kingdomForPlayer","alliance_members","army_units","json_each","resource_ledger","processDueRallies","occupied_by"])
  assert.ok(source.includes(marker), "missing rally security or economy marker: "+marker);
 assert.match(source,/MAX_TOTAL_TROOPS/);
 assert.match(source,/Object\.hasOwn\(UNIT_POWER/);
 assert.doesNotMatch(source,/apiFetch|window\.map3d/);
});

test("world map oferece painel e ativos PWA do sistema de guerra", async () => {
 const html=await read("world.html");
 const worker=await read("worker.js");
 const sw=await read("sw.js");
 assert.ok(html.includes("/rally-ui.js"));
 assert.ok(html.includes("/styles/rally.css"));
 assert.ok(worker.includes("/api/game/rally/"));
 assert.ok(worker.includes("processDueRallies"));
 assert.ok(sw.includes("/rally-ui.js"));
});

test("rally travel uses the actual castle location and preserves the minimum duration",async()=>{
 const {rallyTravelSeconds}=await import("../rally.js");
 const node={x:0,z:0};
 assert.equal(rallyTravelSeconds({x:0,z:0},node),60);
 assert.equal(rallyTravelSeconds({x:0,z:2500},node),250);
 assert.equal(rallyTravelSeconds({x:1500,z:2000},node,25),200);
 assert.equal(rallyTravelSeconds({x:0,z:-2500},node),250);
 assert.equal(rallyTravelSeconds({x:0,z:2500},node,-100),250);
 assert.equal(rallyTravelSeconds({x:0,z:2500},node,NaN),250);
 assert.equal(rallyTravelSeconds({x:null,z:0},node),null);
 assert.equal(rallyTravelSeconds({x:0,z:0},{x:Infinity,z:0}),null);
 const source=await read("rally.js");
 assert.match(source,/if\(canonicalWorldEnabled\(env\)\)\{\s*const home=await env\.DB\.prepare\("SELECT map_x,map_z FROM kingdoms WHERE id=\?"\)/);
 const {canonicalWorldEnabled}=await import("../shared-world-coordinates.js");
 for(const [env,expected] of [
  [{ENVIRONMENT:"beta"},true],
  [{ENVIRONMENT:"preview"},false],
  [{ENVIRONMENT:"preview",PREVIEW_CANONICAL_WORLD_ENABLED:"true"},true],
  [{ENVIRONMENT:"production",PREVIEW_CANONICAL_WORLD_ENABLED:"true"},false],
  [{},false]
 ])assert.equal(canonicalWorldEnabled(env),expected);
 assert.match(source,/rallyTravelSeconds\(origin,\{x:node\.map_x,z:node\.map_y\},petBonuses\.marchSpeedPercent\)/);
});

test("rally countdown presents server deadlines without settling the rally",async()=>{
 const {runInNewContext}=await import("node:vm");
 const ui=await read("rally-ui.js");
 const start=ui.indexOf("function rallyTimingLabel("),end=ui.indexOf("const rallyTimerRows",start);
 assert.ok(start>=0&&end>start);
 const label=runInNewContext(ui.slice(start,end)+"\nrallyTimingLabel",{travelTimeRemaining});
 const rally={status:"gathering",departure_time:1300,arrival_time:1600};
 assert.equal(label(rally,1000000),"Partida prevista em 00:05:00");
 assert.equal(label(rally,1300000),"Aguardando confirmação do servidor");
 assert.equal(rally.status,"gathering");
 assert.equal(label({...rally,status:"marching"},1300000),"Chegada prevista em 00:05:00");
 assert.equal(label({...rally,departure_time:null},1000000),"Horário indisponível");
 assert.equal(label({...rally,departure_time:99999999999},1000000),"Horário indisponível");
 assert.match(ui,/rallyTimerRows\.length=0/);
 assert.match(ui,/Capacidade de tropas do rally/);
 assert.match(ui,/if\(!document\.hidden\)updateRallyTimers\(\)/);
});

test("rally join control expires locally without claiming a server settlement",async()=>{
 const {runInNewContext}=await import("node:vm");
 const ui=await read("rally-ui.js");
 const start=ui.indexOf("function rallyCanJoin("),end=ui.indexOf("const rallyTimerRows",start);
 assert.ok(start>=0&&end>start);
 const canJoin=runInNewContext(ui.slice(start,end)+"\nrallyCanJoin",{travelTimeRemaining});
 const rally={status:"gathering",departure_time:1300,troop_capacity:100,total_troops:90,joined:0};
 assert.equal(canJoin(rally,1299000),true);
 assert.equal(canJoin(rally,1300000),false);
 assert.equal(canJoin({...rally,total_troops:100},1000000),false);
 assert.equal(canJoin({...rally,joined:1},1000000),false);
 assert.equal(canJoin({...rally,status:"marching"},1000000),false);
 assert.equal(canJoin({...rally,troop_capacity:null},1000000),false);
 assert.equal(rally.status,"gathering");
 assert.match(ui,/joinButton\.disabled=busy\|\|!rallySnapshotFresh\|\|!rallyCanJoin\(rally,now\)/);
});
