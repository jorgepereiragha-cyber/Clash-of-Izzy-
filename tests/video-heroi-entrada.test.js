import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

// Abertura com o vídeo do herói (arte própria do Rovan) e o nome oficial
// sobre o vídeo, no padrão de grande jogo — sem travar login nem jogo.
test("entrada: vídeo próprio, nome oficial sobre o vídeo e botão Pular", async () => {
  const kingdom = await read("kingdom.html");
  assert.match(kingdom, /id="coiHeroEntrada"/);
  assert.match(kingdom, /izzy-rovan-brasaferro-animado\.mp4" poster="\/assets\/art\/heroes\/izzy-rovan-brasaferro\.webp" autoplay muted playsinline/);
  assert.match(kingdom, /coi-hero-entrada-copy"><h1>Clash of Izzy Oficial<\/h1>/);
  assert.match(kingdom, /data-hero-entrada-pular>Pular</);
  assert.match(kingdom, /hero-entrada-video\.css/);
  assert.match(kingdom, /hero-entrada-video\.js" defer/);
  const info = await stat(new URL("../assets/art/heroes/izzy-rovan-brasaferro-animado.mp4", import.meta.url));
  assert.ok(info.size < 500_000, "vídeo leve: " + info.size);
});

test("entrada nunca trava: pular, teto de tempo, fallback estático e 1x por sessão", async () => {
  const js = await read("scripts/hero-entrada-video.js");
  assert.match(js, /MAX_MS = 6500/);
  assert.match(js, /sessionStorage/);
  assert.match(js, /prefers-reduced-motion/);
  assert.match(js, /saveData/);
  assert.match(js, /addEventListener\("ended", close\)/);
  assert.match(js, /addEventListener\("error"/);
  assert.match(js, /coi-hero-entrada--estatica/);
  assert.match(js, /Escape/);
  const css = await read("styles/hero-entrada-video.css");
  assert.match(css, /#coiHeroEntrada\{position:fixed;inset:0;z-index:90/);
  assert.match(css, /object-fit:cover/);
  assert.match(css, /prefers-reduced-motion/);
});

test("vídeo fora do precache; script/css no opcional e cache acima de v155", async () => {
  const sw = await read("sw.js");
  const version = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(version >= 156, "cache v" + version);
  assert.ok(!sw.includes("izzy-rovan-brasaferro-animado.mp4"), "vídeo sob demanda, fora do shell essencial");
  assert.ok(sw.includes('"/styles/hero-entrada-video.css"'));
  assert.ok(sw.includes('"/scripts/hero-entrada-video.js"'));
  const required = sw.match(/const required = \[(.*?)\];/s)[1];
  assert.ok(!required.includes("hero-entrada"), "fora do shell essencial");
});
