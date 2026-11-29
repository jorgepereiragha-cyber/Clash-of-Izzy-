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
  const pushBranches = source.match(/^  push:\s*\n(?:    #[^\n]*\n)*    branches:\s*\[([^\]\n]+)\]/m)?.[1]
    .split(",").map(value => value.trim());
  assert.ok(pushBranches, "CI must explicitly list push branches");
  assert.ok(pushBranches.includes("main"), "main must remain validated on every push");
  assert.equal(new Set(pushBranches).size, pushBranches.length, "duplicate push branches");
  const approved = new Set(["main","release/integracao-oficial-20261128","perf/eldoria-frame-window-evidence-20261129","feat/eldoria-civilizations-lab-20261129"]);
  assert.ok(pushBranches.every(branch=>approved.has(branch)), "only explicitly audited branches may trigger push CI");
  assert.ok(pushBranches.includes("release/integracao-oficial-20261128"));
  assert.ok(pushBranches.includes("perf/eldoria-frame-window-evidence-20261129"));
  assert.doesNotMatch(source,/workflow_run:/);
  assert.match(source, /pull_request:/);
});
