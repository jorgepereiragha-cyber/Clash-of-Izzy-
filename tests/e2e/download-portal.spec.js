import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const releases = "https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases/latest";
const prefix = "https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases/download/v2.0.1/";
const apk = "clash-of-izzy-android.apk";
const digest = "sha256:" + "a".repeat(64);

test("Android: marketing homepage promotes gated APK with only WhatsApp contact", async ({ page }) => {
  await page.route(releases, route => route.fulfill({ status: 404, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: "{}" }));
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('a[href^="mailto:"], input[type="email"]')).toHaveCount(0);
  await expect(page.locator("h1")).toContainText("Clash of Izzy");
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.locator(".hero img")).toHaveCount(2);
  await expect(page.locator(".hero-por-do-sol img")).toHaveAttribute("src", /izzy-banner-site-por-do-sol/);
  const illustration = await page.locator(".hero:not(.hero-por-do-sol) img").evaluate(async image => {
    await image.decode();
    return {url:image.currentSrc, width:image.naturalWidth, topGap:image.getBoundingClientRect().top-image.closest(".hero").getBoundingClientRect().top};
  });
  expect(illustration.url).toMatch(/\/assets\/art\/izzy-banner-site-oficial(-leve)?\.webp$/);
  expect(illustration.width).toBeGreaterThan(100);
  expect(Math.abs(illustration.topGap)).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await expect(page.locator(".tagline")).toHaveCount(0);
  await expect(page.locator("#download-apk")).toHaveText("Baixar APK Android");
  for(const id of ["download-apk"]) {
    const button = page.locator("#" + id);
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).not.toHaveAttribute("href", /./);
  }
  await expect(page.locator("a[href$='/kingdom.html']")).toHaveCount(0);
  await expect(page.locator("a[href$='/portal']")).toHaveCount(0);
  await expect(page.locator('a[href^="https://wa.me/"]')).toHaveCount(1);
  await expect(page.locator(".feature-card,.gallery-grid,.shot-placeholder")).toHaveCount(0);
  await expect(page.locator("details, .share-row, a[href='/apoie.html']")).toHaveCount(0);
  await expect(page.getByText("O APK oficial ainda não está disponível")).toBeVisible();
  await expect(page.locator("#checksum-link")).toBeHidden();
});

test("Android: only signed release names on official GitHub download host are offered", async ({ page }) => {
  await page.route(releases, route => route.fulfill({
    status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json",
    body: JSON.stringify({
      draft: false, prerelease: false, tag_name: "v2.0.1",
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
  await expect(page.locator("#checksum-link")).toHaveCount(0);
  await expect(page.getByText("Versão v2.0.1 disponível")).toBeVisible();
  await expect(page.locator("#download-status")).toContainText("Versão v2.0.1 disponível");
});

test("Android: reject download redirection to another domain even if release metadata contains an asset", async ({ page }) => {
  await page.route(releases, route => route.fulfill({
    status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json",
    body: JSON.stringify({
      draft: false, prerelease: false, tag_name: "v2.0.1",
      assets: [
        { name: apk, state: "uploaded", size: 4000000, digest, browser_download_url: "https://evil.example/app.apk" },
        { name: apk + ".sha256", state: "uploaded", size: 96, digest, browser_download_url: prefix + apk + ".sha256" }
      ]
    })
  }));
  await page.goto("/portal.html");
  await expect(page.locator("#download-status")).toContainText("O APK oficial ainda não está disponível");
  await expect(page.locator("#download-apk")).toHaveAttribute("aria-disabled", "true");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href", /./);
});

test("Android: reject incorrect asset paths and duplicated release assets", async ({page})=>{
  let assets = [
    {name:apk,state:"uploaded",size:4000000,digest,browser_download_url:prefix+apk+"/extra"},
    {name:apk+".sha256",state:"uploaded",size:96,digest,browser_download_url:prefix+apk+".sha256"}
  ];
  await page.route(releases,route=>route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify({draft:false,prerelease:false,tag_name:"v2.0.1",assets})}));
  await page.goto("/portal.html");
  await expect(page.locator("#download-status")).toContainText("O APK oficial ainda não está disponível");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href",/./);
  assets=[{...assets[0],browser_download_url:prefix+apk},{...assets[0],browser_download_url:prefix+apk},assets[1]];
  await page.reload();
  await expect(page.locator("#download-status")).toContainText("O APK oficial ainda não está disponível");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href",/./);
});

test("Android: capa responsiva e botão acima dos destaques, sem menus secundários",async({page})=>{
  // Real portal markup, with mocked release metadata; evidence is not a production screenshot.
  const evidenceDir = join(process.cwd(), "test-results", "visual-preview", "portal");
  await mkdir(evidenceDir, {recursive:true});
  await page.route(releases,route=>route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"{}"}));
  for(const [width,height] of [[360,800],[390,844],[412,915],[844,390],[1440,900]]){
    await page.setViewportSize({width,height});
    await page.goto("/portal.html");
    await expect(page.locator("#download-status")).toContainText("O APK oficial ainda não está disponível");
    await expect(page.locator("#download-apk")).toBeInViewport({ratio:0.9});
    await expect(page.locator(".hero:not(.hero-por-do-sol) img")).toBeInViewport({ratio:0.9});
    await expect.poll(()=>page.locator(".hero:not(.hero-por-do-sol) img").evaluate(img=>img.complete && img.naturalWidth>100)).toBe(true);
    await expect(page.locator(".gallery img")).toHaveCount(0);
    await expect(page.locator(".hero-list .hero-card")).toHaveCount(3);
    const [download, highlights] = await Promise.all([".download-wrap", ".vip-heroes"].map(s => page.locator(s).boundingBox()));
    expect(highlights.y).toBeGreaterThanOrEqual(download.y + download.height);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:join(evidenceDir,`portal-${width}x${height}-downloads-indisponiveis.png`),animations:"disabled"});
    const [art,cta]=await Promise.all([".hero:not(.hero-por-do-sol) img","#download-apk"].map(selector=>page.locator(selector).boundingBox()));
    expect(cta.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs((cta.x+cta.width/2)-(art.x+art.width/2))).toBeLessThan(2);
    await expect(page.locator(".download-btn:visible")).toHaveCount(1);
    await expect(page.locator("details, .share-row")).toHaveCount(0);
  }
});

// Verify the actual lazy-loaded art, not just the presence of the highlight cards.
// Separate tests avoid sharing one timeout across seven viewport sizes.
for (const [width, height] of [[320, 720], [360, 800], [390, 844], [412, 915], [768, 1024], [844, 390], [1440, 900]]) {
  test(`Android: destaques reais carregados e sem overflow (${width}x${height})`, async ({ page }) => {
    const evidenceDir = join(process.cwd(), "test-results", "visual-preview", "portal");
    await mkdir(evidenceDir, { recursive: true });
    await page.setViewportSize({ width, height });
    await page.route(releases, route => route.fulfill({
      status: 404, headers: { "access-control-allow-origin": "*" }, body: "{}"
    }));
    await page.goto("/portal.html");
    await expect(page.locator("#download-status")).toContainText("O APK oficial ainda não está disponível");
    const images = page.locator(".hero-list .hero-card img");
    await expect(images).toHaveCount(3);
    for (const [index, key] of ["arthelion-aurendal", "meridran-astrolume", "kharzun-ventobravo"].entries()) {
      const image = images.nth(index);
      await expect(image).toHaveAttribute("src", "/assets/art/heroes/izzy-" + key + ".webp");
      await image.scrollIntoViewIfNeeded();
      await expect(image).toBeVisible();
      await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 0 && img.naturalHeight > 0)).toBe(true);
      const rendered = await image.evaluate(async img => {
        await img.decode();
        const url = new URL(img.currentSrc);
        const rect = img.getBoundingClientRect();
        return { local: url.origin === location.origin, path: url.pathname,
          naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight,
          left: rect.left, right: rect.right, width: rect.width, height: rect.height };
      });
      expect(rendered.local).toBe(true);
      expect(rendered.path).toBe("/assets/art/heroes/izzy-" + key + ".webp");
      expect(rendered.naturalWidth).toBeGreaterThan(0);
      expect(rendered.naturalHeight).toBeGreaterThan(0);
      expect(rendered.width).toBeGreaterThan(0);
      expect(rendered.height).toBeGreaterThan(0);
      expect(rendered.left).toBeGreaterThanOrEqual(-1);
      expect(rendered.right).toBeLessThanOrEqual(width + 1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator("#download-apk")).not.toHaveAttribute("href", /./);
    await page.screenshot({ path: join(evidenceDir, `portal-${width}x${height}-destaques-completos.png`), fullPage: true, animations: "disabled" });
  });
}

test("Android: sem release oficial, não oferecer instalador por convite",async({page})=>{
 let inviteRequests=0;
 await page.route("https://api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-/releases?per_page=100",route=>{inviteRequests++;return route.fulfill({status:200,contentType:"application/json",body:"[]"});});
 await page.route(releases,route=>route.fulfill({status:404,headers:{"access-control-allow-origin":"*"},body:"{}"}));
 await page.goto("/portal.html");
 await expect(page.locator("#download-status")).toContainText("O APK oficial ainda não está disponível");
 await expect(page.locator("#download-invite")).toHaveCount(0);
 await expect(page.locator(".download-btn")).toHaveCount(1);
 await expect(page.locator("#download-apk")).not.toHaveAttribute("href",/./);
 expect(inviteRequests).toBe(0);
});

test("Android: retry and reconnect recover only the validated official download",async({page})=>{
  let calls=0, mode="offline";
  await page.route(releases,route=>{
    calls++;
    if(mode==="offline")return route.abort("failed");
    return route.fulfill({status:200,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify({
      draft:false,prerelease:false,tag_name:"v2.0.1",assets:[
        {name:apk,state:"uploaded",size:4000000,digest,browser_download_url:prefix+apk},
        {name:apk+".sha256",state:"uploaded",size:96,digest,browser_download_url:prefix+apk+".sha256"}
      ]})});
  });
  await page.goto("/portal.html");
  const download=page.locator("#download-apk");
  await expect(page.locator("#download-status")).toContainText("Não foi possível consultar");
  await expect(download).not.toHaveAttribute("href",/./);
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await expect.poll(()=>calls).toBe(2);
  await expect(page.locator("#download-status")).toContainText("Não foi possível consultar");
  mode="online";
  await page.evaluate(()=>{window.dispatchEvent(new Event("online"));window.dispatchEvent(new Event("online"));});
  await expect(download).toHaveAttribute("href",prefix+apk);
  await expect(page.locator("#download-retry")).toHaveCount(0);
  await expect(page.locator("#checksum-link")).toHaveCount(0);
  expect(calls).toBe(3);
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  expect(calls).toBe(3);
});


test("Android: falha temporária da API não é ausência de APK e não contorna a validação", async ({page})=>{
  let status=429;
  await page.route(releases,route=>route.fulfill({status,headers:{"access-control-allow-origin":"*"},contentType:"application/json",body:JSON.stringify(status===200?{draft:false,prerelease:false,tag_name:"v2.0.1",assets:[{name:apk,state:"uploaded",size:4000000,digest,browser_download_url:prefix+apk},{name:apk+".sha256",state:"uploaded",size:96,digest,browser_download_url:prefix+apk+".sha256"}]}:{})}));
  await page.goto("/portal.html");
  await expect(page.locator("#download-status")).toContainText("Não foi possível consultar a versão oficial");
  await expect(page.locator("#download-apk")).not.toHaveAttribute("href",/./);
  await expect(page.locator("#release-status-link")).toHaveCount(0);
  await expect(page.locator("#checksum-link")).toHaveCount(0);
  status=200;
  await page.evaluate(()=>window.dispatchEvent(new Event("online")));
  await expect(page.locator("#download-apk")).toHaveAttribute("href",prefix+apk);
  await expect(page.locator("#release-status-link")).toBeHidden();
});

test("Android: a reconnect during an in-flight failure retries the official lookup once",async({page})=>{
  let calls=0, releaseFirst;
  const waiting=new Promise(resolve=>{releaseFirst=resolve;});
  await page.route(releases,async route=>{
    calls++;
    if(calls===1){
      await waiting;
      return route.fulfill({status:503,headers:{"access-control-allow-origin":"*"},body:"{}"});
    }
    return route.fulfill({json:{draft:false,prerelease:false,tag_name:"v2.0.1",assets:[
      {name:apk,state:"uploaded",size:4000000,digest,browser_download_url:prefix+apk},
      {name:apk+".sha256",state:"uploaded",size:96,digest,browser_download_url:prefix+apk+".sha256"}
    ]},headers:{"access-control-allow-origin":"*"}});
  });
  await page.goto("/portal.html",{waitUntil:"domcontentloaded"});
  await expect.poll(()=>calls).toBe(1);
  await page.evaluate(()=>{window.dispatchEvent(new Event("online"));window.dispatchEvent(new Event("online"));});
  expect(calls).toBe(1);
  releaseFirst();
  await expect(page.locator("#download-apk")).toHaveAttribute("href",prefix+apk);
  expect(calls).toBe(2);
});

test("Android: when JavaScript is unavailable the portal remains closed without exposing an unverified APK", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  try {
    const page = await context.newPage();
    await page.goto(new URL("/portal.html", test.info().project.use.baseURL).href);
    await expect(page.locator("#download-status")).toHaveText("O APK oficial ainda não está disponível.");
    await expect(page.locator("#download-apk")).not.toHaveAttribute("href", /./);
    await expect(page.locator("#checksum-link")).toBeHidden();
    await expect(page.getByRole("link", { name: "Consultar publicações oficiais" })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("brand assets are identical between homepage and public portal and every referenced WebP exists", async () => {
  const {readFile}=await import("node:fs/promises");
  const root=new URL("../../",import.meta.url);
  const pages=await Promise.all(["index.html","portal.html","public-portal/portal.html"].map(path=>readFile(new URL(path,root),"utf8")));
  const [home,portal,publicPortal]=pages;
  expect(portal).toBe(publicPortal);
  for(const page of pages){
    expect(page).toContain('src="/assets/art/izzy-banner-site-oficial-leve.webp"');
    for (const path of ["/assets/art/heroes/izzy-arthelion-aurendal.webp","/assets/art/heroes/izzy-meridran-astrolume.webp","/assets/art/heroes/izzy-kharzun-ventobravo.webp"]) expect(page).toContain('src="'+path+'"');
    expect(page).not.toMatch(/\/assets\/brand\/(?:goat23-|eldoria-)[^"'\s]+\.webp/);
  }
  const brandPaths=new Set(pages.flatMap(page=>Array.from(page.matchAll(/\/assets\/art\/(?:heroes\/)?[a-z0-9-]+\.webp/g),match=>match[0])));
  expect(brandPaths.size).toBe(7);
  for(const banner of ["/assets/art/izzy-banner-site-oficial.webp","/assets/art/izzy-banner-site-oficial-leve.webp","/assets/art/izzy-banner-site-por-do-sol.webp","/assets/art/izzy-banner-site-por-do-sol-leve.webp"]) expect(brandPaths.has(banner),banner).toBe(true);
  for(const path of brandPaths){
    const gameBytes=await readFile(new URL(path.slice(1),root));
    const portalBytes=await readFile(new URL("public-portal"+path,root));
    expect(gameBytes.subarray(0,4).toString()).toBe("RIFF");
    expect(gameBytes.subarray(8,12).toString()).toBe("WEBP");
    expect(gameBytes.equals(portalBytes),path).toBe(true);
  }
});

test("Android: site e portal bloqueiam o instalador antigo mesmo com checksum válido", async ({ page }) => {
  const legacy = prefix.replace("v2.0.1", "v2.0.0");
  let tag = "v2.0.0";
  await page.route(releases, route => {
    const href = tag === "v2.0.0" ? legacy : prefix;
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        draft: false, prerelease: false, tag_name: tag,
        assets: [
          { name: apk, state: "uploaded", size: 4000000, digest, browser_download_url: href + apk },
          { name: apk + ".sha256", state: "uploaded", size: 96, digest, browser_download_url: href + apk + ".sha256" },
        ],
      },
    });
  });
  for (const url of ["/", "/portal.html"]) {
    tag = "v2.0.0";
    await page.goto(url);
    await expect(page.locator("#download-status")).toHaveText("O APK oficial ainda não está disponível.");
    await expect(page.locator("#download-apk")).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator("#download-apk")).not.toHaveAttribute("href", /./);
    tag = "v2.0.1";
    await page.reload();
    await expect(page.locator("#download-apk")).toHaveAttribute("href", prefix + apk);
  }
});
