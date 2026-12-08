// validate-promo.mjs — Valida a promoção Loja VIP 50% OFF.
// Uso: node scripts/validate-promo.mjs
// Sai com código 1 se qualquer checagem falhar.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  promoPrice, promoPriceBrl, isPromoActive, promoDurationDays,
  resolveVipPrice, promoCapFor, buildPriceSnapshot,
} from '../promo-vip-50.js';

const dir = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(readFileSync(join(dir, '..', 'promocao-vip-50.json'), 'utf8'));

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

const promo = config.promo;

// 1. Janela: 15 dias exatos, início e fim em Brasília e UTC coerentes.
check('janela = 15 dias', promoDurationDays(promo) === 15, `${promoDurationDays(promo)} dias`);
check('início Brasília', promo.startsAtBrasilia === '2026-12-18T00:00:00-03:00');
check('fim Brasília', promo.endsAtBrasilia === '2027-01-01T23:59:59-03:00');
check('início UTC', promo.startsAtUtc === '2026-12-18T03:00:00Z');
check('fim UTC', promo.endsAtUtc === '2027-01-02T02:59:59Z');
check('desconto = 50%', promo.discountPct === 50);

// 2. Ativa dentro da janela, inativa fora (antes, depois e no limite).
const inside = Date.parse('2026-12-25T12:00:00Z');
const before = Date.parse('2026-12-17T23:59:59Z');
const after = Date.parse('2027-01-02T03:00:00Z');
check('ativa dentro (25/12)', isPromoActive(promo, inside));
check('inativa antes (17/12)', !isPromoActive(promo, before));
check('inativa depois (02/01 03:00Z)', !isPromoActive(promo, after));
check('ativa no 1º segundo', isPromoActive(promo, Date.parse(promo.startsAtUtc)));
check('ativa no último segundo', isPromoActive(promo, Date.parse(promo.endsAtUtc)));

// 3. Contagem de itens: 35 heróis + 3 dragões + 20 skins + 4 castelos + 24 equipamentos + 9 BRL = 95.
const counts = {
  heroes: config.items.heroes.length,
  dragons: config.items.dragons.length,
  skinPieces: config.items.skinPieces.length,
  castleSkins: config.items.castleSkins.length,
  equipment: config.items.equipment.length,
  brlPacks: config.items.brlPacks.length,
};
const total = Object.values(counts).reduce((a, b) => a + b, 0);
check('total de itens = 95', total === 95, JSON.stringify(counts));

// 4. Nenhum nome de item repetido (regra do Jorge: sem nome repetido).
const names = [];
for (const group of Object.values(config.items)) for (const it of group) names.push(it.name);
const dupes = names.filter((n, i) => names.indexOf(n) !== i);
check('sem nome de item repetido', dupes.length === 0, dupes.join(', ') || 'ok');

// 5. Todo preço promocional = floor(base / 2) — gemas/Ouro; BRL exato até 5 centavos.
let priceErrors = [];
for (const group of Object.values(config.items)) {
  for (const it of group) {
    if (typeof it.baseGems === 'number' && it.promoGems !== promoPrice(it.baseGems)) {
      priceErrors.push(`${it.key}: ${it.baseGems} → ${it.promoGems}`);
    }
    if (typeof it.baseBrl === 'number' && it.promoBrl !== promoPriceBrl(it.baseBrl)) {
      priceErrors.push(`${it.key}: R$ ${it.baseBrl} → R$ ${it.promoBrl}`);
    }
    if (typeof it.base === 'number' && it.promo !== promoPrice(it.base)) {
      priceErrors.push(`${it.key}: ${it.base} → ${it.promo}`);
    }
  }
}
check('todos os preços promo = metade do base', priceErrors.length === 0, priceErrors.slice(0, 5).join('; ') || 'ok');

// 6. Exemplos-âncora (valores que o relatório cita).
check('Pacote Master R$ 399 → R$ 199,50', resolveVipPrice(config, 'master_pack', inside).price === 199.5);
check('Tyren 3.500 → 1.750 gemas', resolveVipPrice(config, 'eldoria_gold_41', inside).price === 1750);
check('Dragão roxo 2.000 → 1.000', resolveVipPrice(config, 'storm_rune', inside).price === 1000);
check('Fora da janela volta ao cheio', resolveVipPrice(config, 'eldoria_gold_41', after).price === 3500);
check('Item desconhecido rejeitado', (() => { try { resolveVipPrice(config, 'nao_existe', inside); return false; } catch { return true; } })());

// 7. Tetos por jogador.
check('teto Master = 1', promoCapFor(config, 'master_pack') === 1);
check('teto level pack = 1', promoCapFor(config, 'level_pack_p1') === 1);
check('teto fragmento roxo = 3', promoCapFor(config, 'vip_gear_roxo_fragmentos') === 3);
check('teto peça dourada = 1', promoCapFor(config, 'vip_gear_dourado_arma') === 1);
check('teto herói = 1', promoCapFor(config, 'zeus') === 1);

// 8. Snapshot idempotente congela o preço do instante da criação.
const snap = buildPriceSnapshot(config, 'master_pack', inside, 'req-abc-123');
check('snapshot guarda preço promocional', snap.chargedPrice === 199.5 && snap.promoId === 'vip_launch_50_2026');
check('snapshot exige requestKey', (() => { try { buildPriceSnapshot(config, 'master_pack', inside, ''); return false; } catch { return true; } })());

// 9. Totais de economia (para o relatório): soma dos preços cheios vs. promocionais.
function sum(list, baseKey, promoKey) {
  return list.reduce((acc, it) => ({ base: acc.base + it[baseKey], promo: acc.promo + it[promoKey] }), { base: 0, promo: 0 });
}
const heroes = sum(config.items.heroes, 'baseGems', 'promoGems');
const skins = sum(config.items.skinPieces, 'baseGems', 'promoGems');
const castles = sum(config.items.castleSkins, 'baseGems', 'promoGems');
const brl = sum(config.items.brlPacks, 'baseBrl', 'promoBrl');
console.log(`INFO  heróis: ${heroes.base} → ${heroes.promo} gemas (economia ${heroes.base - heroes.promo})`);
console.log(`INFO  skins panteão (20 peças): ${skins.base} → ${skins.promo} gemas (economia ${skins.base - skins.promo})`);
console.log(`INFO  castelos (4): ${castles.base} → ${castles.promo} gemas (economia ${castles.base - castles.promo})`);
console.log(`INFO  pacotes BRL (9): R$ ${brl.base.toFixed(2)} → R$ ${brl.promo.toFixed(2)} (economia R$ ${(brl.base - brl.promo).toFixed(2)})`);
check('economia dos heróis = metade', heroes.promo === heroes.base / 2);

// 10. Excluídos: nada da lista de exclusão aparece nos itens.
const excludedNames = ['Aurora dos Fundadores', 'Boas-Vindas', 'Pioneiro'];
const leaked = names.filter((n) => excludedNames.some((e) => n.includes(e)));
check('nada excluído vazou para os itens', leaked.length === 0, leaked.join(', ') || 'ok');

if (failures > 0) {
  console.error(`\n${failures} checagem(ns) falharam.`);
  process.exit(1);
}
console.log('\nTodas as checagens passaram.');
