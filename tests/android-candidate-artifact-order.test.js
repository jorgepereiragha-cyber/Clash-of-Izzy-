import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/android-candidate-apk.yml", import.meta.url), "utf8");
const step = label => {
  const index = workflow.indexOf("- name: " + label);
  assert.ok(index >= 0, "Etapa ausente: " + label);
  return index;
};

test("APK assinado so e arquivado depois da verificacao do certificado e checksum", () => {
  const validate = step("Validar assinatura privada antes do build");
  const build = step("Compilar candidato com a chave comercial permanente");
  const verify = step("Conferir assinatura, identidade, versao e checksum");
  const recipient = step("Validar destinatario de QA antes de assinar");
  const encrypt = step("Criptografar candidato para QA autorizado");
  const upload = step("Guardar somente pacote criptografado por 3 dias");
  assert.ok(recipient < validate && validate < build && build < verify && verify < encrypt && encrypt < upload);
  const verification = workflow.slice(verify, upload);
  for (const requirement of [
    "set -euo pipefail",
    "apksigner\" verify --verbose",
    "apksigner\" verify --print-certs",
    '[[ -n "$actual" && "$actual" == "$expected" ]]',
    "com.clashofizzy.android",
    "versionCode='$ANDROID_VERSION_CODE'",
    "versionName='$ANDROID_VERSION_NAME'",
    "sha256sum -c clash-of-izzy-android-candidato-interno.apk.sha256"
  ]) assert.ok(verification.includes(requirement), "Gate ausente: " + requirement);
});

test("Artefato interno nunca e confundido com release publica", () => {
  assert.match(workflow, /permissions:\s*\n\s*contents: read/);
  assert.match(workflow, /if: \$\{\{ github\.ref == 'refs\/heads\/main' \}\}/);
  assert.doesNotMatch(workflow, /gh release (create|upload)|softprops\/action-gh-release|contents: write|gradle[^\n]*assembleDebug/);
  const artifact = workflow.slice(step("Guardar somente pacote criptografado por 3 dias"), step("Apagar material temporario da assinatura"));
  assert.match(artifact, /path: \$\{\{ runner\.temp \}\}\/clash-of-izzy-qa\.tar\.age/);
  assert.doesNotMatch(artifact, /\.apk(?:\b|\.)/);
  assert.match(workflow, /clash-of-izzy-android-candidato-interno\.apk\.sha256/);
  assert.match(workflow, /clash-of-izzy-android-candidato-interno\.apk\.provenance\.txt/);
  assert.match(workflow, /ANDROID_QA_AGE_RECIPIENT/);
  assert.match(workflow, /age -r "\$QA_AGE_RECIPIENT"/);
  assert.doesNotMatch(workflow, /AGE-SECRET-KEY-/);
  assert.match(workflow, /environment: production/);
  assert.match(workflow, /if-no-files-found: error/);
  assert.match(workflow, /retention-days: 3/);
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /rm -f "\$RUNNER_TEMP\/clash-izzy-candidate\.jks"/);
});
