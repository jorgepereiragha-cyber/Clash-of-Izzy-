import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// GOAT 23 — Fase 1: portal com identidade Clash of Izzy, entrada do jogo inalterada.
// URLs oficiais, nomes de arquivos de arte e o pacote Android
// (com.clashofizzy.android) NÃO mudam nesta fase — só o nome que o jogador vê.

test("portal shows Clash of Izzy as the visible game name", async () => {
  const portal = await read("portal.html");
  const title = portal.match(/<title>([^<]*)<\/title>/)[1];
  assert.match(title, /^Clash of Izzy/);
  assert.match(portal, /<h1 class="sr-only">Clash of <span class="golden">Izzy<\/span><\/h1>/);
  assert.doesNotMatch(portal, /GOAT 23|Clash of Eldoria|Clash of Kings/i);
  const nav = portal.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.equal(nav.trim(), '<a href="/portal.html">Clash of Izzy</a>');
  // Links oficiais continuam apontando para o portal publicado.
  assert.ok(portal.includes("clash-of-izzy-portal.jorgepereiragha.workers.dev"));
});

test("index entry page shows GOAT 23", async () => {
  const index = await read("index.html");
  assert.match(index, /<title>GOAT 23/);
  assert.match(index, /<h1>GOAT 23<\/h1>/);
  assert.doesNotMatch(index, /Clash of Izzy/);
});

test("android package stays com.clashofizzy.android in this phase", async () => {
  const gradle = await read("android-sideload/app/build.gradle");
  assert.ok(gradle.includes("com.clashofizzy.android"));
});

test("a entrada pública não carrega a navegação interna do jogo", async () => {
  const index = await read("index.html");
  assert.doesNotMatch(index, /navigation\.(?:js|css)/);
  assert.match(index, /href="\/portal\.html"/);
});

test("a campanha usa marca única, arte ilustrativa e apenas o portal local", async () => {
  const page = await read("docs/goat23-site-raiz/index.html");
  assert.match(page, /<h1>GOAT 23<\/h1>/);
  assert.doesNotMatch(page, /izzy|eldoria|ozzy|vip|pix|t19|workers\.dev|https?:|<script\b|<nav\b|<!--/i);
  assert.deepEqual([...page.matchAll(/\bhref="([^"]+)"/g)].map(m => m[1]), ["/portal"]);
  assert.deepEqual([...page.matchAll(/\bsrc="([^"]+)"/g)].map(m => m[1]),
    ["/assets/king.webp", "/assets/worldmap.webp", "/assets/city.webp", "/assets/hero.webp"]);
});
