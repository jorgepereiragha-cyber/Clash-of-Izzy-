// Production relocation is manual, snapshot-bound, and uses one atomic REST batch.
import {pathToFileURL} from "node:url";
import {prepareRelocation,snapshotSql} from "./prove-canonical-relocation-readonly.mjs";

const UUID="7e63af59-d9ff-4159-a9cf-b02e35b92605";
const DIGEST=/^[a-f0-9]{64}$/;
export const identitySql=`SELECT
 (SELECT COUNT(*) FROM kingdoms) AS playerCastles,
 (SELECT COUNT(DISTINCT player_id) FROM kingdoms) AS castleOwners,
 (SELECT COUNT(*) FROM kingdoms WHERE equipped_skin_id IS NOT NULL) AS equippedSkins,
 (SELECT COUNT(*) FROM player_skins) AS skinOwnerships,
 (SELECT COUNT(*) FROM realm_openings) AS openRealms,
 (SELECT COUNT(*) FROM realm_thrones) AS imperialThrones,
 (SELECT COUNT(*) FROM world_territories WHERE territory_key LIKE 'royal_throne%') AS throneMarkers,
 (SELECT COUNT(*) FROM realm_openings r LEFT JOIN realm_thrones t ON t.realm_id=r.realm_id LEFT JOIN world_territories w ON w.id=t.territory_id WHERE t.realm_id IS NULL OR w.id IS NULL OR w.territory_key IS NOT ('royal_throne_'||r.realm_id) OR w.map_region IS NOT r.realm_id OR w.x IS NOT 0 OR w.z IS NOT 0) AS invalidThrones,
 (SELECT COUNT(*) FROM kingdoms k WHERE k.equipped_skin_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM player_skins s WHERE s.player_id=k.player_id AND s.skin_id=k.equipped_skin_id)) AS unownedEquippedSkins`;
function checkIdentity(row){
 if(!row||Object.values(row).some(n=>!Number.isSafeInteger(n)||n<0)||row.playerCastles!==row.castleOwners||row.openRealms<1||row.openRealms!==row.imperialThrones||row.imperialThrones!==row.throneMarkers||row.invalidThrones!==0||row.unownedEquippedSkins!==0)throw Error("Castle/throne/skin identity gate failed");
 return row;
}
function single(data){
 if(data?.success!==true||data.result?.length!==1||data.result[0]?.success!==true||data.result[0].results?.length!==1)throw Error("Unexpected D1 SELECT result");
 return data.result[0].results[0];
}
export async function runRelocation({request,mode="proof",confirm=false,expectedSnapshot="",expectedPlan="",emit=()=>{}}){
 if(!["proof","apply"].includes(mode))throw Error("Invalid mode");
 if(mode==="apply"&&(!confirm||!DIGEST.test(expectedSnapshot)||!DIGEST.test(expectedPlan)))throw Error("Apply requires confirmed maintenance and both approved digests");
 const meta=await request("");
 if(meta?.success!==true||meta.result?.uuid!==UUID)throw Error("Production database identity mismatch");
 const read=async sql=>single(await request("/query",{sql}));
 const identities=checkIdentity(await read(identitySql));
 const {report,batch}=prepareRelocation(await read(snapshotSql));
 if(identities.playerCastles!==report.before.castles)throw Error("Castle count changed during preflight");
 emit({identity:identities,...report});
 if(mode==="proof")return {mode,report,identity:identities,writes:0};
 if(report.snapshotSha256!==expectedSnapshot||report.planSha256!==expectedPlan)throw Error("Approved snapshot/plan changed; rerun read-only proof");
 if(report.moved===0)return {mode,report,identity:identities,writes:0,alreadyClear:true};
 const mark=await request("/time_travel/bookmark");
 const bookmark=mark?.result?.bookmark;
 if(mark?.success!==true||typeof bookmark!=="string"||!bookmark)throw Error("Time Travel checkpoint unavailable");
 emit({checkpoint:bookmark,checkpointUtc:new Date().toISOString()});
 // No retry: a network timeout may occur after commit. Inspect D1 before another attempt.
 const result=await request("/query",{batch:batch.map(s=>({sql:s.sql,params:s.params.map(String)}))});
 if(result?.success!==true||result.result?.length!==batch.length||result.result.some(r=>r.success!==true))throw Error("Batch outcome not confirmed; audit production before retry");
 const after=prepareRelocation(await read(snapshotSql)).report;
 const afterIdentity=checkIdentity(await read(identitySql));
 if(after.moved!==0||after.before.castles!==report.before.castles||Object.keys(identities).some(k=>identities[k]!==afterIdentity[k]))throw Error("Post-write audit failed; stop and inspect checkpoint");
 const completion={mode,committed:true,moved:report.moved,after:after.before,identity:afterIdentity};
 emit(completion);
 return completion;
}
async function main(){
 const token=(process.env.CLOUDFLARE_API_TOKEN||"").trim().replace(/^Bearer\s+/i,"").replace(/^(['"])(.*)\1$/,"$2").trim();
 const account=(process.env.CLOUDFLARE_ACCOUNT_ID||"").trim();
 if(!token||/\s/.test(token)||!/^[a-f0-9]{32}$/i.test(account))throw Error("Invalid credentials");
 const url="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+UUID;
 const request=async(path,body)=>{
  const r=await fetch(url+path,{method:body===undefined?"GET":"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error("D1 request not confirmed; inspect production before retry");
  return r.json();
 };
 await runRelocation({request,mode:process.env.RELOCATION_MODE||"proof",confirm:process.env.CONFIRM_QUIESCENT==="true",expectedSnapshot:process.env.SNAPSHOT_SHA256||"",expectedPlan:process.env.PLAN_SHA256||"",emit:r=>console.log(JSON.stringify(r))});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error("Relocation gate stopped. No automatic retry or restore; inspect the workflow and current database.");process.exitCode=1;});
