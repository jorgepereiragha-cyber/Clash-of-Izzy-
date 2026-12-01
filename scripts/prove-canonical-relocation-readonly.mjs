import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {inspectCanonicalSnapshot} from "./audit-canonical-world-snapshot.mjs";
import {planCanonicalRelocation} from "./plan-canonical-world-relocation.mjs";
import {orderedSnapshotSql,buildGuardedRelocationBatch} from "./canonical-relocation-batch.mjs";

// One read statement ensures the spatial inputs come from the same SQLite snapshot.
// Only aggregate results are printed; no account data or coordinate plan is persisted.
const tables={
 kingdoms:["id,map_region,map_slot,map_x,map_z","id INTEGER PRIMARY KEY,map_region INTEGER,map_slot INTEGER UNIQUE,map_x NUMERIC,map_z NUMERIC"],
 resource_nodes:["map_x,map_y,reserved_by_rally IS NOT NULL,occupied_by IS NOT NULL","map_x NUMERIC,map_y NUMERIC,reserved_by_rally,occupied_by"],
 world_territories:["map_region,x,z,territory_kind,owner_kingdom_id,territory_key","map_region INTEGER,x NUMERIC,z NUMERIC,territory_kind TEXT,owner_kingdom_id INTEGER,territory_key TEXT"],
 world_monsters:["map_region,x,z","map_region INTEGER,x NUMERIC,z NUMERIC"]
};
const states={marches:"status='marching'",rallies:"status IN ('gathering','marching')",resource_expeditions:"phase IN ('outbound','gathering','returning')"};
const cap=10000;
export const snapshotSql=orderedSnapshotSql;
export function prepareRelocation(row){
 const db=new DatabaseSync(":memory:");
 try{
  for(const [name,[,schema]] of Object.entries(tables)){
   const count=row[name+"_count"];
   if(!Number.isSafeInteger(count)||count<0||count>cap||typeof row[name]!=="string")throw Error("Snapshot limit/schema: "+name);
   let entries;try{entries=JSON.parse(row[name]);}catch{throw Error("Invalid snapshot JSON: "+name);}
   if(!Array.isArray(entries)||entries.length!==count)throw Error("Snapshot count mismatch: "+name);
   db.exec("CREATE TABLE "+name+"("+schema+")");
   const width=schema.split(",").length;
   const insert=db.prepare("INSERT INTO "+name+" VALUES("+Array(width).fill("?").join(",")+")");
   for(const values of entries){
    if(!Array.isArray(values)||values.length!==width)throw Error("Invalid row: "+name);
    if(name==="resource_nodes"){
      if(![0,1].includes(values[2])||![0,1].includes(values[3]))throw Error("Invalid node occupancy");
      values[2]=values[2]?1:null;values[3]=values[3]?1:null;
    }
    insert.run(...values);
   }
  }
  for(const name of Object.keys(states)){
   const n=row[name+"_active"];
   if(n!==0)throw Error("Active gameplay blocks simulation: "+name);
   db.exec("CREATE TABLE "+name+"("+(name==="resource_expeditions"?"phase":"status")+")");
  }
  const before=inspectCanonicalSnapshot(db);
  const plan=planCanonicalRelocation(db);
  const localBefore=db.prepare(snapshotSql).get();
  if(Object.keys(row).some(k=>localBefore[k]!==row[k]))throw Error("Snapshot representation mismatch; no write authorized");
  const batch=buildGuardedRelocationBatch(row,plan);
  db.exec("BEGIN");
  for(const statement of batch)db.prepare(statement.sql).all(...statement.params);
  const after=inspectCanonicalSnapshot(db);
  if(!after.preflightClear||after.counts.castles!==before.counts.castles||planCanonicalRelocation(db).moves.length!==0)throw Error("Simulated result failed re-audit");
  db.exec("ROLLBACK");
  const report={scope:"remote-read-only-local-simulation",before:before.counts,after:after.counts,moved:plan.moves.length,unchanged:plan.unchanged,planSha256:createHash("sha256").update(JSON.stringify(plan)).digest("hex"),snapshotSha256:createHash("sha256").update(JSON.stringify(Object.entries(row).sort(([a],[b])=>a.localeCompare(b)))).digest("hex")};
  return {report,batch};
 }finally{db.close();}
}
export function simulate(row){return prepareRelocation(row).report;}
async function main(){
 let token=(process.env.CLOUDFLARE_API_TOKEN||"").trim().replace(/^Bearer\s+/i,"").replace(/^(['"])(.*)\1$/,"$2").trim();
 const account=(process.env.CLOUDFLARE_ACCOUNT_ID||"").trim();
 if(!token||/\s/.test(token)||!/^[a-f0-9]{32}$/i.test(account))throw Error("Invalid Cloudflare credentials");
 const uuid="7e63af59-d9ff-4159-a9cf-b02e35b92605";
 const base="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+uuid;
 const headers={Authorization:"Bearer "+token,"Content-Type":"application/json"};
 const metadata=await fetch(base,{headers,redirect:"error",signal:AbortSignal.timeout(30000)});
 if(!metadata.ok)throw Error("D1 metadata HTTP "+metadata.status);
 const m=await metadata.json();
 if(m.success!==true||m.result?.uuid!==uuid)throw Error("D1 identity mismatch");
 const response=await fetch(base+"/query",{method:"POST",headers,body:JSON.stringify({sql:snapshotSql}),redirect:"error",signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error("D1 SELECT HTTP "+response.status);
 const data=await response.json();
 if(data.success!==true||data.result?.length!==1||data.result[0].success!==true||data.result[0].results?.length!==1)throw Error("D1 SELECT result invalid");
 const result=simulate(data.result[0].results[0]);
 console.log(JSON.stringify(result,null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 main().catch(()=>{console.error("Read-only relocation proof failed; inspect the gate without exposing snapshot rows.");process.exitCode=1;});
}
