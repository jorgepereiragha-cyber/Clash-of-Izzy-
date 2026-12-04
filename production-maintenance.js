// Production-only switch. To be enabled only in a verified maintenance window.
// A deploy or binding update is not, by itself, evidence that old requests drained.
export function productionMaintenanceEnabled(env) {
  return env?.ENVIRONMENT === "production" && env.PRODUCTION_MAINTENANCE_MODE === "true";
}

export function maintenanceUnavailable() {
  return Response.json({ error: "Jogo em manutenção temporária.", code: "PRODUCTION_MAINTENANCE", maintenance: true }, {
    status: 503,
    headers: { "Retry-After": "60", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
  });
}

export function productionMaintenanceResponse(request, env) {
  if (!productionMaintenanceEnabled(env)) return null;
  // Only the canonical, read-only health request is forwarded.
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/health" && !url.search && !request.headers.has("Upgrade")) return null;
  return maintenanceUnavailable();
}
