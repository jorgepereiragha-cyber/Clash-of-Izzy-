'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  BASE_PER_TIER,
  COMBAT_CAP,
  tierBonus,
  applyCap,
  aggregatePercent,
} = require('../troop-tier-bonuses.cjs');

describe('GOAT 23 — Fase 4: bônus por tier e por ramo', () => {
  it('base é +0,6% por tier acima de T1', () => {
    assert.equal(BASE_PER_TIER, 0.6);
    assert.deepEqual(tierBonus(1, 'infantaria'), { attack: 0, defense: 0 });
  });

  it('T10 tem +5,4% de base', () => {
    assert.deepEqual(tierBonus(10, 'arqueiros'), { attack: 5.4, defense: 5.4 });
  });

  it('T19 tem +10,8% de base', () => {
    assert.deepEqual(tierBonus(19, 'arqueiros'), { attack: 10.8, defense: 10.8 });
  });

  it('infantaria T19: 14,4% ataque / 18,0% defesa', () => {
    assert.deepEqual(tierBonus(19, 'infantaria'), { attack: 14.4, defense: 18 });
  });

  it('cavalaria T19: 19,8% ataque / 12,6% defesa', () => {
    assert.deepEqual(tierBonus(19, 'cavalaria'), { attack: 19.8, defense: 12.6 });
  });

  it('arqueiros e cerco usam só a base até a confirmação (proposta NÃO aplicada)', () => {
    assert.deepEqual(tierBonus(19, 'arqueiros'), { attack: 10.8, defense: 10.8 });
    assert.deepEqual(tierBonus(19, 'cerco'), { attack: 10.8, defense: 10.8 });
  });

  it('teto de 30% é aplicado uma vez na agregação', () => {
    assert.equal(COMBAT_CAP, 30);
    assert.deepEqual(applyCap(45.9), { gross: 45.9, effective: 30, capped: true });
    assert.deepEqual(applyCap(20), { gross: 20, effective: 20, capped: false });
  });

  it('conjunto lendário no máximo: bruto 45,9% ataque vira 30% efetivo', () => {
    const result = aggregatePercent({ troop: 10.8, hero: 20, skin: 2.5, dragon: 5.5, vip: 3.5, equipment: 3.6 });
    assert.equal(result.gross, 45.9);
    assert.equal(result.effective, 30);
    assert.equal(result.capped, true);
  });

  it('tier fora de 1–19 e ramo inválido lançam erro', () => {
    assert.throws(() => tierBonus(0, 'infantaria'), /Tier inválido/);
    assert.throws(() => tierBonus(20, 'infantaria'), /Tier inválido/);
    assert.throws(() => tierBonus(10, 'mago'), /Ramo inválido/);
  });
});
