import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root = new URL("../android-sideload/app/src/main/",import.meta.url);
const read = path=>readFile(new URL(path,root),"utf8");

test("o APK não transfere dados locais nem permite cookies de terceiros no WebView", async () => {
 const [manifest, rules, activity] = await Promise.all([
  read("AndroidManifest.xml"),read("res/xml/game_data_extraction_rules.xml"),
  read("java/com/clashofizzy/android/MainActivity.java"),
 ]);
 assert.match(manifest,/android:allowBackup="false"/);
 assert.match(manifest,/android:fullBackupContent="false"/);
 assert.match(manifest,/android:dataExtractionRules="@xml\/game_data_extraction_rules"/);
 assert.match(manifest,/android:usesCleartextTraffic="false"/);
 for(const name of ["cloud-backup","device-transfer"]){
  const block=rules.split("<"+name+">")[1]?.split("</"+name+">")[0];
  assert.ok(block);
  const excluded=Array.from(block.matchAll(/<exclude domain="([^"]+)" path="\."\s*\/>/g),m=>m[1]);
  assert.deepEqual(excluded,["root","file","database","sharedpref","external","device_root","device_file","device_database","device_sharedpref"]);
  assert.doesNotMatch(block,/<include\b/);
 }
 assert.match(activity,/CookieManager\.getInstance\(\)\.setAcceptThirdPartyCookies\(webView, false\)/);
 const permissions=Array.from(manifest.matchAll(/<uses-permission android:name="([^"]+)"/g),m=>m[1]);
 assert.deepEqual(permissions,["android.permission.INTERNET","android.permission.ACCESS_NETWORK_STATE"]);
});
