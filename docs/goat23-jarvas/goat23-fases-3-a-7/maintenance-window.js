/**
 * GOAT 23 — Fase 5: janela de manutenção diária (04:00–04:30 de Brasília).
 *
 * Horário do servidor, nunca do celular: a janela é 04:00–04:30 no
 * fuso America/Sao_Paulo (07:00–07:30 UTC, sem horário de verão no
 * Brasil desde 2019). Não cruza o Anjo da Morte (termina segunda 00:00),
 * nem a virada UTC 00:00 dos eventos diários e do login (21:00 de
 * Brasília), nem a disputa do Trono (semanal).
 *
 * Regra de ouro: durante a janela, congelar o INÍCIO de novos eventos e
 * novas guerras, mas deixar terminar o que já está em andamento. Marchas
 * e filas resolvem por timestamp (completes_at), então terminam quando o
 * cron voltar; recompensas só são marcadas paid_at depois de creditadas,
 * então repetir a distribuição não paga 2 vezes.
 *
 * Este módulo é puro (sem acesso a banco/rede) para poder ser testado
 * sem o Worker. A ligação com o scheduled() do Worker é feita no PR.
 */

'use strict';

const TIME_ZONE = 'America/Sao_Paulo';
const WINDOW_START_HOUR = 4;
const WINDOW_START_MINUTE = 0;
const WINDOW_END_HOUR = 4;
const WINDOW_END_MINUTE = 30;

// Partes da hora local (Brasília) de uma data, sem depender do fuso
// da máquina onde o código roda.
function brasiliaParts(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => Number(parts.find((p) => p.type === type).value);
  return { hour: get('hour'), minute: get('minute') };
}

function minutesSinceMidnight(date) {
  const { hour, minute } = brasiliaParts(date);
  return hour * 60 + minute;
}

/** Verdadeiro quando a data cai dentro da janela 04:00–04:30 de Brasília. */
function isMaintenanceWindow(date) {
  const now = minutesSinceMidnight(date);
  const start = WINDOW_START_HOUR * 60 + WINDOW_START_MINUTE;
  const end = WINDOW_END_HOUR * 60 + WINDOW_END_MINUTE;
  return now >= start && now < end;
}

/**
 * Durante a janela, o início de novos eventos e novas guerras fica
 * congelado; o que já está em andamento termina normalmente.
 */
function shouldFreezeNewEvents(date) {
  return isMaintenanceWindow(date);
}

/** Ordem da manutenção, em passos (ver Fase 5, §4). */
function maintenanceSteps() {
  return [
    'avisar-jogadores',
    'capturar-bookmark-time-travel-d1',
    'fechar-eventos-vencidos-e-distribuir-recompensas-pendentes',
    'criar-edicao-do-dia-seguinte',
    'respawn-de-monstros-vencidos',
    'reset-diario-sem-tocar-marchas-e-filas',
    'migracoes-ou-deploy-somente-se-aprovado',
    'smoke-test-e-liberar',
  ];
}

/** O que a manutenção NUNCA faz (travado em teste). */
function maintenanceNeverDoes() {
  return [
    'parar-o-cron-de-1-minuto',
    'restaurar-o-d1',
    'mudar-flag-no-meio-de-evento-ativo',
    'zerar-progresso-tropas-ou-recursos',
  ];
}

module.exports = {
  TIME_ZONE,
  isMaintenanceWindow,
  shouldFreezeNewEvents,
  maintenanceSteps,
  maintenanceNeverDoes,
};
