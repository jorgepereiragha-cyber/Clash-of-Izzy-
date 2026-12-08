import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {readFile} from "node:fs/promises";
import {specialCityEnabled,moveCityBuilding} from "../city-layout-rules.js";
import {positionSpecialCityBuilding} from "../city-special-buildings.js";
import {movePlacedDefense} from "../city-defense-rules.js";

test("production landmarks require explicit opt-in and preview stays isolated",()=>{
 for(const [env,expected] of [
  [{ENVIRONMENT:"production",GAME_4X_SYSTEMS_ENABLED:"true"},false],
  [{ENVIRONMENT:"production",CITY_SPECIAL_BUILDINGS_ENABLED:"false"},false],
  [{ENVIRONMENT:"production",CITY_SPECIAL_BUILDINGS_ENABLED:true},false],
  [{ENVIRONMENT:"production",CITY_SPECIAL_BUILDINGS_ENABLED:"true"},true],
  [{ENVIRONMENT:"preview",CITY_SPECIAL_BUILDINGS_ENABLED:"true",GAME_4X_SYSTEMS_ENABLED:"true"},false],
  [{ENVIRONMENT:"preview",PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED:"true"},true],
  [{ENVIRONMENT:"preview",PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED:true},false],
  [{ENVIRONMENT:"preview",PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED:"false"},false],
  [{ENVIRONMENT:"production",PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED:"true"},false],
  [{ENVIRONMENT:"beta",GAME_4X_SYSTEMS_ENABLED:"true"},true],
  [{ENVIRONMENT:"beta",GAME_4X_SYSTEMS_ENABLED:"false"},false]
 ])assert.equal(specialCityEnabled(env),expected);
});
for(const environment of ["production","preview"]) test(environment+" persistent landmarks protect their cells even during temporary 4X pause",async()=>{
 const sql=new DatabaseSync(":memory:");
 try{
  sql.exec("CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); INSERT INTO kingdoms VALUES(1),(2); CREATE TABLE kingdom_buildings(kingdom_id INTEGER,building_type TEXT,position_x REAL,position_z REAL); INSERT INTO kingdom_buildings VALUES(1,'farm',-10,-10),(2,'farm',-10,-10); CREATE TABLE city_defenses(id INTEGER PRIMARY KEY,kingdom_id INTEGER,defense_type TEXT,grid_x INTEGER,grid_z INTEGER,width INTEGER,height INTEGER,updated_at TEXT); INSERT INTO city_defenses VALUES(1,1,'trap',-15,-15,1,1,NULL);");
  sql.exec(await readFile(new URL("../migrations/0047_special_city_buildings.sql",import.meta.url),"utf8"));
  const env={ENVIRONMENT:environment,[environment==="preview"?"PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED":"CITY_SPECIAL_BUILDINGS_ENABLED"]:"true",GAME_4X_SYSTEMS_ENABLED:"true",DB:{prepare(query){return {bind(...args){return {run:async()=>({meta:{changes:Number(sql.prepare(query).run(...args).changes)}}),first:async()=>sql.prepare(query).get(...args)}}}}}};
  const place=await positionSpecialCityBuilding(env,1,{building:"dragon_nest",gridX:0,gridZ:0,fromX:null,fromZ:null});
  assert.equal(place.ok,true);
  assert.equal((await positionSpecialCityBuilding(env,1,{building:"summon_altar",gridX:1,gridZ:1,fromX:null,fromZ:null})).status,409);
  assert.equal((await moveCityBuilding(env,1,{building:"farm",gridX:1,gridZ:1,fromX:-10,fromZ:-10})).status,409);
  assert.equal((await movePlacedDefense(env,1,{defenseId:1,gridX:1,gridZ:1})).status,409);
  env.GAME_4X_SYSTEMS_ENABLED="false";
  assert.equal((await moveCityBuilding(env,1,{building:"farm",gridX:1,gridZ:1,fromX:-10,fromZ:-10})).status,409);
  assert.equal((await moveCityBuilding(env,2,{building:"farm",gridX:1,gridZ:1,fromX:-10,fromZ:-10})).ok,true);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM city_special_buildings").get().n,1);
 }finally{sql.close();}
});
test("production opt-in matches live production state",async()=>{
 const config=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 // DV-11 (08/12/2026): the file records live production, where the city
 // opt-in is on. The preview default stays off.
 assert.equal(specialCityEnabled(config.vars),true);
 assert.equal(config.previews.vars.PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED,"false");
 assert.equal(specialCityEnabled(config.previews.vars),false);
});
