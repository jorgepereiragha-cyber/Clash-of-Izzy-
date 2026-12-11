// Dragão acompanhante da marcha — Clash of Izzy Oficial.
//
// O dragão equipado já aplicava bônus na liquidação da marcha, mas relido
// no momento da chegada: trocar de dragão no meio da marcha mudava o bônus
// e a tela não mostrava dragão nenhum. Agora o dragão é fotografado no
// despacho, junto do snapshot do herói (marches.hero_snapshot_json, campo
// `dragon`), e a liquidação usa a fotografia — o mesmo padrão do Gate B.
//
// Semântica do campo `dragon` no snapshot:
// - ausente  -> marcha anterior a esta entrega: liquida como antes, com o
//               dragão equipado atual (legado, sem perda nem ganho);
// - null     -> despacho sem dragão equipado: nenhum bônus de dragão;
// - objeto   -> {dragon_key, level, bond} congelados no despacho. Os % são
//               sempre recalculados do catálogo canônico, nunca lidos do
//               JSON gravado — snapshot adulterado não inventa poder.
// Snapshot inválido não libera bônus atual: vira "sem dragão".
import { DRAGON_BY_KEY, getDragonCombatBonuses } from "./dragon-catalog.js";

function validProgress(value) {
  const n = Math.floor(Number(value));
  return Number.isSafeInteger(n) ? Math.max(1, Math.min(100, n)) : 1;
}

// Fotografia do dragão equipado para gravar no despacho. Linha ausente ou
// chave fora do catálogo vira null explícito (sem dragão nesta marcha).
export function dragonSnapshotForDispatch(row) {
  const key = typeof row?.dragon_key === "string" ? row.dragon_key : "";
  if (!Object.hasOwn(DRAGON_BY_KEY, key)) return null;
  return { dragon_key: key, level: validProgress(row.level), bond: validProgress(row.bond) };
}

// Lê o campo `dragon` de um hero_snapshot_json.
// Devolve {state:"legacy"|"none"|"frozen", dragon:{dragon_key,level,bond}|null}.
export function dragonFromMarchSnapshot(snapshotJson) {
  if (snapshotJson == null) return { state: "legacy", dragon: null };
  if (typeof snapshotJson !== "string" || !snapshotJson) return { state: "none", dragon: null };
  let parsed;
  try { parsed = JSON.parse(snapshotJson); } catch { return { state: "none", dragon: null }; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { state: "none", dragon: null };
  if (!Object.hasOwn(parsed, "dragon")) return { state: "legacy", dragon: null };
  if (parsed.dragon === null) return { state: "none", dragon: null };
  const frozen = dragonSnapshotForDispatch(parsed.dragon);
  return frozen ? { state: "frozen", dragon: frozen } : { state: "none", dragon: null };
}

// Dragão que vale na liquidação: o congelado no despacho; no legado, o
// equipado atual (comportamento anterior); sem dragão, null.
export function dragonForMarchSettlement(snapshotJson, currentRow) {
  const { state, dragon } = dragonFromMarchSnapshot(snapshotJson);
  if (state === "frozen") return dragon;
  if (state === "legacy") return dragonSnapshotForDispatch(currentRow);
  return null;
}

// Visão pública do dragão da marcha para o mapa/cartão: arte pintada
// oficial, nome, raridade, nível e % reais recalculados do catálogo.
export function marchDragonView(snapshotJson, currentRow) {
  const row = dragonForMarchSettlement(snapshotJson, currentRow);
  if (!row) return null;
  const dragon = DRAGON_BY_KEY[row.dragon_key];
  const bonuses = getDragonCombatBonuses(row);
  return {
    key: dragon.key,
    name: dragon.name,
    art: dragon.art,
    rarity: dragon.rarity,
    element: dragon.element,
    level: row.level,
    bond: row.bond,
    attackPercent: bonuses.attackPercent,
    defensePercent: bonuses.defensePercent,
    frozen: dragonFromMarchSnapshot(snapshotJson).state === "frozen",
  };
}
