// Pacote de Boas-Vindas de Izzy + skin premium Aurora dos Fundadores (300 primeiros).
// Regras no servidor, nada confiado ao cliente. Padrão idempotente do
// onboarding-bonus.js (tutorial, 500 gemas) e do master-pack.js:
// INSERT OR IGNORE + changes() = 1 encadeado no batch. Segunda tentativa = 409.
//
// Tabelas reais usadas (lidas no repo): heroes(kingdom_id, hero_key,
// hero_name, level, experience, rarity 'common'|'rare'|'epic'|'legendary'|
// 'mythic'), inventory_items(kingdom_id, item_key, quantity),
// hero_inventory(kingdom_id, hero_key, fragments, ...),
// kingdom_cosmetics(kingdom_id, item_id, kind, equipped_slot),
// kingdom_mailbox(kingdom_id, source_key, title, body, reward_key).
// A skin de fundador NÃO entra na tabela paga `skins` (nunca vendida):
// vive em kingdom_cosmetics com kind='founder'.
//
// Skin de fundador: 30 dias a partir da ENTREGA (granted_at + 30 dias),
// expiração no servidor. Quando acaba, a skin sai (equipped_slot limpo
// pelo servidor); o selo de pioneiro (título + número de série 1–300)
// fica para sempre. Sem renovação automática, sem cobrança, sem venda.
//
// Elegibilidade (colisão C-012): só reinos criados APÓS a ativação do pacote
// podem resgatar. A janela de 30 dias é contada da criação do reino, então
// reinos de teste/seed criados pouco antes do lançamento ainda estariam
// dentro da janela e tomariam os seriais 1–121. A migração 0064 grava o
// instante da ativação em founder_eligibility; sem a linha, o comportamento
// antigo é mantido (compatível com os testes unitários).

export const FOUNDER_SKIN_ID = "aurora_dos_fundadores";
export const FOUNDER_SKIN_ITEM_ID = "founder_aurora_castle";
export const FOUNDER_LIMIT = 300;
export const FOUNDER_DURATION_DAYS = 30;
export const FOUNDER_CLAIM_WINDOW_DAYS = 30;
export const WELCOME_CLAIM_WINDOW_DAYS = 30;

export const FOUNDER_BONUSES = Object.freeze({
  attackPercent: 0.5,
  defensePercent: 0.5,
  healthPercent: 0.5,
  criticalChancePercent: 0,
});

// Tetos reais: skins + equipamentos ATQ 2,5 / DEF 2,5 / Vida 2 / Crítico 0,75.
export const SKIN_BONUS_CEILINGS = Object.freeze({
  attackPercent: 2.5,
  defensePercent: 2.5,
  healthPercent: 2,
  criticalChancePercent: 0.75,
});

// Heróis iniciais — nomes e números reais de hero-catalog.js (rarity white = 'common').
export const STARTER_HEROES = Object.freeze({
  soldado_basico: Object.freeze({ name: "Darian Ferrovale", title: "Sentinela do Primeiro Muro", hp: 500, attack: 80, defense: 60, speed: 30, skill: "Golpe Rápido", skillPower: 1.2, type: "infantaria" }),
  arqueiro_comum: Object.freeze({ name: "Lyria Falcobruma", title: "Batedora de Folhavento", hp: 400, attack: 100, defense: 40, speed: 45, skill: "Flecha Simples", skillPower: 1.3, type: "arqueiro" }),
  cavaleiro_iniciante: Object.freeze({ name: "Torven Galopardo", title: "Escudeiro da Aurora", hp: 600, attack: 90, defense: 70, speed: 50, skill: "Investida", skillPower: 1.4, type: "cavalaria" }),
  curandeiro_aldeia: Object.freeze({ name: "Elara Ervalume", title: "Curadora do Vale Azul", hp: 450, attack: 50, defense: 50, speed: 35, skill: "Cura Menor", skillPower: 1.1, type: "suporte" }),
});

export const WELCOME_STAGES = Object.freeze([
  Object.freeze({
    stage: 1,
    id: "primeiro_amanhecer",
    name: "Primeiro Amanhecer",
    trigger: "kingdom_created",
    heroChoice: ["soldado_basico", "arqueiro_comum", "cavaleiro_iniciante", "curandeiro_aldeia"],
    resources: { food: 3000, wood: 3000, stone: 1500 },
    gems: 0,
  }),
  Object.freeze({
    stage: 2,
    id: "primeiro_treino",
    name: "Primeiro Treino",
    trigger: "tutorial_complete",
    gems: 100,
    accelerators: [
      { itemId: "acc_5min", quantity: 2 },
      { itemId: "train_1h", quantity: 1 },
    ],
  }),
  Object.freeze({
    stage: 3,
    id: "segundo_dia",
    name: "Segundo Dia",
    trigger: "daily_reward_day_2_claimed",
    heroFragments: 5,
    accelerators: [{ itemId: "res_1h", quantity: 1 }],
  }),
]);

// Puro: a skin está ativa? `grant` vem do D1 (granted_at, expires_at ISO UTC).
// O cliente nunca decide — o state do reino chama isto a cada leitura.
export function isFounderSkinActive(grant, nowUtc) {
  if (!grant || !grant.expires_at) return false;
  const now = new Date(nowUtc);
  const expires = new Date(grant.expires_at);
  if (!Number.isFinite(now.getTime()) || !Number.isFinite(expires.getTime())) return false;
  return now.getTime() < expires.getTime();
}

// Puro: dias inteiros restantes (0 quando expirada). Para exibir o contador.
export function founderSkinDaysLeft(grant, nowUtc) {
  if (!isFounderSkinActive(grant, nowUtc)) return 0;
  const ms = new Date(grant.expires_at).getTime() - new Date(nowUtc).getTime();
  return Math.ceil(ms / 86400000);
}

// Puro: expiração a partir da entrega (UTC, ISO 8601).
export function founderSkinExpiresAt(grantedAtIso) {
  const granted = new Date(grantedAtIso);
  if (!Number.isFinite(granted.getTime())) return null;
  return new Date(granted.getTime() + FOUNDER_DURATION_DAYS * 86400000).toISOString();
}

// Puro: bônus da skin respeita os tetos reais (nunca soma acima do teto).
export function founderBonusesWithinCeilings(bonuses, existing) {
  const total = { ...existing };
  for (const key of Object.keys(FOUNDER_BONUSES)) {
    total[key] = Number(total[key] || 0) + Number(bonuses[key] || 0);
    if (total[key] > SKIN_BONUS_CEILINGS[key]) return false;
  }
  return true;
}

// Expiração no servidor: tira a skin do slot quando o prazo passa.
// Chamar na leitura do state do reino (nunca no cliente).
export function sweepExpiredFounderSkinStatements(db, kingdomId, nowIso) {
  return [
    db.prepare(`UPDATE kingdom_cosmetics SET equipped_slot=NULL
      WHERE kingdom_id=? AND item_id=? AND equipped_slot IS NOT NULL
      AND EXISTS(SELECT 1 FROM founder_skin_grants g WHERE g.kingdom_id=? AND g.expires_at<=?)`)
      .bind(kingdomId, FOUNDER_SKIN_ITEM_ID, kingdomId, nowIso),
    db.prepare(`INSERT OR IGNORE INTO kingdom_mailbox(kingdom_id, source_key, title, body, reward_key)
      SELECT ?, 'founder-skin-expired', 'A Aurora se despediu', 'Sua Aurora dos Fundadores completou 30 dias e voltou ao céu. O selo de Pioneiro de Izzy fica com você para sempre.', ''
      WHERE EXISTS(SELECT 1 FROM founder_skin_grants g WHERE g.kingdom_id=? AND g.expires_at<=?)
      AND NOT EXISTS(SELECT 1 FROM kingdom_mailbox m WHERE m.kingdom_id=? AND m.source_key='founder-skin-expired')`)
      .bind(kingdomId, kingdomId, nowIso, kingdomId),
  ];
}

const welcomeEligibilitySql = `SELECT p.id AS player_id, k.id AS kingdom_id,
  date(k.created_at) AS created_date,
  EXISTS(SELECT 1 FROM player_nicknames n WHERE n.player_id=p.id) AS name_done,
  EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='construction' AND q.target_key='farm') AS farm_done,
  EXISTS(SELECT 1 FROM kingdom_queues q WHERE q.kingdom_id=k.id AND q.queue_type='training') AS training_done,
  EXISTS(SELECT 1 FROM daily_reward_claims d WHERE d.player_id=p.id AND d.cycle_day=2) AS day2_done,
  EXISTS(SELECT 1 FROM welcome_package_claims c WHERE c.player_id=p.id AND c.stage=?) AS claimed,
  EXISTS(SELECT 1 FROM welcome_package_claims c WHERE c.player_id=p.id AND c.stage=1) AS stage1_done
  FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?`;

// GET devolve o estado (etapas, elegibilidade, fundador). POST resgata uma etapa.
// Body: { stage: 1|2|3, heroKey?: "soldado_basico"|... } — heroKey só na etapa 1.
export async function handleWelcomePackage(request, env, playerId, json) {
  if (!["GET", "POST"].includes(request.method)) return json({ error: "Método não permitido." }, 405);
  if (request.method === "GET") {
    const rows = await env.DB.prepare(
      `SELECT stage FROM welcome_package_claims WHERE player_id=(SELECT id FROM players WHERE player_id=?)`
    ).bind(playerId).all();
    const claimed = (rows.results || []).map((r) => Number(r.stage));
    const founder = await env.DB.prepare(
      `SELECT serial, granted_at, expires_at FROM founder_skin_grants WHERE player_id=(SELECT id FROM players WHERE player_id=?)`
    ).bind(playerId).first();
    const now = new Date().toISOString();
    return json({
      stages: WELCOME_STAGES.map((s) => ({ ...s, claimed: claimed.includes(s.stage) })),
      founder: founder
        ? { serial: founder.serial, active: isFounderSkinActive(founder, now), daysLeft: founderSkinDaysLeft(founder, now), seal: "Pioneiro de Izzy", expiresAt: founder.expires_at }
        : null,
    });
  }
  let body = {};
  try { body = await request.json(); } catch { return json({ error: "Corpo inválido." }, 400); }
  const stage = Number(body.stage);
  const def = WELCOME_STAGES.find((s) => s.stage === stage);
  if (!def) return json({ error: "Etapa inválida." }, 400);
  const row = await env.DB.prepare(welcomeEligibilitySql).bind(stage, playerId).first();
  if (!row) return json({ error: "Reino não encontrado." }, 404);
  if (row.claimed) return json({ error: "Etapa já resgatada.", stage }, 409);
  const created = new Date(String(row.created_date || "") + "T00:00:00.000Z");
  if (Number.isFinite(created.getTime()) && Date.now() - created.getTime() > WELCOME_CLAIM_WINDOW_DAYS * 86400000) {
    return json({ error: "Janela de resgate encerrada (30 dias após a criação do reino).", stage }, 409);
  }
  const eligible =
    stage === 1 ? true
    : stage === 2 ? Boolean(row.name_done && row.farm_done && row.training_done)
    : Boolean(row.day2_done && row.stage1_done);
  if (!eligible) return json({ error: "Conclua os requisitos desta etapa antes de resgatar.", stage }, 409);
  if (stage === 1 && !def.heroChoice.includes(body.heroKey)) {
    return json({ error: "Escolha um herói inicial.", stage }, 400);
  }
  const statements = [
    env.DB.prepare(`INSERT OR IGNORE INTO welcome_package_claims(player_id, kingdom_id, stage)
      SELECT p.id, k.id, ? FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?`).bind(stage, playerId),
  ];
  if (def.resources) {
    statements.push(env.DB.prepare(
      `UPDATE kingdoms SET food=food+?, wood=wood+?, stone=stone+? WHERE id=(SELECT kingdom_id FROM welcome_package_claims WHERE player_id=? AND stage=?) AND changes()=1`
    ).bind(def.resources.food, def.resources.wood, def.resources.stone, row.player_id, stage));
  }
  if (def.gems) {
    statements.push(env.DB.prepare(
      `UPDATE players SET gems=gems+? WHERE id=? AND changes()=1`
    ).bind(def.gems, row.player_id));
  }
  if (stage === 1) {
    const hero = STARTER_HEROES[body.heroKey];
    statements.push(env.DB.prepare(
      `INSERT INTO heroes(kingdom_id, hero_key, hero_name, level, experience, rarity)
       SELECT ?, ?, ?, 1, 0, 'common' WHERE changes()=1
       ON CONFLICT(kingdom_id, hero_key) DO NOTHING`
    ).bind(row.kingdom_id, body.heroKey, hero.name));
  }
  if (def.heroFragments) {
    const starter = await env.DB.prepare(
      `SELECT hero_key FROM heroes WHERE kingdom_id=? AND hero_key IN ('soldado_basico','arqueiro_comum','cavaleiro_iniciante','curandeiro_aldeia') ORDER BY id LIMIT 1`
    ).bind(row.kingdom_id).first();
    if (!starter) return json({ error: "Resgate a etapa 1 antes da etapa 3.", stage }, 409);
    statements.push(env.DB.prepare(
      `INSERT INTO hero_inventory(kingdom_id, hero_key, rarity, level, experience, stars, skill_level, fragments)
       SELECT ?, ?, 'common', 1, 0, 1, 1, ? WHERE changes()=1
       ON CONFLICT(kingdom_id, hero_key) DO UPDATE SET fragments=fragments+excluded.fragments`
    ).bind(row.kingdom_id, starter.hero_key, def.heroFragments));
  }
  for (const acc of def.accelerators || []) {
    statements.push(env.DB.prepare(
      `INSERT INTO inventory_items(kingdom_id, item_key, quantity) SELECT ?, ?, ? WHERE changes()=1
       ON CONFLICT(kingdom_id, item_key) DO UPDATE SET quantity=quantity+excluded.quantity`
    ).bind(row.kingdom_id, acc.itemId, acc.quantity));
  }
  const result = await env.DB.batch(statements);
  if (result[0]?.meta?.changes !== 1) return json({ error: "Etapa já resgatada ou indisponível.", stage }, 409);
  return json({ success: true, claimed: true, stage, stageId: def.id }, 201);
}

// GET devolve elegibilidade e contador (X/300). POST resgata a skin de fundador.
// A concessão é atômica: o contador só avança quando o serial é reservado.
export async function handleFounderSkin(request, env, playerId, json) {
  if (!["GET", "POST"].includes(request.method)) return json({ error: "Método não permitido." }, 405);
  const counter = await env.DB.prepare(`SELECT granted FROM founder_counter WHERE id=1`).first();
  const granted = Number(counter?.granted || 0);
  const existing = await env.DB.prepare(
    `SELECT serial, granted_at, expires_at FROM founder_skin_grants WHERE player_id=(SELECT id FROM players WHERE player_id=?)`
  ).bind(playerId).first();
  const now = new Date().toISOString();
  if (request.method === "GET") {
    return json({
      limit: FOUNDER_LIMIT,
      granted,
      remaining: Math.max(0, FOUNDER_LIMIT - granted),
      grant: existing
        ? { serial: existing.serial, active: isFounderSkinActive(existing, now), daysLeft: founderSkinDaysLeft(existing, now), expiresAt: existing.expires_at, seal: "Pioneiro de Izzy" }
        : null,
    });
  }
  if (existing) return json({ error: "Skin de fundador já resgatada.", serial: existing.serial }, 409);
  if (granted >= FOUNDER_LIMIT) return json({ error: "Os 300 fundadores já foram completados.", granted }, 409);
  const kingdom = await env.DB.prepare(
    `SELECT p.id AS player_id, k.id AS kingdom_id, k.created_at FROM players p JOIN kingdoms k ON k.player_id=p.id WHERE p.player_id=?`
  ).bind(playerId).first();
  if (!kingdom) return json({ error: "Reino não encontrado." }, 404);
  const created = new Date(String(kingdom.created_at || ""));
  if (Number.isFinite(created.getTime()) && Date.now() - created.getTime() > FOUNDER_CLAIM_WINDOW_DAYS * 86400000) {
    return json({ error: "Janela de resgate encerrada (30 dias após a criação do reino)." }, 409);
  }
  // C-012: reinos criados antes da ativação do pacote não resgatam a skin
  // (os seriais 1–300 são só dos primeiros reinos novos). Sem a linha da
  // migração 0064, a checagem é ignorada (banco antigo / testes unitários).
  let eligibleFrom = null;
  try {
    const row = await env.DB.prepare(`SELECT eligible_from FROM founder_eligibility WHERE id=1`).first();
    eligibleFrom = row?.eligible_from || null;
  } catch { eligibleFrom = null; }
  if (eligibleFrom && Number.isFinite(created.getTime()) && created.getTime() < Date.parse(eligibleFrom)) {
    return json({ error: "A skin de fundador é só para reinos criados após a ativação do pacote de novo jogador." }, 409);
  }
  const grantedAt = new Date().toISOString();
  const expiresAt = founderSkinExpiresAt(grantedAt);
  // C-013: a concessão vem PRIMEIRO. Antes, o contador avançava antes da
  // concessão; se a concessão fosse ignorada (duplicata em corrida), o
  // contador já tinha andado e o serial pulava um número. Agora o contador
  // só avança quando a concessão vinga (changes()=1 encadeado) e o serial é
  // o contador + 1 no instante da concessão. Sem lacunas de serial.
  const result = await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO founder_skin_grants(player_id, kingdom_id, serial, granted_at, expires_at)
      SELECT ?, ?, (SELECT granted FROM founder_counter WHERE id=1) + 1, ?, ? WHERE (SELECT granted FROM founder_counter WHERE id=1) < ?`).bind(kingdom.player_id, kingdom.kingdom_id, grantedAt, expiresAt, FOUNDER_LIMIT),
    env.DB.prepare(`UPDATE founder_counter SET granted=granted+1 WHERE id=1 AND granted<? AND changes()=1`).bind(FOUNDER_LIMIT),
    // Slot NULL de propósito: o CHECK da migração 0029 só aceita
    // head/body/weapon/relic/aura — 'castle' não é slot de cosmético
    // (skin de castelo usa kingdoms.equipped_skin_id). A Aurora é
    // possuída aqui (kind='founder') e fica ativa via founder_skin_grants.
    env.DB.prepare(`INSERT OR IGNORE INTO kingdom_cosmetics(kingdom_id, item_id, kind, equipped_slot)
      SELECT ?, ?, 'founder', NULL WHERE changes()=1`).bind(kingdom.kingdom_id, FOUNDER_SKIN_ITEM_ID),
    env.DB.prepare(`INSERT OR IGNORE INTO kingdom_mailbox(kingdom_id, source_key, title, body, reward_key)
      SELECT ?, 'founder-skin', 'Bem-vindo, Fundador', 'A Aurora dos Fundadores é sua por 30 dias. O selo de Pioneiro de Izzy fica com você para sempre.', '' WHERE changes()=1`).bind(kingdom.kingdom_id),
  ]);
  if (result[0]?.meta?.changes !== 1) {
    return json({ error: "Os 300 fundadores já foram completados ou a skin já foi resgatada.", granted }, 409);
  }
  return json({ success: true, serial: granted + 1, grantedAt, expiresAt, durationDays: FOUNDER_DURATION_DAYS, seal: "Pioneiro de Izzy" }, 201);
}
