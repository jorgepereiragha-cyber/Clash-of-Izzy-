import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url),"utf8");

test("retired auto-migration workflow cannot mutate remote Preview from push", async () => {
  const yaml=await read(".github/workflows/4x-preview-migrate.yml");
  assert.match(yaml, /^on:\s*\n  workflow_dispatch:/m);
  assert.doesNotMatch(yaml, /^\s+(?:push|pull_request|workflow_run):/m);
  assert.doesNotMatch(yaml, /d1 migrations apply PREVIEW_DB --remote/);
  assert.match(yaml, /prepare-preview-d1\.yml/);
  assert.match(yaml, /exit 1/);
});

test("remote 4X preview smoke requires explicit disposable-DB and UUID opt-in", async () => {
  const yaml=await read(".github/workflows/4x-preview-http-smoke.yml");
  const [preflight,live]=yaml.split(/^  live-preview:\s*$/m);
  assert.ok(preflight && live,"separate local and remote jobs");
  assert.match(preflight,/^  pull_request:\s*$/m);
  assert.match(preflight,/^  workflow_dispatch:\s*\n    inputs:/m);
  assert.doesNotMatch(yaml,/^\s+(?:push|workflow_run):/m);
  assert.match(preflight,/python3 \.github\/scripts\/d1_preview_smoke_schema\.py/);
  assert.doesNotMatch(preflight,/secrets\.|--remote/);
  assert.match(live,/^    needs: preview-schema-proof$/m);
  assert.match(live,/^    if: >-\s*\n\s+github\.event_name == 'workflow_dispatch' &&/m);
  assert.match(yaml,/confirm_preview_disposable:[\s\S]*?default: false[\s\S]*?type: boolean/);
  assert.match(yaml,/confirm_preview_uuid:[\s\S]*?default: ""[\s\S]*?type: string/);
  assert.match(yaml,/inputs\.confirm_preview_disposable == true/);
  assert.match(yaml,/inputs\.confirm_preview_uuid == '6674c0ac-3636-4e57-bff8-23cf60ab9637'/);
  assert.match(yaml,/test "\$CONFIRM_DISPOSABLE" = "true"/);
  assert.match(yaml,/test "\$CONFIRM_UUID" = "6674c0ac-3636-4e57-bff8-23cf60ab9637"/);
  assert.match(yaml,/wrangler\.4x-smoke\.generated\.jsonc dev --remote/);
  assert.doesNotMatch(yaml,/wrangler --config wrangler\.jsonc dev --remote/);
});

test("remote HTTP smoke validates only exact free 0053 or verified 0057 and no player or payment records", async () => {
  const [yaml, schema]=await Promise.all([read(".github/workflows/4x-preview-http-smoke.yml"),read(".github/scripts/d1_preview_smoke_schema.py")]);
  assert.match(yaml,/recovery\.remote_binding\("preview", token, account\)/);
  assert.match(yaml,/free\.local_reference\(\)/);
  assert.match(yaml,/smoke_schema\.inspect\(query, expected, seeds\)/);
  assert.match(schema,/MIGRATION = "0057_hero_equipment_slots\.sql"/);
  assert.match(schema,/history\[-1\] == MIGRATION/);
  assert.match(schema,/free\.expected_history\(baseline, True\)/);
  assert.match(schema,/free\.read_state\(baseline_query, True, expected, seeds\)/);
  assert.match(schema,/schema\.get\("table:hero_equipment"\) == \(expanded if extended else legacy\)/);
  assert.match(schema,/"table:hero_equipment_extended" not in schema/);
  for (const key of ["players","kingdoms","purchase_requests","mercadopago_orders"]) {
    assert.ok(yaml.includes('state["counts"]["'+key+'"] == 0'), key);
  }
  assert.doesNotMatch(yaml,/0041_4x_industries_defenses_progression\.sql/);
  assert.doesNotMatch(yaml,/d1 migrations apply[^\n]*--remote/);
});

test("candidate Preview requires exact SHA and schema before starting the remote Worker", async () => {
  const yaml = await read(".github/workflows/4x-preview-http-smoke.yml");
  const live = yaml.split(/^  live-preview:\s*$/m)[1].split(/^  require-live-preview:\s*$/m)[0];
  assert.ok(live.indexOf('test "$APPROVED_SHA" = "$GITHUB_SHA"') < live.indexOf("RAW_TOKEN:"));
  assert.ok(live.indexOf("candidate_schema.inspect_candidate(query)") < live.indexOf("dev --remote"));
  assert.match(live, /smoke_schema\.inspect\(query, expected, seeds\)/);
  assert.doesNotMatch(live, /d1 migrations apply[^\n]*--remote/);
});

test("candidate schema preparation pins the approved commit and validates the empty Preview before writing", async () => {
  const yaml = await read(".github/workflows/prepare-preview-d1.yml");
  const ordered = [
    'test "$(git rev-parse HEAD)" = "$APPROVED_SHA"',
    "RAW_CLOUDFLARE_API_TOKEN:",
    'recovery.remote_binding("preview", token, account)',
    "candidate.inspect_before_prepare(query)",
    "d1 migrations apply PREVIEW_DB --remote",
    "candidate.inspect_candidate(query)",
  ].map(value => yaml.indexOf(value));
  assert.ok(ordered.every((value, index) => value >= 0 && (index === 0 || value > ordered[index-1])));
  assert.match(yaml, /test "\$SELECTED_BRANCH" = "main"/);
  assert.doesNotMatch(yaml, /d1 migrations apply clash-of-izzy-db --remote/);
});

test("Preview preparation and remote smoke share one concurrency lock", async () => {
  const files = ["prepare-preview-d1.yml", "4x-preview-http-smoke.yml"];
  const configs = await Promise.all(files.map(file => read(".github/workflows/" + file)));
  for (const yaml of configs) {
    assert.match(yaml,/^concurrency:\n  group: clash-of-izzy-preview-d1-migrations\n  cancel-in-progress: false$/m);
  }
});


test("live-preview enables the Gate B hero-freeze proof instead of skipping it", async () => {
  const yaml = await read(".github/workflows/4x-preview-http-smoke.yml");
  const live = yaml.split(/^  live-preview:\s*$/m)[1].split(/^  require-remote-proof:\s*$/m)[0];
  assert.match(live, /RUN_GATE_B_HERO_FREEZE=true[^\n]*node scripts\/4x-preview-live-smoke\.mjs/);
});

test("remote smoke installs Chromium before the local two-account integration", async () => {
 const workflow = await read(".github/workflows/4x-preview-http-smoke.yml");
 const live = workflow.split(/^  live-preview:\s*$/m)[1].split(/^  require-remote-proof:\s*$/m)[0];
 const ordered = ["npm ci --ignore-scripts", "npx playwright install --with-deps chromium", "node --test --test-name-pattern=", "dev --remote"].map(s=>live.indexOf(s));
 assert.ok(ordered.every((n,i)=>n>=0&&(i===0||n>ordered[i-1])));
});
