import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { canonicalHistory } from "../scripts/check-d1-preview-readonly.mjs";
import { EQUIPMENT_CATALOG, EQUIPMENT_PROGRESSION, EQUIPMENT_RARITY_META, equipmentPercentStats } from "../equipment-catalog.js";
import { filterAllianceChatMessage, canModerateAllianceChat } from "../alliance-chat-moderation.js";
import { vipShowcase, VIP_SALES_LOCK } from "../vip-shop-catalog.js";
import { dailyEventsPreviewEnabled, DAILY_EVENTS_PRODUCTION_ENABLED } from "../daily-event-calendar.js";

const read = (name) => readFile(new URL("../" + name, import.meta.url), "utf8");

test("catálogo de equipamentos extraído com raridades por cor e percentuais reais", async () => {
  assert.equal(Object.keys(EQUIPMENT_CATALOG).length, 21);
  assert.equal(EQUIPMENT_PROGRESSION.length, 5);
  assert.deepEqual(Object.values(EQUIPMENT_RARITY_META).map((r) => r.colorLabel),
    ["Verde", "Azul", "Roxo", "Dourado"]);
  assert.deepEqual(equipmentPercentStats(EQUIPMENT_CATALOG.mjolnir_fragment),
    { attack: 3.2, defense: 0.5, critical: 0.8 });
  const worker = await read("worker.js");
  assert.match(worker, /from "\.\/equipment-catalog\.js"/);
  assert.doesNotMatch(worker, /const EQUIPMENT_CATALOG=\{/);
  const ui = await read("equipment-system.js");
  assert.match(ui, /gearArt\(stage\)/);
  assert.match(ui, /gearPercentLine\(base\)/);
  assert.match(ui, /Poder ×/);
});

test("chat: filtro no servidor, denúncia e exclusão por liderança", async () => {
  assert.equal(filterAllianceChatMessage("  olá   aliados  "), "olá aliados");
  assert.match(filterAllianceChatMessage("visita https://exemplo.com agora"), /\[link removido\]/);
  assert.doesNotMatch(filterAllianceChatMessage("que merda"), /merda/);
  assert.equal(canModerateAllianceChat({ rank: "lider" }), true);
  assert.equal(canModerateAllianceChat({ rank: "oficial" }), true);
  assert.equal(canModerateAllianceChat({ rank: "membro" }), false);
  const worker = await read("worker.js");
  assert.match(worker, /alliance_chat_report/);
  assert.match(worker, /alliance_chat_delete/);
  assert.match(worker, /filterAllianceChatMessage/);
  const migration = await read("migrations/0072_alliance_chat_reports.sql");
  assert.match(migration, /alliance_chat_reports/);
  const alliance = await read("alliance.html");
  assert.match(alliance, /data-chat-report/);
  assert.match(alliance, /data-chat-delete/);
});

test("perfil revisado do Preview inclui a migração 0072 como último candidato", async () => {
  const migrationFiles = await readdir(new URL("../migrations/", import.meta.url));
  const expected = canonicalHistory(migrationFiles);
  assert.equal(expected.at(-2), "0070_march_hero_snapshot.sql");
  assert.equal(expected.at(-1), "0072_alliance_chat_reports.sql");
  const profile = await read(".github/scripts/d1_preview_candidate_schema.py");
  assert.match(profile, /CHAT_REPORTS_MIGRATION = "0072_alliance_chat_reports\.sql"/);
  assert.match(profile, /CANDIDATE_WITH_CHAT_REPORTS = \(\*CANDIDATE_WITH_HERO_FREEZE, CHAT_REPORTS_MIGRATION\)/);
  assert.match(profile, /candidate-before-chat-reports/);
});

test("eventos: Em breve agrupados e calendário diário desligado em produção", async () => {
  const catalog = await read("event-catalog.js");
  assert.match(catalog, /world-event-planned-group/);
  assert.match(catalog, /eventos em preparação/);
  assert.equal(DAILY_EVENTS_PRODUCTION_ENABLED, false);
  assert.equal(dailyEventsPreviewEnabled({ ENVIRONMENT: "production", DAILY_EVENTS_PREVIEW_ENABLED: "true" }), false);
  assert.equal(dailyEventsPreviewEnabled({ ENVIRONMENT: "preview", DAILY_EVENTS_PREVIEW_ENABLED: "true" }), true);
  const wrangler = await read("wrangler.jsonc");
  assert.match(wrangler, /"DAILY_EVENTS_ENABLED": "false"/);
});

test("VIP: vitrine somente leitura, IDs resolvidos ou em produção, sem compra", async () => {
  assert.equal(VIP_SALES_LOCK.enabled, false);
  const view = vipShowcase();
  assert.equal(view.purchaseAvailable, false);
  for (const item of view.equipment) {
    if (item.status === "vitrine") {
      assert.ok(EQUIPMENT_CATALOG[item.realItemId], item.id);
      assert.ok(item.percentStats && Object.keys(item.percentStats).length > 0, item.id);
    } else {
      assert.equal(item.status, "em_producao", item.id);
      assert.equal(item.realItemId, null, item.id);
    }
  }
  const fragments = view.equipment.filter((i) => i.slot === "fragmentos");
  assert.ok(fragments.every((i) => i.status === "em_producao"));
  for (const hero of view.heroes) {
    assert.ok(["vitrine", "em_producao"].includes(hero.status), hero.key);
    if (hero.source === "proposta") assert.equal(hero.status, "em_producao", hero.key);
  }
  const market = await read("market.html");
  assert.match(market, /vipShowcase/);
  assert.match(market, /Em produção/);
  assert.doesNotMatch(market, /vip-buy|Comprar VIP/);
});

test("cache v120 com catálogos no precache", async () => {
  const sw = await read("sw.js");
  assert.match(sw, /clash-of-izzy-shell-v120/);
  assert.match(sw, /\/equipment-catalog\.js/);
  assert.match(sw, /\/vip-shop-catalog\.js/);
});
