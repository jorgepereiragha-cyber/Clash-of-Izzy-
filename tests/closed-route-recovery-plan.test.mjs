import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { planClosedRouteRecovery, readRecoveryConfig } from "../scripts/plan-closed-route-recovery.mjs";
const prev = "1".repeat(40), target = "2".repeat(40);
const baseline = { proven: true, exposureClosed: true, activeVersionId: "a".repeat(8)+"-aaaa-aaaa-aaaa-"+"a".repeat(12), releaseSha: prev };
const input = { baseline, targetSha: target, approvedPreviousSha: prev, config: readRecoveryConfig() };

test("authentic baseline creates a frozen plan, never a deploy authorization", () => {
  const result = planClosedRouteRecovery(input);
  assert.equal(result.deploymentAuthorized, false);
  assert.equal(result.frozenConfig.workers_dev, false);
  assert.equal(result.frozenConfig.preview_urls, false);
  assert.deepEqual(result.frozenConfig.triggers.crons, []);
  assert.equal(result.frozenConfig.vars.PRODUCTION_MAINTENANCE_MODE, "true");
  assert.equal(result.frozenConfig.vars.ELDORIA_RELEASE_SHA, target);
  assert.equal(result.frozenConfig.vars.COMMERCIAL_SALES_ENABLED, "false");
  assert.equal(input.config.workers_dev, true);
});

test("unproven baseline and wrong resource bindings never yield recovery plan", () => {
  for (const x of [
    { baseline: { status: 404 } },
    { baseline: { ...baseline, exposureClosed: false } },
    { baseline: { ...baseline, releaseSha: "3".repeat(40) } },
    { targetSha: prev },
    { targetSha: [target] },
    { baseline: { ...baseline, activeVersionId: [baseline.activeVersionId] } },
    { config: { ...input.config, d1_databases: [{ binding: "DB", database_id: "another-db" }] } },
    { config: { ...input.config, routes: [{ pattern: "old.example/*" }] } },
    { config: { ...input.config, vars: { ...input.config.vars, NUBANK_PIX_ENABLED: "true" } } },
  ]) assert.throws(() => planClosedRouteRecovery({ ...input, ...x }));
});


test("workflow rejects skipped, failed and out-of-branch recovery plans", () => {
  const workflow = readFileSync(new URL("../.github/workflows/eldoria-4x-code-only-promotion.yml", import.meta.url), "utf8");
  const guard = workflow.split("  closed-route-recovery-required:\n")[1];
  const shell = guard.split("        run: |\n")[1].replace(/^ {10}/gm, "");
  for (const result of ["success", "skipped", "failure", "cancelled", ""]) {
    const testResult = spawnSync("bash", ["-c", shell], { env: { ...process.env,
      GITHUB_REF: "refs/heads/main", RECOVERY_JOB_RESULT: result } });
    assert.equal(testResult.status === 0, result === "success");
  }
  const other = spawnSync("bash", ["-c", shell], { env: { ...process.env,
    GITHUB_REF: "refs/heads/other", RECOVERY_JOB_RESULT: "success" } });
  assert.notEqual(other.status, 0);
});
