import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Transitional inventory only; entries are not an endorsement or an excuse to keep them.
// Remove exceptions after each reviewed migration. Never add an old product to the active tree.
const accepted = {
  "operacao": [
    ".github/scripts/goat23-maintenance-evidence.mjs",
    ".github/scripts/goat23-preview-maintenance-entry.mjs",
    ".github/scripts/goat23-preview-maintenance-runner.mjs",
    ".github/workflows/eldoria-4x-code-only-promotion.yml",
    ".github/workflows/eldoria-canonical-relocation-readonly.yml",
    ".github/workflows/eldoria-d1-preview-atomicity.yml",
    ".github/workflows/eldoria-visual-realtime-ci.yml",
    ".github/workflows/goat23-dependency-audit.yml",
    ".github/workflows/goat23-visual-evidence.yml"
  ],
  "assets": [
    "assets/art/eldoria/hud.svg",
    "assets/art/eldoria/legendary-forge.svg",
    "assets/art/eldoria/monsters.svg",
    "assets/art/events/siege-of-eldoria.svg"
  ],
  "documentacao": [
    "docs/ELDORIA_ENTITY_ART_ATLAS.md",
    "docs/ELDORIA_GO_NO_GO_300.md",
    "docs/ELDORIA_NATIVE_ENTRY_INTEGRATION.md",
    "docs/GOAT23_DEPLOY_MAINTENANCE.md",
    "docs/INTEGRACAO_SETE_ETAPAS_ELDORIA.md",
    "docs/MARCO_VALIDACAO_DEPLOY_ELDORIA.md",
    "docs/REALTIME_ELDORIA.md",
    "docs/goat23-direcao-visual-mapa-e-forja.md"
  ],
  "regressoes": [
    "tests/goat23-bestiary-forge.test.js",
    "tests/goat23-castle-silhouette.test.js",
    "tests/goat23-maintenance-evidence.test.mjs",
    "tests/goat23-map-authoritative-home.test.js",
    "tests/goat23-prestige-presentation.test.js",
    "tests/goat23-retratos.test.js"
  ]
};
const root = fileURLToPath(new URL("../", import.meta.url));
const known = new Set(Object.values(accepted).flat());
const obsoleteName = /eldoria|goat23|ozzy/i;
const roots = [".github","assets","docs","scripts","styles","tests","android","android-sideload","engine","public-portal","beta","integration","migrations"];
const ignored = new Set([".git","node_modules","build",".gradle",".wrangler","test-results","playwright-report"]);
function* walk(dir) {
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    if (ignored.has(entry.name)) continue;
    const full=join(dir,entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield relative(root,full).split(sep).join("/");
  }
}
test("no new retired project paths are permitted in the active source tree", () => {
  const top = readdirSync(root,{withFileTypes:true}).filter(e=>e.isFile()).map(e=>e.name);
  const paths = [...top,...roots.flatMap(dir=>[...walk(join(root,dir))])];
  const unclassified=paths.filter(path=>obsoleteName.test(path)&&!known.has(path));
  assert.deepEqual(unclassified,[], "Migrate or remove new retired-name paths; do not add exceptions automatically");
});

test("renamed visual records and brand regression suites cannot reappear at retired paths", () => {
  const moves = {
  "docs/DIRECAO_VISUAL_ELDORIA.md": "docs/DIRECAO_VISUAL_CLASH_OF_IZZY.md",
  "docs/ELDORIA_WORLD_TERRAIN.md": "docs/TERRENO_MUNDO_CLASH_OF_IZZY.md",
  "tests/eldoria-public-brand.test.js": "tests/public-brand.test.js",
  "tests/goat23-visible-identity.test.js": "tests/visible-identity.test.js"
};
  for (const [from,to] of Object.entries(moves)) {
    assert.throws(()=>readFileSync(join(root,from)), {code:"ENOENT"}, from);
    assert.ok(readFileSync(join(root,to)).length>0,to);
  }
  // Operational invocations must use the renamed test files, if invoked explicitly.
  for (const path of walk(join(root,".github"))) {
    if (!/\.(?:ya?ml|mjs|js|sh|py)$/.test(path)) continue;
    const content=readFileSync(join(root,path),"utf8");
    for (const from of Object.keys(moves).filter(p=>p.startsWith("tests/"))) {
      assert.ok(!content.includes(from),path+" references a retired test path: "+from);
    }
  }
});

test("active game screens and offline shell use the current client paths", () => {
  const read = path => readFileSync(join(root, path), "utf8");
  const pages = ["kingdom.html", "world.html", "equipment-ui.html", "events.html", "market.html"];
  for (const path of [...pages, "world-map.js", "sw.js"]) {
    const content = read(path);
    assert.doesNotMatch(content, /(?:\/scripts\/eldoria-realtime-client|\/(?:scripts|styles)\/goat23-|\beldoriaPresence\b|\bgoat23(?:Entrada|HeroCards|DragonCards)\b)/i, path);
    for (const [, asset] of content.matchAll(/["'](?:\/|\.\/)((?:scripts|styles)\/(?:izzy-[\w-]+|realtime-client)\.(?:js|css))["']/g)) {
      assert.ok(read(asset).length > 0, path + " requires " + asset);
    }
  }
  for (const path of ["kingdom.html", "world.html", "scripts/realtime-client.js"]) {
    assert.match(read(path), /\bizzyPresence\b/, path);
  }
  assert.match(read("sw.js"), /"\/scripts\/realtime-client\.js"/);
  assert.match(read("sw.js"), /"\/styles\/izzy-game-art\.css"/);
  // The persisted multiplayer protocol is deliberately not part of this rename.
  assert.match(read("scripts/realtime-client.js"), /"\/api\/realtime\/eldoria\/ticket"/);
  assert.match(read("scripts/realtime-client.js"), /"coi-eldoria"/);
});
