import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("CI keeps running main validations while cancelling superseded PR revisions", async () => {
  const source = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
  const concurrency = source.split("concurrency:")[1]?.split("\njobs:")[0];
  assert.ok(concurrency, "CI must define explicit concurrency policy");
  assert.match(concurrency, /group: clash-of-izzy-ci-\$\{\{ github\.ref \}\}/);
  assert.match(concurrency, /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}/,
    "push/main workflows must not cancel prior running validation");
  assert.doesNotMatch(concurrency, /cancel-in-progress:\s*true/);
  const pushBranches = source.match(/^  push:\s*\n    branches:\s*\[([^\]\n]+)\]/m)?.[1]
    .split(",").map(value => value.trim());
  assert.ok(pushBranches, "CI must explicitly list push branches");
  assert.ok(pushBranches.includes("main"), "main must remain validated on every push");
  assert.equal(new Set(pushBranches).size, pushBranches.length, "duplicate push branches");
  // Only explicitly audited isolated candidates may opt into push CI.
  // Never allow wildcard branches; this workflow performs local validation only.
  const audited = new Set(["main", "goat23/avancar-tudo", "goat23/qa-quatro-melhorias", "release/integracao-oficial-20261128",
    "feat/eldoria-expedition-overflow-20261129", "feat/eldoria-production-promotion-draft-20261130", "perf/eldoria-mobile-light-profile-20261129", "fix/eldoria-free-apk-release-20261201", "fix/eldoria-reconcile-official-distribution-20261130",
    "qa/capacity-evidence-guard-886", "ret/qa-integracao-artes-1211", "qa/release-fail-closed-ff36ca7"]);
  assert.ok(pushBranches.every(branch => audited.has(branch)),
    "only explicitly audited branches may trigger push CI");
  assert.ok(pushBranches.includes("release/integracao-oficial-20261128"));
  assert.ok(pushBranches.includes("qa/release-fail-closed-ff36ca7"), "the exact isolated release candidate must run full CI");
  assert.ok(pushBranches.every(branch => !/[?*\[\]!]/.test(branch)), "no wildcard CI branches");
  assert.match(source, /Forensic diagnostic of production account endpoint \(read-only\)\n\s+if: github\.event_name == 'pull_request'/);
  assert.match(source, /Read-only production smoke test \(informational\)\n\s+if: github\.event_name == 'pull_request'/);
  assert.doesNotMatch(source, /\bd1 migrations apply[^\n]*--remote/);
  assert.match(source, /pull_request:/);
});
