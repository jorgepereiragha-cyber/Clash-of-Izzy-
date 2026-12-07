'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  isMaintenanceWindow,
  shouldFreezeNewEvents,
  maintenanceSteps,
  maintenanceNeverDoes,
} = require('../maintenance-window.cjs');

// 04:00–04:30 de Brasília = 07:00–07:30 UTC (Brasil sem horário de verão).
describe('GOAT 23 — Fase 5: janela de manutenção 04:00–04:30 de Brasília', () => {
  it('04:00 de Brasília está dentro da janela', () => {
    assert.equal(isMaintenanceWindow(new Date('2026-12-05T07:00:00Z')), true);
  });

  it('04:29 de Brasília está dentro da janela', () => {
    assert.equal(isMaintenanceWindow(new Date('2026-12-05T07:29:59Z')), true);
  });

  it('04:30 de Brasília já está fora da janela', () => {
    assert.equal(isMaintenanceWindow(new Date('2026-12-05T07:30:00Z')), false);
  });

  it('03:59 e 21:00 de Brasília estão fora da janela', () => {
    assert.equal(isMaintenanceWindow(new Date('2026-12-05T06:59:00Z')), false);
    // 21:00 de Brasília = 00:00 UTC do dia seguinte (virada dos diários/login).
    assert.equal(isMaintenanceWindow(new Date('2026-12-06T00:00:00Z')), false);
  });

  it('durante a janela, novos eventos e guerras ficam congelados', () => {
    assert.equal(shouldFreezeNewEvents(new Date('2026-12-05T07:15:00Z')), true);
    assert.equal(shouldFreezeNewEvents(new Date('2026-12-05T12:00:00Z')), false);
  });

  it('a ordem da manutenção tem 8 passos e começa avisando', () => {
    const steps = maintenanceSteps();
    assert.equal(steps.length, 8);
    assert.equal(steps[0], 'avisar-jogadores');
    assert.equal(steps[steps.length - 1], 'smoke-test-e-liberar');
  });

  it('a manutenção nunca para o cron, restaura o D1 ou zera progresso', () => {
    const never = maintenanceNeverDoes();
    assert.ok(never.includes('parar-o-cron-de-1-minuto'));
    assert.ok(never.includes('restaurar-o-d1'));
    assert.ok(never.includes('zerar-progresso-tropas-ou-recursos'));
  });
});
