import { pathToFileURL } from "node:url";
import { validateStagingTarget, assertIsolatedBetaHealth } from "./staging-load-smoke.mjs";
import { assertAndroidReleaseServer } from "./check-android-release-server.mjs";

// A health-only load test can pass on a server with gameplay disabled.
// Reuse the production release contract, but request only an isolated preview.
export async function checkPreviewGameplay({targetUrl, fetchImpl=fetch}={}) {
  const origin=validateStagingTarget(targetUrl);
  const response=await fetchImpl(new URL("/api/health",origin).href,{
    method:"GET", redirect:"error", cache:"no-store",
    headers:{Accept:"application/json"}, signal:AbortSignal.timeout(12000)
  });
  if (!response || typeof response.status!=="number") throw new Error("Resposta HTTP ausente.");
  const health=await response.json().catch(()=>null);
  assertIsolatedBetaHealth(origin,health);
  const result=assertAndroidReleaseServer(health,response.status);
  return {...result,origin,scope:"preview-health-only",caveat:"Não prova gameplay ativo sob carga nem isolamento do banco remoto."};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.env.CONFIRM_STAGING_LOAD!=="true") throw new Error("Exige confirmação explícita de preview isolado.");
    console.log(JSON.stringify(await checkPreviewGameplay({targetUrl:process.env.LOAD_TARGET_URL}),null,2));
  }catch(error){
    console.error("Preview não homologado:",String(error?.message||error));
    process.exitCode=1;
  }
}
