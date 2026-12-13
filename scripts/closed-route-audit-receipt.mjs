import { createHash } from "node:crypto";
import { planClosedRouteRecovery } from "./plan-closed-route-recovery.mjs";

const sha = /^[a-f0-9]{40}$/;
const id = /^[a-f0-9]{32}$/;
const digest = (value) => createHash("sha256").update(value).digest("hex");

// This receipt documents read-only planning. It is never authorization to
// install a Worker, open exposure, quiesce writers, or restore any data.
export function buildClosedRouteAuditReceipt({
  actualTargetSha, approvedTargetSha, approvedPreviousSha, baseline, config,
}) {
  if (typeof actualTargetSha !== "string" || !sha.test(actualTargetSha) ||
    actualTargetSha !== approvedTargetSha)
    throw new Error("SHA da main nao corresponde ao alvo explicitamente aprovado.");
  const plan = planClosedRouteRecovery({
    baseline, targetSha: actualTargetSha, approvedPreviousSha, config,
  });
  if (plan.deploymentAuthorized !== false ||
      baseline.criticalBindings?.d1Id !== plan.frozenConfig.d1_databases[0].database_id ||
      typeof baseline.criticalBindings?.roomId !== "string" ||
      !id.test(baseline.criticalBindings.roomId) || !Array.isArray(baseline.cron))
    throw new Error("Bindings remotos ou inventario de cron nao comprovados.");
  const f = plan.frozenConfig;
  if (f.workers_dev !== false || f.preview_urls !== false || f.triggers?.crons?.length !== 0 ||
      f.vars?.PRODUCTION_MAINTENANCE_MODE !== "true" || f.vars?.ELDORIA_RELEASE_SHA !== actualTargetSha)
    throw new Error("Plano de congelamento divergente.");
  return {
    schema: "coi-closed-route-audit-v1",
    status: "planned-not-installed",
    mode: plan.mode,
    deploymentAuthorized: false,
    writerIsolationVerified: false,
    databaseHomologated: false,
    activeTargetVerified: false,
    targetSha: actualTargetSha,
    previousSha: approvedPreviousSha,
    previousVersionId: plan.previousVersionId,
    previousCronCount: baseline.cron.length,
    frozenConfigSha256: digest(JSON.stringify(f)),
  };
}
