import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");

test("um Worker, um D1 de producao e um PWA canonicos", () => {
  const wrangler = JSON.parse(read("wrangler.jsonc"));
  const pkg = JSON.parse(read("package.json"));
  assert.equal(wrangler.main, "worker.js");
  assert.equal(wrangler.d1_databases?.length, 1);
  assert.equal(wrangler.d1_databases[0].binding, "DB");
  assert.equal(wrangler.d1_databases[0].migrations_dir, "migrations");
  // Canonical Worker remains in wrangler.jsonc, but deployment must pass the
  // protected manual workflow instead of an unguarded npm production alias.
  assert.equal(pkg.scripts.deploy, "node scripts/block-direct-production-operation.mjs deploy");
  const workerWorkflow = read(".github/workflows/deploy-worker-only.yml");
  assert.match(workerWorkflow, /^\s*npx wrangler --config wrangler\.jsonc deploy --var "ELDORIA_RELEASE_SHA:\$GITHUB_SHA"\s*$/m);
  assert.match(workerWorkflow, /confirm_production == true/);
  for (const path of ["worker.js", "city-layout-rules.js", "sw.js", "manifest.json", "kingdom.html"]) {
    assert.ok(existsSync(new URL(path, root)), "Artefato existente ausente: " + path);
  }
  for (const path of ["src/index.js", "wrangler.toml", "public/sw.js", "public/manifest.json"]) {
    assert.equal(existsSync(new URL(path, root)), false,
      "Arquitetura paralela detectada: " + path + " (integrar ao arquivo canonico)");
  }
});

test("migracoes novas possuem numeracao exclusiva sem renumerar historico D1", () => {
  // Numeracoes repetidas ate 0036 sao legado ja versionado: NUNCA renomear/apagar
  // migracoes potencialmente aplicadas. Conferir apenas inclusoes novas.
  // Excecao auditada (DV-10, 08/12/2026): o prefixo 0054 e compartilhado por
  // exatamente dois arquivos, ambos registrados no D1 pelo nome completo
  // (0054_civilizations.sql, aplicado na producao em 2026-12-06, e
  // 0054_hero_summon_pity.sql, da candidata). Nenhum dos dois pode ser
  // renomeado sem quebrar o ledger; qualquer terceiro arquivo 0054 continua
  // sendo rejeitado.
  const AUDITED_DUPLICATE_VERSIONS = new Map([
    [54, ["0054_civilizations.sql", "0054_hero_summon_pity.sql"]],
  ]);
  const filenames = readdirSync(new URL("migrations/", root))
    .filter(filename => /^\d{4}_.+\.sql$/.test(filename));
  const seen = new Map();
  for (const filename of filenames) {
    const version = Number(filename.slice(0, 4));
    if (version < 37) continue;
    if (seen.has(version)) {
      const audited = AUDITED_DUPLICATE_VERSIONS.get(version);
      const pair = [seen.get(version), filename].sort();
      assert.deepEqual(pair, audited,
        "Versao D1 duplicada: " + filename + " e " + seen.get(version));
      continue;
    }
    seen.set(version, filename);
  }
  assert.equal(seen.get(39), "0039_support_orders.sql");
  assert.equal(seen.get(40), "0040_support_packages.sql");
});

test("apoio sem recompensa nao recria checkout nem inventario de pacotes", () => {
  const orders = read("migrations/0039_support_orders.sql");
  const packages = read("migrations/0040_support_packages.sql");
  assert.match(orders, /CREATE TABLE IF NOT EXISTS support_orders/);
  assert.doesNotMatch(orders, /CREATE TABLE[^;]*vip_packages/i);
  assert.match(packages, /INSERT OR IGNORE INTO vip_packages/);
  assert.doesNotMatch(packages, /CREATE TABLE/);
});
