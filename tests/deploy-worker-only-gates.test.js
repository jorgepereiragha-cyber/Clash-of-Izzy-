import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/deploy-worker-only.yml", import.meta.url), "utf8");

test("Worker-only publication requires deliberate manual approval and a protected environment", () => {
  assert.match(workflow,/workflow_dispatch:/);
  assert.doesNotMatch(workflow,/^\s+push:\s*$/m);
  assert.match(workflow,/confirm_worker_publish:/);
  assert.match(workflow,/confirm_production:/);
  assert.match(workflow,/github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow,/environment:\s*\n\s*name: production/);
  assert.match(workflow,/group: clash-of-izzy-cloudflare-production/);
  assert.ok(workflow.includes("ref: ${{ github.sha }}"));
});

test("Worker-only publication refuses unsafe flags and backend health failures", () => {
  // DV-11 (08/12/2026): GAME_4X_SYSTEMS_ENABLED is live-approved production
  // state and must NOT be in the refuse list — refusing it would block every
  // deploy of the live configuration. Only commercial flags stay refused.
  for(const flag of ["LEVEL_PACKS_ENABLED",
    "LEVEL_PACKS_PUBLIC_ENABLED","LEVEL_PACKS_PROPOSED_PRICES_APPROVED"]){
    assert.ok(workflow.includes(flag),flag);
  }
  const gate = workflow.slice(workflow.indexOf('for (const name of ['),
    workflow.indexOf('if (vars[name]'));
  assert.ok(!gate.includes("GAME_4X_SYSTEMS_ENABLED"),
    "4X must not be in the deploy refuse list: it is live production state");
  assert.match(workflow,/vars\[name\] !== "false"/);
  assert.match(workflow,/res\.status !== 200/);
  assert.match(workflow,/h\.checks\?\.schema!==true/);
  assert.match(workflow,/h\.missingTables\.length/);
  assert.match(workflow,/node scripts\/cloudflare-remote-audit\.mjs/);
});

test("Worker-only publication never migrates production D1 and checks live Worker afterward", () => {
  assert.match(workflow,/d1 migrations apply clash-of-izzy-db --local/);
  assert.doesNotMatch(workflow,/d1 migrations apply[^\n]*--remote/);
  assert.doesNotMatch(workflow,/d1 execute[^\n]*--remote/);
  assert.doesNotMatch(workflow,/time-travel restore/);
  assert.match(workflow,/deploy --dry-run/);
  assert.match(workflow,/^\s*npx wrangler --config wrangler\.jsonc deploy --var "ELDORIA_RELEASE_SHA:\$GITHUB_SHA"\s*$/m);
  assert.ok(workflow.includes('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"'));
  assert.match(workflow,/node scripts\/check-android-release-server\.mjs/);
  assert.match(workflow,/node scripts\/production-smoke\.js/);
});

test("Worker-only publication installs Chromium before integration tests and reuses it for mobile regression", () => {
  const install = workflow.indexOf("npm install --ignore-scripts --no-audit --no-fund");
  const browser = workflow.indexOf("npx playwright install --with-deps chromium");
  const tests = workflow.indexOf("npm test");
  const mobile = workflow.indexOf("npm run test:e2e");
  assert.ok(install >= 0 && browser > install && tests > browser && mobile > tests);
  assert.equal(workflow.match(/npx playwright install --with-deps chromium/g)?.length, 1);
});
