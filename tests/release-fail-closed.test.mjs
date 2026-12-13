import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import test from "node:test";

const read = file => readFileSync(new URL("../.github/workflows/" + file, import.meta.url), "utf8");
const cases = [
  ["eldoria-4x-code-only-promotion.yml", "promotion-required", "promote", [
    ["Exigir publicacao efetiva", ["RELEASE_DEPLOY"]],
    ["Exigir verificacao da troca congelada", ["RELEASE_FROZEN"]],
    ["Exigir verificacao da retomada", ["RELEASE_RESUME", "RELEASE_PUBLIC_SHELL", "RELEASE_SMOKE"]],
  ]],
  ["publicar-apk-android.yml", "release-required", "publicar", [
    ["Bloquear publicacao sem assinatura e verificacoes obrigatorias", ["RELEASE_SIGNED","RELEASE_VERIFIED","RELEASE_HEALTH","RELEASE_POLICY","RELEASE_SMOKE"]],
    ["Confirmar etapas obrigatorias da release", ["RELEASE_SIGNED","RELEASE_VERIFIED","RELEASE_HEALTH","RELEASE_POLICY","RELEASE_SMOKE","RELEASE_PUBLISHED"]],
  ]],
  ["android-candidate-apk.yml", "candidate-required", "signed-candidate", [
    ["Bloquear entrega sem assinatura e criptografia verificadas", ["RELEASE_SIGNED","RELEASE_VERIFIED","RELEASE_SHA","RELEASE_ENCRYPTED","RELEASE_SERVER"]],
    ["Confirmar etapas obrigatorias do candidato", ["RELEASE_SIGNED","RELEASE_VERIFIED","RELEASE_SHA","RELEASE_ENCRYPTED","RELEASE_SERVER","RELEASE_UPLOADED"]],
  ]],
];

function stepBlock(text, name) {
  const marker = "      - name: " + name + "\n";
  assert.equal(text.split(marker).length, 2, name);
  const tail = text.split(marker)[1];
  return tail.split(/^(?:      - |  [a-z][a-z0-9_-]*:)/m)[0];
}
function shell(block) {
  const tail = block.split("        run: |\n");
  assert.equal(tail.length, 2);
  return tail[1].split("\n").filter(line => line.startsWith("          ")).map(line => line.slice(10)).join("\n");
}
function run(script, env) {
  const result = spawnSync("bash", ["-c", script], { encoding: "utf8", env: { PATH: process.env.PATH || "/usr/bin:/bin", ...env } });
  if (result.error) throw result.error;
  return result.status;
}

for (const [file, guard, job, checks] of cases) {
  test(file + ": mandatory job is fail-closed without production credentials", () => {
    const text = read(file);
    const guardText = text.split("\n  " + guard + ":\n")[1];
    assert.ok(guardText);
    assert.ok(guardText.includes("    needs: " + job + "\n"));
    assert.match(guardText, /if: \$\{\{ always\(\)/);
    assert.ok(guardText.includes("permissions: {}"));
    assert.ok(guardText.includes("needs." + job + ".result"));
    const script = shell(stepBlock(guardText, "Reprovar job obrigatorio ignorado ou malsucedido"));
    assert.equal(run(script, {GITHUB_REF:"refs/heads/main", RELEASE_JOB_RESULT:"success"}), 0);
    for (const status of ["failure","skipped","cancelled",""]) {
      assert.notEqual(run(script, {GITHUB_REF:"refs/heads/main", RELEASE_JOB_RESULT:status}), 0);
    }
    assert.notEqual(run(script, {GITHUB_REF:"refs/heads/other", RELEASE_JOB_RESULT:"success"}), 0);
  });

  for (const [name, keys] of checks) {
    test(file + ": " + name + " rejects each missing or failed step", () => {
      const block = stepBlock(read(file), name);
      const env = Object.fromEntries(keys.map(key => [key, "success"]));
      for (const key of keys) {
        assert.ok(block.includes(key + ": "));
        assert.match(block, new RegExp(key + ": .*steps\\.[a-z_]+\\.outcome"));
      }
      const script = shell(block);
      assert.equal(run(script, env), 0);
      for (const key of keys) {
        for (const outcome of ["failure","skipped","cancelled",""]) {
          assert.notEqual(run(script, {...env, [key]:outcome}), 0, key + ": " + outcome);
        }
      }
    });
  }
}

test("live production smoke is mandatory only on resume or before public APK release", () => {
  const promote = read(cases[0][0]);
  const publish = read(cases[1][0]);
  const s1 = stepBlock(promote, "Executar smoke de producao obrigatorio");
  const s2 = stepBlock(publish, "Executar smoke de producao obrigatorio");
  assert.ok(s1.includes("inputs.audit_only == false && inputs.operation == 'resume'"));
  for (const block of [s1,s2]) {
    assert.ok(block.includes("id: release_smoke"));
    assert.ok(block.includes("run: node scripts/production-smoke.js"));
    assert.ok(!/continue-on-error:\s*true/.test(block));
  }
  assert.ok(publish.indexOf("Executar smoke de producao obrigatorio") < publish.indexOf("Bloquear publicacao sem assinatura e verificacoes obrigatorias"));
  assert.ok(publish.indexOf("Bloquear publicacao sem assinatura e verificacoes obrigatorias") < publish.indexOf("Publicar release oficial com APK e checksum"));
  assert.ok(promote.includes("always() && github.event_name == 'workflow_dispatch' && inputs.audit_only == false"));
});
