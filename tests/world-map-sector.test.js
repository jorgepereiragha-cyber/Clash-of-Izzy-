import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {parseWorldSector, readWorldSector} from "../world-map-sector.js";
import {tacticalWorldBounds, tacticalWorldPoint, worldSceneBounds, worldSceneFrame} from "../world-map-viewport.js";

test("sector lookup rejects missing, repeated, oversized, and fractional coordinates",()=>{
  assert.deepEqual(parseWorldSector(new URLSearchParams("x=-50&z=51000")),{x:-50,z:51000,after:0});
  for(const query of ["x=0","x=&z=2","x=1&x=2&z=0","x=4e5&z=0","x=0&z=-3.5","x=1000001&z=0","x=1&z=2&after=-1","x=1&z=2&after=9007199254740992"]){
    assert.equal(parseWorldSector(new URLSearchParams(query)),null,query);
  }
});

test("sectors page castles and keep landmarks without including a different realm",async()=>{
  const sql=new DatabaseSync(":memory:");
  try{
    sql.exec(`
      CREATE TABLE world_territories(id, name, x, z, terrain, territory_kind, owner_kingdom_id,
        level, resource_type, resource_rate, alliance_id, shield_until, territory_key, map_region);
      CREATE TABLE kingdoms(id, map_region, kingdom_name, castle_level, power, equipped_skin_id, player_id);
      CREATE TABLE players(id,name);
      CREATE TABLE player_nicknames(player_id,nickname);
      CREATE TABLE alliance_members(kingdom_id,alliance_id);
      CREATE TABLE alliances(id,tag);
      CREATE TABLE slots(n INTEGER PRIMARY KEY);
      WITH RECURSIVE values_to_insert(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM values_to_insert WHERE n<45)
        INSERT INTO slots SELECT n FROM values_to_insert;
      INSERT INTO kingdoms SELECT n,1,'Reino '||n,12,400,0,n FROM slots;
      INSERT INTO kingdoms VALUES(46,2,'Outro mapa',12,400,0,46);
      INSERT INTO players SELECT id,'Lorde '||id FROM kingdoms;
      INSERT INTO world_territories
        SELECT id,kingdom_name,7,3300,'plains','castle',id,12,NULL,0,NULL,NULL,'kingdom_castle_'||id,map_region FROM kingdoms;
      INSERT INTO world_territories VALUES(47,'Bosque',9,3307,'forest','resource',NULL,1,'wood',90,NULL,NULL,'forest',1);
      INSERT INTO world_territories VALUES(48,'Pedreira distante',9,3330,'mountain','resource',NULL,1,'stone',90,NULL,NULL,'quarry',1);
    `);
    const db={
      prepare(query){return {bind(...args){return ()=>({results:sql.prepare(query).all(...args)});}};},
      batch(queries){return Promise.all(queries.map(query=>query()));}
    };
    const home={id:1,map_region:1};
    const origin={x:7,z:3300};
    const first=await readWorldSector(db,home,{...origin,after:0});
    const second=await readWorldSector(db,home,{...origin,after:first.nextCursor});
    const ids=page=>page.territories.filter(site=>site.territory_kind==="castle").map(site=>site.id);
    assert.equal(first.nextCursor,41);
    assert.equal(second.nextCursor,null);
    assert.deepEqual([...ids(first),...ids(second)],Array.from({length:44},(_,i)=>i+2));
    for(const page of [first,second])assert.deepEqual(page.territories.filter(t=>t.territory_kind==="resource").map(t=>t.id),[47]);
    assert.deepEqual((await readWorldSector(db,home,{x:25,z:3500,after:0})).territories,[]);
  }finally{sql.close();}
});

test("camera and tactical projection frame a remote sector independently of home",()=>{
  const sector={minX:-24,maxX:24,minZ:1130,maxZ:1170};
  const home={x:0,z:-50};
  const tactical=tacticalWorldBounds(home,[],sector);
  assert.deepEqual(tacticalWorldPoint(0,1150,tactical),{left:50,top:50});
  const frame=worldSceneFrame(worldSceneBounds(home,[],sector),0.8,true);
  assert.ok(Math.abs(frame.z-1150)<8&&frame.viewWidth<120);
});

test("3D sector clipping limits long routes to the visible region without inventing destinations",async()=>{
 const {clipWorldRoute,worldPointVisible}=await import("../world-map-viewport.js");
 const sector={minX:-24,maxX:24,minZ:2280,maxZ:2320};
 const origin={x:0,z:0},target={x:0,z:2300};
 assert.deepEqual(clipWorldRoute(origin,target,sector),{start:{x:0,z:2280},end:target});
 assert.deepEqual(clipWorldRoute(target,origin,sector),{start:target,end:{x:0,z:2280}});
 assert.equal(clipWorldRoute(origin,{x:0,z:100},sector),null);
 assert.equal(clipWorldRoute({x:80,z:2300},{x:90,z:2300},sector),null);
 assert.equal(clipWorldRoute({x:NaN,z:0},target,sector),null);
 assert.deepEqual(clipWorldRoute(origin,target,null),{start:origin,end:target});
 assert.equal(worldPointVisible(target,sector),true);
 assert.equal(worldPointVisible(origin,sector),false);
 assert.equal(worldPointVisible({x:NaN,z:0},null),false);
 const {worldVisualKeys}=await import("../scripts/world-map-visual-state.js");
 const snapshot={territories:[],marches:[],sectorBounds:sector};
 assert.notEqual(worldVisualKeys(snapshot).routes,worldVisualKeys({...snapshot,sectorBounds:null}).routes);
});
