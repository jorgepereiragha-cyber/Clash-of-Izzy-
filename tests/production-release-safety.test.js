import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Workers Builds não publica a main com a configuração padrão", async () => {
  const config = JSON.parse(await read("wrangler.jsonc"));
  const script = "scripts/check-workers-build-branch.mjs";
  assert.equal(config.build.command, "node " + script + " && npm run vendor:three");
  const scriptPath = fileURLToPath(new URL("../" + script, import.meta.url));
  const run = (context, branch) => spawnSync(process.execPath, [scriptPath], {
    env: { ...process.env, WORKERS_CI: context, WORKERS_CI_BRANCH: branch },
    encoding: "utf8",
  });
  for (const branch of ["main", "refs/heads/main", ""]) {
    const result = run("1", branch);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /eldoria-4x-code-only-promotion\.yml/);
  }
  assert.equal(run("1", "fix/eldoria-preview").status, 0);
  assert.equal(run("", "main").status, 0);
});

test("primeiro lançamento exige despacho manual, main e ambiente protegido", async () => {
  const workflow = await read(".github/workflows/primeiro-lancamento-clash-izzy.yml");
  assert.match(workflow, /^on:\s*\n  workflow_dispatch:\s*\n    inputs:/m);
  assert.doesNotMatch(workflow, /^  push:/m);
  assert.match(workflow, /confirm_production:/);
  assert.match(workflow, /default: false/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main' && inputs\.confirm_production == true/);
  assert.match(workflow, /environment:\s*\n\s+name: production/);
  assert.match(workflow, /gh workflow run deploy-cloudflare\.yml --ref main/);
});

test("bookmark de recuperação D1 não é impresso nem propagado nos outputs", async () => {
  const workflow = await read(".github/workflows/deploy-cloudflare.yml");
  assert.match(workflow, /print\("::add-mask::" \+ bookmark\)/);
  assert.doesNotMatch(workflow, /print\([^\n]*Bookmark:.*bookmark/);
  assert.doesNotMatch(workflow, /output\.write\("bookmark="/);
  assert.match(workflow, /output\.write\("captured=true"/);
  assert.match(workflow, /steps\.capture_d1\.outputs\.captured == 'true'/);
  assert.match(workflow, /clash-of-izzy-d1-pre-migration-restore-point\.json/);
});


test("full production deploy binds exact Git SHA and requires same live release identity", async () => {
  const workflow=await read(".github/workflows/deploy-cloudflare.yml");
  const dry=workflow.indexOf('deploy --dry-run --outdir=dist --var "ELDORIA_RELEASE_SHA:$GITHUB_SHA"');
  const migration=workflow.indexOf("d1 migrations apply clash-of-izzy-db --remote");
  const checkout=workflow.indexOf('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"',migration);
  const deploy=workflow.indexOf('deploy --var "ELDORIA_RELEASE_SHA:$GITHUB_SHA" 2>&1',checkout);
  const health=workflow.indexOf('EXPECTED_ELDORIA_SHA="$GITHUB_SHA" node scripts/check-android-release-server.mjs',deploy);
  const firstCheckout=workflow.indexOf('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"');
  const migrationStep=workflow.indexOf("      - name: Apply D1 migrations remotely");
  const migrationCheckout=workflow.indexOf('test "$(git rev-parse HEAD)" = "$GITHUB_SHA"',migrationStep);
  const credentials=workflow.indexOf("      - name: Normalize Cloudflare API token");
  assert.ok(firstCheckout>=0&&firstCheckout<dry&&dry<credentials&&credentials<migrationStep&&migrationStep<migrationCheckout&&migrationCheckout<migration&&checkout>migration&&deploy>checkout&&health>deploy);
  assert.ok(workflow.slice(0,dry).includes('[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]]'));
});


test("full deploy refuses disabled gameplay before credentials or remote writes", async () => {
  const workflow=await read(".github/workflows/deploy-cloudflare.yml");
  const start=workflow.indexOf("      - name: Require full gameplay configuration before any remote write");
  const end=workflow.indexOf("      - name: Normalize Cloudflare API token",start);
  assert.ok(start>=0&&end>start);
  assert.ok(end<workflow.indexOf("d1 migrations apply clash-of-izzy-db --remote"));
  const gate=workflow.slice(start,end);
  for(const key of ["advanced4x","canonicalWorld","specialCity","expeditionAccounting","expeditionDispatch","expeditionOverflow","monsterHunts","worldInvalidation"]){
    assert.ok(gate.includes(key+":"),key);
  }
  assert.match(gate,/if\(missing.length\)throw Error/);
  assert.match(gate,/env\?\.ENVIRONMENT!=="production"/);
  assert.match(gate,/ELDORIA_ROOM/);
});
