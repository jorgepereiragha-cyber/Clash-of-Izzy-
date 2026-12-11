import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { VIP_SVIP_TIERS, VIP_SVIP_CAPS, getVipSvipState, getAllianceTerritoryView } from "../vip-svip-tiers.js";
import { VIP_TIERS } from "../vip-shop-catalog.js";
import { BENEFIT_BANNERS, WORLD_BOSSES, angelCycleCountdown, dailyResetCountdown, formatCountdown } from "../scripts/qualidade-final.js";
const read = p => readFile(new URL("../" + p, import.meta.url), "utf8");

test("VIP 1–6 espelha limiares do catálogo; SVIP continua a escada, tetos respeitados", () => {
  assert.equal(VIP_SVIP_TIERS.length, 11);
  for (let i = 0; i < 6; i++)
    assert.equal(VIP_SVIP_TIERS[i].pointsRequired, VIP_TIERS[i].cumulativePointsRequired);
  for (let i = 1; i < VIP_SVIP_TIERS.length; i++)
    assert.ok(VIP_SVIP_TIERS[i].pointsRequired > VIP_SVIP_TIERS[i - 1].pointsRequired);
  for (const t of VIP_SVIP_TIERS)
    for (const [k, cap] of Object.entries(VIP_SVIP_CAPS))
      assert.ok(t.bonuses[k] <= cap, `${t.name} ${k}`);
});

test("backend VIP/SVIP atrás dos gates: desligado não aplica bônus nem vende", () => {
  const off = getVipSvipState({ points: 200000, env: {} });
  assert.equal(off.enabled, false);
  assert.equal(off.purchaseAvailable, false);
  assert.deepEqual({ ...off.appliedBonuses }, { productionPercent: 0, attackPercent: 0, defensePercent: 0, marchPercent: 0, gatheringPercent: 0 });
  assert.equal(off.current.name, "VIP 6 · Soberano");
  assert.match(off.note, /nenhum bônus VIP\/SVIP é aplicado/);
  const on = getVipSvipState({ svipMedals: 10, env: { VIP_SVIP_ENABLED: "true" } });
  assert.equal(on.points, 1000);
  assert.equal(on.current.level, 1);
  assert.equal(on.appliedBonuses.productionPercent, 1);
  assert.equal(on.purchaseAvailable, false); // comercial continua desligado
  const max = getVipSvipState({ points: 99999999, env: {} });
  assert.equal(max.current.name, "SVIP 5 · Lenda de Eldoria");
  assert.equal(max.next, null);
  assert.equal(max.progressPercent, 100);
});

test("território: % desenhado com teto, aplicado zero, custo real de reivindicação", () => {
  const v = getAllianceTerritoryView(10);
  assert.equal(v.designedProductionPercent, 1);
  assert.equal(v.designedGatheringPercent, 0.5);
  assert.equal(v.appliedProductionPercent, 0);
  assert.deepEqual({ ...v.claimCost }, { food: 1000, wood: 1000 });
  assert.equal(getAllianceTerritoryView(500).designedProductionPercent, 5);
  assert.match(v.note, /nenhum % é aplicado/);
});

test("contagens regressivas: ciclo do chefe e reset diário", () => {
  // 11/12/2026 sexta 19:00 BRT = 22:00 UTC -> ativo, termina segunda 00:00 BRT
  const fri = angelCycleCountdown(new Date("2026-12-11T22:00:00Z"));
  assert.equal(fri.active, true);
  assert.equal(fri.seconds, 53 * 3600);
  // 10/12/2026 quinta 12:00 BRT = 15:00 UTC -> começa sexta 18:00 BRT
  const thu = angelCycleCountdown(new Date("2026-12-10T15:00:00Z"));
  assert.equal(thu.active, false);
  assert.equal(thu.seconds, 30 * 3600);
  assert.equal(dailyResetCountdown(new Date("2026-12-10T23:00:00Z")), 3600);
  assert.equal(formatCountdown(90061), "1d 1h 01m 01s");
});

test("banners e chefes: arte própria existente, selo honesto, sem recompensa inventada", async () => {
  assert.equal(BENEFIT_BANNERS.length, 5);
  assert.equal(WORLD_BOSSES.length, 4);
  for (const item of [...BENEFIT_BANNERS, ...WORLD_BOSSES]) {
    const bytes = await readFile(new URL(".." + item.art, import.meta.url));
    assert.ok(bytes.length > 1000, item.art);
  }
  assert.equal(WORLD_BOSSES[0].status, "real");
  assert.match(WORLD_BOSSES[1].rewards, /Ainda não creditado/);
  assert.match(BENEFIT_BANNERS[4].line, /sem botão de compra/);
});

test("ligação nas telas certas, nome oficial, sem emoji novo, cache v142+", async () => {
  const [alliance, events, market, worker, sw] = await Promise.all([
    read("alliance.html"), read("events.html"), read("market.html"), read("worker.js"), read("sw.js")]);
  assert.match(alliance, /Chat da aliança · Clash of Izzy Oficial/);
  assert.match(alliance, /Território da aliança · Clash of Izzy Oficial/);
  assert.match(alliance, /qf-avatar/);
  assert.match(alliance, /Prestígio P/);
  assert.doesNotMatch(alliance, /💬 Chat|🛡️ Membros/);
  assert.match(events, /Centro de Benefícios · Clash of Izzy Oficial/);
  assert.match(events, /Chefes mundiais · Clash of Izzy Oficial/);
  assert.match(events, /data-benefits-center/);
  assert.match(events, /data-world-bosses/);
  assert.match(market, /Degraus VIP e SVIP · Clash of Izzy Oficial/);
  assert.match(market, /data-vip-svip/);
  assert.match(worker, /getVipSvipState\(\{svipMedals:/);
  assert.match(worker, /territory:getAllianceTerritoryView/);
  assert.match(worker, /author\.castle_level,author\.prestige,author\.power,am2\.rank/);
  const cache = Number(sw.match(/clash-of-izzy-shell-v(\d+)/)[1]);
  assert.ok(cache >= 142, "cache " + cache);
  assert.match(sw, /qualidade-final\.js/);
  assert.doesNotMatch(sw, /vip-svip-tiers\.js/); // módulo do servidor, via API
});
