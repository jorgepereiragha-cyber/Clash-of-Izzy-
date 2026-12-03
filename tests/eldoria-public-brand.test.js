import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const externalBrand = /Clash\s+of\s+Kings|\bCoK\b|\bRevivalMOD\b/i;
const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
test("public game surfaces consistently display Clash of Eldoria", async () => {
  const pages = ["index.html","kingdom.html","world.html","portal.html","public-portal/portal.html","apoie.html","public-portal/apoie.html","beta-access.html","admin.html","alliance.html","arena.html","events.html","market.html","siege-lab.html","equipment-ui.html","account.html","offline.html"];
  for (const page of pages) {
    const html = await read(page);
    assert.match(html, /clash of eldoria/i, page);
    assert.doesNotMatch(html, /clash of izzy/i, page);
    assert.doesNotMatch(html, externalBrand, page);
  }
});
test("rebrand preserves Android update identity and existing portal download contract", async () => {
  const manifest = JSON.parse(await read("manifest.json"));
  assert.equal(manifest.name, "Clash of Eldoria");
  assert.equal(manifest.short_name, "Clash of Eldoria");
  const gradle = await read("android-sideload/app/build.gradle");
  assert.match(gradle, /applicationId 'com\.clashofizzy\.android'/);
  assert.match(gradle, /appLabel: 'Clash of Eldoria'/);
  const portal = await read("public-portal/portal.html");
  assert.ok(portal.includes("clash-of-izzy-android.apk"));
  assert.ok(portal.includes("jorgepereiragha-cyber/Clash-of-Izzy-"));
});

test("public communications use the canonical brand without changing infrastructure contracts", async () => {
  for (const path of ["email-system.js", "landing.js", "worker.js"]) {
    const source = await read(path);
    assert.match(source, /Clash of Eldoria/, path);
    assert.doesNotMatch(source, /Clash of Izzy/i, path);
  }
});

test("accessible artwork titles and Android visible labels use Eldoria only", async () => {
  for (const path of ["favicon.svg","public-portal/favicon.svg","assets/art/landing-kingdom.svg"]) {
    const svg=await read(path);
    assert.match(svg, /<title[^>]*>[^<]*Clash of Eldoria<\/title>/, path);
    assert.doesNotMatch(svg, /Clash of Izzy/i, path);
    assert.doesNotMatch(svg, externalBrand, path);
  }
  const activity=await read("android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java");
  const portal=await read("public-portal/portal.html");
  const build=await read("android-sideload/app/build.gradle");
  for (const source of [activity,portal,build]) assert.doesNotMatch(source,externalBrand);
  assert.match(build,/appLabel: 'Clash of Eldoria'/);
});
