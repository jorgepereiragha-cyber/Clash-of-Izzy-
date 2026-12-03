import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";

const official = readFileSync(new URL("../.github/workflows/publicar-apk-android.yml", import.meta.url), "utf8");
const candidate = readFileSync(new URL("../.github/workflows/android-candidate-apk.yml", import.meta.url), "utf8");

test("next release upgrades public v2.0.0 (code 4) with matching QA metadata", () => {
  assert.ok(candidate.includes('ANDROID_VERSION_CODE: "5"'));
  assert.match(official,/default: "2\.0\.1"/);
  assert.match(candidate,/ANDROID_VERSION_NAME: "2\.0\.1"/);
  const rules = official.split("\n").filter(line =>
    line.includes('VersionCode invalido') || line.includes('VersionCode deve ser >= 5'));
  assert.equal(rules.length,2);
  for (const [versionCode, accepted] of [["3",false],["4",false],["04",false],["5",true],["6",true],["999999999",true],["1000000000",false]]) {
    const result=spawnSync("bash",["-c",rules.join("\n")],{
      env:{...process.env,ANDROID_VERSION_CODE:versionCode},encoding:"utf8"
    });
    assert.ifError(result.error);
    assert.equal(result.status,accepted?0:1,versionCode);
  }
});

test("public release still requires manual confirmation, signed certificate, server and payment gates", () => {
  for (const gate of ["PUBLICAR_APK_OFICIAL", "check-android-release-server.mjs",
    "check-commercial-store.mjs", "apksigner", "sha256sum -c", "gh release create"]) {
    assert.ok(official.includes(gate), "Gate ausente: "+gate);
  }
});

test("official publication and Clash of Izzy portal agree on minimum generation", () => {
  const gate = official.split("\n").find(line => line.includes("Versao oficial deve ser Clash of Izzy"));
  assert.ok(gate, "official generation gate required");
  assert.ok(official.indexOf(gate) < official.indexOf("Conferir assinatura comercial"));
  // Execute exactly the Bash predicate used by the workflow; no remote calls.
  for (const [version, accepted] of [
    ["0.9.2", false], ["1.9.9", false], ["01.2.3", false],
    ["2.0.0", true], ["2.1.3", true], ["10.0.0", true],
    ["2.00.0", false], ["2.0.0-beta", false], ["2.0", false], ["", false]
  ]) {
    const result = spawnSync("bash", ["-c", gate], {
      env: {...process.env, ANDROID_VERSION_NAME: version}, encoding: "utf8"
    });
    assert.ifError(result.error);
    assert.equal(result.status, accepted ? 0 : 1, version);
  }
});
