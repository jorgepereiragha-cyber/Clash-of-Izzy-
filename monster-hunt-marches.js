import { evaluateMonsterHunt, HUNT_ELDER_DAILY_CAP, HUNT_ENERGY_MAX, HUNT_RULES } from "./monster-hunt-policy.js";
import { troopKeyTypeExpr, troopKeyTierExpr } from "./troop-tiers.js";
import { respawnDueMonsters, CHRISTMAS_MONSTER_KEYS, christmasMonstersVisibleAt } from "./world-monsters.js";
import {withExpeditionSlotGuard} from "./resource-expedition-accounting.js";
import {heroFreeGuardSql,heroFreeGuardBindings} from "./hero-occupancy.js";

const eligibilityErrors = {
  HUNT_LEVEL_LOCKED: "Derrote uma criatura do nível anterior para liberar este alvo.",
  INSUFFICIENT_ENERGY: "Energia de caça insuficiente.",
};

export async function dispatchMonsterHunt(env, { kingdomId, region, playerId, monsterId, generation, requestId, unitsJson, unitCount, maxSlots, damage, startedAt, arrivesAt, heroKey, snapshotJson }) {
  const db = env.DB;
  const key = `${kingdomId}:${requestId.toLowerCase()}`;
  const existing = async () => {
    const row = await db.prepare(`SELECT h.monster_id,h.generation,m.units_json FROM monster_hunt_marches h
      JOIN marches m ON m.id=h.march_id WHERE h.dispatch_key=?`).bind(key).first();
    if (!row) return null;
    return row.monster_id===monsterId&&row.generation===generation&&row.units_json===unitsJson
      ? { ok: true } : { status: 409, error: "Esta identificação já foi usada para outra expedição." };
  };
  const replay = await existing();
  if (replay) return replay;

  const now = Math.floor(Date.parse(startedAt) / 1000);
  await respawnDueMonsters(env, region, now);
  const [targets, progress] = await db.batch([
    db.prepare("SELECT * FROM world_monsters WHERE id=? AND map_region=?").bind(monsterId, region),
    db.prepare("SELECT energy,updated_at,revision,cleared_level FROM monster_hunt_progress WHERE kingdom_id=?").bind(kingdomId),
  ]);
  const target = targets.results[0];
  const prior = progress.results[0];
  if (!target) return { status: 404, error: "Criatura não encontrada neste mundo." };
  // C-016: monstro natalino fora da janela do evento não pode ser caçado,
  // mesmo com o id conhecido (a listagem já os esconde fora da janela).
  // A hora é a do servidor, nunca a enviada pelo cliente.
  if (CHRISTMAS_MONSTER_KEYS.has(target.monster_key) && !christmasMonstersVisibleAt(Date.now(),env))
    return { status: 409, error: "A Festa das Luzes de Inverno ainda não começou (ou já terminou)." };
  if (target.generation !== generation) return { status: 409, error: "A criatura reapareceu. Selecione-a novamente." };
  const hunt = evaluateMonsterHunt({ monster: target, kingdomRegion: region, clearedLevel: prior?.cleared_level, energyRow: prior, now });
  if (!hunt.ok) return { status: 409, error: eligibilityErrors[hunt.code] || "Criatura indisponível para caça." };
  // Teto anti-fazenda: formas Anciãs (nível 20+) têm no máximo 3 abates por reino e por dia.
  if (hunt.level >= 20) {
    const today = new Date(now * 1000).toISOString().slice(0, 10);
    const cap = await db.prepare("SELECT elder_kills FROM monster_hunt_daily WHERE kingdom_id=? AND day=?").bind(kingdomId, today).first();
    if ((cap?.elder_kills ?? 0) >= HUNT_ELDER_DAILY_CAP) return { status: 409, error: "Limite diário de caças Anciãs atingido (3 por dia)." };
  }

  // A precondição de versão vincula o gasto de energia ao mesmo lote do destacamento.
  const result = await db.batch([
    db.prepare(withExpeditionSlotGuard(`UPDATE army_units SET quantity=quantity-CAST((SELECT value FROM json_each(?) WHERE ${troopKeyTypeExpr("key")}=unit_type AND ${troopKeyTierExpr("key")}=tier) AS INTEGER)
      WHERE kingdom_id=? AND EXISTS(SELECT 1 FROM json_each(?) req WHERE ${troopKeyTypeExpr("req.key")}=army_units.unit_type AND ${troopKeyTierExpr("req.key")}=army_units.tier)
      AND (SELECT COUNT(*) FROM json_each(?) requested JOIN army_units available
        ON available.kingdom_id=? AND available.tier=${troopKeyTierExpr("requested.key")} AND available.unit_type=${troopKeyTypeExpr("requested.key")}
        WHERE available.quantity>=CAST(requested.value AS INTEGER))=?
      AND (SELECT COUNT(*) FROM marches WHERE kingdom_id=? AND status='marching')<?
      AND COALESCE((SELECT revision FROM monster_hunt_progress WHERE kingdom_id=?),-1)=?
      AND EXISTS(SELECT 1 FROM world_monsters w JOIN kingdoms k ON k.id=?
        WHERE w.id=? AND w.map_region=k.map_region AND w.generation=? AND w.hp>0 AND w.respawn_at=0)
      AND NOT EXISTS(SELECT 1 FROM monster_hunt_marches WHERE dispatch_key=?)
      AND NOT EXISTS(SELECT 1 FROM monster_hunt_marches h JOIN marches m ON m.id=h.march_id
        WHERE m.kingdom_id=? AND m.status='marching' AND h.monster_id=? AND h.generation=?)${heroKey?` AND ${heroFreeGuardSql()}`:""}`,env,"army_units.kingdom_id"))
      .bind(unitsJson, kingdomId, unitsJson, unitsJson, kingdomId, unitCount, kingdomId, maxSlots,
        kingdomId, prior?.revision ?? -1, kingdomId, monsterId, generation, key, kingdomId, monsterId, generation,
        ...(heroKey?heroFreeGuardBindings(kingdomId, heroKey):[])),
    // A marcha da caçada registra o herói: sem ele, o bônus de caçada seria
    // dado de novo a outra marcha simultânea. O débito acima já recusou o
    // herói ocupado, então aqui só se registra quem foi usado.
    db.prepare(`INSERT INTO marches(kingdom_id,march_type,units_json,hero_key,hero_snapshot_json,status,started_at,arrives_at)
      SELECT ?,'attack',?,?,?,'marching',?,? WHERE changes()=?`).bind(kingdomId, unitsJson, heroKey||null, snapshotJson||null, startedAt, arrivesAt, unitCount),
    db.prepare(`INSERT INTO monster_hunt_marches(march_id,dispatch_key,monster_id,generation,level,damage,energy_cost)
      SELECT last_insert_rowid(),?,?,?,?,?,? WHERE changes()=1`)
      .bind(key, monsterId, generation, hunt.level, damage, hunt.energyCost),
    db.prepare(`INSERT INTO monster_hunt_progress(kingdom_id,energy,updated_at,revision)
      SELECT ?,?,?,1 WHERE changes()=1 ON CONFLICT(kingdom_id) DO UPDATE SET
        energy=excluded.energy,updated_at=excluded.updated_at,revision=monster_hunt_progress.revision+1`)
      .bind(kingdomId, hunt.energyAfter, hunt.energyUpdatedAt),
    db.prepare(`INSERT INTO action_logs(kingdom_id,player_id,action_type,details_json)
      SELECT ?,?,'march_started',json_object('marchType','hunt','monsterId',?,'generation',?) WHERE changes()=1`)
      .bind(kingdomId, playerId, monsterId, generation),
  ]);
  if (result[2]?.meta?.changes) return { ok: true };
  return await existing() || { status: 409, error: "A caça não pôde partir. Verifique as tropas, filas, energia e disponibilidade da criatura." };
}

export function monsterHuntSettlement(db, march, { kingdomId, token, resolvedAt, guard }) {
  const { id, monster_id: monsterId, hunt_level: level } = march;
  const { rewardFood, rewardWood, rewardStone, rewardGems, rewardFragments, rewardEssence, respawnSeconds } = HUNT_RULES[level];
  const claimed = [id, kingdomId, token];
  const outcome = "(SELECT outcome FROM monster_hunt_marches WHERE march_id=?)";
  const won = `${outcome}='victory' AND ${guard}`;
  return [
    // Classifica usando o PV da geração atual dentro da mesma transação que aplica o dano.
    db.prepare(`UPDATE monster_hunt_marches SET (outcome,damage_dealt)=(SELECT
      CASE WHEN w.id IS NULL THEN 'unavailable' WHEN w.hp<=damage THEN 'victory' ELSE 'wounded' END,
      COALESCE(MIN(w.hp,damage),0) FROM kingdoms k LEFT JOIN world_monsters w
      ON w.id=monster_id AND w.generation=monster_hunt_marches.generation AND w.map_region=k.map_region
      AND w.hp>0 AND w.respawn_at=0 WHERE k.id=?) WHERE march_id=? AND ${guard}`)
      .bind(kingdomId, id, ...claimed),
    db.prepare(`UPDATE world_monsters SET hp=hp-(SELECT damage_dealt FROM monster_hunt_marches WHERE march_id=?),
      respawn_at=CASE WHEN ${outcome}='victory' THEN ? ELSE 0 END
      WHERE id=? AND ${outcome} IN ('victory','wounded') AND ${guard}`)
      .bind(id, id, Math.floor(Date.parse(resolvedAt) / 1000) + respawnSeconds, monsterId, id, ...claimed),
    db.prepare(`UPDATE monster_hunt_progress SET cleared_level=MAX(cleared_level,?),revision=revision+1
      WHERE kingdom_id=? AND ${won}`).bind(level, kingdomId, id, ...claimed),
    db.prepare(`UPDATE monster_hunt_progress SET energy=MIN(?,energy+(SELECT energy_cost FROM monster_hunt_marches WHERE march_id=?)),
      revision=revision+1 WHERE kingdom_id=? AND ${outcome}='unavailable' AND ${guard}`)
      .bind(HUNT_ENERGY_MAX, id, kingdomId, id, ...claimed),
    db.prepare(`UPDATE kingdoms SET food=food+?,wood=wood+? WHERE id=? AND ${won}`)
      .bind(rewardFood, rewardWood, kingdomId, id, ...claimed),
    db.prepare(`UPDATE kingdoms SET stone=stone+? WHERE id=? AND ${won}`)
      .bind(rewardStone, kingdomId, id, ...claimed),
    db.prepare(`UPDATE players SET gems=gems+? WHERE id=(SELECT player_id FROM kingdoms WHERE id=?) AND ${won}`)
      .bind(rewardGems, kingdomId, id, ...claimed),
    db.prepare(`INSERT INTO kingdom_monster_materials(kingdom_id,essence,hero_fragments)
      SELECT ?,?,? WHERE ${won} ON CONFLICT(kingdom_id) DO UPDATE SET
      essence=essence+excluded.essence,hero_fragments=hero_fragments+excluded.hero_fragments`)
      .bind(kingdomId, rewardEssence, rewardFragments, id, ...claimed),
    db.prepare(`INSERT INTO monster_hunt_daily(kingdom_id,day,elder_kills)
      SELECT ?,strftime('%Y-%m-%d','now'),1 WHERE ${won} AND ? >= 20
      ON CONFLICT(kingdom_id,day) DO UPDATE SET elder_kills=elder_kills+1`)
      .bind(kingdomId, level, id, ...claimed),
    // O livro-razão registra só o que foi pago: recompensa zero não vira
    // linha (monstros nv 1–18 não pagam pedra nem gemas; Anciãos pagam).
    db.prepare(`INSERT INTO resource_ledger(kingdom_id,resource,amount,reason)
      SELECT ?,'food',?,'caça de Eldoria' WHERE ${won} AND ? > 0 UNION ALL
      SELECT ?,'wood',?,'caça de Eldoria' WHERE ${won} AND ? > 0 UNION ALL
      SELECT ?,'stone',?,'caça de Eldoria' WHERE ${won} AND ? > 0 UNION ALL
      SELECT ?,'gems',?,'caça de Eldoria' WHERE ${won} AND ? > 0`)
      .bind(kingdomId, rewardFood, id, ...claimed, rewardFood, kingdomId, rewardWood, id, ...claimed, rewardWood,
        kingdomId, rewardStone, id, ...claimed, rewardStone, kingdomId, rewardGems, id, ...claimed, rewardGems),
  ];
}
