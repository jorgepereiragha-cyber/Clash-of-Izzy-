import {inspectCanonicalSnapshot} from "./audit-canonical-world-snapshot.mjs";
import {getSharedWorldCoordinates} from "../shared-world-coordinates.js";
import {readFileSync} from "node:fs";

const REPAIRABLE=new Set(["castlePairsTooClose","castleNodeOverlaps","castleMonsterOverlaps"]);
const near=(a,b,d)=>Math.abs(a.x-b.x)<d&&Math.abs(a.z-b.z)<d;
const point=(x,z)=>({x,z});

// Read only the spatial fields; never export account identifiers or mutate the input DB.
// Uses the same slot grid and reserved sites as ensureKingdom in the Worker.
export function planCanonicalRelocation(db){
  const audit=inspectCanonicalSnapshot(db);
  if(audit.unavailable.length||audit.blockers.some(k=>!REPAIRABLE.has(k)))
    throw new Error("Unsupported snapshot blockers: "+audit.blockers.join(","));
  const worker=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
  const sites=JSON.parse("["+worker.split("const WORLD_RESOURCE_SITES=[")[1].split("];")[0]+"]");
  if(sites.length!==8||sites.some(s=>!Number.isSafeInteger(s[3])||!Number.isSafeInteger(s[4])))throw new Error("Invalid static sites");
  const castles=db.prepare("SELECT id,map_slot AS slot,map_x AS x,map_z AS z FROM kingdoms ORDER BY id").all();
  const used=new Set();
  for(const k of castles){
    if(!Number.isSafeInteger(k.id)||k.id<1||!Number.isSafeInteger(k.slot)||k.slot<0||used.has(k.slot)||!Number.isSafeInteger(k.x)||!Number.isSafeInteger(k.z))throw new Error("Invalid castle identity, slot or position");
    used.add(k.slot);
  }
  const owners=new Map(castles.map(k=>[k.id,k]));
  const territories=db.prepare("SELECT x,z,territory_kind AS kind,owner_kingdom_id AS owner,territory_key AS key FROM world_territories WHERE map_region=1 ORDER BY territory_key").all();
  const mirrors=new Map();
  for(const t of territories.filter(t=>t.kind==="castle")){
    const k=owners.get(t.owner);
    if(!k||t.key!=="kingdom_castle_"+k.id||k.x!==t.x||k.z!==t.z||mirrors.has(k.id))throw new Error("Unsupported castle territory mirror");
    mirrors.set(k.id,t);
  }
  const fixed=[
    ...db.prepare("SELECT map_x AS x,map_y AS z FROM resource_nodes").all(),
    ...db.prepare("SELECT x,z FROM world_monsters WHERE map_region=1").all(),
    ...territories.filter(t=>t.kind!=="castle"),
    ...sites.map(s=>point(s[3],s[4]))
  ];
  const blocked=(p)=>near(p,point(0,0),10)||fixed.some(q=>near(p,q,5));
  const kept=[],moving=[];
  // Stable greedy selection: preserve the lowest-ID castle whenever it is legal.
  for(const k of castles){
    if(blocked(k)||kept.some(q=>near(k,q,8)))moving.push(k);
    else kept.push(k);
  }
  let slot=castles.reduce((n,k)=>Math.max(n,k.slot),-1)+1;
  const placed=[...kept],moves=[];
  // Do not reuse old slots or old castle-mirror footprints in this first plan.
  // Bounded search fails closed rather than guessing when the map is too dense.
  for(const old of moving){
    let next;
    for(let attempts=0;attempts<200000;attempts++,slot++){
      if(!Number.isSafeInteger(slot+1))throw new Error("Slot space exhausted");
      const c=getSharedWorldCoordinates(slot+1);
      const p={slot,x:c.mapX,z:c.mapZ};
      if(!blocked(p)&&!placed.some(q=>near(p,q,8))&&!castles.some(q=>near(p,q,5))){
        next=p;slot++;break;
      }
    }
    if(!next)throw new Error("No free slot within bounded search");
    placed.push(next);
    moves.push({kingdomId:old.id,from:{slot:old.slot,x:old.x,z:old.z},to:next,mirrorKey:mirrors.get(old.id)?.key??null});
  }
  return {scope:"offline-plan-only",castles:castles.length,unchanged:kept.length,moves};
}
