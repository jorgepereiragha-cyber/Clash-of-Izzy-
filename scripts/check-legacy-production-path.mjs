// Read-only exclusion gate: legacy workflows are never a cutover or resume path.
import {pathToFileURL} from "node:url";
import {LIVE_API_URL} from "./check-android-release-server.mjs";
const FLAGS=["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","expeditionOverflow","monsterHunts","worldInvalidation"];
export function assertLegacyProductionPath(health,status){
 if(status!==200||health?.ok!==true||health.status!=="ready"||
   ["database","schema","session"].some(k=>health.checks?.[k]!==true)||
   !Array.isArray(health.missingTables)||health.missingTables.length)
  throw Error("Legacy production path blocked: healthy infrastructure not proven.");
 if(Object.hasOwn(health,"maintenance")&&health.maintenance!==false)
  throw Error("Legacy production path blocked: maintenance is active or invalid.");
 if(FLAGS.some(k=>health.gameplayReadiness?.[k]!==false))
  throw Error("Legacy production path blocked: active or unverified gameplay; use the protected cutover.");
 if(["salesDisabled","mercadoPagoDisabled","nubankPixDisabled"].some(k=>health.commercialReadiness?.[k]!==true))
  throw Error("Legacy production path blocked: commercial gates not proven.");
 return {legacyInfrastructureOnly:true};
}
export async function checkLegacyProductionPath(fetchImpl=fetch){
 const response=await fetchImpl(LIVE_API_URL,{method:"GET",redirect:"error",cache:"no-store",headers:{Accept:"application/json","Cache-Control":"no-cache"},signal:AbortSignal.timeout(12000)});
 return assertLegacyProductionPath(await response.json(),response.status);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{await checkLegacyProductionPath();console.log("Legacy infrastructure-only path verified; not authorization for production writes.");}
 catch(error){console.error(error.message);process.exitCode=1;}
}
