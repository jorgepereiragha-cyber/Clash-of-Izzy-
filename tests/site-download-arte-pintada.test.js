import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { PORTAL_ASSET_PATHS } from "../portal-worker.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const bytes = path => readFile(new URL("../" + path, import.meta.url));

const VITRINE = [
  "assets/art/castle/izzy-castelo-solar-aurendal.webp",
  "assets/art/maps/izzy-mapa-reino-soberano-grande.webp",
  "assets/art/dragons/izzy-dragao-vip-dourado-castelo.webp",
];

test("download: vitrine pintada de castelo, mapa e dragão nas três cópias", async () => {
  for (const page of ["index.html", "portal.html", "public-portal/portal.html"]) {
    const html = await read(page);
    assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], "Clash of Izzy Oficial", page);
    assert.match(html, /<h1>Clash of Izzy Oficial<\/h1>/, page);
    assert.doesNotMatch(html, /GOAT ?23|Clash of Kings|Eldoria/i, page);
    assert.match(html, /class="reino-vitrine"/, page);
    assert.match(html, /O reino em arte pintada/, page);
    assert.match(html, /class="como-baixar"/, page);
    for (const asset of VITRINE) {
      assert.match(html, new RegExp('src="/' + asset.replaceAll("/", "\\/") + '"[^>]+loading="lazy"'), page + " " + asset);
      assert.ok(PORTAL_ASSET_PATHS.includes("/" + asset), asset + " no inventário do portal");
    }
    // Botão honesto: sem href até a release oficial validada.
    assert.match(html, /<a class="download-btn" id="download-apk" aria-disabled="true" tabindex="-1">Baixar APK Android<\/a>/, page);
    assert.match(html, /O APK oficial ainda não está disponível\./, page);
    assert.match(html, /o botão só ativa com a release oficial publicada e validada, sem link falso/, page);
    // Direção do proprietário: jogo apenas no APK; site só download + WhatsApp.
    assert.match(html, /Jogo ativo apenas no APK Android/, page);
    assert.match(html, /id="whatsapp-compras" href="https:\/\/wa\.me\/5547996531437\?text=[^"]+" target="_blank" rel="noopener noreferrer">WhatsApp — compras diretas<\/a>/, page);
    assert.match(html, /serve apenas para baixar o APK Android e entrar em contato pelo WhatsApp para compras diretas\. Nenhuma cobrança é feita nesta página\./, page);
    assert.doesNotMatch(html, /Jogar no navegador|kingdom\.html|chatgpt|inteligência artificial/i, page);
  }
});

test("download: artes da vitrine leves, WebP e cópia do portal idêntica à raiz", async () => {
  for (const asset of VITRINE) {
    const root = await bytes(asset);
    const copy = await bytes("public-portal/" + asset);
    assert.deepEqual(copy, root, asset);
    assert.equal(root.subarray(8, 12).toString(), "WEBP", asset);
    assert.ok(root.length < 160_000, asset + " leve no celular: " + root.length);
    assert.ok((await stat(new URL("../" + asset, import.meta.url))).size > 0);
  }
});

test("download: corpo da raiz igual ao portal, cache acima de v180", async () => {
  const index = await read("index.html");
  const rootBody = index.split("<body>")[1];
  assert.equal(rootBody, (await read("portal.html")).split("<body>")[1]);
  assert.equal(await read("portal.html"), await read("public-portal/portal.html"));
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 181, "cache v181 ou acima: " + version);
  for (const asset of VITRINE) assert.ok(sw.includes('"/' + asset + '"'), asset + " no precache opcional");
});

const BANNERS = [
  "assets/art/izzy-banner-site-oficial.webp",
  "assets/art/izzy-banner-site-oficial-leve.webp",
  "assets/art/izzy-banner-site-por-do-sol.webp",
  "assets/art/izzy-banner-site-por-do-sol-leve.webp",
];

test("download: banners pintados amanhecer e pôr do sol, leves e sem duplicar", async () => {
  const hashes = new Set();
  for (const asset of BANNERS) {
    const root = await bytes(asset);
    assert.deepEqual(await bytes("public-portal/" + asset), root, asset);
    assert.equal(root.subarray(8, 12).toString(), "WEBP", asset);
    assert.ok(root.length < 80_000, asset + " leve no celular: " + root.length);
    assert.ok(PORTAL_ASSET_PATHS.includes("/" + asset), asset + " no inventário do portal");
    hashes.add(root.toString("base64").slice(0, 64) + root.length);
  }
  assert.equal(hashes.size, 4, "quatro artes distintas");
  for (const page of ["index.html", "portal.html", "public-portal/portal.html"]) {
    const html = await read(page);
    assert.match(html, /src="\/assets\/art\/izzy-banner-site-oficial-leve\.webp"[^>]+fetchpriority="high"/, page);
    assert.match(html, /src="\/assets\/art\/izzy-banner-site-por-do-sol-leve\.webp"[^>]+loading="lazy"/, page);
    assert.match(html, /castelo dourado ao amanhecer/, page);
    assert.match(html, /castelo ao pôr do sol/, page);
    // Site apenas com direct para o WhatsApp do sistema e botão de download.
    const anchors = html.match(/<a\b[^>]*>/g) || [];
    assert.equal(anchors.length, 2, page + ": só download e WhatsApp");
    assert.match(anchors[0], /id="download-apk"[^>]*aria-disabled="true"/, page);
    assert.doesNotMatch(anchors[0], /href=/, page);
    assert.match(anchors[1], /id="whatsapp-compras" href="https:\/\/wa\.me\//, page);
  }
  const sw = await read("sw.js");
  for (const asset of BANNERS) assert.ok(sw.includes('"/' + asset + '"'), asset + " no precache opcional");
});
