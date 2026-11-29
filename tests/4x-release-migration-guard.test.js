import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";

test("P1-P8 migration 0043 has only one approved canonical file", async () => {
  const names = (await readdir(new URL("../migrations/", import.meta.url)))
    .filter(name => /^0043_.*\.sql$/.test(name));

  // The legacy main intentionally contains some distinct 0002/0004/0012
  // migrations. Do not reject all duplicate numeric prefixes globally.
  assert.ok(
    names.length <= 1,
    "Multiple migrations with prefix 0043 can apply conflicting catalog corrections: " + names.join(", ")
  );

  assert.doesNotMatch(names.join(","), /0043_align_level_pack_catalog\.sql/,
    "Unconditional catalog update from stale PR #238 must not reach main");

  if (names.length === 1) {
    assert.equal(names[0], "0043_fix_vip_catalog.sql",
      "Change this release gate only after commercial and D1 Preview approval");
    const sql = await readFile(new URL("../migrations/" + names[0], import.meta.url), "utf8");
    assert.doesNotMatch(sql, /INSERT\s+OR\s+REPLACE/i);
    const statements = sql.replace(/^\s*--.*$/gm, "").split(";").map(s => s.trim()).filter(s => /^UPDATE\s+vip_packages\b/i.test(s));
    assert.equal(statements.length, 5);
    for (const stmt of statements) {
      assert.match(stmt, /WHERE\s+name='[^']+'\s+AND\s+ROUND\(price_brl\*100\)=\d+\s+AND\s+gems=\d+\s+AND\s+NOT EXISTS\s*\(\s*SELECT 1\s+FROM purchase_requests r\s+WHERE r\.product_kind='vip_package'\s+AND r\.product_id=vip_packages\.id\s+AND r\.status='pending'\s*\)\s*$/i,
        "catalog corrective UPDATE must guard legacy price, gems and pending payment orders");
    }
  }
});

test("migration prefix collisions are limited to the audited legacy filenames", async () => {
  const names = (await readdir(new URL("../migrations/", import.meta.url))).filter(name => /^\d{4}_.*\.sql$/.test(name));
  const legacy = new Map([
    ["0002", ["0002_seed_catalog.sql", "0002_world.sql"]],
    ["0004", ["0004_alliance_social.sql", "0004_castle_prestige.sql", "0004_mage_unit.sql"]],
    ["0012", ["0012_game_search.sql", "0012_mercadopago_payment_link.sql"]]
  ]);
  const groups = new Map();
  for (const name of names) {
    const prefix = name.slice(0, 4);
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix).push(name);
  }
  for (const [prefix, files] of groups) {
    if (files.length > 1) assert.deepEqual(files.sort(), (legacy.get(prefix) || []).slice().sort(), "Unexpected migration prefix collision: " + prefix);
  }
  assert.ok(!names.includes("0053_civilization_selection.sql"), "0053 is reserved for expedition overflow");
  assert.ok(names.includes("0054_civilization_selection.sql"), "Civilization selection must use 0054");
});
