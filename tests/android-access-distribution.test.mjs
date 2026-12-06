import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {checkAccessServer,HEALTH_URL} from "../scripts/check-android-access-server.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("o preflight do APK por convite exige um commit aprovado",async()=>{
 let calls=0;
 await assert.rejects(checkAccessServer(async ()=>{calls++;}),/SHA aprovado/);
 assert.equal(calls,0);
 assert.match(HEALTH_URL,/clash-of-izzy-beta/);
});
test("public name is clean; technical identity remains distinct",()=>{
 const gradle=read("android-sideload/app/build.gradle");
 assert.doesNotMatch(gradle,/appLabel: 'Clash of Izzy Beta'/);
 assert.match(gradle,/applicationIdSuffix '\.beta'/);
 assert.doesNotMatch(read("beta-access.html"),/Beta fechado|Entrar no beta|Servidor beta/i);
 assert.equal(read("portal.html"),read("public-portal/portal.html"));
 const portal=read("portal.html");
 assert.match(portal,/id="download-apk" aria-disabled="true"/);
 assert.doesNotMatch(portal,/id="download-invite"|id="play-browser"|findInviteApk/);
 assert.match(portal,/release\.prerelease !== false/);
 assert.match(portal,/release\.draft !== false/);
 assert.match(portal,/new URL\(asset\.browser_download_url\)\.pathname === prefix \+ encodeURIComponent\(release\.tag_name\) \+ "\/" \+ expected/);
 const workflow=read(".github/workflows/android-beta-apk.yml");
 assert.match(workflow,/inputs\.publish_invite_installer == true/);
 assert.match(workflow,/--prerelease --draft --latest=false/);
 assert.match(workflow,/node scripts\/check-android-access-server\.mjs/);
});
