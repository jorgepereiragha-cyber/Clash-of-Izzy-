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

test("download: corpo da raiz igual ao portal, cache acima de v179", async () => {
  const index = await read("index.html");
  const rootBody = index.split("<body>")[1];
  assert.equal(rootBody, (await read("portal.html")).split("<body>")[1]);
  assert.equal(await read("portal.html"), await read("public-portal/portal.html"));
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 180, "cache v180 ou acima: " + version);
  for (const asset of VITRINE) assert.ok(sw.includes('"/' + asset + '"'), asset + " no precache opcional");
});
