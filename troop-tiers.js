// Pilhas de tropa canônicas por (tipo, tier) — Clash of Izzy (issue #746).
//
// Módulo puro: nenhuma leitura de banco, rede ou relógio. O Worker
// continua sendo a única autoridade de persistência; este módulo só
// define o formato que o servidor aplica em treino, marcha, retorno,
// rally, trono, PvE, PvP, hospital, caça e eventos.
//
// FORMATO CANÔNICO — chaves "tipo:tier", ex.: "swordsman:16".
// - Toda escrita nova do servidor usa a forma canônica, sempre com o
//   tier explícito (inclusive ":1"), para que a comparação de replay
//   (units_json) e o débito SQL sejam exatos por pilha.
// - A leitura aceita também a forma legada plana ("swordsman" = T1),
//   então marchas, rallies e guarnições criados antes desta mudança
//   continuam liquidando no tier certo, sem migração de dados.
// - Tier 20 (ou maior) é rejeitado em qualquer entrada; o CHECK da
//   migração 0062 (tier BETWEEN 1 AND 19) é a última barreira no D1.
// - Obter T11+ continua travado pela guarda de evolução do servidor
//   (flag TROOP_EVOLUTION_T11_19_ENABLED, issue #746): este módulo
//   só faz o código aceitar T1–T19 quando a tropa já existe.
import { TROOP_MAX_TIER, TROOP_MIN_TIER, TROOP_TYPES } from "./troop-catalog.js";

export const TROOP_STACK_SEPARATOR = ":";
// 11 tipos x 19 tiers: número máximo de pilhas distintas numa formação.
export const TROOP_MAX_STACKS = 209;
// Teto por pilha numa marcha (mesmo teto por tipo da regra anterior).
export const TROOP_MAX_MARCH_STACK_QUANTITY = 10000;

/** Chave canônica de uma pilha: "tipo:tier" (ex.: "swordsman:16"). */
export function troopStackKey(unitType, tier) {
  if (!Object.hasOwn(TROOP_TYPES, unitType)) throw new Error("Tipo de tropa inválido: " + unitType);
  if (!Number.isSafeInteger(tier) || tier < TROOP_MIN_TIER || tier > TROOP_MAX_TIER) {
    throw new Error("Tier inválido: esperado 1 a 19, recebido " + tier);
  }
  return unitType + TROOP_STACK_SEPARATOR + tier;
}

/**
 * Decodifica uma chave de pilha. Aceita "tipo:tier" e a forma legada
 * plana "tipo" (tier 1). Devolve null para tipo desconhecido, tier
 * fora de 1–19 (inclui T20), tier não inteiro ou formato inválido.
 */
export function parseTroopStackKey(key) {
  if (typeof key !== "string" || !key) return null;
  const separator = key.indexOf(TROOP_STACK_SEPARATOR);
  if (separator < 0) {
    return Object.hasOwn(TROOP_TYPES, key) ? { unitType: key, tier: 1 } : null;
  }
  const unitType = key.slice(0, separator);
  const tierText = key.slice(separator + 1);
  if (!Object.hasOwn(TROOP_TYPES, unitType)) return null;
  if (!/^(?:[1-9]|1[0-9])$/.test(tierText)) return null;
  return { unitType, tier: Number(tierText) };
}

function sortTroopUnits(units) {
  const typeOrder = Object.keys(TROOP_TYPES);
  const rows = Object.entries(units).map(([key, quantity]) => {
    const parsed = parseTroopStackKey(key);
    return { key, quantity, unitType: parsed.unitType, tier: parsed.tier };
  });
  rows.sort((a, b) => typeOrder.indexOf(a.unitType) - typeOrder.indexOf(b.unitType) || a.tier - b.tier);
  return Object.fromEntries(rows.map(({ key, quantity }) => [key, quantity]));
}

/**
 * Validação estrita de um mapa de tropas vindo do cliente.
 * Devolve o mapa normalizado (chaves canônicas, ordem determinística)
 * ou null quando qualquer pilha é inválida: tipo desconhecido, tier
 * fora de 1–19, quantidade fora de 1..maxPerStack, total acima de
 * maxTotal, pilhas demais, ou a mesma pilha escrita duas vezes
 * ("swordsman" e "swordsman:1" juntas). Nunca soma nem descarta nada.
 */
export function parseTroopUnits(raw, { maxStacks = TROOP_MAX_STACKS, maxPerStack = TROOP_MAX_MARCH_STACK_QUANTITY, maxTotal = 200000 } = {}) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const entries = Object.entries(raw);
  if (!entries.length || entries.length > maxStacks) return null;
  const units = {};
  let total = 0;
  for (const [key, value] of entries) {
    const parsed = parseTroopStackKey(key);
    if (!parsed) return null;
    if (!Number.isSafeInteger(value) || value < 1 || value > maxPerStack) return null;
    const canonical = troopStackKey(parsed.unitType, parsed.tier);
    if (Object.hasOwn(units, canonical)) return null;
    units[canonical] = value;
    total += value;
    if (total > maxTotal) return null;
  }
  return sortTroopUnits(units);
}

/** Soma das quantidades de um mapa de tropas; -1 quando há valor inválido. */
export function troopUnitsTotal(units) {
  if (!units || typeof units !== "object" || Array.isArray(units)) return 0;
  let total = 0;
  for (const value of Object.values(units)) {
    if (!Number.isSafeInteger(value) || value < 0) return -1;
    total += value;
  }
  return total;
}

/** Mapa normalizado -> linhas { unit_type, tier, quantity } ordenadas. */
export function troopUnitsToRows(units) {
  const parsed = parseTroopUnits(units ?? {});
  if (!parsed) return [];
  return Object.entries(parsed).map(([key, quantity]) => {
    const { unitType, tier } = parseTroopStackKey(key);
    return { unit_type: unitType, tier, quantity };
  });
}

/**
 * Linhas de army_units -> mapa normalizado (soma pilhas repetidas).
 * Devolve null quando alguma linha tem tipo, tier ou quantidade inválidos.
 */
export function troopUnitsFromRows(rows) {
  if (!Array.isArray(rows)) return null;
  const units = {};
  for (const row of rows) {
    if (!Object.hasOwn(TROOP_TYPES, row?.unit_type)) return null;
    if (!Number.isSafeInteger(row?.tier) || row.tier < TROOP_MIN_TIER || row.tier > TROOP_MAX_TIER) return null;
    if (!Number.isSafeInteger(row?.quantity) || row.quantity < 1) return null;
    const key = troopStackKey(row.unit_type, row.tier);
    units[key] = (units[key] || 0) + row.quantity;
  }
  return sortTroopUnits(units);
}

/**
 * Leitura tolerante de JSON já persistido (units_json, troop_data,
 * garrison_json). Aceita o formato canônico e o legado plano e soma
 * pilhas repetidas; descarta só pilhas inválidas. Usada na liquidação,
 * nunca na admissão de uma ordem nova (lá vale parseTroopUnits).
 */
export function readPersistedTroopUnits(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const units = {};
  for (const [key, value] of Object.entries(raw)) {
    const parsed = parseTroopStackKey(key);
    const quantity = Math.max(0, Math.floor(Number(value) || 0));
    if (!parsed || quantity < 1) continue;
    const canonical = troopStackKey(parsed.unitType, parsed.tier);
    units[canonical] = (units[canonical] || 0) + quantity;
  }
  return sortTroopUnits(units);
}

// ---------------------------------------------------------------------------
// Fragmentos SQL para chaves "tipo:tier" dentro de json_each(...).
// `column` é a coluna `key` do json_each (ex.: "key", "requested.key",
// "req.key"). Chaves legadas sem ":" valem tier 1. Os fragmentos são
// expressões puras (sem placeholders novos), então a ordem dos `bind`
// das consultas existentes não muda.
// ---------------------------------------------------------------------------

/** Expressão SQL do unit_type a partir de uma chave json_each. */
export function troopKeyTypeExpr(column) {
  // O ":" é um literal entre aspas: sem aspas o SQLite o lê como início
  // de parâmetro nomeado e rejeita a consulta ("unrecognized token: ':'").
  return "(CASE WHEN instr(" + column + ",':')>0 THEN substr(" + column + ",1,instr(" + column + ",':')-1) ELSE " + column + " END)";
}

/** Expressão SQL do tier a partir de uma chave json_each (legado = 1). */
export function troopKeyTierExpr(column) {
  return "(CASE WHEN instr(" + column + ",':')>0 THEN CAST(substr(" + column + ",instr(" + column + ",':')+1) AS INTEGER) ELSE 1 END)";
}
