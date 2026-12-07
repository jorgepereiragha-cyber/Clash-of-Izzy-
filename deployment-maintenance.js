// A deploy freeze is separate from the beta invite/maintenance controls.
export function deploymentMaintenanceEnabled(env) {
  if (env?.ENVIRONMENT === "production") return env.PRODUCTION_MAINTENANCE_MODE === "true";
  if (env?.ENVIRONMENT === "preview") return env.PREVIEW_DEPLOYMENT_MAINTENANCE_MODE === "true";
  return false;
}

export function deploymentMaintenanceResponse(request, env) {
  if (!deploymentMaintenanceEnabled(env)) return null;
  if (request.method === "GET" && new URL(request.url).pathname === "/api/health") return null;
  return new Response(JSON.stringify({
    error: "Jogo em manutenção temporária. Tente novamente mais tarde.",
    code: "GAME_MAINTENANCE",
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
