import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";

export const HEALTH_URL = "https://clash-of-izzy-beta.jorgepereiragha.workers.dev/api/health";
const expectedPage = readFileSync(new URL("../beta-access.html", import.meta.url), "utf8");
const entryPaths = ["/kingdom.html", "/kingdom", "/world.html", "/world", "/market.html", "/market"];
const privateApis = ["/api/game/state", "/api/game/resource-expeditions/list", "/api/game/resource-expeditions/overflow-list"];

export async function checkAccessServer(fetchImpl = fetch, expectedSha) {
  if (typeof expectedSha !== "string" || !/^[a-f0-9]{40}$/.test(expectedSha))
    throw new Error("SHA aprovado ausente ou inválido: distribuição bloqueada.");
  const get = (path, redirect = "error", accept) => fetchImpl(new URL(path, HEALTH_URL).href, {
    redirect, cache:"no-store", headers:{"Cache-Control":"no-cache", ...(accept ? {Accept:accept} : {})},
    signal:AbortSignal.timeout(15000)
  });
  const response = await get("/api/health", "error", "application/json");
  const body = await response.json().catch(() => null);
  if (response.status !== 200 || body?.ok !== true || body.status !== "ready" ||
      body.androidApiContract !== "eldoria-android-v1" || body.releaseSha !== expectedSha ||
      body.maintenance !== false ||
      !["database","session","schema","expeditionSchema","overflowSchema"].every(k => body.checks?.[k] === true) ||
      !["expeditionDispatch","expeditionOverflow"].every(k => body.gameplayReadiness?.[k] === true) ||
      !Array.isArray(body.missingTables) || body.missingTables.length !== 0 ||
      !Array.isArray(body.missingTriggers) || body.missingTriggers.length !== 0)
    throw new Error("Servidor beta não corresponde ao SHA ou ao depósito protegido: distribuição bloqueada.");

  const invite = new URL("/beta-access.html", HEALTH_URL).href;
  const page = await get("/beta-access.html");
  const html = await page.text();
  if (page.status !== 200 || !page.headers.get("content-type")?.includes("text/html") ||
      html !== expectedPage || !html.includes("<title>Clash of Izzy | Acesso por convite</title>") ||
      !html.includes("<h1>Clash of Izzy</h1>") || !html.includes('id="code"') ||
      !html.includes("/api/beta/invite/redeem"))
    throw new Error("Página de convite ausente, inválida ou diferente do commit aprovado.");

  const pages = await Promise.all(entryPaths.map(path => get(path, "manual")));
  for (const [i, access] of pages.entries()) {
    if (access.status !== 302 || new URL(access.headers.get("location") || "/", HEALTH_URL).href !== invite)
      throw new Error("Proteção por convite não confirmada para " + entryPaths[i] + ".");
  }
  const gates = await Promise.all(privateApis.map(path => get(path, "error", "application/json")));
  for (const [i, gate] of gates.entries()) {
    const denied = await gate.json().catch(() => null);
    if (gate.status !== 403 || denied?.code !== "BETA_INVITE_REQUIRED")
      throw new Error("Rota beta sem proteção por convite: " + privateApis[i] + ".");
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await checkAccessServer(fetch, process.env.GITHUB_SHA); console.log("SHA do beta, convite e depósito protegido validados."); }
  catch(e) { console.error(e.message); process.exitCode = 1; }
}
