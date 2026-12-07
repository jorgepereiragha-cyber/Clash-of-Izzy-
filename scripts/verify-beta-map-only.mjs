import { execFileSync } from "node:child_process";

const betaHealth = "https://clash-of-izzy-beta.jorgepereiragha.workers.dev/api/health";
const mapOnlyFiles = new Set([
  "sw.js", "world.html", "world-map.js", "world-map-viewport.js",
  "tests/e2e/visual-world-map.spec.js", "tests/world-map-marker-layout.test.js",
]);
const shaPattern = /^[a-f0-9]{40}$/;

export async function verifyBetaMapOnly({
  source, candidate, live, fetchBase = true, fetcher = fetch, git = execFileSync
}) {
  if (!shaPattern.test(candidate || "") || !shaPattern.test(live || "") || candidate === live) {
    throw new Error("SHAs completos e distintos sao obrigatorios no deploy visual do beta");
  }
  const response = await fetcher(betaHealth, {
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  if (response.status !== 200) throw new Error("Beta atual nao respondeu 200");
  const state = await response.json();
  if (state.ok !== true || state.status !== "ready" || state.releaseSha !== live ||
      state.checks?.database !== true || state.checks?.schema !== true ||
      state.checks?.session !== true || state.checks?.overflowSchema !== true ||
      state.checks?.expeditionSchema !== true || state.gameplayReadiness?.expeditionOverflow !== true ||
      state.gameplayReadiness?.expeditionDispatch !== true ||
      !Array.isArray(state.missingTables) || state.missingTables.length ||
      !Array.isArray(state.missingTriggers) || state.missingTriggers.length) {
    throw new Error("SHA servido ou esquema do beta nao corresponde ao esperado; nada aplicado");
  }
  const run = (...args) => git("git", args, {cwd:source,encoding:"utf8",stdio:["ignore","pipe","pipe"]});
  if (run("rev-parse", "HEAD").trim() !== candidate) throw new Error("Checkout nao corresponde ao SHA aprovado");
  if (fetchBase) run("fetch","--no-tags","origin",live);
  // A rooted, NUL-delimited diff guarantees even renames/deletions are checked
  // at both names. Database, migrations, bindings and gameplay must not change.
  const files = run("diff","--no-renames","--name-only","-z",live,candidate,"--").split("\0").filter(Boolean);
  if (files.length === 0 || files.some(file => !mapOnlyFiles.has(file))) {
    throw new Error("Delta fora da lista restrita do mapa; modo sem D1 recusado");
  }
  console.log("Beta pronto no SHA anterior; apenas interface/testes do mapa mudaram. Nenhuma escrita D1.");
  return files;
}
