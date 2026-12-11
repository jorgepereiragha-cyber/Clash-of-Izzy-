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

// Snapshot do herói no despacho da marcha (PASSO 5 — congelar herói).
//
// Decisão: o bônus de combate do herói é congelado no despacho e vale até o
// retorno da marcha. Um level-up no meio da marcha NÃO muda o bônus aplicado
// na liquidação; o herói volta a valer o novo nível na próxima marcha (o
// snapshot morre com a marcha resolvida). É o mesmo padrão da caçada, que já
// congela o dano no despacho (monster_hunt_marches.damage).
//
// O snapshot guarda só o que o combate usa: hero_key, level, stars, rarity,
// o id da linha heroes e os equipamentos do herói (itens + pesquisas de
// equipamento) fotografados no despacho. Trocar equipamento ou subir pesquisa
// de equipamento no meio da marcha NÃO muda o bônus da liquidação.
// Marchas legadas (hero_snapshot_json NULL) liquidam como antes, relendo o
// herói atual. Marchas novas sem herói gravam um JSON explícito, não SQL NULL.
//
// Itens de equipamento e pesquisas de equipamento fotografados no despacho.
// Só entram no snapshot os campos que equipmentBonuses usa (item_key, level,
// is_locked, enhancement; research_key, level); nada de catálogo vai junto.
const SNAPSHOT_GEAR_RESEARCH_KEYS = ["gear_forging", "gear_ward", "gear_vitality", "gear_logistics"];
function sanitizeSnapshotEquipment(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const itemKey = typeof row.item_key === "string" ? row.item_key : "";
    if (itemKey.length < 1 || itemKey.length > 100) continue;
    const level = Math.floor(Number(row.level));
    const enhancement = Math.floor(Number(row.enhancement));
    out.push({
      item_key: itemKey,
      level: Number.isSafeInteger(level) && level >= 1 ? level : 1,
      is_locked: row.is_locked ? 1 : 0,
      enhancement: Number.isSafeInteger(enhancement) && enhancement >= 0 ? Math.min(10, enhancement) : 0,
    });
  }
  return out.slice(0, 8);
}
function sanitizeSnapshotGearResearch(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    if (!SNAPSHOT_GEAR_RESEARCH_KEYS.includes(row.research_key)) continue;
    const level = Math.floor(Number(row.level));
    out.push({research_key: row.research_key, level: Number.isSafeInteger(level) && level >= 0 ? Math.min(10, level) : 0});
  }
  return out;
}
// O 4º argumento é o dragão equipado no despacho (march-dragon.js): quando
// informado (mesmo null), o campo `dragon` entra na fotografia e a marcha
// liquida com ele; omitido, o snapshot fica no formato anterior (legado).
export function heroSnapshotForDispatch(hero, equipmentRows, gearResearchRows, dragonSnapshot) {
  if (!hero || !isValidHeroKey(hero.hero_key)) {
    const gearResearch = sanitizeSnapshotGearResearch(gearResearchRows);
    // Pesquisas de equipamento são do reino, mesmo sem herói equipado.
    const bare = gearResearch.length ? {hero_key: null, gear_research: gearResearch} : {hero_key: null};
    if (dragonSnapshot !== undefined) bare.dragon = dragonSnapshot;
    return JSON.stringify(bare);
  }
  const level = Math.max(1, Math.floor(Number(hero.level) || 1));
  const stars = Math.max(1, Math.floor(Number(hero.stars) || 1));
  const snapshot = {hero_key: hero.hero_key, level, stars, rarity: String(hero.rarity || "white")};
  if (Number.isSafeInteger(Number(hero.id)) && Number(hero.id) >= 1) snapshot.id = Number(hero.id);
  const equipment = sanitizeSnapshotEquipment(equipmentRows);
  if (equipment.length > 0) snapshot.equipment = equipment;
  const gearResearch = sanitizeSnapshotGearResearch(gearResearchRows);
  if (gearResearch.length > 0) snapshot.gear_research = gearResearch;
  if (dragonSnapshot !== undefined) snapshot.dragon = dragonSnapshot;
  return JSON.stringify(snapshot);
}

export function heroFromMarchSnapshot(snapshotJson, heroKey) {
  if (typeof snapshotJson !== "string" || !snapshotJson) return null;
  let parsed;
  try { parsed = JSON.parse(snapshotJson); } catch { return null; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  if (!isValidHeroKey(parsed.hero_key)) return null;
  if (isValidHeroKey(heroKey) && parsed.hero_key !== heroKey) return null;
  const level = Math.floor(Number(parsed.level));
  const stars = Math.floor(Number(parsed.stars));
  if (!Number.isSafeInteger(level) || level < 1) return null;
  if (!Number.isSafeInteger(stars) || stars < 1) return null;
  const hero = {hero_key: parsed.hero_key, level, stars, rarity: String(parsed.rarity || "white"), name: parsed.hero_key};
  if (Number.isSafeInteger(Number(parsed.id)) && Number(parsed.id) >= 1) hero.id = Number(parsed.id);
  return hero;
}

// Somente SQL NULL identifica marcha legada e permite leitura viva.
// Ausência de itens/pesquisa em um snapshot novo significa conjunto vazio.
// Snapshot inválido não pode liberar bônus atuais na liquidação.
export function heroGearFromSnapshot(snapshotJson) {
  if (snapshotJson == null) return null;
  const empty = {equipment: [], gearResearch: []};
  if (typeof snapshotJson !== "string" || !snapshotJson) return empty;
  let parsed;
  try { parsed = JSON.parse(snapshotJson); } catch { return empty; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return empty;
  if (parsed.hero_key !== null && !isValidHeroKey(parsed.hero_key)) return empty;
  return {
    equipment: parsed.hero_key === null ? [] : sanitizeSnapshotEquipment(parsed.equipment),
    gearResearch: sanitizeSnapshotGearResearch(parsed.gear_research),
  };
}

// Herói de uma marcha na liquidação: o snapshot do despacho
// (marches.hero_snapshot_json) quando existe, sem reler o herói atual.
// Marchas legadas sem snapshot usam o herói registrado no despacho
// (marches.hero_key); sem ele, o melhor herói livre atual, como antes.
export async function heroForMarchSettlement(db, kingdomId, heroKey, snapshotJson) {
  // Apenas SQL NULL é legado. Snapshot explícito sem herói ou inválido não ganha bônus ao liquidar.
  if (snapshotJson != null) return heroFromMarchSnapshot(snapshotJson, heroKey);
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
