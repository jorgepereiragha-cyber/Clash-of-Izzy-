import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

test("auditoria de falhas: regressoes web e splash robusta", () => {
  const kingdom = read("kingdom.html");
  assert.ok(kingdom.includes('<script defer src="/scripts/skin-art.js"></script>'));

  const goat = read("scripts/goat23-novo-jogador.js");
  assert.ok(goat.includes('sessionStorage.getItem("coi_game_token")'));
  assert.ok(goat.includes("new AbortController()"));
  assert.ok(goat.includes("15000"));
  assert.ok(goat.includes("signal:controller.signal"));
  assert.ok(goat.includes("Array.isArray(welcome.stages)"));
  assert.ok(goat.includes('typeof founder.remaining==="number"'));
  assert.ok(goat.includes('addEventListener("coi:kingdom-render"'));
  assert.ok(goat.includes("!box.hasChildNodes()"));

  const hero = read("scripts/hero-entrada-video.js");
  assert.ok(hero.includes('root.addEventListener("click", close)'));
  assert.ok(!hero.includes("event.target === root"));

  const pwa = read("scripts/pwa-runtime.js");
  assert.ok(pwa.includes("navigator.onLine"));
  assert.ok(pwa.includes('status.dataset.kind === "offline"'));

  const sw = read("sw.js");
  assert.ok(sw.includes('const CACHE_NAME="clash-of-izzy-shell-v205";'));
  assert.ok(!sw.includes('const CACHE_NAME="clash-of-izzy-shell-v202";'));
  assert.ok(!sw.includes("izzy-capital-eldoria.webp"));
  assert.ok(!sw.includes("izzy-mapa-mundo-soberano.webp"));
  assert.ok(sw.includes("izzy-mapa-mundo-pintado-grande.webp"));

  const main = read("android-sideload/app/src/main/java/com/clashofizzy/android/MainActivity.java");
  assert.ok(main.includes("STARTUP_TIMEOUT_MS = 10_000L"));
  assert.ok(main.includes("private void revealStartup()"));
  assert.ok(main.includes("startupRevealed"));
  assert.ok(main.includes("newProgress >= 100"));
  assert.ok(main.includes("loadingPanel.setOnClickListener"));
  assert.ok(main.includes("splashArt.setOnClickListener"));
  assert.ok(main.includes("versionSeal"));
  assert.ok(main.includes("BuildConfig.VERSION_NAME"));
  assert.ok(main.includes("if (pendingLoadTimeout != null) return;"));
  assert.ok(!main.includes("requestId != navigationGeneration"));
  assert.ok(!main.includes("url.equals(view.getUrl())"));
});
