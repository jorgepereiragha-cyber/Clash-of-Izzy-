import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { auditPreview, canonicalHistory, normalizeToken } from "../scripts/check-d1-preview-readonly.mjs";

const migrationFiles = await readdir(new URL("../migrations", import.meta.url));
const expected = canonicalHistory(migrationFiles);
const requiredTables = ["players","daily_reward_claims","onboarding_bonus_claims","support_orders","kingdom_buildings","kingdoms","army_units","marches","resource_nodes","resource_ledger","intermediate_resources","city_defenses","kingdom_progression","progression_xp_ledger","city_special_buildings","world_monsters","resource_expeditions"];
const sqlResponses = (opts = {}) => ({
  "SELECT name FROM d1_migrations ORDER BY id":
    (opts.history || expected).map(name => ({name})),
  "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('players','daily_reward_claims','onboarding_bonus_claims','support_orders','kingdom_buildings','kingdoms','army_units','marches','resource_nodes','resource_ledger','intermediate_resources','city_defenses','kingdom_progression','progression_xp_ledger','city_special_buildings','world_monsters','resource_expeditions')":
    (opts.tables || requiredTables).map(name => ({name})),
  "SELECT COUNT(*) AS n FROM players":
    [{n:opts.players ?? 0}]
});
const mock = (opts = {}) => {
  const queries = [];
  const rows = sqlResponses(opts);
  const fetchImpl = async (url, request) => {
    assert.match(url, /\/d1\/database\/6674c0ac-3636-4e57-bff8-23cf60ab9637\/query$/);
    assert.equal(request.method, "POST");
    const {sql} = JSON.parse(request.body);
    assert.ok(Object.hasOwn(rows,sql), "Unexpected SQL: " + sql);
    assert.match(sql,/^SELECT /);
    queries.push(sql);
    return new Response(JSON.stringify({success:true,result:[{results:rows[sql]}]}),
      {status:200,headers:{"Content-Type":"application/json"}});
  };
  return {fetchImpl, queries};
};
const check = opts => {
  const fx = mock(opts);
  return auditPreview({fetchImpl:fx.fetchImpl,token:"Bearer audit-example",accountId:"a".repeat(32),
    migrationFiles}).then(result => ({...result,queries:fx.queries}));
};

test("D1 Preview audit does not modify production, and requires all migrations through the candidate and zero players", async () => {
  const data = await check();
  assert.equal(data.safeToReview4XPreviewSmoke,true);
  assert.equal(data.latestMigration,expected.at(-1));
  assert.equal(data.expectedMigrationCount,expected.length);
  assert.ok(expected.includes("0051_resource_expeditions.sql"));
  assert.equal(data.playerCount,0);
  assert.equal(data.productionAccess,false);
  assert.equal(data.productionWrites,0);
  assert.equal(data.queries.length,3);
  assert.equal(data.queries.every(q=>q.startsWith("SELECT ")),true);
});

test("D1 Preview audit blocks absent schema, stale history, expedition schema and real players", async () => {
  const without0041=expected.filter(name=>name!=="0041_4x_industries_defenses_progression.sql");
  for(const opts of [
    {history:without0041},
    {history:expected.filter(name=>Number(name.slice(0,4))<=41)},
    {history:expected.concat(["9999_unexpected.sql"])},
    {history:[...expected.slice(0,-2),expected.at(-1),expected.at(-2)]},
    {history:expected.concat(["0042_level_packs_p1_p8.sql"])},
    {history:expected.concat(["0054_civilizations.sql"])},
    {history:expected.concat(["0055_mailbox_hunt_loot.sql"])},
    {history:expected.concat([expected[0]])},
    {history:expected.filter(name=>name!=="0057_hero_equipment_slots.sql")},
    {tables:requiredTables.filter(name=>name!=="resource_expeditions")},
    {tables:requiredTables.filter(name=>name!=="world_monsters")},
    {history:expected.slice(0,-1).concat(["unexpected.sql"])},
    {tables:requiredTables.filter(name=>name!=="support_orders")},
    {players:1},
    {players:"0"},
    {players:-1},
  ]) {
    const result=await check(opts);
    assert.equal(result.safeToReview4XPreviewSmoke,false,JSON.stringify(opts));
  }
});

test("D1 Preview audit rejects bad credentials and malformed API responses",async()=>{
  assert.throws(()=>normalizeToken("a b"));
  await assert.rejects(()=>auditPreview({fetchImpl:async()=>new Response("unauthorized",{status:401}),
    token:"token",accountId:"bad",migrationFiles}),/account id/);
  await assert.rejects(()=>auditPreview({fetchImpl:async()=>new Response("denied",{status:403}),
    token:"token",accountId:"a".repeat(32),migrationFiles}),/HTTP 403/);
});

test("D1 Preview workflow cannot deploy or apply production SQL",async()=>{
  const yaml = await readFile(new URL("../.github/workflows/d1-preview-readonly-health.yml",import.meta.url),"utf8");
  assert.match(yaml,/workflow_dispatch:/);
  assert.match(yaml,/branches: \[main\]/);
  assert.match(yaml,/node scripts\/check-d1-preview-readonly\.mjs/);
  assert.doesNotMatch(yaml,/d1 migrations apply|wrangler\s+deploy|time-travel restore/);
});

test("historical shared migration numbers are accepted only for the exact existing filenames",()=>{
  assert.deepEqual(canonicalHistory([...migrationFiles].reverse()),expected);
  assert.throws(()=>canonicalHistory([...migrationFiles,"0051_collision.sql"]),/Unexpected duplicate migration number/);
  assert.throws(()=>canonicalHistory([...migrationFiles,"0002_collision.sql"]),/Unexpected duplicate migration number/);
  assert.throws(()=>canonicalHistory([...migrationFiles,"0002_world.sql"]),/Duplicate migration filename/);
  assert.throws(()=>canonicalHistory(migrationFiles.filter(n=>n!=="0002_world.sql")),/Missing historical migration files/);
});

test("candidate audit follows the isolated Preview profile, not the complete repo catalog", async () => {
  for (const name of ["0042_level_packs_p1_p8.sql","0043_fix_vip_catalog.sql",
    "0044_reconcile_level_packs.sql","0054_civilizations.sql","0055_mailbox_hunt_loot.sql"]) {
    assert.ok(migrationFiles.includes(name));
    assert.ok(!expected.includes(name));
  }
  const anchor = expected.indexOf("0053_resource_expedition_overflow.sql");
  assert.equal(expected[anchor+1],"0057_hero_equipment_slots.sql");
  assert.equal(expected[anchor+2],"0054_hero_summon_pity.sql");
  assert.equal(expected.length,migrationFiles.filter(n=>/^\d{4}_.+\.sql$/.test(n)).length-5);
  const baseline = expected.slice(0,anchor+2);
  const data = await check({history:baseline});
  assert.equal(data.safeToReview4XPreviewSmoke,false);
  assert.equal(data.missingMigrationFilenames.length,expected.length-baseline.length);
  const legacyOrder = [...expected];
  [legacyOrder[0],legacyOrder[1]] = [legacyOrder[1],legacyOrder[0]];
  assert.equal((await check({history:legacyOrder})).safeToReview4XPreviewSmoke,true);
  assert.throws(()=>canonicalHistory([...migrationFiles,"9999_unreviewed.sql"]),/Unreviewed Preview/);
  assert.throws(()=>canonicalHistory([...migrationFiles,"0068_unreviewed.sql"]),/Unexpected duplicate migration number: 0068/);
  assert.throws(()=>canonicalHistory(migrationFiles.filter(n=>n!=="0057_hero_equipment_slots.sql")),/Missing reviewed Preview source/);
});
