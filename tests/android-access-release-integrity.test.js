import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const workflow=readFileSync(new URL("../.github/workflows/android-beta-apk.yml",import.meta.url),"utf8");
test("invite APK stays private until uploaded bytes and server are revalidated",()=>{
 const start=workflow.indexOf('gh release create "$TAG"');
 const end=workflow.indexOf('gh release edit "$TAG" --draft=false',start);
 assert.ok(start>=0&&end>start);
 const gate=workflow.slice(start,end);
 assert.match(gate,/--prerelease --draft --latest=false/);
 assert.ok(gate.includes('gh release download "$TAG"'));
 assert.ok(gate.includes('cmp verified-apk/clash-of-izzy-access.apk "$verified/clash-of-izzy-access.apk"'));
 assert.ok(gate.includes('cmp verified-apk/clash-of-izzy-access.apk.sha256 "$verified/clash-of-izzy-access.apk.sha256"'));
 assert.ok(gate.includes('sha256sum -c clash-of-izzy-access.apk.sha256'));
 assert.ok(gate.indexOf("node scripts/check-android-access-server.mjs")>gate.indexOf("sha256sum -c"));
 assert.match(workflow.slice(end),/--prerelease --latest=false/);
});
