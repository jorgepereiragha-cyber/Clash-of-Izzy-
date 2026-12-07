/**
 * GOAT 23 — Fase 4: bônus de % por tier e por ramo de tropa.
 *
 * Tabela oficial GOAT 23 (proposta, não implementada no repo):
 * base de +0,6% de ataque e +0,6% de defesa por tier acima de T1,
 * até +10,8% em T19. Infantaria e cavalaria com modificador por ramo
 * confirmado na análise de 04/12/2026. Arqueiros e cerco: os valores
 * propostos existem como constantes PROPOSTAS e NÃO são aplicados por
 * padrão — até a confirmação do Jorge, os dois ramos usam só a base
 * (+0,6% por tier). Ver docs/GOAT23_FASE_4_PERCENTUAL_TROPAS.md §2.2.
 *
 * Regra de ouro: o % da tropa entra na agregação do servidor UMA ÚNICA
 * VEZ, junto com herói, skin, dragão, VIP e equipamento, e o teto de
 * 30% é aplicado UMA VEZ na agregação, antes da simulação — nunca só
 * na batalha. Este módulo é puro (sem acesso a banco/rede) para poder
 * ser testado sem o Worker.
 */

'use strict';

const BASE_PER_TIER = 0.6; // % de ataque e de defesa por tier acima de T1
const COMBAT_CAP = 30; // teto global de combate, em %

// Modificador extra por tier acima de T1, por ramo (somado à base).
const BRANCH_MODIFIERS = {
  infantaria: { attack: 0.2, defense: 0.4 }, // confirmado
  cavalaria: { attack: 0.5, defense: 0.1 }, // confirmado
  arqueiros: { attack: 0, defense: 0 }, // base só — proposta NÃO aplicada
  cerco: { attack: 0, defense: 0 }, // base só — proposta NÃO aplicada
};

// Proposta a confirmar antes de codificar (NÃO aplicada por padrão).
// Arqueiros: +0,4% ataque / +0,1% defesa por tier.
// Cerco: +0,3% de ataque contra construções / +0,1% defesa por tier.
const PROPOSED_BRANCH_MODIFIERS = {
  arqueiros: { attack: 0.4, defense: 0.1 },
  cerco: { attackVsBuildings: 0.3, defense: 0.1 },
};

function validateTier(tier) {
  if (!Number.isInteger(tier) || tier < 1 || tier > 19) {
    throw new Error('Tier inválido: esperado 1 a 19, recebido ' + tier);
  }
}

function validateBranch(branch) {
  if (!Object.prototype.hasOwnProperty.call(BRANCH_MODIFIERS, branch)) {
    throw new Error('Ramo inválido: ' + branch);
  }
}

/**
 * Bônus de % da tropa por tier e ramo.
 * @returns {{ attack: number, defense: number }} — em pontos percentuais.
 */
function tierBonus(tier, branch) {
  validateTier(tier);
  validateBranch(branch);
  const steps = tier - 1;
  const mod = BRANCH_MODIFIERS[branch];
  return {
    attack: round2(steps * (BASE_PER_TIER + mod.attack)),
    defense: round2(steps * (BASE_PER_TIER + mod.defense)),
  };
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

/**
 * Aplica o teto de 30% uma vez na agregação.
 * @returns {{ gross: number, effective: number, capped: boolean }}
 */
function applyCap(grossPercent) {
  const effective = Math.min(grossPercent, COMBAT_CAP);
  return { gross: grossPercent, effective, capped: grossPercent > COMBAT_CAP };
}

/**
 * Agrega o % da tropa com as outras fontes (herói, skin, dragão, VIP,
 * equipamento) e aplica o teto uma vez. Valores em pontos percentuais.
 * @returns {{ gross: number, effective: number, capped: boolean }}
 */
function aggregatePercent({ troop, hero = 0, skin = 0, dragon = 0, vip = 0, equipment = 0 }) {
  const gross = round2(troop + hero + skin + dragon + vip + equipment);
  return applyCap(gross);
}

module.exports = {
  BASE_PER_TIER,
  COMBAT_CAP,
  BRANCH_MODIFIERS,
  PROPOSED_BRANCH_MODIFIERS,
  tierBonus,
  applyCap,
  aggregatePercent,
};
