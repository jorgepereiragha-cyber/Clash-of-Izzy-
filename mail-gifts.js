// Presentes por correio + códigos de ativação (Clash of Izzy Oficial).
//
// Padrão traduzido dos servidores privados de referência (presente mensal
// VIP por correio com lista de itens e botão Coletar; códigos gratuitos
// divulgados para resgate), com arte/nome próprios e economia VALORIZADA:
// nada de ouro ilimitado nem quantidades infladas. Âncoras reais do jogo:
// ouro inicial 1.000, recompensa diária até 500 gemas no dia 7, boas-vindas
// 3.000 comida/3.000 madeira, loja 5.000 de recurso = 500 de ouro, forja
// lendária 7.200 de ouro. Os pacotes abaixo valem poucos dias de progresso.
//
// Segurança/idempotência (mesmo padrão de daily-rewards.js e mail_claim):
// - O conteúdo do pacote vive SÓ neste catálogo do servidor; o cliente
//   nunca informa itens nem quantidades.
// - A carta é única por (kingdom_id, source_key) — UNIQUE da tabela — e a
//   coleta é um batch guardado por changes()=1: a primeira coleta marca
//   claimed_at e credita; qualquer repetição/concorrência credita zero.
// - Código de ativação: uma vez por reino, travado pela PK de
//   gift_code_redemptions no mesmo batch que cria a carta no correio.
// - Flags desligadas por padrão: VIP_MONTHLY_GIFT_ENABLED e
//   GIFT_CODES_ENABLED só ligam com "true" explícito no ambiente, após os
//   gates de lançamento. Pix/VIP/comércio não são tocados aqui.

export const VIP_MONTHLY_GIFT_FLAG = "VIP_MONTHLY_GIFT_ENABLED";
export const GIFT_CODES_FLAG = "GIFT_CODES_ENABLED";

const item = (key, label, quantity, art) => Object.freeze({ key, label, quantity, art });

// Arte oficial existente do Clash of Izzy (nenhuma arte de terceiros).
const ART = Object.freeze({
  gems: "/assets/art/izzy-altar-convocacao.webp",
  gold: "/assets/art/seals/izzy-selo-pioneiro.webp",
  food: "/assets/art/izzy-boas-vindas-pacote.webp",
  wood: "/assets/art/izzy-city.webp",
  stone: "/assets/art/castle/izzy-castelo-p3.webp",
  iron: "/assets/art/eldoria/legendary-forge.svg",
  heroFragment: "/assets/art/izzy-banner-loja-vip-herois.webp",
  powerCrystal: "/assets/art/dragons/izzy-dragao-egide-astral.webp",
  imperialSeal: "/assets/art/izzy-throne.webp",
});

export const GIFT_PACKAGES = Object.freeze({
  // Presente mensal VIP: generoso e visível, limitado a 1x por mês por
  // reino elegível. Nasce atrás de flag desligada.
  vip_monthly: Object.freeze({
    id: "vip_monthly",
    title: "Presente mensal VIP — Clash of Izzy Oficial",
    body: "A Coroa de Eldoria agradece sua lealdade. Colete o presente mensal do seu reino.",
    items: Object.freeze([
      item("gems", "Gemas", 500, ART.gems),
      item("gold", "Ouro", 3000, ART.gold),
      item("food", "Comida", 20000, ART.food),
      item("wood", "Madeira", 20000, ART.wood),
      item("stone", "Pedra", 10000, ART.stone),
      item("iron", "Ferro", 5000, ART.iron),
      item("hero_fragment_common", "Fragmento de herói", 5, ART.heroFragment),
      item("power_crystal", "Cristal de Poder", 1, ART.powerCrystal),
      item("imperial_seal", "Brasão Imperial", 1, ART.imperialSeal),
    ]),
  }),
  // Código de boas-vindas: impulso inicial valorizado, uma vez por conta.
  code_welcome: Object.freeze({
    id: "code_welcome",
    title: "Código de boas-vindas — Clash of Izzy Oficial",
    body: "Código resgatado com sucesso. Colete o pacote de boas-vindas do seu reino.",
    items: Object.freeze([
      item("gems", "Gemas", 200, ART.gems),
      item("gold", "Ouro", 2000, ART.gold),
      item("food", "Comida", 5000, ART.food),
      item("wood", "Madeira", 5000, ART.wood),
      item("stone", "Pedra", 2500, ART.stone),
      item("iron", "Ferro", 1000, ART.iron),
      item("hero_fragment_common", "Fragmento de herói", 1, ART.heroFragment),
    ]),
  }),
  // Código de evento: recompensa menor, janela curta, uma vez por conta.
  code_event: Object.freeze({
    id: "code_event",
    title: "Código de evento — Clash of Izzy Oficial",
    body: "Código de evento resgatado. Colete a recompensa do seu reino.",
    items: Object.freeze([
      item("gems", "Gemas", 100, ART.gems),
      item("gold", "Ouro", 1000, ART.gold),
      item("food", "Comida", 3000, ART.food),
      item("iron", "Ferro", 500, ART.iron),
      item("hero_fragment_common", "Fragmento de herói", 1, ART.heroFragment),
    ]),
  }),
});

// Códigos públicos de divulgação. O código em si não é segredo: a trava é
// uma vez por reino + janela de validade + flag desligada até a publicação.
export const GIFT_CODES = Object.freeze({
  IZZY2026: Object.freeze({ code: "IZZY2026", packageId: "code_welcome", expiresAt: "2027-12-31" }),
  COROA2026: Object.freeze({ code: "COROA2026", packageId: "code_event", expiresAt: "2027-01-31" }),
});

const RESOURCE_KEYS = new Set(["food", "wood", "stone", "iron", "gold"]);
const INVENTORY_KEYS = new Set(["hero_fragment_common", "power_crystal", "imperial_seal"]);

export function giftCodesEnabled(env) {
  return env?.[GIFT_CODES_FLAG] === "true";
}
export function vipMonthlyGiftEnabled(env) {
  return env?.[VIP_MONTHLY_GIFT_FLAG] === "true";
}

export function normalizeGiftCode(raw) {
  const code = String(raw || "").trim().toUpperCase();
  return /^[A-Z0-9]{4,24}$/.test(code) ? code : null;
}

// source_key carrega o pacote (allowlist do servidor) e o período:
//   gift:vip_monthly:2026-12 | gift:code_welcome:IZZY2026
export function giftPackageFromSourceKey(sourceKey) {
  const match = /^gift:([a-z_]+):[A-Za-z0-9-]+$/.exec(String(sourceKey || ""));
  if (!match || !Object.hasOwn(GIFT_PACKAGES, match[1])) return null;
  return GIFT_PACKAGES[match[1]];
}

export function publicGiftPackage(pkg) {
  return {
    id: pkg.id,
    title: pkg.title,
    items: pkg.items.map(({ key, label, quantity, art }) => ({ key, label, quantity, art })),
  };
}

// Envia a carta do pacote ao correio do reino. INSERT OR IGNORE sobre a
// UNIQUE(kingdom_id, source_key): reenvio do mesmo período/código não
// duplica a carta. Retorna true somente quando a carta foi criada agora.
export async function deliverGiftMail(env, kingdomId, pkg, periodKey) {
  const sourceKey = `gift:${pkg.id}:${periodKey}`;
  const result = await env.DB.prepare(
    "INSERT OR IGNORE INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) VALUES(?,?,?,?,'gift_package')"
  ).bind(kingdomId, sourceKey, pkg.title, pkg.body).run();
  return result?.meta?.changes === 1;
}

// Presente mensal VIP: só com flag ligada e reino VIP ativo informado pelo
// chamador (o backend VIP continua desligado até os gates; sem VIP ativo
// nada é entregue). Uma carta por mês (período AAAA-MM em UTC).
export async function deliverVipMonthlyGift(env, kingdomId, { vipActive, now = new Date() } = {}) {
  if (!vipMonthlyGiftEnabled(env)) return { delivered: false, reason: "disabled" };
  if (vipActive !== true) return { delivered: false, reason: "not_vip" };
  const period = now.toISOString().slice(0, 7);
  const created = await deliverGiftMail(env, kingdomId, GIFT_PACKAGES.vip_monthly, period);
  return { delivered: created, reason: created ? "created" : "already_delivered", period };
}

// Resgate de código: flag ligada + código válido + dentro da validade.
// Batch atômico: registra o resgate (PK kingdom_id+code_key) e só então
// cria a carta. Segunda tentativa, mesmo concorrente, não cria nada.
export async function redeemGiftCode(env, kingdomId, rawCode, { now = new Date() } = {}) {
  if (!giftCodesEnabled(env)) return { ok: false, status: 403, error: "Códigos de ativação ainda não estão ativos." };
  const code = normalizeGiftCode(rawCode);
  const entry = code && Object.hasOwn(GIFT_CODES, code) ? GIFT_CODES[code] : null;
  if (!entry) return { ok: false, status: 404, error: "Código não encontrado." };
  const today = now.toISOString().slice(0, 10);
  if (today > entry.expiresAt) return { ok: false, status: 410, error: "Código expirado." };
  const pkg = GIFT_PACKAGES[entry.packageId];
  const results = await env.DB.batch([
    env.DB.prepare(
      "INSERT OR IGNORE INTO gift_code_redemptions(kingdom_id,code_key) VALUES(?,?)"
    ).bind(kingdomId, entry.code),
    env.DB.prepare(
      "INSERT OR IGNORE INTO kingdom_mailbox(kingdom_id,source_key,title,body,reward_key) SELECT ?,?,?,?,'gift_package' WHERE changes()=1"
    ).bind(kingdomId, `gift:${pkg.id}:${entry.code}`, pkg.title, pkg.body),
  ]);
  if (results[0]?.meta?.changes !== 1 || results[1]?.meta?.changes !== 1) {
    return { ok: false, status: 409, error: "Código já resgatado neste reino." };
  }
  return { ok: true, status: 201, package: publicGiftPackage(pkg) };
}

// Coleta (botão Coletar): exactly-once. O primeiro UPDATE marca claimed_at
// somente se ainda não coletado; todos os créditos são guardados por
// changes()=1 encadeado no mesmo batch transacional do D1. Repetição,
// clique duplo ou concorrência creditam zero e retornam 409.
export async function claimGiftMail(env, kingdomId, playerDbId, mailId) {
  if (!Number.isSafeInteger(mailId) || mailId < 1) {
    return { ok: false, status: 400, error: "Mensagem inválida." };
  }
  const mail = await env.DB.prepare(
    "SELECT id,source_key,reward_key,claimed_at FROM kingdom_mailbox WHERE id=? AND kingdom_id=?"
  ).bind(mailId, kingdomId).first();
  if (!mail || mail.reward_key !== "gift_package") {
    return { ok: false, status: 404, error: "Presente não encontrado." };
  }
  const pkg = giftPackageFromSourceKey(mail.source_key);
  if (!pkg) return { ok: false, status: 409, error: "Presente indisponível." };
  if (mail.claimed_at) return { ok: false, status: 409, error: "Presente já coletado." };

  const resources = pkg.items.filter((entry) => RESOURCE_KEYS.has(entry.key));
  const gems = pkg.items.find((entry) => entry.key === "gems");
  const inventory = pkg.items.filter((entry) => INVENTORY_KEYS.has(entry.key));

  const statements = [
    env.DB.prepare(
      "UPDATE kingdom_mailbox SET claimed_at=CURRENT_TIMESTAMP,read_at=COALESCE(read_at,CURRENT_TIMESTAMP) WHERE id=? AND kingdom_id=? AND reward_key='gift_package' AND claimed_at IS NULL"
    ).bind(mailId, kingdomId),
  ];
  if (resources.length) {
    const sets = resources.map((entry) => `${entry.key}=${entry.key}+?`).join(",");
    statements.push(env.DB.prepare(
      `UPDATE kingdoms SET ${sets},updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()=1`
    ).bind(...resources.map((entry) => entry.quantity), kingdomId));
  }
  if (gems) {
    statements.push(env.DB.prepare(
      "UPDATE players SET gems=gems+? WHERE id=? AND changes()=1"
    ).bind(gems.quantity, playerDbId));
  }
  for (const entry of inventory) {
    statements.push(env.DB.prepare(
      "INSERT INTO inventory_items(kingdom_id,item_key,quantity) SELECT ?,?,? WHERE changes()=1 ON CONFLICT(kingdom_id,item_key) DO UPDATE SET quantity=quantity+excluded.quantity"
    ).bind(kingdomId, entry.key, entry.quantity));
  }
  const results = await env.DB.batch(statements);
  if (results.some((entry) => entry?.meta?.changes !== 1)) {
    return { ok: false, status: 409, error: "Presente já coletado ou indisponível." };
  }
  return { ok: true, status: 200, package: publicGiftPackage(pkg) };
}
