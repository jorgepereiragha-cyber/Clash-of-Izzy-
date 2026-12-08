'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { validateTeleport, PROPOSED_COOLDOWN_HOURS } = require('../teleport-rules.cjs');

const NOW = Date.parse('2026-12-05T12:00:00Z');
const base = {
  hasTeleportItem: true,
  destinationX: 10,
  destinationZ: -5,
  destinationFree: true,
  lastTeleportAtMs: null,
  nowMs: NOW,
};

describe('GOAT 23 — Fase 6: regras do teletransporte', () => {
  it('pedido válido passa', () => {
    assert.deepEqual(validateTeleport(base), { ok: true, reasons: [] });
  });

  it('sem item de teletransporte, rejeita e não consome nada', () => {
    const result = validateTeleport({ ...base, hasTeleportItem: false });
    assert.equal(result.ok, false);
    assert.ok(result.reasons.includes('sem-item-de-teletransporte'));
  });

  it('destino ocupado ou fora do mundo, rejeita', () => {
    assert.ok(validateTeleport({ ...base, destinationFree: false }).reasons.includes('destino-ocupado'));
    assert.ok(validateTeleport({ ...base, destinationX: 1000001 }).reasons.includes('destino-fora-do-mundo'));
  });

  it('cooldown proposto é 24h: segundo teletransporte dentro do prazo é rejeitado', () => {
    assert.equal(PROPOSED_COOLDOWN_HOURS, 24);
    const tooSoon = validateTeleport({
      ...base,
      lastTeleportAtMs: NOW - 23 * 3600 * 1000,
    });
    assert.ok(tooSoon.reasons.includes('em-cooldown'));
    const after = validateTeleport({
      ...base,
      lastTeleportAtMs: NOW - 25 * 3600 * 1000,
    });
    assert.equal(after.ok, true);
  });

  it('travas propostas: marcha, guerra, escudo e disputa do trono bloqueiam', () => {
    assert.ok(validateTeleport({ ...base, marchInProgress: true }).reasons.includes('marcha-em-andamento'));
    assert.ok(validateTeleport({ ...base, inWar: true }).reasons.includes('em-guerra'));
    assert.ok(validateTeleport({ ...base, shieldActive: true }).reasons.includes('escudo-ativo'));
    assert.ok(validateTeleport({ ...base, throneDisputeActive: true }).reasons.includes('disputa-do-trono-ativa'));
  });
});

describe('GOAT 23 — teletransporte falha fechado diante de estado desconhecido', () => {
  it('rejeita pedido ausente ou malformado', () => {
    for (const req of [null, undefined, [], 'pedido']) assert.equal(validateTeleport(req).ok, false);
  });
  it('exige item e disponibilidade confirmados por booleano', () => {
    for (const value of [undefined, null, 1, 'true', {}]) {
      assert.equal(validateTeleport({...base, hasTeleportItem: value}).ok, false);
      assert.equal(validateTeleport({...base, destinationFree: value}).ok, false);
    }
  });
  it('rejeita relógio, histórico e cooldown inválidos', () => {
    for (const value of [undefined, NaN, Infinity, -1, '123']) {
      assert.equal(validateTeleport({...base, nowMs: value}).ok, false);
      assert.equal(validateTeleport({...base, lastTeleportAtMs: value}).ok, false);
    }
    for (const value of [NaN, Infinity, -1, '24', Number.MAX_VALUE]) {
      assert.equal(validateTeleport({...base, cooldownHours: value}).ok, false);
    }
    assert.equal(validateTeleport({...base, lastTeleportAtMs: NOW+1}).ok, false);
  });
});
