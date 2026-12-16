import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { VIP_HEROES, VIP_SALES_LOCK } from "../vip-shop-catalog.js";

import { DAILY_PACKAGES } from "../daily-package-offers.js";
import { MASTER_PACK_NAME } from "../master-pack.js";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// Clash of Izzy — portal com identidade Clash of Izzy, entrada do jogo inalterada.
// URLs oficiais, nomes de arquivos de arte e o pacote Android
// (com.clashofizzy.android) NÃO mudam nesta fase — só o nome que o jogador vê.

test("portal shows Clash of Izzy as the visible game name", async () => {
  const portal = await read("portal.html");
  const title = portal.match(/<title>([^<]*)<\/title>/)[1];
  assert.equal(title, "Clash of Izzy Oficial");
  assert.match(portal, /<h1>Clash of Izzy Oficial<\/h1>/);
  assert.doesNotMatch(portal, /GOAT 23|Clash of Eldoria|Clash of Kings/i);
  assert.doesNotMatch(portal, /<nav\b/);
  // Links oficiais continuam apontando para o portal publicado.
  assert.ok(portal.includes("clash-of-izzy-portal.jorgepereiragha.workers.dev"));
});

test("the root matches the portal branding and has no email or extra links in the navigation", async () => {
  const index = await read("index.html");
  assert.match(index, /<title>Clash of Izzy Oficial<\/title>/);
  assert.match(index, /<h1>Clash of Izzy Oficial<\/h1>/);
  assert.doesNotMatch(index, /<nav\b/);
  assert.doesNotMatch(index, /GOAT 23|mailto:|type="email"|[\w.]+@[\w.]+\.[a-z]{2,}|class="gallery"/i);
});

test("android package stays com.clashofizzy.android in this phase", async () => {
  const gradle = await read("android-sideload/app/build.gradle");
  assert.ok(gradle.includes("com.clashofizzy.android"));
});

test("a entrada pública não carrega a navegação interna do jogo", async () => {
  const index = await read("index.html");
  assert.doesNotMatch(index, /navigation\.(?:js|css)/);
  assert.match(index, /<h1>Clash of Izzy Oficial<\/h1>/);
  // Raiz e portal compartilham o corpo: jogo apenas no APK, site só para
  // download do APK e contato oficial por WhatsApp.
  const rootBody = index.split("<body>")[1];
  assert.equal(rootBody, (await read("portal.html")).split("<body>")[1]);
});

test("retired alternate campaign is absent from the active tree", async () => {
  for (const path of ["docs/goat23-site-raiz/index.html", "docs/goat23-site-raiz/README.md"]) {
    await assert.rejects(read(path), { code: "ENOENT" }, path);
  }
});

test("o nome oficial aparece nas superfícies do jogo e no instalador", async () => {
  const pages = ["index.html", "portal.html", "public-portal/portal.html", "account.html",
    "admin.html", "alliance.html", "apoie.html", "arena.html", "beta-access.html",
    "equipment-ui.html", "events.html", "kingdom.html", "market.html", "offline.html", "world.html"];
  for (const page of pages) {
    const title = (await read(page)).match(/<title>([^<]*)<\/title>/)?.[1];
    assert.match(title ?? "", /Clash of Izzy/, page);
    assert.doesNotMatch(title, /GOAT 23|Eldoria/i, page);
  }
  const manifest = JSON.parse(await read("manifest.json"));
  assert.equal(manifest.name, "Clash of Izzy Oficial");
  assert.equal(manifest.short_name, "Clash of Izzy Oficial");
  const gradle = await read("android-sideload/app/build.gradle");
  const labels = [...gradle.matchAll(/appLabel:\s*'([^']+)'/g)].map(match => match[1]);
  assert.ok(labels.length > 0);
  assert.ok(labels.every(label => label === "Clash of Izzy Oficial"));
});

test("a vitrine usa o nome oficial sem trocar as chaves já gravadas", () => {
  const legacyKeys = VIP_HEROES.filter(hero => hero.key.startsWith("eldoria_"));
  assert.ok(legacyKeys.length > 0);
  for (const hero of legacyKeys) assert.equal(hero.pantheon, "Clash of Izzy", hero.key);
  assert.equal(VIP_SALES_LOCK.enabled, false);
});

test("Arena usa a marca nova para os pacotes sem alterar as chaves de pedidos", async () => {
  const arena = await read("arena.html");
  const source = arena.match(/function catalogDisplayName\(name\)\{[\s\S]*?\n\}/)?.[0];
  assert.ok(source);
  const display = runInNewContext(source + "\ncatalogDisplayName");
  const original = [...DAILY_PACKAGES.map(pack => pack.name), MASTER_PACK_NAME];
  const expected = ["Inicial", "Diário", "Premium Diário", "Master"].map(
    suffix => "Pacote " + suffix + " do Clash of Izzy");
  assert.deepEqual(original.map(display), expected);
  for (const key of original) assert.match(key, / de Eldoria$/);
  assert.equal(display("Skin de castelo"), "Skin de castelo");
  assert.match(arena, /title\.textContent=catalogDisplayName\(pack\.name\)/);
  assert.match(arena, /label\.textContent=.*catalogDisplayName\(item\.name\)/);
  assert.match(arena, /requestOfficialPurchase\(item,item\.productKind,b\)/);
});


test("diretrizes vigentes descontinuam campanhas e regras conflitantes", async () => {
  const current = await read("docs/DECISOES_CLASH_OF_IZZY.md");
  assert.match(current, /Um único mundo compartilhado, um único trono/);
  assert.match(current, /(?:sem quantidade mínima|sem mínimo) de jogadores/i);
  assert.match(current, /estabilidade (?:do servidor durante )?24 horas|24 horas de estabilidade/i);
  assert.doesNotMatch(current, /900 jogadores simultâneos durante 24 horas/i);
  const qualification = await read("docs/qualification-release-20261208.md");
  assert.match(qualification, /24 horas em Preview isolado/);
  assert.match(qualification, /sem mínimo de jogadores cadastrados, conectados ou simultâneos/);
  assert.match(qualification, /900 CCU é opcional e não entra na liberação/);
  assert.match(qualification, /lacuna maior que 5 minutos/);
  assert.match(await read("docs/ORGANIZACAO_INTERNA_CLASH_OF_IZZY.md"), /24h de estabilidade sem mínimo de jogadores/);
  assert.doesNotMatch(current, /GOAT 23|Clash of Eldoria|Clash of Ozzy/i);
  assert.match(await read("docs/ABERTURA_DE_MAPAS_700_1000.md"), /DESCONTINUADA COMO POLÍTICA DE LANÇAMENTO/);
  await assert.rejects(read("docs/GOAT23_DECISOES.md"), {code:"ENOENT"});
});

test("site de download: nome oficial, botão sem href falso e links oficiais", async () => {
  for (const page of ["index.html", "portal.html", "public-portal/portal.html"]) {
    const html = await read(page);
    assert.equal(html.match(/<title>([^<]*)<\/title>/)[1], "Clash of Izzy Oficial", page);
    assert.match(html, /<h1>Clash of Izzy Oficial<\/h1>/, page);
    assert.doesNotMatch(html, /GOAT ?23|com\.goat|assets\/(?:king|worldmap|city|hero)\.webp/i, page);
    // Botão presente, aguardando o APK oficial: sem href até a release validada.
    assert.match(html, /<a class="download-btn" id="download-apk" aria-disabled="true" tabindex="-1">Baixar APK Android<\/a>/, page);
    assert.match(html, /O APK oficial ainda não está disponível\./, page);
    assert.doesNotMatch(html, /Jogar no navegador|kingdom\.html|chatgpt|inteligência artificial/i, page);
    assert.doesNotMatch(html, /Jogo ativo apenas no APK Android|compras diretas/i, page);
    assert.match(html, /id="whatsapp-compras" href="https:\/\/wa\.me\/5547996531437\?text=[^"]+"/, page);
    assert.match(html, /Não há vendas nem cobranças nesta página\./, page);
    // Artes oficiais izzy-* (sem texto de marca antiga) e alt com nome oficial.
    assert.match(html, /assets\/art\/izzy-banner-site-oficial\.webp/, page);
    assert.match(html, /alt="Clash of Izzy Oficial: castelo dourado ao amanhecer, com heróis e um dragão sobre o reino\."/, page);
  }
});
