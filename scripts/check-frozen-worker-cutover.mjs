import { pathToFileURL } from "node:url";
import { LIVE_API_URL } from "./check-android-release-server.mjs";

const ZERO_MONEY = ["salesDisabled","mercadoPagoDisabled","nubankPixDisabled"];
const BLOCKED = ["/api/game/state","/api/admin/health","/api/account/status","/api/store/payment-methods"];
export function assertFrozenHealth(health, status, expectedSha) {
  if (typeof expectedSha !== "string" || !/^[a-f0-9]{40}$/.test(expectedSha)) throw Error("SHA aprovado obrigatório.");
  if (status !== 200 || health?.ok !== true || health.status !== "ready" ||
      ["database","schema","session"].some(k=>health.checks?.[k]!==true) ||
      !Array.isArray(health.missingTables) || health.missingTables.length) throw Error("Infraestrutura não saudável; interromper troca.");
  if (health.releaseSha !== expectedSha) throw Error("SHA observado não é o SHA aprovado.");
  if (health.maintenance !== true) throw Error("Pausa não comprovada; não trocar a versão.");
  if (ZERO_MONEY.some(k=>health.commercialReadiness?.[k]!==true)) throw Error("Cobranças não comprovadamente desativadas.");
}
export async function verifyFrozenWorker({expectedSha,fetchImpl=fetch}={}) {
  if (typeof expectedSha !== "string" || !/^[a-f0-9]{40}$/.test(expectedSha)) throw Error("SHA aprovado obrigatório.");
  const get = url=>fetchImpl(url,{method:"GET",redirect:"error",cache:"no-store",
    headers:{Accept:"application/json","Cache-Control":"no-cache"},signal:AbortSignal.timeout(12000)});
  const healthResponse=await get(LIVE_API_URL);
  assertFrozenHealth(await healthResponse.json(),healthResponse.status,expectedSha);
  const origin=new URL(LIVE_API_URL).origin;
  for (const path of BLOCKED) {
    const response=await get(origin+path);
    if(response.status!==503)throw Error(path+": pausa não bloqueou a rota.");
    const body=await response.json();
    if(body?.maintenance!==true||body?.code!=="GAME_MAINTENANCE")throw Error(path+": 503 sem confirmação da trava.");
  }
  return {sha:expectedSha,maintenance:true,blockedRoutes:BLOCKED.length};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
   if(process.argv.length!==2)throw Error("Use EXPECTED_ELDORIA_SHA e nenhum argumento posicional.");
   console.log(JSON.stringify(await verifyFrozenWorker({expectedSha:process.env.EXPECTED_ELDORIA_SHA})));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
