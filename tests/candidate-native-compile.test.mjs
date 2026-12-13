import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("controller and local test code are excluded from browser asset bundles",()=>{
 for(const file of [".assetsignore",".assetsignore.beta"]){
  const lines=read(file).split(/\r?\n/);
  assert.ok(lines.includes("containment-authority.js"));
  assert.ok(lines.includes("tests/"));
 }
});
test("candidate native compile is exact-branch, unsigned and never uploads an APK",()=>{
 const s=read(".github/workflows/candidate-native-compile.yml");
 assert.match(s,/branches: \[qa\/release-fail-closed-ff36ca7\]/);
 assert.match(s,/contents: read/);
 assert.match(s,/ANDROID_VERSION_CODE: "5"/);
 assert.match(s,/ANDROID_VERSION_NAME: "2\.0\.1"/);
 assert.match(s,/assembleRelease/);
 assert.match(s,/app-release-unsigned\.apk/);
 assert.doesNotMatch(s,/secrets\.|upload-artifact|gh release|wrangler deploy|environment: production/);
});
