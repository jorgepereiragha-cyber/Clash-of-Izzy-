import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const releases = "https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases/latest";
const prefix = "https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases/download/v2.0.3/";
const apk = "clash-of-izzy-android.apk";
const digest = "sha256:" + "a".repeat(64);
test.beforeEach(async ({page})=>{
  await page.route("https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases?per_page=100",route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:"[]"}));
});

test("Android: marketing homepage promotes gated APK, not browser gameplay", async ({ page }) => {
  await page.route(releases, route => route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: "{}" }));
  await page.goto("/");
  await expect(page).toHaveURL(/\/portal(?:\.html)?$/);
  await expect(page.locator("h1")).toContainText("CLASH OF ELDORIA");
  await expect(page.locator(".tagline")).toHaveText("Construa seu reino. Reúna seus heróis. Conquiste Eldoria.");
  for(const id of ["download-apk","download-invite"]) {
    const button = page.locator("#" + id);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).not.toHaveAttribute("href", /./);
  }
  await expect(page.locator("#play-browser,a[href*='kingdom.html']")).toHaveCount(0);
  await expect(page.locator(".feature-card,.gallery-grid,.shot-placeholder")).toHaveCount(0);
  await expect(page.locator("details, .share-row, a[href='/apoie.html']")).toHaveCount(0);
  await expect(page.getByText("O APK comercial ainda não está disponível")).toBeVisible();
});

test("Android: only signed release names on official GitHub download host are offered", async ({ page }) => {
  await page.route(releases, route => route.fulfill({
    status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json",
    body: JSON.stringify({
      draft: false, prerelease: false, tag_name: "v2.0.3",
      assets: [
        { name: apk, state: "uploaded", size: 4000000, digest, browser_download_url: prefix + apk },
        { name: apk + ".sha256", state: "uploaded", size: 96, digest, browser_download_url: prefix + apk + ".sha256" }
      ]
    })
  }));
  await page.goto("/portal.html");
  const download = page.locator("#download-apk");
  await expect(download).toHaveAttribute("href", prefix + apk);
  await expect(download).not.toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#checksum-link")).toHaveAttribute("href", prefix + apk + ".sha256");
  await expect(page.getByText("Versão v2.0.3 disponível")).toBeVisible();
  await expect(page.locator("#download-status")).toContainText("Versão v2.0.3 disponível");
});

test("Android: reject download redirection to another domain even if release metadata contains an asset", async ({ page }) => {
  await page.route(releases, route => route.fulfill({
    status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json",
    body: JSON.stringify({
      draft: false, prerelease: false, tag_name: "v2.0.3",
      assets: [
        { name: apk, state: "uploaded", size: 4000000, digest, browser_download_url: "https://evil.example/app.apk" },
        { name: apk + ".sha256", state: "uploaded", size: 96, digest, browser_download_url: prefix + apk + ".sha256" }
      ]
    })
  }));
  await page.goto("/portal.html");
  await expect(page.locator("#download-status")).toContainText("O APK comercial ainda não está disponível");
  await expect(page.locator("#download-apk")).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href", /./);
});

test("Android: reject incorrect asset paths and duplicated release assets", async ({page})=>{
  let assets = [
    {name:apk,state:"uploaded",size:4000000,digest,browser_download_url:prefix+apk+"/extra"},
    {name:apk+".sha256",state:"uploaded",size:96,digest,browser_download_url:prefix+apk+".sha256"}
  ];
  await page.route(releases,route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify({draft:false,prerelease:false,tag_name:"v2.0.3",assets})}));
  await page.goto("/portal.html");
  await expect(page.locator("#download-status")).toContainText("O APK comercial ainda não está disponível");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href",/./);
  assets=[{...assets[0],browser_download_url:prefix+apk},{...assets[0],browser_download_url:prefix+apk},assets[1]];
  await page.reload();
  await expect(page.locator("#download-status")).toContainText("O APK comercial ainda não está disponível");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href",/./);
});

test("Android: compact responsive hero with title above emblem and no secondary menus",async({page})=>{
  // Real portal markup, with mocked release metadata; evidence is not a production screenshot.
  const evidenceDir = join(process.cwd(), "test-results", "visual-preview", "portal");
  await mkdir(evidenceDir, {recursive:true});
  await page.route(releases,route=>route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"{}"}));
  for(const [width,height] of [[360,800],[390,844],[412,915],[844,390],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.goto("/portal.html");
    await expect(page.locator("#download-status")).toContainText("O APK comercial ainda não está disponível");
    await expect(page.locator("#invite-download-status")).toContainText("Instalador por convite ainda indisponível");
    await expect(page.locator("#download-apk")).toBeInViewport({ratio:0.9});
    await expect(page.locator("h1")).toBeInViewport({ratio:0.9});
    await expect.poll(()=>page.locator(".crest").evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
    await expect.poll(()=>page.locator(".eldoria-cover").evaluate(img=>img.complete && img.naturalWidth===1440)).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:join(evidenceDir,`portal-${width}x${height}-downloads-indisponiveis.png`),animations:"disabled"});
    const [title,crest,cta]=await Promise.all(["h1",".crest","#download-apk"].map(selector=>page.locator(selector).boundingBox()));
    expect(title.y+title.height).toBeLessThanOrEqual(crest.y);
    expect(crest.y+crest.height).toBeLessThan(cta.y);
    await expect(page.locator(".download:visible")).toHaveCount(1);
    await expect(page.locator("details, .share-row")).toHaveCount(0);
  }
});

test("Android: invite APK remains visible when commercial release is unavailable",async({page})=>{
 await page.route(releases,route=>route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"{}"}));
 const inviteName="clash-of-izzy-access.apk", tag="android-access-v11";
 const base="https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases/download/"+tag+"/";
 await page.route("https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases?per_page=100",route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify([{draft:false,prerelease:true,name:"Clash of Eldoria 2.0 — acesso por convite",tag_name:tag,assets:[inviteName,inviteName+".sha256"].map(name=>({name,state:"uploaded",size:100,digest,browser_download_url:base+name}))}])}));
 await page.goto("/portal.html");
 await expect(page.locator("#download-invite")).toBeVisible();
 await expect(page.locator("#download-invite")).toHaveAttribute("href",base+inviteName);
 await expect(page.locator("#invite-download-status")).toBeVisible();
 await expect(page.locator("#invite-download-status")).toHaveText("Código de convite obrigatório.");
 await expect(page.locator("#download-apk")).not.toBeVisible();
 await expect(page.locator(".download:visible")).toHaveCount(1);
 await expect(page.locator("#invite-checksum")).toHaveAttribute("href",base+inviteName+".sha256");
});


test("official release takes precedence when both Android installers exist",async({page})=>{
 const inviteTag="android-access-v11",invite="clash-of-izzy-access.apk";
 await page.route("https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases?per_page=100",route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify([{draft:false,prerelease:true,name:"Clash of Eldoria 2.0 — acesso por convite",tag_name:inviteTag,assets:[invite,invite+".sha256"].map(name=>({name,state:"uploaded",size:100,digest,browser_download_url:prefix.replace("v2.0.3",inviteTag)+name}))}])}));
 await page.route(releases,route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify({draft:false,prerelease:false,tag_name:"v2.0.3",assets:[apk,apk+".sha256"].map(name=>({name,state:"uploaded",size:100,digest,browser_download_url:prefix+name}))})}));
 await page.goto("/portal.html");
 await expect(page.locator("#download-apk")).toHaveAttribute("href",prefix+apk);
 await expect(page.locator("#download-invite")).toHaveAttribute("href",/android-access-v11/);
 await expect(page.locator("#download-invite")).toBeHidden();
 await expect(page.locator("#invite-download-status")).toBeHidden();
 await expect(page.locator(".download:visible")).toHaveCount(1);
});


test("Android: reject legacy commercial and invite releases even with valid digests",async({page})=>{
 const tag="v1.9.9", inviteTag="android-access-v12", invite="clash-of-izzy-access.apk";
 await page.route(releases,route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify({draft:false,prerelease:false,tag_name:tag,assets:[apk,apk+".sha256"].map(name=>({name,state:"uploaded",size:100,digest,browser_download_url:prefix.replace("v2.0.3",tag)+name}))})}));
 await page.route("https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases?per_page=100",route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify([{draft:false,prerelease:true,name:"Clash of Izzy — acesso por convite",tag_name:inviteTag,assets:[invite,invite+".sha256"].map(name=>({name,state:"uploaded",size:100,digest,browser_download_url:prefix.replace("v2.0.3",inviteTag)+name}))}])}));
 await page.goto("/portal.html");
 await expect(page.locator("#download-status")).toContainText("O APK comercial ainda não está disponível");
 await expect(page.locator("#invite-download-status")).toContainText("Instalador por convite ainda indisponível");
 for(const id of ["download-apk","download-invite"])await expect(page.locator("#"+id)).not.toHaveAttribute("href",/./);
});

test("Android: refuse new invite installer with missing digest",async({page})=>{
 const tag="android-access-v13", invite="clash-of-izzy-access.apk";
 await page.route(releases,route=>route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"{}"}));
 await page.route("https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases?per_page=100",route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify([{draft:false,prerelease:true,name:"Clash of Eldoria 2.0 — acesso por convite",tag_name:tag,assets:[invite,invite+".sha256"].map(name=>({name,state:"uploaded",size:100,browser_download_url:prefix.replace("v2.0.3",tag)+name}))}])}));
 await page.goto("/portal.html");
 await expect(page.locator("#invite-download-status")).toContainText("Instalador por convite ainda indisponível");
 await expect(page.locator("#download-invite")).not.toHaveAttribute("href",/./);
});
