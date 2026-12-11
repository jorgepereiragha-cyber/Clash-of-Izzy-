// VIP/SVIP em degraus — Clash of Izzy Oficial.
// Backend de estado atrás dos gates: nada aqui liga cobrança, Pix ou venda.
// Limiares VIP 1–6 espelham VIP_TIERS de vip-shop-catalog.js (mesma escala
// dos custos reais de Prestígio). SVIP 1–5 é desenho de continuação.
// Bônus são PROPOSTA calibrada em tetos modestos e só viram "aplicados"
// quando VIP_SVIP_ENABLED="true" no servidor (homologação); com a flag
// desligada, appliedBonuses é zero e a tela rotula tudo como proposta.
// Prestígio P1–P7 do castelo (castle-vip.js) é progressão separada.
export const VIP_SVIP_CAPS = Object.freeze({
  productionPercent: 12, attackPercent: 3, defensePercent: 3,
  marchPercent: 5, gatheringPercent: 10,
});
const tier = (track, level, name, pointsRequired, b) => Object.freeze({
  track, level, name, pointsRequired,
  bonuses: Object.freeze({
    productionPercent: b[0], attackPercent: b[1], defensePercent: b[2],
    marchPercent: b[3], gatheringPercent: b[4],
  }),
});
export const VIP_SVIP_TIERS = Object.freeze([
  tier("vip", 1, "VIP 1 · Senhor", 1000, [1, 0.25, 0.25, 0.5, 1]),
  tier("vip", 2, "VIP 2 · Barão", 5000, [2, 0.5, 0.5, 1, 2]),
  tier("vip", 3, "VIP 3 · Conde", 15000, [3, 0.75, 0.75, 1.5, 3]),
  tier("vip", 4, "VIP 4 · Duque", 40000, [5, 1, 1, 2, 4]),
  tier("vip", 5, "VIP 5 · Rei", 80000, [7, 1.5, 1.5, 3, 6]),
  tier("vip", 6, "VIP 6 · Soberano", 150000, [9, 2, 2, 4, 8]),
  tier("svip", 1, "SVIP 1 · Regente", 250000, [10, 2.25, 2.25, 4.25, 8.5]),
  tier("svip", 2, "SVIP 2 · Imperador", 400000, [10.5, 2.5, 2.5, 4.5, 9]),
  tier("svip", 3, "SVIP 3 · Augusto", 650000, [11, 2.75, 2.75, 4.75, 9.5]),
  tier("svip", 4, "SVIP 4 · Eterno", 1000000, [11.5, 3, 3, 5, 10]),
  tier("svip", 5, "SVIP 5 · Lenda de Eldoria", 1500000, [12, 3, 3, 5, 10]),
]);
export const SVIP_MEDAL_POINTS = 100; // conversão proposta, só leitura
const ZERO = Object.freeze({ productionPercent: 0, attackPercent: 0, defensePercent: 0, marchPercent: 0, gatheringPercent: 0 });
export function vipSvipEnabled(env = {}) { return env.VIP_SVIP_ENABLED === "true"; }
export function vipSvipPurchaseAvailable(env = {}) {
  return vipSvipEnabled(env)
    && env.COMMERCIAL_SALES_ENABLED === "true"
    && env.MP_PAYMENTS_ENABLED === "true";
}
export function getVipSvipState({ points = 0, svipMedals = 0, env = {} } = {}) {
  const medals = Math.max(0, Math.floor(Number(svipMedals) || 0));
  const total = Math.max(0, Math.floor(Number(points) || 0)) + medals * SVIP_MEDAL_POINTS;
  let current = null;
  for (const t of VIP_SVIP_TIERS) if (total >= t.pointsRequired) current = t;
  const next = VIP_SVIP_TIERS.find(t => total < t.pointsRequired) || null;
  const floor = current ? current.pointsRequired : 0;
  const progressPercent = next
    ? Math.min(100, Math.max(0, (total - floor) / (next.pointsRequired - floor) * 100))
    : 100;
  const enabled = vipSvipEnabled(env);
  return {
    enabled,
    purchaseAvailable: vipSvipPurchaseAvailable(env),
    points: total,
    svipMedals: medals,
    pointsSource: "Medalhas SVIP do inventário × 100 pontos (conversão proposta, somente leitura); ledger de pontos VIP ainda não existe.",
    current: current ? { track: current.track, level: current.level, name: current.name } : null,
    next: next ? { track: next.track, level: next.level, name: next.name, pointsRequired: next.pointsRequired, pointsMissing: next.pointsRequired - total } : null,
    progressPercent: Number(progressPercent.toFixed(2)),
    bonuses: current ? current.bonuses : ZERO,
    appliedBonuses: enabled && current ? current.bonuses : ZERO,
    caps: VIP_SVIP_CAPS,
    tiers: VIP_SVIP_TIERS,
    note: enabled
      ? "Degraus homologados neste ambiente; compra continua dependendo dos gates comerciais."
      : "Proposta atrás dos gates: nenhum bônus VIP/SVIP é aplicado e nenhuma compra está disponível.",
  };
}
// Território de aliança: reivindicação é real no servidor (liderança,
// 1.000 comida + 1.000 madeira por território). O bônus % abaixo é desenho
// rotulado — nenhum bônus de território é aplicado hoje.
export const ALLIANCE_TERRITORY_BONUS = Object.freeze({
  perTerritoryProductionPercent: 0.1,
  perTerritoryGatheringPercent: 0.05,
  productionCapPercent: 5,
  gatheringCapPercent: 2.5,
  claimCost: Object.freeze({ food: 1000, wood: 1000 }),
});
export function getAllianceTerritoryView(territoryCount = 0) {
  const count = Math.max(0, Math.floor(Number(territoryCount) || 0));
  const d = ALLIANCE_TERRITORY_BONUS;
  return {
    territoryCount: count,
    designedProductionPercent: Number(Math.min(d.productionCapPercent, count * d.perTerritoryProductionPercent).toFixed(2)),
    designedGatheringPercent: Number(Math.min(d.gatheringCapPercent, count * d.perTerritoryGatheringPercent).toFixed(2)),
    appliedProductionPercent: 0,
    appliedGatheringPercent: 0,
    perTerritoryProductionPercent: d.perTerritoryProductionPercent,
    perTerritoryGatheringPercent: d.perTerritoryGatheringPercent,
    productionCapPercent: d.productionCapPercent,
    gatheringCapPercent: d.gatheringCapPercent,
    claimCost: d.claimCost,
    note: "Reivindicação real pela liderança; bônus de território é proposta aguardando servidor — nenhum % é aplicado hoje.",
  };
}
