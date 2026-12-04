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
  assert.match(portal,/Portal oficial de download para Android/);
  assert.match(portal,/rel="canonical" href="https:\/\/clash-of-izzy-portal\.jorgepereiragha\.workers\.dev\/portal"/);
});
test("minimal portal preserves sharing metadata without visible social menus or payment links",()=>{
 const portal=read("public-portal/portal.html");
 assert.doesNotMatch(portal,/id="(?:share-portal|share-whatsapp|share-facebook|copy-portal)"|<details|id="play-browser"|kingdom\.html/);
 assert.match(portal,/id="download-apk" aria-disabled="true"/);
 assert.doesNotMatch(portal,/id="download-invite"|findInviteApk|invite-checksum/);
 assert.doesNotMatch(portal,/NUBANK_PIX_KEY|MP_ACCESS_TOKEN|paymentReference/);
 assert.match(portal,/og:image/);
});
