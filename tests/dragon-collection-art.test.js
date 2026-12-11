import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path, encoding) => readFile(new URL("../" + path, import.meta.url), encoding);

test("coleção de dragões carrega arte responsiva sem aumentar o cache inicial", async () => {
  const html = await read("kingdom.html", "utf8");
  const panel = html.match(/<section class="panel" id="coiDragonPanel">[\s\S]*?<\/section>/)?.[0];
  assert.ok(panel);
  const art = panel.match(/<img class="coi-dragon-collection-art"[^>]+>/)?.[0];
  assert.ok(art);
  assert.match(art, /loading="lazy"/);
  assert.match(art, /alt=""/);
  assert.match(panel, /id="dragonCollection"/);
  const sw = await read("sw.js", "utf8");
  assert.doesNotMatch(sw, /izzy-dragoes-do-reino-/);
  for (const [width, budget] of [[480, 45_000], [960, 150_000]]) {
    const path = "assets/art/dragons/izzy-dragoes-do-reino-" + width + ".webp";
    const data = await read(path);
    assert.ok(art.includes("/" + path + " " + width + "w"));
    assert.equal(data.toString("ascii", 0, 4), "RIFF");
    assert.equal(data.toString("ascii", 8, 12), "WEBP");
    assert.ok(data.length <= budget);
  }
});
