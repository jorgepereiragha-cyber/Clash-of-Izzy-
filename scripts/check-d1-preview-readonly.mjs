// Read-only Cloudflare D1 Preview readiness audit.
// Only three whitelisted SELECT queries are sent. Never dump player records.
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const PREVIEW_ID = "6674c0ac-3636-4e57-bff8-23cf60ab9637";
const PROD_ID = "7e63af59-d9ff-4159-a9cf-b02e35b92605";
const SQL = Object.freeze({
  history: "SELECT name FROM d1_migrations ORDER BY id",
  tables: "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('players','daily_reward_claims','onboarding_bonus_claims','support_orders','kingdom_buildings','kingdoms','army_units','marches','resource_nodes','resource_ledger','intermediate_resources','city_defenses','kingdom_progression','progression_xp_ledger','city_special_buildings','world_monsters','resource_expeditions')",
  count: "SELECT COUNT(*) AS n FROM players"
});
export function normalizeToken(value) {
  let token = String(value || "").trim();
  if (token.toLowerCase().startsWith("bearer ")) token = token.slice(7).trim();
  if (token.length > 1 && token[0] === token[token.length - 1] && ["'", '"'].includes(token[0]))
    token = token.slice(1, -1).trim();
  if (!token || /\s/.test(token)) throw new Error("Cloudflare token unavailable.");
  return token;
}
const PREVIEW_EXCLUDED = new Set([
  "0042_level_packs_p1_p8.sql", "0043_fix_vip_catalog.sql", "0044_reconcile_level_packs.sql",
  "0054_civilizations.sql", "0055_mailbox_hunt_loot.sql"
]);
const PREVIEW_EXTENSION = "0057_hero_equipment_slots.sql";
const FREE_TAIL = [
  "0047_special_city_buildings.sql", "0048_world_monsters.sql",
  "0049_monster_hunt_progress.sql", "0050_monster_hunt_marches.sql",
  "0051_resource_expeditions.sql", "0052_resource_expedition_return_due_index.sql",
  "0053_resource_expedition_overflow.sql"
];
const CANDIDATE = [
  "0054_hero_summon_pity.sql", "0058_christmas_event.sql", "0059_monster_levels_30.sql",
  "0060_new_player_founder.sql", "0061_vip_promotion_50.sql", "0062_troop_tiers_t11_t19.sql",
  "0064_founder_eligibility_start.sql", "0065_march_scheduler_retry.sql",
  "0066_monster_hunt_ladder_checks.sql", "0067_map_exploration_claims.sql",
  "0068_hero_occupancy.sql", "0069_hero_summon_idempotency.sql", "0070_march_hero_snapshot.sql",
  "0071_store_reversals_age_gate.sql", "0072_alliance_chat_reports.sql",
  "0073_mail_gifts_activation_codes.sql"
];
const sameOrder = (a,b) => a.length === b.length && a.every((name,index) => name === b[index]);
const sameSet = (a,b) => a.length === b.length && new Set(a).size === a.length &&
  a.every(name => b.includes(name));
export function canonicalHistory(files) {
  const expected = files.filter(n => /^\d{4}_.+\.sql$/.test(n)).sort();
  if (!expected.includes("0041_4x_industries_defenses_progression.sql")) throw new Error("Missing 0041 SQL source.");
  if (!expected.includes("0051_resource_expeditions.sql")) throw new Error("Missing 0051 SQL source.");
  if (new Set(expected).size !== expected.length) throw new Error("Duplicate migration filename.");
  // Historical filenames already applied by Wrangler cannot be renamed.
  // Permit only the exact legacy groups observed in the successful local migration run.
  // Audited addition (DV-10, 08/12/2026): prefix 0054 is shared by exactly two
  // files, both recorded in D1 by full filename — 0054_civilizations.sql
  // (applied to production D1 2026-12-06, recovered from the live schema) and
  // 0054_hero_summon_pity.sql (candidate). Neither can be renamed without
  // breaking the ledger.
  const legacy = new Map([
    ["0002", ["0002_seed_catalog.sql","0002_world.sql"]],
    ["0004", ["0004_alliance_social.sql","0004_castle_prestige.sql","0004_mage_unit.sql"]],
    ["0012", ["0012_game_search.sql","0012_mercadopago_payment_link.sql"]],
    ["0054", ["0054_civilizations.sql","0054_hero_summon_pity.sql"]]
  ]);
  const groups = new Map();
  for (const name of expected) {
    const number = name.slice(0,4);
    if (!groups.has(number)) groups.set(number, []);
    groups.get(number).push(name);
  }
  for (const [number, names] of groups) {
    if (names.length > 1 && JSON.stringify(names) !== JSON.stringify(legacy.get(number))) {
      throw new Error("Unexpected duplicate migration number: " + number);
    }
  }
  for (const [number, names] of legacy) {
    if (JSON.stringify(groups.get(number)) !== JSON.stringify(names)) {
      throw new Error("Missing historical migration files: " + number);
    }
  }
  // Match d1_preview_candidate_schema.py: never stage production/beta history.
  // Recovered 0057 belongs to the Preview baseline, before candidate 0054.
  if (!expected.includes(CANDIDATE[0])) return expected;
  for (const name of [...PREVIEW_EXCLUDED, PREVIEW_EXTENSION, ...FREE_TAIL]) {
    if (!expected.includes(name)) throw new Error("Missing reviewed Preview source: " + name);
  }
  const baseline = expected.filter(name => name.slice(0,4) <= "0053" && !PREVIEW_EXCLUDED.has(name));
  const candidate = expected.filter(name => name.slice(0,4) > "0053" &&
    !PREVIEW_EXCLUDED.has(name) && name !== PREVIEW_EXTENSION);
  // Reviewed candidate lengths grow one per candidate migration: 12 ends at
  // 0069 (summon idempotency), 13 ends at 0070 (march hero snapshot),
  // 14 ends at 0071 (store reversals/age gate), 15 adds 0072 (chat
  // moderation), 16 adds 0073 (mail gifts + activation codes).
  if (![7,8,9,10,11,12,13,14,15,16].includes(candidate.length) || !sameOrder(candidate,CANDIDATE.slice(0,candidate.length))) {
    throw new Error("Unreviewed Preview candidate migration profile.");
  }
  return [...baseline, PREVIEW_EXTENSION, ...candidate];
}
function matchesReviewedHistory(history, expected) {
  if (!expected.includes(CANDIDATE[0])) return sameOrder(history,expected);
  const anchor = expected.indexOf(FREE_TAIL.at(-1));
  const tail = [...FREE_TAIL, ...expected.slice(anchor+1)];
  const prefixLength = expected.length - tail.length;
  // Historical baseline order is not canonical in the live D1. Match the
  // reviewed Python gate: exact unique baseline membership and exact suffix.
  // The workflow additionally runs its full schema/FK/seed/empty-data proof.
  return sameSet(history.slice(0,prefixLength), expected.slice(0,prefixLength)) &&
    sameOrder(history.slice(prefixLength),tail);
}
export async function auditPreview({ fetchImpl, token, accountId, migrationFiles }) {
  const id = String(accountId || "").trim().replace(/^['"]|['"]$/g, "");
  if (!/^[a-fA-F0-9]{32}$/.test(id)) throw new Error("Cloudflare account id unavailable.");
  const normalized = normalizeToken(token);
  if (PREVIEW_ID === PROD_ID) throw new Error("Preview and production must be different.");
  const endpoint = "https://api.cloudflare.com/client/v4/accounts/" + id + "/d1/database/" + PREVIEW_ID + "/query";
  async function readOnly(sql) {
    if (!Object.values(SQL).includes(sql) || !sql.startsWith("SELECT ")) throw new Error("Only approved SELECT statements allowed.");
    const response = await fetchImpl(endpoint, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(20000),
      headers: { Authorization: "Bearer " + normalized, "Content-Type": "application/json" },
      body: JSON.stringify({sql})
    });
    if (!response.ok) throw new Error("Cloudflare Preview query HTTP " + response.status);
    const payload = await response.json();
    if (payload.success !== true || !Array.isArray(payload.result) ||
        !Array.isArray(payload.result[0]?.results)) throw new Error("Cloudflare Preview query response invalid.");
    return payload.result[0].results;
  }
  const history = (await readOnly(SQL.history)).map(row => row.name);
  const tables = new Set((await readOnly(SQL.tables)).map(row => row.name));
  const expected = canonicalHistory(migrationFiles);
  const historicalMissing = expected.filter(name => !history.includes(name));
  const unexpected = history.filter(name => !expected.includes(name));
  const duplicateNames = history.length !== new Set(history).size;
  const last = history.at(-1) || null;
  const required = ["players","daily_reward_claims","onboarding_bonus_claims","support_orders","kingdom_buildings","kingdoms","army_units","marches","resource_nodes","resource_ledger","intermediate_resources","city_defenses","kingdom_progression","progression_xp_ledger","city_special_buildings","world_monsters","resource_expeditions"];
  const missingTables = required.filter(name => !tables.has(name));
  let playerCount = null;
  if (tables.has("players")) {
    const rows = await readOnly(SQL.count);
    playerCount = rows.length === 1 && Number.isSafeInteger(rows[0]?.n) && rows[0].n >= 0 ? rows[0].n : null;
  }
  const ready = history.length === expected.length && historicalMissing.length === 0 &&
    unexpected.length === 0 && !duplicateNames &&
    matchesReviewedHistory(history,expected) &&
    missingTables.length === 0 && playerCount === 0;
  return {
    mode: "read-only", database: "Preview", productionAccess: false, productionWrites: 0,
    latestMigration: last, appliedCount: history.length, expectedMigrationCount: expected.length, expectedLatestMigration: expected.at(-1),
    missingMigrationFilenames: historicalMissing, unexpectedMigrationFilenames: unexpected,
    duplicateNames, missingRequiredTables: missingTables, playerCount,
    safeToReview4XPreviewSmoke: ready
  };
}
async function main() {
  const dir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "migrations");
  const files = await readdir(dir);
  const report = await auditPreview({
    fetchImpl: fetch,
    token: process.env.CLOUDFLARE_API_TOKEN,
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
    migrationFiles: files
  });
  console.log("COI_D1_PREVIEW_READONLY=" + JSON.stringify(report));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const {appendFile} = await import("node:fs/promises");
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      "## D1 Preview - somente leitura\n" +
      "- Schema de homologação completo: " + report.safeToReview4XPreviewSmoke + "\n" +
      "- Ultima migration: " + report.latestMigration + "\n" +
      "- Migrações ausentes: " + report.missingMigrationFilenames.join(", ") + "\n" +
      "- Tabelas ausentes: " + report.missingRequiredTables.join(", ") + "\n" +
      "- Quantidade de jogadores: " + report.playerCount + "\n" +
      "- Nenhuma escrita no banco foi feita.\n");
  }
  if (!report.safeToReview4XPreviewSmoke) process.exitCode = 1;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(e => {console.error("Preview not ready: " + e.message);process.exitCode = 1;});
}
