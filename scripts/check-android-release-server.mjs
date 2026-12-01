import { pathToFileURL } from "node:url";

export const LIVE_API_URL = "https://clash-of-izzy.jorgepereiragha.workers.dev/api/health";
export const REQUIRED_ANDROID_CONTRACT = "eldoria-android-v1";

export function assertAndroidReleaseServer(health, httpStatus, expectedSha) {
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
  if (expectedSha !== undefined) {
    if (typeof expectedSha !== "string" || !/^[a-f0-9]{40}$/.test(expectedSha)) {
      throw new Error("SHA esperado do deploy inválido.");
    }
    if (health.releaseSha !== expectedSha) {
      throw new Error("SHA do Worker publicado não corresponde ao commit autorizado.");
    }
  }
  return { compatible: true, contract: REQUIRED_ANDROID_CONTRACT };
}

export async function checkAndroidReleaseServer(fetchImpl = fetch, expectedSha) {
  const response = await fetchImpl(LIVE_API_URL, {
    method: "GET",
    cache: "no-store",
    redirect: "error",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response || typeof response.status !== "number") {
    throw new Error("Resposta HTTP ausente da API de produção.");
  }
  const health = await response.json().catch(() => null);
  return assertAndroidReleaseServer(health, response.status, expectedSha);
}

async function main() {
  try {
    const result = await checkAndroidReleaseServer(fetch, process.env.EXPECTED_RELEASE_SHA);
    console.log("Backend Android pronto: " + result.contract + " / schema D1 validado.");
  } catch (error) {
    console.error("APK oficial não publicado: " + String(error?.message || error));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
