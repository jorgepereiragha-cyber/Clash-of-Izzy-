// Trava de ocupação de heróis — P0 duplicação de USO (não de linha).
//
// Problema: o mesmo herói dava bônus em várias marchas, caçadas, rallies e
// cargos ao mesmo tempo, porque cada leitura escolhia "o melhor herói" sem
// saber onde ele já estava sendo usado. Duplicata de LINHA por reino já era
// impedida (UNIQUE kingdom_id/hero_key em heroes e hero_inventory); o que
// faltava era a trava de USO.
//
// Solução (sem tabela nova de ocupação e sem segundo banco de verdade):
// - A ocupação é registrada onde o uso acontece: marches.hero_key (marcha e
//   caçada — a caçada é uma marcha), rally_reinforcements.hero_id (rally) e
//   heroes.assigned_to (cargo 4X). A liberação é automática quando o uso
//   termina: marcha resolvida muda de status, rally encerrado muda de status,
//   cargo é desfeito com unassign. Nada fica "preso" sem um uso ativo.
// - hero_inventory é a dona da progressão (level/stars/rarity/experience).
//   syncHeroSystems (worker.js) já espelha level/experience/rarity para a
//   tabela legada heroes; aqui nunca se lê progressão de heroes.
// - bestAvailableHero() é a ÚNICA definição de "melhor herói livre": maior
//   raridade, maior level, mais estrelas, desempate por hero_key. Capacidade
//   de marcha, caçada, batalha instantânea e produção usam a mesma função.
// - Os débitos de tropa (marcha, caçada, rally) carregam as guardas de
//   conflito do herói no próprio UPDATE (heroFreeGuardSql): se o herói já
//   estiver ocupado, o débito não acontece e nenhuma tropa some — a marcha
//   ou o rally nem chega a ser criado.
// - Índices únicos parciais (migração 0068) reforçam no banco o que as
//   guardas garantem no código: um herói por marcha ativa e um herói por
//   posto 4X. O rally NÃO tem índice único sobre hero_id porque as linhas de
//   rally_reinforcements permanecem após o encerramento; um índice ali
//   bloquearia o reuso do herói para sempre. A trava do rally é a guarda
//   NOT EXISTS sobre rallies ativos (gathering/marching) no débito de tropa.
// - Invocação (worker.js, type hero_summon): duplicata NÃO cria 2ª linha —
//   ON CONFLICT(kingdom_id, hero_key) DO UPDATE soma fragmentos. O actionId
//   é gerado no servidor (crypto.randomUUID()) a cada requisição e NÃO é
//   aceito do cliente: não existe chave de idempotência do cliente para a
//   invocação; um reenvio do cliente é uma nova convocação com novo débito.
//   Essa é uma limitação conhecida, fora deste P0 (ver PR).

export const HERO_OCCUPANCY_KINDS = Object.freeze({
  march: "march",
  hunt: "hunt",
  rally: "rally",
  cargo: "cargo",
});

export const HERO_KEY_PATTERN = /^[a-z0-9_-]{1,100}$/;
export function isValidHeroKey(value) {
  return typeof value === "string" && HERO_KEY_PATTERN.test(value);
}

// Guardas de conflito para UM herói específico (débitos de tropa). Os `?`
// são (kingdom_id, hero_key) repetidos na ordem marcha, cargo, rally — ver
// heroFreeGuardBindings().
export const HERO_MARCH_CONFLICT_SQL =
  "NOT EXISTS(SELECT 1 FROM marches m WHERE m.kingdom_id=? AND m.hero_key=? AND m.status='marching')";
export const HERO_CARGO_CONFLICT_SQL =
  "NOT EXISTS(SELECT 1 FROM heroes occupied WHERE occupied.kingdom_id=? AND occupied.hero_key=? AND occupied.assigned_to IS NOT NULL)";
export const HERO_RALLY_CONFLICT_SQL =
  "NOT EXISTS(SELECT 1 FROM rally_reinforcements rr JOIN rallies r ON r.id=rr.rally_id JOIN heroes h ON h.id=rr.hero_id WHERE h.kingdom_id=? AND h.hero_key=? AND r.status IN ('gathering','marching'))";

export function heroFreeGuardSql() {
  return HERO_MARCH_CONFLICT_SQL + " AND " + HERO_CARGO_CONFLICT_SQL + " AND " + HERO_RALLY_CONFLICT_SQL;
}
export function heroFreeGuardBindings(kingdomId, heroKey) {
  return [kingdomId, heroKey, kingdomId, heroKey, kingdomId, heroKey];
}

// Guarda correlacionada por linha (para bestAvailableHero): o herói da linha
// hi está livre quando não está em marcha ativa, nem em cargo 4X, nem em
// rally ativo. Não usa `?` para hero_key — usa hi.hero_key / h.id da linha.
export const HERO_FREE_ROW_GUARD_SQL =
  "NOT EXISTS(SELECT 1 FROM marches m WHERE m.kingdom_id=hi.kingdom_id AND m.hero_key=hi.hero_key AND m.status='marching') " +
  "AND NOT EXISTS(SELECT 1 FROM heroes occupied WHERE occupied.kingdom_id=hi.kingdom_id AND occupied.hero_key=hi.hero_key AND occupied.assigned_to IS NOT NULL) " +
  "AND NOT EXISTS(SELECT 1 FROM rally_reinforcements rr JOIN rallies r ON r.id=rr.rally_id WHERE rr.kingdom_id=hi.kingdom_id AND rr.hero_id=h.id AND r.status IN ('gathering','marching'))";

// Melhor herói LIVRE do reino — fonte única de verdade para bônus de herói.
// Ordem única de desempate: raridade, level, estrelas, hero_key.
export const BEST_AVAILABLE_HERO_SQL =
  "SELECT h.id,hi.hero_key,hi.level,hi.stars,hi.rarity,hi.experience,COALESCE(h.hero_name,hi.hero_key) AS name " +
  "FROM hero_inventory hi LEFT JOIN heroes h ON h.kingdom_id=hi.kingdom_id AND h.hero_key=hi.hero_key " +
  "WHERE hi.kingdom_id=? AND " + HERO_FREE_ROW_GUARD_SQL + " " +
  "ORDER BY CASE hi.rarity WHEN 'gold' THEN 4 WHEN 'purple' THEN 3 WHEN 'blue' THEN 2 ELSE 1 END DESC," +
  "hi.level DESC,hi.stars DESC,hi.hero_key LIMIT 1";

export async function bestAvailableHero(db, kingdomId) {
  if (!db || !Number.isSafeInteger(Number(kingdomId)) || Number(kingdomId) < 1) return null;
  return (await db.prepare(BEST_AVAILABLE_HERO_SQL).bind(Number(kingdomId)).first()) || null;
}

// Herói de uma marcha na liquidação: o herói registrado no despacho
// (marches.hero_key). Marchas legadas sem herói registrado usam o melhor
// herói livre atual, como antes.
export async function heroForMarchSettlement(db, kingdomId, heroKey) {
  if (isValidHeroKey(heroKey)) {
    const row = await db.prepare(
      "SELECT h.id,hi.hero_key,hi.level,hi.stars,hi.rarity,hi.experience,COALESCE(h.hero_name,hi.hero_key) AS name " +
      "FROM hero_inventory hi LEFT JOIN heroes h ON h.kingdom_id=hi.kingdom_id AND h.hero_key=hi.hero_key " +
      "WHERE hi.kingdom_id=? AND hi.hero_key=?"
    ).bind(kingdomId, heroKey).first();
    if (row) return row;
  }
  return bestAvailableHero(db, kingdomId);
}

// Estado de ocupação do reino: {hero_key: {occupiedBy, occupiedRef}}.
// Marcha e caçada vêm de marches (a caçada é uma marcha com linha em
// monster_hunt_marches); rally vem de rally_reinforcements ativo; cargo vem
// de heroes.assigned_to.
export async function heroOccupancyForKingdom(db, kingdomId) {
  if (!db || !Number.isSafeInteger(Number(kingdomId)) || Number(kingdomId) < 1) return {};
  const rows = await db.prepare(
    "SELECT m.hero_key AS hero_key,CASE WHEN EXISTS(SELECT 1 FROM monster_hunt_marches h WHERE h.march_id=m.id) THEN 'hunt' ELSE 'march' END AS occupied_by,CAST(m.id AS TEXT) AS occupied_ref " +
    "FROM marches m WHERE m.kingdom_id=? AND m.status='marching' AND m.hero_key IS NOT NULL " +
    "UNION ALL SELECT h.hero_key,'rally',rr.rally_id FROM rally_reinforcements rr JOIN rallies r ON r.id=rr.rally_id JOIN heroes h ON h.id=rr.hero_id " +
    "WHERE rr.kingdom_id=? AND r.status IN ('gathering','marching') " +
    "UNION ALL SELECT hero_key,'cargo',assigned_to FROM heroes WHERE kingdom_id=? AND assigned_to IS NOT NULL"
  ).bind(Number(kingdomId), Number(kingdomId), Number(kingdomId)).all();
  const occupied = {};
  for (const row of rows.results || []) {
    occupied[row.hero_key] = { occupiedBy: row.occupied_by, occupiedRef: row.occupied_ref };
  }
  return occupied;
}
