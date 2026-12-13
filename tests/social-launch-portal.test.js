import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("official and isolated portal display exactly the same social launch metadata", () => {
  const portal=read("portal.html");
  assert.equal(portal,read("public-portal/portal.html"));
  assert.match(portal,/og:url/);
  assert.match(portal,/twitter:card/);
  assert.match(portal,/rel="canonical"/);
  assert.match(portal,/og:image/);
  assert.match(portal,/<meta property="og:description" content="[^"]*Consulte a disponibilidade do APK oficial\./);
  assert.match(portal,/<meta name="twitter:description" content="[^"]*Consulte a disponibilidade do APK oficial\./);
  assert.doesNotMatch(portal,/jogo ativo apenas|compras diretas/i);
});
test("minimal portal preserves sharing metadata without visible social menus or payment links",()=>{
 const portal=read("public-portal/portal.html");
 assert.doesNotMatch(portal,/id="(?:share-portal|share-whatsapp|share-facebook|copy-portal)"|<details|id="play-browser"|kingdom\.html/);
 assert.match(portal,/id="download-apk" aria-disabled="true"/);
 assert.doesNotMatch(portal,/id="download-invite"|findInviteApk|invite-checksum/);
 assert.doesNotMatch(portal,/NUBANK_PIX_KEY|MP_ACCESS_TOKEN|paymentReference/);
 assert.match(portal,/og:image/);
});

test("official landing and both portal copies use only the official browser title", () => {
  for (const path of ["index.html", "portal.html", "public-portal/portal.html"]) {
    const html = read(path);
    assert.deepEqual([...html.matchAll(/<title>([^<]*)<\/title>/gi)].map(match => match[1]), ["Clash of Izzy Oficial"], path);
    assert.match(html, /<meta property="og:title" content="Clash of Izzy Oficial">/);
    assert.match(html, /<meta name="twitter:title" content="Clash of Izzy Oficial">/);
  }
});
