// promo-vip-50.js — Resolução de preço da promoção Loja VIP 50% OFF.
//
// Regra travada: o preço promocional é resolvido SÓ no servidor.
// O cliente exibe o que o servidor devolve e nunca decide o preço.
// Módulo puro (sem dependência de Worker/D1) para poder ser testado em Node.
//
// Uso no Worker (exemplo):
//   import PROMO from './promocao-vip-50.json' with { type: 'json' };
//   const quote = resolveVipPrice(PROMO, 'eldoria_gold_41', Date.now());
//   // quote = { key, currency, basePrice, price, promoActive, promoId, ... }

export const PROMO_ID = 'vip_launch_50_2026';
export const DISCOUNT_PCT = 50;

/** promo = floor(base / 2). Gemas e Ouro arredondam para baixo. */
export function promoPrice(basePrice) {
  if (!Number.isFinite(basePrice) || basePrice < 0) {
    throw new Error('promoPrice: preço base inválido');
  }
  return Math.floor(basePrice / 2);
}

/** BRL: divide exato até 5 centavos (todos os preços do catálogo halving exato). */
export function promoPriceBrl(baseBrl) {
  if (!Number.isFinite(baseBrl) || baseBrl < 0) {
    throw new Error('promoPriceBrl: preço BRL inválido');
  }
  return Math.round((baseBrl / 2) * 100) / 100;
}

/** Janela ativa? nowMs em milissegundos (UTC). Limites inclusivos. */
export function isPromoActive(promo, nowMs) {
  const start = Date.parse(promo.startsAtUtc);
  const end = Date.parse(promo.endsAtUtc);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
  return nowMs >= start && nowMs <= end;
}

/** Duração da janela em dias (exato: 15 dias de 18/12/2026 00:00 a 01/01/2027 23:59:59, Brasília). */
export function promoDurationDays(promo) {
  const start = Date.parse(promo.startsAtUtc);
  const end = Date.parse(promo.endsAtUtc);
  return (end - start + 1000) / 86400000;
}

function findItem(config, key) {
  const groups = config.items;
  for (const group of Object.values(groups)) {
    const found = group.find((it) => it.key === key);
    if (found) return found;
  }
  return null;
}

function itemPrice(item) {
  if (typeof item.baseGems === 'number') return { currency: 'gems', base: item.baseGems, promo: item.promoGems };
  if (typeof item.baseBrl === 'number') return { currency: 'brl', base: item.baseBrl, promo: item.promoBrl };
  if (typeof item.base === 'number') return { currency: item.currency, base: item.base, promo: item.promo };
  throw new Error(`resolveVipPrice: item ${item.key} sem preço base`);
}

/**
 * Resolve o preço de um item da Loja VIP.
 * Retorna sempre { key, name, currency, basePrice, price, promoActive, promoId }.
 * Fora da janela: price = basePrice e promoActive = false.
 * Dentro da janela: price = promoPrice e promoActive = true.
 * Lança erro se o item não existir ou não estiver no catálogo da promoção.
 */
export function resolveVipPrice(config, key, nowMs) {
  const item = findItem(config, key);
  if (!item) throw new Error(`resolveVipPrice: item desconhecido ou fora da promoção: ${key}`);
  const { currency, base, promo } = itemPrice(item);
  const active = isPromoActive(config.promo, nowMs);
  return {
    key: item.key,
    name: item.name,
    currency,
    basePrice: base,
    price: active ? promo : base,
    promoActive: active,
    promoId: active ? config.promo.id : null,
    discountPct: active ? config.promo.discountPct : 0,
  };
}

/** Teto de compra promocional por jogador para um item (null = sem teto extra).
 * Tetos travados: herói/dragão/skin/castelo/peça/pacote = 1; pacote de fragmentos = 3.
 * Os textos de `config.caps` são descrições para o README — o número vem daqui. */
export function promoCapFor(config, key) {
  const item = findItem(config, key);
  if (!item) return null;
  if (typeof item.promoCap === 'number') return item.promoCap;
  if (key === 'master_pack') return 1;
  if (key.startsWith('level_pack_')) return 1;
  if (key.startsWith('eq_') && key.includes('_fragmentos')) return 3;
  if (key.startsWith('eq_')) return 1;
  if (key.startsWith('castelo_')) return 1;
  if (key.startsWith('corte_') || key.startsWith('aurora_') || key.startsWith('ishtar_') || key.startsWith('poseidon_')) return 1;
  if (['furia_runica', 'guardiao_esmeralda', 'asa_do_abismo'].includes(key)) return 1;
  return 1; // herói: posse única por jogador
}

/**
 * Monta o price_snapshot que o purchase-request guarda (idempotência + conciliação).
 * O snapshot congela o preço do instante da criação — nada é recalculado depois.
 */
export function buildPriceSnapshot(config, key, nowMs, requestKey) {
  if (!requestKey || typeof requestKey !== 'string') {
    throw new Error('buildPriceSnapshot: requestKey obrigatório');
  }
  const quote = resolveVipPrice(config, key, nowMs);
  return {
    item: quote.key,
    name: quote.name,
    currency: quote.currency,
    basePrice: quote.basePrice,
    promoPrice: quote.promoActive ? quote.price : null,
    chargedPrice: quote.price,
    promoId: quote.promoId,
    promoActive: quote.promoActive,
    requestKey,
    quotedAtMs: nowMs,
  };
}
