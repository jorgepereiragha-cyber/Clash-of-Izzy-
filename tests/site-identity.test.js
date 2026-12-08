import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// Clash of Izzy — portal com identidade Clash of Izzy, entrada do jogo inalterada.
// URLs oficiais, nomes de arquivos de arte e o pacote Android
// (com.clashofizzy.android) NÃO mudam nesta fase — só o nome que o jogador vê.

test("portal shows Clash of Izzy as the visible game name", async () => {
  const portal = await read("portal.html");
  const title = portal.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(title, "Clash of Izzy Oficial");
  assert.match(portal, /<h1 class="sr-only">Clash of <span class="golden">Izzy<\/span><\/h1>/);
  assert.doesNotMatch(portal, /GOAT 23|Clash of Eldoria|Clash of Kings/i);
  const nav = portal.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.equal(nav.trim(), '<a href="/portal.html">Clash of Izzy</a>');
  // Links oficiais continuam apontando para o portal publicado.
  assert.ok(portal.includes("clash-of-izzy-portal.jorgepereiragha.workers.dev"));
});

test("the root matches the portal branding and has no email or extra links in the navigation", async () => {
  const index = await read("index.html");
  assert.match(index, /<title>Clash of Izzy Oficial<\/title>/);
  assert.match(index, /<h1 class="sr-only">Clash of <span class="golden">Izzy<\/span><\/h1>/);
  assert.match(index, /<nav class="site-nav" aria-label="Identidade do site"><a href="\/">Clash of Izzy<\/a><\/nav>/);
  assert.doesNotMatch(index, /GOAT 23|mailto:|type="email"|[\w.]+@[\w.]+\.[a-z]{2,}|class="gallery"/i);
});

test("android package stays com.clashofizzy.android in this phase", async () => {
  const gradle = await read("android-sideload/app/build.gradle");
  assert.ok(gradle.includes("com.clashofizzy.android"));
});

test("a entrada pública não carrega a navegação interna do jogo", async () => {
  const index = await read("index.html");
  assert.doesNotMatch(index, /navigation\.(?:js|css)/);
  assert.match(index, /href="\/">Clash of Izzy/);
});

test("retired alternate campaign is absent from the active tree", async () => {
  for (const path of ["docs/goat23-site-raiz/index.html", "docs/goat23-site-raiz/README.md"]) {
    await assert.rejects(read(path), { code: "ENOENT" }, path);
  }
});
