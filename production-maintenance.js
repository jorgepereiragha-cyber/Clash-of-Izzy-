// Independent switch: the beta invitation/maintenance contract remains unchanged.
export function productionMaintenanceEnabled(env) {
  return (env?.ENVIRONMENT === "production" || env?.ENVIRONMENT === "preview")
    && env.PRODUCTION_MAINTENANCE_MODE === "true";
}

export function productionMaintenanceUnavailable() {
  return new Response(JSON.stringify({
    error: "Servidor em manutenção temporária.",
    code: "PRODUCTION_MAINTENANCE",
    maintenance: true
  }), {
    status: 503,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Retry-After": "60",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

export function productionMaintenanceResponse(request, env) {
  if (!productionMaintenanceEnabled(env)) return null;
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/api/health"
      && !request.headers.has("Upgrade")) return null;
  return productionMaintenanceUnavailable();
}
