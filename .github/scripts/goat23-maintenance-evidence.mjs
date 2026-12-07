import { createHash } from "node:crypto";
const QA_TABLES=new Set(["qa_maintenance_control","qa_maintenance_ticks","qa_maintenance_alarms"]);
const MAX_ROWS=1000;
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
export async function snapshotGameTables(query){
 const tables=await query("SELECT name,sql FROM sqlite_master WHERE type='table' ORDER BY name");
 const included=tables.filter(({name})=>!QA_TABLES.has(name)&&!name.startsWith("_cf_")&&(!name.startsWith("sqlite_")||name==="sqlite_sequence"));
 if(!included.length||!included.some(t=>t.name==="kingdoms"))throw Error("Game schema not present");
 const out=[];
 for(const {name,sql} of included){
  if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name))throw Error("Unrecognized table name");
  const rows=await query('SELECT * FROM "'+name+'" LIMIT '+(MAX_ROWS+1));
  if(!Array.isArray(rows)||rows.length>MAX_ROWS)throw Error("Snapshot limit exceeded: "+name);
  const normalized=rows.map(row=>JSON.stringify(canonical(row))).sort();
  const digest=createHash("sha256").update(JSON.stringify([sql,normalized])).digest("hex");
  out.push({name,rows:rows.length,digest});
 }
 return out.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0);
}
