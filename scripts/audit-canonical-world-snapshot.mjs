import {DatabaseSync} from "node:sqlite";
import {pathToFileURL} from "node:url";

// Snapshot-only, aggregate counts. No live endpoint, account records or writes.
// These checks are necessary but not sufficient for coordinate migration.
const QUERIES=Object.freeze({
  castles:"SELECT COUNT(*) AS n FROM kingdoms",
  castlesOutsideRealm1:"SELECT COUNT(*) AS n FROM kingdoms WHERE map_region IS NULL OR map_region<>1",
  invalidCastleCoordinates:"SELECT COUNT(*) AS n FROM kingdoms WHERE map_x IS NULL OR map_z IS NULL OR typeof(map_x) NOT IN ('integer','real') OR typeof(map_z) NOT IN ('integer','real') OR map_x<>CAST(map_x AS INTEGER) OR map_z<>CAST(map_z AS INTEGER)",
  // NULL or nonnumeric entity coordinates can silently evade the overlap joins.
  invalidNodeCoordinates:"SELECT COUNT(*) AS n FROM resource_nodes WHERE map_x IS NULL OR map_y IS NULL OR typeof(map_x) NOT IN ('integer','real') OR typeof(map_y) NOT IN ('integer','real') OR map_x NOT BETWEEN -9007199254740991 AND 9007199254740991 OR map_y NOT BETWEEN -9007199254740991 AND 9007199254740991",
  invalidTerritoryCoordinates:"SELECT COUNT(*) AS n FROM world_territories WHERE x IS NULL OR z IS NULL OR typeof(x) NOT IN ('integer','real') OR typeof(z) NOT IN ('integer','real') OR x NOT BETWEEN -9007199254740991 AND 9007199254740991 OR z NOT BETWEEN -9007199254740991 AND 9007199254740991",
  invalidMonsterCoordinates:"SELECT COUNT(*) AS n FROM world_monsters WHERE x IS NULL OR z IS NULL OR typeof(x) NOT IN ('integer','real') OR typeof(z) NOT IN ('integer','real') OR x NOT BETWEEN -9007199254740991 AND 9007199254740991 OR z NOT BETWEEN -9007199254740991 AND 9007199254740991",
  castlePairsTooClose:"SELECT COUNT(*) AS n FROM kingdoms a JOIN kingdoms b ON a.id<b.id AND a.map_region=b.map_region AND ABS(a.map_x-b.map_x)<8 AND ABS(a.map_z-b.map_z)<8",
  castlePairsCollidingAfterRegionMerge:"SELECT COUNT(*) AS n FROM kingdoms a JOIN kingdoms b ON a.id<b.id AND a.map_region<>b.map_region AND ABS(a.map_x-b.map_x)<8 AND ABS(a.map_z-b.map_z)<8",
  castlePairsAtThrone:"SELECT COUNT(*) AS n FROM kingdoms WHERE ABS(map_x)<10 AND ABS(map_z)<10",
  castleNodeOverlaps:"SELECT COUNT(*) AS n FROM kingdoms k JOIN resource_nodes n ON ABS(k.map_x-n.map_x)<5 AND ABS(k.map_z-n.map_y)<5",
  // The exact authoritative mirror of a player's own castle is not an obstacle.
  // Null or malformed identity is never accepted as a valid mirror.
  castleTerritoryOverlaps:"SELECT COUNT(*) AS n FROM kingdoms k JOIN world_territories t ON k.map_region=t.map_region AND ABS(k.map_x-t.x)<5 AND ABS(k.map_z-t.z)<5 WHERE NOT COALESCE(t.territory_kind='castle' AND t.owner_kingdom_id=k.id AND t.territory_key='kingdom_castle_'||k.id AND t.x=k.map_x AND t.z=k.map_z,0)",
  castleMonsterOverlaps:"SELECT COUNT(*) AS n FROM kingdoms k JOIN world_monsters m ON k.map_region=m.map_region AND ABS(k.map_x-m.x)<5 AND ABS(k.map_z-m.z)<5",
  activeMarches:"SELECT COUNT(*) AS n FROM marches WHERE status='marching'",
  activeRallies:"SELECT COUNT(*) AS n FROM rallies WHERE status IN ('gathering','marching')",
  activeExpeditions:"SELECT COUNT(*) AS n FROM resource_expeditions WHERE phase IN ('outbound','gathering','returning')",
  reservedOrOccupiedNodes:"SELECT COUNT(*) AS n FROM resource_nodes WHERE reserved_by_rally IS NOT NULL OR occupied_by IS NOT NULL"
});
export function inspectCanonicalSnapshot(db){
  const counts={},unavailable=[];
  for(const [key,sql] of Object.entries(QUERIES)){
    try{
      const n=db.prepare(sql).get()?.n;
      if(!Number.isSafeInteger(n)||n<0)throw new Error("Invalid count");
      counts[key]=n;
    }catch{counts[key]=null;unavailable.push(key);}
  }
  const blockers=Object.keys(counts).filter(key=>key!=="castles"&&counts[key]!==0);
  return {scope:"offline-snapshot-aggregate",counts,unavailable,blockers,
    preflightClear:unavailable.length===0&&blockers.length===0,
    caveat:"Only the snapshot was inspected. No live D1, no coordinate migration, no activation authorization."};
}
function main(){
  const file=process.argv[2];
  if(!file||file.startsWith("-")||file.startsWith("file:")||file===":memory:")throw new Error("Provide an existing isolated SQLite snapshot path.");
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const report=inspectCanonicalSnapshot(db);
    console.log(JSON.stringify(report,null,2));
    if(!report.preflightClear)process.exitCode=1;
  }finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{main();}catch(error){console.error("Snapshot audit failed:",String(error.message||error));process.exitCode=1;}
}
