import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const candidate = read(".github/workflows/android-candidate-apk.yml");
const debug = read(".github/workflows/android-apk.yml");
const activity = read("android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java");

test("APK debug para instalar e testar e criado automaticamente em alteracoes da main", () => {
  assert.match(debug, /push:\s*\n\s*branches: \[main\]/);
  assert.match(debug, /android-sideload\/\*\*/);
  assert.match(debug, /github\.event_name != 'workflow_dispatch' \|\| inputs\.tipo == 'teste'/);
  assert.match(debug, /assembleDebug/);
  assert.match(debug, /clash-of-izzy-android-apk-teste/);
});

test("Candidato assinado so executa na main com assinatura permanente", () => {
  assert.match(candidate, /workflow_dispatch:\s*\n\s*inputs:\s*\n\s*approved_sha:/);
  assert.doesNotMatch(candidate, /^  push:/m);
  assert.match(candidate, /environment: production/);
  assert.match(candidate, /"\$main_sha" == "\$QA_APPROVED_SHA"/);
  assert.match(candidate, /github\.ref == 'refs\/heads\/main'/);
  assert.match(candidate, /git ls-remote origin refs\/heads\/main/);
  assert.match(candidate, /npm test/);
  for (const secret of ["ANDROID_RELEASE_KEYSTORE_BASE64", "ANDROID_RELEASE_STORE_PASSWORD",
    "ANDROID_RELEASE_KEY_ALIAS", "ANDROID_RELEASE_KEY_PASSWORD", "ANDROID_RELEASE_CERT_SHA256"]) {
    assert.ok(candidate.includes(secret), secret);
  }
  assert.match(candidate, /gradle --no-daemon assembleRelease/);
});

test("Candidato verifica certificado, pacote Android e checksum antes de arquivar", () => {
  assert.match(candidate, /apksigner" verify --verbose/);
  assert.match(candidate, /apksigner" verify --print-certs/);
  assert.match(candidate, /\"\$actual\" == \"\$expected\"/);
  assert.match(candidate, /com\.clashofizzy\.android/);
  assert.match(candidate, /sha256sum -c clash-of-izzy-android-candidato-interno\.apk\.sha256/);
  assert.match(candidate, /actions\/upload-artifact@v4/);
  assert.match(candidate, /clash-of-izzy-android-candidato-assinado/);
  assert.match(candidate, /rm -f "\$RUNNER_TEMP\/clash-izzy-candidate\.jks"/);
});

test("Candidato nao promove release comercial, pagamentos ou migracoes", () => {
  assert.doesNotMatch(candidate, /gh release create|wrangler\s+deploy|d1 migrations apply|cloudflare.*deploy/i);
  assert.doesNotMatch(candidate, /ANDROID_RELEASE_KEYSTORE_BASE64\s*=\s*[^{$\n ]+/);
  assert.match(candidate, /NAO publica GitHub Releases/);
  assert.match(candidate, /scope=physical-qa-only/);
});

test("Login Google no APK nao tenta interpretar URL ausente do WebView", () => {
  assert.match(activity, /return uri != null && "https"\.equalsIgnoreCase/);
  assert.match(activity, /webView\.getUrl\(\) == null \|\| !isGameUrl/);
  assert.match(activity, /view\.getUrl\(\) != null && isGameUrl/);
});


test("Candidato 2.0.1 atualiza 2.0.0 sem alterar identidade nem certificado", () => {
  assert.match(candidate, /ANDROID_VERSION_CODE: "5"/);
  assert.match(candidate, /ANDROID_VERSION_NAME: "2.0.1"/);
  assert.ok(candidate.includes("application-label:'Clash of Izzy Oficial'"));
  assert.match(candidate, /apk\.provenance\.txt/);
  assert.match(candidate, /ANDROID_RELEASE_CERT_SHA256/);
});

test("Candidato instala Chromium com dependencias antes dos testes de integracao", () => {
  const install = candidate.indexOf("npm install --ignore-scripts --no-audit --no-fund");
  const browser = candidate.indexOf("npx playwright install --with-deps chromium");
  const gate = candidate.indexOf("npm test");
  assert.ok(install >= 0 && browser > install && gate > browser, "Chromium deve estar disponivel antes de npm test");
});

test("QA guarda um unico artefato cifrado apos verificacao, sem release publica", () => {
  const signing = candidate.indexOf("Validar assinatura privada antes do build");
  const verify = candidate.indexOf("Conferir assinatura, identidade, versao e checksum");
  const upload = candidate.indexOf("actions/upload-artifact@v4");
  const encrypt = candidate.indexOf("Criptografar candidato para QA autorizado");
  assert.ok(signing >= 0 && verify > signing && encrypt > verify && upload > encrypt);
  const artifact = candidate.slice(upload, candidate.indexOf("Apagar material temporario", upload));
  assert.match(artifact, /path: \$\{\{ runner\.temp \}\}\/clash-of-izzy-qa\.tar\.age/);
  assert.doesNotMatch(artifact, /\.apk(?:\b|\.)/);
  const encryption = candidate.slice(encrypt, upload);
  for (const name of ["clash-of-izzy-android-candidato-interno.apk", "clash-of-izzy-android-candidato-interno.apk.sha256", "clash-of-izzy-android-candidato-interno.apk.provenance.txt"]) assert.ok(encryption.includes(name));
  assert.match(encryption, /age -r "\$QA_AGE_RECIPIENT"/);
  assert.match(artifact, /retention-days: 3/);
  assert.match(candidate, /ANDROID_QA_AGE_RECIPIENT/);
  assert.doesNotMatch(candidate, /gh release/);
  assert.equal((candidate.match(/actions\/upload-artifact@v4/g) || []).length, 1);
  assert.match(candidate, /environment: production/);
  assert.match(candidate, /if: always\(\)/);
  assert.doesNotMatch(candidate, /AGE-SECRET-KEY-/);
});
