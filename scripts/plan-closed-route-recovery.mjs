// Read-only recovery planning: this module must never call a Cloudflare write API.
import { readFileSync } from "node:fs";
import { buildFrozenDeployVars, frozenRouteConfig } from "./closed-route-baseline.mjs";

const IDENTIFIER = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const PRODUCTION_D1 = "7e63af59-d9ff-4159-a9cf-b02e35b92605";
const SHA = /^[a-f0-9]{40}$/;

export function planClosedRouteRecovery({ baseline, targetSha, approvedPreviousSha, config }) {
  if (typeof targetSha !== "string" || typeof approvedPreviousSha !== "string" ||
      !SHA.test(targetSha) || !SHA.test(approvedPreviousSha) || targetSha === approvedPreviousSha)
    throw new Error("SHA atual e anterior devem ser confirmados e distintos.");
  if (baseline?.proven !== true || baseline.exposureClosed !== true ||
      baseline.releaseSha !== approvedPreviousSha || typeof baseline.activeVersionId !== "string" ||
      !IDENTIFIER.test(baseline.activeVersionId))
    throw new Error("Baseline administrativo autenticado nao comprovado.");
  if (config?.name !== "clash-of-izzy" || config.vars?.ENVIRONMENT !== "production" ||
      config.d1_databases?.length !== 1 || config.d1_databases[0].binding !== "DB" ||
      config.d1_databases[0].database_id !== PRODUCTION_D1 ||
      config.durable_objects?.bindings?.length !== 1 ||
      config.durable_objects.bindings[0].name !== "ELDORIA_ROOM" ||
      config.durable_objects.bindings[0].class_name !== "EldoriaRoom")
    throw new Error("Worker ou bindings esperados divergentes no bundle aprovado.");
  if ((Object.hasOwn(config, "route") && config.route != null) ||
      (Object.hasOwn(config, "routes") && (!Array.isArray(config.routes) || config.routes.length !== 0)))
    throw new Error("Rotas personalizadas nao sao permitidas no plano fechado.");

  const frozenConfig = {
    ...structuredClone(config),
    ...frozenRouteConfig("first_install"),
    triggers: { ...config.triggers, crons: [] },
    vars: buildFrozenDeployVars({ operation: "first_install", targetSha, baseVars: config.vars }),
  };
  return {
    mode: "authenticated-plan-only",
    deploymentAuthorized: false,
    previousVersionId: baseline.activeVersionId,
    targetSha,
    frozenConfig,
  };
}

export function readRecoveryConfig() {
  return JSON.parse(readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
}
