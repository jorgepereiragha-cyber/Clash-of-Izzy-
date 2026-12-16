import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/diagnostico-health-worker.yml", import.meta.url), "utf8");
const lines = workflow.split("      - name: Consultar apenas endpoint publico de saude\n")[1]
  .split("      - name: Inventariar deployments e versões do Worker sem alterações\n")[0];
const run = lines.split("        run: |\n")[1].replace(/^ {10}/gm, "");
const SHA = "a".repeat(40);
const yes = (keys) => Object.fromEntries(keys.split(" ").map(key => [key,true]));
const healthy = {
  ok: true, status: "ready", maintenance: false, releaseSha: SHA,
  androidApiContract: "eldoria-android-v1", missingTables: [], missingTriggers: [],
  checks: yes("database session schema expeditionSchema overflowSchema"),
  gameplayReadiness: yes("advanced4x canonicalWorld specialCity expeditionAccounting expeditionDispatch expeditionOverflow monsterHunts worldInvalidation"),
  commercialReadiness: yes("salesDisabled mercadoPagoDisabled nubankPixDisabled"),
};
function simulate(status, body, fail = "0") {
  const dir = mkdtempSync(join(tmpdir(), "izzy-public-health-"));
  try {
    writeFileSync(join(dir, "curl"), `#!/bin/bash
while [[ $# -gt 0 ]]; do
  if [[ "$1" == -o ]]; then printf '%s' "$MOCK_BODY" > "$2"; shift; fi
  shift
done
printf '%s' "$MOCK_STATUS"
exit "$MOCK_FAIL"
`, { mode: 0o755 });
    return spawnSync("bash", ["-c", run], {
      cwd: new URL("../", import.meta.url), encoding: "utf8",
      env: { ...process.env, PATH: dir + delimiter + process.env.PATH, RUNNER_TEMP: dir, GITHUB_SHA: SHA,
        MOCK_STATUS: status, MOCK_BODY: typeof body === "string" ? body : JSON.stringify(body), MOCK_FAIL: fail },
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
test("diagnostic reports safe HTTP status without leaking arbitrary HTML", () => {
  for (const [http, code] of [["404",0],["503",1],["530",1],["200",1]]) {
    const r = simulate(http, "<html>synthetic_private_marker</html>");
    assert.equal(r.status,code,r.stderr);
    assert.ok(r.stdout.includes("PUBLIC_HEALTH_STATUS="+http));
    assert.match(r.stdout,/PUBLIC_HEALTH_READY=false/);
    assert.doesNotMatch(r.stdout+r.stderr,/synthetic_private_marker/);
  }
  const r=simulate("000","","28");
  assert.equal(r.status,1);
  assert.match(r.stdout,/PUBLIC_HEALTH_STATUS=000[\s\S]*PUBLIC_HEALTH_READY=false/);
});
test("requires exact same SHA, explicit maintenance false and closed commerce", () => {
  assert.match(simulate("200",healthy).stdout,/PUBLIC_HEALTH_READY=true/);
  for (const body of [
    { ...healthy, releaseSha: "b".repeat(40) },
    { ...healthy, maintenance: true },
    { ...healthy, maintenance: undefined },
    { ...healthy, commercialReadiness: { ...healthy.commercialReadiness, salesDisabled: false } },
    { ...healthy, checks: { ...healthy.checks, overflowSchema: false } },
  ]) assert.match(simulate("200",body).stdout,/PUBLIC_HEALTH_READY=false/);
});
test("authenticated inventory can run on manual main after public health fails", () => {
  const section=workflow.split("      - name: Inventariar deployments e versões do Worker sem alterações\n")[1];
  assert.match(section,/always\(\).*workflow_dispatch.*refs\/heads\/main/);
  assert.match(section,/secrets\.CLOUDFLARE_WORKER_READ_TOKEN/);
  assert.doesNotMatch(section,/secrets\.CLOUDFLARE_API_TOKEN/);
});
