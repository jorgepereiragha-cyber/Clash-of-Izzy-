import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Preview D1 migration workflow is manual and requires two owner confirmations", async () => {
  const workflow = await read(".github/workflows/prepare-preview-d1.yml");
  assert.match(workflow, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^\s+push:/m);
  assert.doesNotMatch(workflow, /^\s+pull_request:/m);
  assert.ok(workflow.includes("confirm_preview_is_disposable"));
  assert.ok(workflow.includes("confirm_apply_preview_migrations"));
  assert.ok(workflow.includes("CONFIRM_PREVIEW_IS_DISPOSABLE"));
  assert.ok(workflow.includes("CONFIRM_APPLY"));
  assert.ok(workflow.includes("6674c0ac-3636-4e57-bff8-23cf60ab9637"));
});

test("Preview D1 migration workflow cannot migrate or deploy production", async () => {
  const workflow = await read(".github/workflows/prepare-preview-d1.yml");
  assert.ok(workflow.includes("wrangler.preview-migrations.jsonc"));
  assert.ok(workflow.includes("d1 migrations apply PREVIEW_DB --remote"));
  assert.ok(workflow.includes("d1 info PREVIEW_DB --json"));
  assert.ok(workflow.includes("d1 time-travel info PREVIEW_DB --json"));
  assert.doesNotMatch(workflow, /wrangler\.jsonc d1 migrations apply clash-of-izzy-db/);
  assert.doesNotMatch(workflow, /wrangler[^\n]* deploy(?! --dry-run)/);
  assert.doesNotMatch(workflow, /d1 (?:create|delete|execute|export)\b/);
});

test("Preview preparation uses canonical main and verifies actual remote history after apply", async () => {
  const workflow = await read(".github/workflows/prepare-preview-d1.yml");
  assert.match(workflow, /default: main/);
  assert.match(workflow, /github.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /\bmain\) ;;/);
  assert.doesNotMatch(workflow, /release\/one-shared-realm-early-access/);
  assert.match(workflow, /ref: \$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(workflow, /ref: \$\{\{ inputs\.target_branch \}\}/);
  const pin = workflow.indexOf('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"');
  assert.ok(pin >= 0 && pin < workflow.indexOf("npm test"));
  const browser = workflow.indexOf("npx playwright install --with-deps chromium");
  const tests = workflow.indexOf("npm test");
  const apply = workflow.indexOf("d1 migrations apply PREVIEW_DB --remote");
  const audit = workflow.indexOf("node scripts/check-d1-preview-readonly.mjs");
  assert.ok(browser >= 0 && browser < tests);
  assert.ok(apply >= 0 && audit > apply);
  assert.doesNotMatch(workflow, /continue-on-error:\s*true/);
});


test("Preview preflight independently verifies empty database before any remote migration", async () => {
  const workflow = await read(".github/workflows/prepare-preview-d1.yml");
  const preflight = workflow.indexOf("node ./scripts/check-d1-preview-readonly.mjs --preflight");
  const apply = workflow.indexOf("d1 migrations apply PREVIEW_DB --remote");
  assert.ok(preflight >= 0 && preflight < apply);
});

test("Preview preflight accepts only an empty database with a canonical migration prefix", async () => {
  const { auditPreview, canonicalHistory } = await import("../scripts/check-d1-preview-readonly.mjs");
  const migrationFiles = [ "0002_seed_catalog.sql", "0002_world.sql", "0004_alliance_social.sql", "0004_castle_prestige.sql", "0004_mage_unit.sql", "0012_game_search.sql", "0012_mercadopago_payment_link.sql", "0041_4x_industries_defenses_progression.sql", "0051_resource_expeditions.sql" ];
  const expected = canonicalHistory(migrationFiles);
  async function audit(history, count, playersTable = true) {
    return auditPreview({migrationFiles, accountId: "a".repeat(32), token: "test-token", fetchImpl: async (_, options) => {
      const {sql} = JSON.parse(options.body);
      assert.ok(sql.startsWith("SELECT "));
      const results = sql.includes("d1_migrations") ? history.map(name => ({name})) : sql.includes("sqlite_master") ? (playersTable ? [{name:"players"}] : []) : [{n:count}];
      return {ok:true, json: async () => ({success:true, result:[{results}]})};
    }});
  }
  const partial = expected.slice(0, 7);
  const valid = await audit(partial, 0);
  assert.equal(valid.safeToApplyPreviewMigrations, true);
  assert.equal(valid.safeToReview4XPreviewSmoke, false);
  assert.equal((await audit(partial, 1)).safeToApplyPreviewMigrations, false);
  assert.equal((await audit([partial[1], ...partial.slice(2)], 0)).safeToApplyPreviewMigrations, false);
  assert.equal((await audit([...partial, partial[0]], 0)).safeToApplyPreviewMigrations, false);
  assert.equal((await audit(partial, null)).safeToApplyPreviewMigrations, false);
  assert.equal((await audit(partial, 0, false)).safeToApplyPreviewMigrations, false);
});
