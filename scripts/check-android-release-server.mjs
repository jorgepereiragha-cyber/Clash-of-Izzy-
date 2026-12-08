import { pathToFileURL } from "node:url";

export const LIVE_API_URL = "https://clash-of-izzy.jorgepereiragha.workers.dev/api/health";
export const REQUIRED_ANDROID_CONTRACT = "eldoria-android-v1";

function assertBaseReadiness(health, httpStatus) {
  if (httpStatus !== 200 || !health || typeof health !== "object") {
    throw new Error("API de produção indisponível ou resposta inválida: release Android bloqueada.");
  }
  if (health.androidApiContract !== REQUIRED_ANDROID_CONTRACT) {
    throw new Error("O Worker de produção ainda não contém o contrato de Eldoria requerido pelo aplicativo.");
  }
  const checks = health.checks || {};
  if (health.ok !== true || health.status !== "ready" ||
      checks.database !== true || checks.session !== true || checks.schema !== true) {
    throw new Error("Backend ou banco D1 de produção não está pronto para o APK oficial.");
  }
  if (!Array.isArray(health.missingTables) || health.missingTables.length !== 0) {
    throw new Error("Há tabelas D1 ausentes no backend de produção.");
  }
}

// This result cannot authorize APK publication. Only use for the explicitly disabled Worker-only rollout.
export function assertInfrastructureOnlyServer(health, httpStatus) {
  assertBaseReadiness(health,httpStatus);
  const disabledKeys = ["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","worldInvalidation"];
  if(disabledKeys.some(key=>health.gameplayReadiness?.[key]!==false) ||
     ["expeditionOverflow","monsterHunts"].some(key=>Object.hasOwn(health.gameplayReadiness||{},key)&&health.gameplayReadiness[key]!==false)) {
    throw new Error("Publicação de infraestrutura bloqueada: funcionalidades não comprovadamente desligadas.");
  }
  return {infrastructureReady:true,compatible:false,contract:REQUIRED_ANDROID_CONTRACT};
}

function assertExpectedShaFormat(expectedSha) {
  if(expectedSha!==undefined&&(typeof expectedSha!=="string"||!/^[a-f0-9]{40}$/.test(expectedSha)))throw new Error("SHA esperado inválido.");
}

function assertPublishedSha(health, expectedSha) {
  assertExpectedShaFormat(expectedSha);
  if(expectedSha!==undefined&&health.releaseSha!==expectedSha)throw new Error("SHA publicado não corresponde ao checkout aprovado.");
}

export function assertAndroidReleaseServer(health, httpStatus, expectedSha) {
  assertBaseReadiness(health,httpStatus);
  // HTTP 200 during a write freeze means the infrastructure is healthy,
  // not that Android clients can play. Older release audits lack this field;
  // if a Worker reports it, accept only the explicit unpaused boolean.
  if (Object.hasOwn(health, "maintenance") && health.maintenance !== false) {
    throw new Error("APK oficial bloqueado: jogo em manutenção ou estado de manutenção inválido.");
  }
  assertGameplayConfiguration(health,httpStatus,expectedSha);
  return { compatible: true, contract: REQUIRED_ANDROID_CONTRACT };
}

// Configuration proof only: never authorizes APK release during maintenance.
export function assertGameplayConfiguration(health,httpStatus,expectedSha) {
  assertBaseReadiness(health,httpStatus);
  const checks=health.checks;
  // A healthy legacy server can still have the actual 2.0 gameplay disabled.
  const required = ["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","expeditionOverflow","monsterHunts","worldInvalidation"];
  const disabled = required.filter(key => health.gameplayReadiness?.[key] !== true);
  if (disabled.length) {
    throw new Error("APK oficial bloqueado: funcionalidades de jogo não confirmadas: " + disabled.join(", "));
  }
  if (checks.expeditionSchema !== true) {
    throw new Error("APK oficial bloqueado: schema D1 de expedições não confirmado.");
  }
  if (checks.overflowSchema !== true) {
    throw new Error("APK oficial bloqueado: schema D1 do depósito protegido não confirmado.");
  }
  assertPublishedSha(health, expectedSha);
  return { gameplayConfigured: true };
}

export async function checkAndroidReleaseServer(fetchImpl = fetch, options = {}) {
  // Preserve the original main SHA argument and the candidate's options contract.
  if(typeof options==="string")options={expectedSha:options};
  if(!options||typeof options!=="object"||Array.isArray(options))throw new Error("SHA esperado inválido.");
  const {infrastructureOnly=false,expectedSha=undefined}=options;
  assertExpectedShaFormat(expectedSha);
  const response = await fetchImpl(LIVE_API_URL, {
    method: "GET",
    redirect: "error",
    cache: "no-store",
    headers: { Accept: "application/json", "Cache-Control": "no-cache" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response || typeof response.status !== "number") {
    throw new Error("Resposta HTTP ausente da API de produção.");
  }
  const health = await response.json().catch(() => null);
  if(infrastructureOnly===true){
    const result=assertInfrastructureOnlyServer(health,response.status);
    assertPublishedSha(health,expectedSha);
    return result;
  }
  return assertAndroidReleaseServer(health,response.status,expectedSha);
}

async function main() {
  try {
    const args=process.argv.slice(2);
    if(args.length>1||(args.length===1&&args[0]!=="--infrastructure-only"))throw new Error("Argumento desconhecido.");
    const infrastructureOnly=args.length===1;
    const expectedSha=process.env.EXPECTED_ELDORIA_SHA;
    if(expectedSha===undefined)throw new Error("SHA aprovado obrigatório na publicação.");
    const result = await checkAndroidReleaseServer(fetch,{infrastructureOnly,expectedSha});
    console.log(infrastructureOnly ? "Infraestrutura verificada; APK oficial NÃO autorizado." : "Backend Android pronto: " + result.contract + " / schema D1 validado.");
  } catch (error) {
    console.error("APK oficial não publicado: " + String(error?.message || error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
