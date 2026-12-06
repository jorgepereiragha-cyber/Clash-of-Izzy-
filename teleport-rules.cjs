/**
 * GOAT 23 — Fase 6: regras do teletransporte do jogador (função nova).
 *
 * O teletransporte NÃO existe no repo hoje (0 ocorrências de `teleport`).
 * Estas regras são puras (sem acesso a banco/rede) para poderem ser
 * testadas sem o Worker. A ligação com o endpoint do servidor é feita
 * no PR: o servidor confere o item na mochila, o destino livre, o
 * cooldown e o estado do reino, e só então move o castelo e consome o
 * item — tudo na mesma transação. Sem item, sem destino válido ou em
 * cooldown, rejeita sem mover nada nem consumir o item.
 *
 * A skin acompanha: ao teleportar, o visual equipado é atualizado em
 * reino, mapa e cidade juntos — o castelo chega no destino já com a
 * skin certa, nunca com a skin padrão.
 *
 * Regras marcadas como PROPOSTA abaixo ainda dependem de confirmação
 * do Jorge antes de codificar no servidor (ver Fase 6, §4): custo,
 * cooldown e travas de marcha/guerra/escudo/disputa do trono.
 */

'use strict';

// Limites já definidos no mapa melhorado: coordenadas fora de
// ±1.000.000 são rejeitadas (o salto por coordenada usa o mesmo limite).
const MAX_COORDINATE = 1000000;

// PROPOSTA a confirmar: 24h de cooldown entre teletransportes.
const PROPOSED_COOLDOWN_HOURS = 24;

function validateDestination(x, z) {
  if (!Number.isInteger(x) || !Number.isInteger(z)) {
    return 'destino-invalido';
  }
  if (Math.abs(x) > MAX_COORDINATE || Math.abs(z) > MAX_COORDINATE) {
    return 'destino-fora-do-mundo';
  }
  return null;
}

/**
 * Valida um pedido de teletransporte.
 * @param {Object} req
 * @param {boolean} req.hasTeleportItem — item na mochila
 * @param {number} req.destinationX — coordenada X de destino
 * @param {number} req.destinationZ — coordenada Z de destino
 * @param {boolean} req.destinationFree — tile livre no servidor
 * @param {number|null} req.lastTeleportAtMs — último teletransporte (ms) ou null
 * @param {number} req.nowMs — agora (ms), relógio do servidor
 * @param {number} [req.cooldownHours] — cooldown; padrão: PROPOSTA de 24h
 * @param {boolean} [req.marchInProgress] — marcha em andamento (trava proposta)
 * @param {boolean} [req.inWar] — em guerra (trava proposta)
 * @param {boolean} [req.shieldActive] — escudo ativo (trava proposta)
 * @param {boolean} [req.throneDisputeActive] — disputa do trono ativa (trava proposta)
 * @returns {{ ok: boolean, reasons: string[] }}
 */
function validateTeleport(req) {
  if (!req || typeof req !== 'object' || Array.isArray(req)) {
    return { ok: false, reasons: ['pedido-invalido'] };
  }
  const reasons = [];
  if (req.hasTeleportItem !== true) reasons.push('sem-item-de-teletransporte');
  const destError = validateDestination(req.destinationX, req.destinationZ);
  if (destError) reasons.push(destError);
  if (req.destinationFree === false) reasons.push('destino-ocupado');
  else if (req.destinationFree !== true) reasons.push('destino-nao-verificado');
  const cooldownHours = req.cooldownHours ?? PROPOSED_COOLDOWN_HOURS;
  const cooldownMs = typeof cooldownHours === 'number' ? cooldownHours * 3600 * 1000 : NaN;
  if (!Number.isSafeInteger(req.nowMs) || req.nowMs < 0) reasons.push('relogio-invalido');
  if (typeof cooldownHours !== 'number' || !Number.isFinite(cooldownHours) || cooldownHours < 0 || !Number.isFinite(cooldownMs)) reasons.push('cooldown-invalido');
  if (req.lastTeleportAtMs !== null) {
    if (!Number.isSafeInteger(req.lastTeleportAtMs) || req.lastTeleportAtMs < 0 || req.lastTeleportAtMs > req.nowMs) reasons.push('historico-invalido');
    else if (req.nowMs - req.lastTeleportAtMs < cooldownMs) reasons.push('em-cooldown');
  }
  // Travas propostas a confirmar (Fase 6, §4, decisão 2).
  if (req.marchInProgress) reasons.push('marcha-em-andamento');
  if (req.inWar) reasons.push('em-guerra');
  if (req.shieldActive) reasons.push('escudo-ativo');
  if (req.throneDisputeActive) reasons.push('disputa-do-trono-ativa');
  return { ok: reasons.length === 0, reasons };
}

module.exports = {
  MAX_COORDINATE,
  PROPOSED_COOLDOWN_HOURS,
  validateTeleport,
};
