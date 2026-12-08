// Arquivo novo. Fiação: ver o bloco "FIAÇÃO" no fim deste arquivo.
// Não persiste nada no D1: mantém um buffer em memória por instância
// do Worker (isolado por isolate). Suficiente para provar o aceite
// p95 ≤ 300 ms em prévia; para produção, enviar os mesmos números
// para o Analytics Engine / log estruturado.
const MAX_SAMPLES_PER_ROUTE = 1000;
const samples = new Map(); // rota -> number[] (ms)

export function recordRouteLatency(route, ms) {
  if (!route || typeof ms !== "number" || !Number.isFinite(ms)) return;
  let arr = samples.get(route);
  if (!arr) { arr = []; samples.set(route, arr); }
  arr.push(ms);
  if (arr.length > MAX_SAMPLES_PER_ROUTE) arr.splice(0, arr.length - MAX_SAMPLES_PER_ROUTE);
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[i];
}

export function routeMetricsSnapshot() {
  const out = {};
  for (const [route, arr] of samples) {
    const sorted = [...arr].sort((a, b) => a - b);
    out[route] = {
      count: arr.length,
      p50Ms: percentile(sorted, 50),
      p95Ms: percentile(sorted, 95),
      maxMs: sorted[sorted.length - 1] ?? null,
    };
  }
  return out;
}

// FIAÇÃO (editar worker.js, no handler `async fetch(request, env)`):
//
// 1. No topo do arquivo, junto aos outros imports:
//      import { recordRouteLatency, routeMetricsSnapshot } from "./scripts/route-metrics.js";
//
// 2. Na primeira linha do `fetch`, depois de `const url = new URL(request.url);`:
//      const startedAt = Date.now();
//      const routeKey = `${request.method} ${url.pathname}`;
//
// 3. Antes de cada `return` de resposta de API no `fetch`, ou — forma
//    mínima e segura — embrulhando o retorno: trocar o corpo do handler
//    para chamar uma função interna `handleFetch(request, env)` e, no
//    `fetch`, fazer:
//      const response = await handleFetch(request, env);
//      recordRouteLatency(routeKey, Date.now() - startedAt);
//      return response;
//    (o `try/catch` de erro do handler deve continuar dentro de
//    `handleFetch`; se ele lançar, registar a latência no `catch` e
//    relançar.)
//
// 4. Rota de leitura (somente leitura, sem segredo), antes das rotas
//    de jogo no `fetch`:
//      if (url.pathname === "/api/metrics" && request.method === "GET") {
//        return json({ ok: true, routes: routeMetricsSnapshot() });
//      }
//
// Comprovação: GET /api/metrics devolve p50/p95 por rota após tráfego;
// o aceite é p95 ≤ 300 ms por rota de jogo por 60 min na prévia.
