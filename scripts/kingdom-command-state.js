import { marchTimestamp } from "./march-visual-path.js";

// Safe, deterministic command HUD projection from server-owned kingdom state.
// No gameplay mutations, inferred rewards, or client-side resource calculations.
function finiteNonNegativeInteger(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.trunc(number)) : 0;
}
const ORDER_LABELS = Object.freeze({
  construction:"Construção",
  training:"Treinamento",
  research:"Pesquisa"
});
const TARGET_LABELS = Object.freeze({
  castle:"Castelo",barracks:"Quartel",farm:"Fazenda",quarry:"Pedreira",
  lumber_mill:"Serraria",iron_mine:"Mina de ferro",academy:"Academia",
  wall:"Muralha",hospital:"Hospital",watchtower:"Torre de vigia",
  stable:"Estábulo",archery_range:"Campo de arqueiros",
  siege_workshop:"Oficina de cerco",market:"Mercado",warehouse:"Armazém",
  militia:"Milícia",swordsman:"Espadachim",spearman:"Lanceiro",
  archer:"Arqueiro",crossbowman:"Besteiro",cavalry:"Cavalaria",
  knight:"Cavaleiro",mage:"Mago",catapult:"Catapulta",ram:"Aríete",trebuchet:"Trabuquete",
  economy:"Economia",military:"Doutrina militar",defense:"Defesa"
});
export function summarizeKingdomCommand(detail = {}) {
  const kingdom = detail.kingdom || {};
  let activeOrderCount = 0;
  let nextOrder = null;
  let nextDeadline = Infinity;
  for (const order of Array.isArray(detail.queues) ? detail.queues : []) {
    if (!order || order.status !== "running" || !Object.hasOwn(ORDER_LABELS, order.queue_type)) continue;
    activeOrderCount++;
    const parsed = marchTimestamp(order.completes_at);
    const deadline = Number.isFinite(parsed) ? parsed : Infinity;
    if (!nextOrder || deadline < nextDeadline) {
      nextOrder = order;
      nextDeadline = deadline;
    }
  }
  const activeMarches = (Array.isArray(detail.marches) ? detail.marches : [])
    .filter(march => march && (march.status === "marching" || march.status === "traveling")).length;
  const vipMaxLevel = finiteNonNegativeInteger(detail.castleVip?.maxLevel);
  return {
    castleLevel:finiteNonNegativeInteger(kingdom.castle_level),
    vipLevel:Math.min(vipMaxLevel, finiteNonNegativeInteger(detail.castleVip?.level)),
    vipMaxLevel,
    power:finiteNonNegativeInteger(kingdom.power),
    armyCount:finiteNonNegativeInteger(detail.armyCount),
    troopCapacity:finiteNonNegativeInteger(detail.troopCapacity),
    activeMarches,
    activeOrderCount,
    nextOrderLabel:nextOrder
      ? ORDER_LABELS[nextOrder.queue_type] + " · " + (Object.hasOwn(TARGET_LABELS, nextOrder.target_key) ? TARGET_LABELS[nextOrder.target_key] : "Ordem em andamento")
      : "",
  };
}


// Display only the commander selected by the server and the owned, equipped
// castle skin confirmed by the combat view. Do not infer bonuses from artwork.
export function summarizeCommandIdentity(detail = {}) {
  const key = detail.activeCommanderHeroKey;
  const row = typeof key === "string" && key && Array.isArray(detail.heroInventory)
    ? detail.heroInventory.find(hero => hero?.hero_key === key) : null;
  const art = row?.portrait_symbol;
  const webp = row?.portrait_webp;
  const hero = typeof row?.name === "string" && row.name.trim() ? {
    name: row.name.trim(),
    title: typeof row.title === "string" && row.title.trim() ? row.title.trim() : null,
    rarityLabel: typeof row.rarity_label === "string" && row.rarity_label.trim() ? row.rarity_label.trim() : null,
    portraitWebp: typeof webp === "string" && /^\/assets\/[a-z0-9/_-]+\.webp$/.test(webp) ? webp : null,
    level: finiteNonNegativeInteger(row.level),
    portraitHref: typeof art === "string" && /^[a-z0-9][a-z0-9-]{0,63}$/.test(art)
      ? "/assets/art/heroes/portraits.svg#" + art : null,
  } : null;
  const skinRow = detail.activeCastleSkin;
  const percent = value => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 2.5 ? value : null;
  const skin = Number.isSafeInteger(skinRow?.id) && skinRow.id > 0 && typeof skinRow.name === "string" && skinRow.name.trim()
    ? {name:skinRow.name.trim(),attack:percent(skinRow.attackPercent),defense:percent(skinRow.defensePercent)} : null;
  return {hero,skin};
}
