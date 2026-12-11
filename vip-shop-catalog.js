// Loja VIP — Clash of Izzy
// DESENHO DE CATÁLOGO APENAS. Vendas, PIX e Mercado Pago DESLIGADOS.
// Nada neste arquivo ativa compra, cobra valor ou concede item no jogo.
// Fontes reais (repo, leitura em 07/12/2026):
//   - hero-catalog.js (18 templates base) + hero-expansion.js (47 expansão; 65 invocáveis + 5 sazonais = 70)
//   - dragon-catalog.js (9 dragões; só o equipado dá bônus; teto de bônus 5.5)
//   - skin-sets.js (4 conjuntos de panteão, 5 peças cada; tetos de bônus de conjunto)
//   - castle-vip.js (Prestígio P1–P7 do castelo; custos em gemas e bônus reais — progressão
//     SEPARADA da Loja VIP, não confundir)
//   - equipment-system.js (slots, raridades, bônus de conjunto lendário, forja por raridade)
//   - level-packs.js (pacotes P1–P8, preços em centavos de BRL; P4–P8 são PROPOSTAS comerciais)
//   - master-pack.js (Pacote Master: R$ 399,00; 10.000 gemas; 3 dragões dourados; único)
//   - Proposta de design do panteão de Clash of Izzy
//     (15 heróis-deuses, status "design": 8 dourados / 6 roxos / 1 azul; números
//     propostos, não dados do servidor — usados aqui só para os deuses sem
//     correspondente no catálogo real; Anúbis, Ísis e Hórus já existem em
//     hero-catalog.js e o catálogo real é canônico sobre eles)
// Itens marcados source:"real" reproduzem números do repo. Itens source:"proposta"
// são valores de design novos, calibrados nas faixas reais, e precisam de homologação
// comercial e de balanceamento antes de qualquer ativação.

import { HERO_TEMPLATES } from "./hero-catalog.js";
import { EQUIPMENT_CATALOG, EQUIPMENT_PROGRESSION, equipmentPercentStats } from "./equipment-catalog.js";

export const VIP_SALES_LOCK = Object.freeze({
  enabled: false,
  salesDisabled: true,
  pixDisabled: true,
  mercadoPagoDisabled: true,
  // A trava é aplicada no Worker (nunca só na interface). Enquanto enabled === false,
  // getVipShopView() devolve o catálogo como vitrine e purchaseAvailable === false.
  reason:
    "Vendas desligadas até a homologação completa: prévia #818 com duas contas, " +
    "Android/visual em aparelho físico, carga até 900 e 24h de estabilidade.",
  unlockGate: Object.freeze([
    "Homologar a prévia #818 isolada com duas contas (mapa, marcha, 5 milhões, idempotência)",
    "Aprovar preços em BRL e em gemas com o dono do jogo (P4–P8 dos level-packs já são propostas)",
    "Confirmar no Worker: compra só após confirmação do provedor, ledger idempotente, sem duplicação",
    "Testar restore de backup e trava de manutenção antes de ligar qualquer venda",
  ]),
});

// 1 ponto VIP por gema gasta na Loja VIP (PROPOSTA) + caminho gratuito abaixo.
// Os limiares usam a mesma escala dos custos reais de Prestígio (castle-vip.js:
// 1.000 / 2.500 / 5.000 / 10.000 / 20.000 / 40.000 / 80.000 gemas) para não criar
// uma segunda economia com escala incompatível.
export const VIP_TIERS = Object.freeze([
  { level: 1, name: "VIP 1 · Senhor", pointsRequired: 1000, cumulativePointsRequired: 1000 },
  { level: 2, name: "VIP 2 · Barão", pointsRequired: 5000, cumulativePointsRequired: 5000 },
  { level: 3, name: "VIP 3 · Conde", pointsRequired: 15000, cumulativePointsRequired: 15000 },
  { level: 4, name: "VIP 4 · Duque", pointsRequired: 40000, cumulativePointsRequired: 40000 },
  { level: 5, name: "VIP 5 · Rei", pointsRequired: 80000, cumulativePointsRequired: 80000 },
  { level: 6, name: "VIP Máximo · Soberano", pointsRequired: 150000, cumulativePointsRequired: 150000 },
]);

// Caminho gratuito (PROPOSTA): ~393 pontos/dia de jogo ativo
// (login diário 100 + missões diárias 150 + evento semanal 1.000/7 dias).
// VIP 1 em ~3 dias; VIP Máximo em ~12 meses. Nenhum herói, dragão ou equipamento
// é exclusivo de pagamento: a Loja VIP antecipa e acelera, nunca tranca poder.
export const VIP_FREE_PATH = Object.freeze({
  dailyLoginPoints: 100,
  dailyQuestPoints: 150,
  weeklyEventPoints: 1000,
  estimatedPointsPerDay: 393,
  estimatedDaysToVip1: 3,
  estimatedDaysToVipMax: 382,
});

// Tetos de equilíbrio (PROPOSTA, ancorados nos tetos reais do código):
//  - skin-sets.js: ataque 2,5% / defesa 2,5% / vida 2% / crítico 0,75% (soma de conjuntos)
//  - dragon-catalog.js: bônus de dragão com teto 5,5
//  - hero-catalog.js: faixas de bônus de combate por raridade (ouro: ataque/defesa 13–20%)
// A Loja VIP COMPARTILHA esses tetos — nunca soma além deles.
export const VIP_BALANCE_CAPS = Object.freeze({
  attackPercent: 2.5,
  defensePercent: 2.5,
  healthPercent: 2,
  criticalChancePercent: 0.75,
  dragonBonusCap: 5.5,
  heroCombatBandGold: Object.freeze({ attack: [13, 20], defense: [13, 20] }),
  forbidden: Object.freeze([
    "vitória automática em batalha",
    "treinamento ou construção instantâneos",
    "duplicação de recursos",
    "imunidade a ataque ou bypass de escudo/muralha",
    "acesso ao Trono sem disputa",
    "herói, dragão ou equipamento que não exista no caminho gratuito",
  ]),
});

// ---------------------------------------------------------------------------
// HERÓIS — os mais fortes do catálogo. Fragmentos: roxo = 40, dourado = 65
// (HERO_RARITY.fragments, real). Preços em gemas: PROPOSTA.
// ---------------------------------------------------------------------------
export const VIP_HEROES = Object.freeze([
  // --- Roxo / Épico — REAL (hero-catalog.js) — VIP 1 ---
  { key: "merlin_arquimago", name: "Meridran Astrolume", title: "Arquiteto dos Arcanos", pantheon: "Aurendal", rarity: "purple", type: "suporte", stats: { hp: 2800, attack: 650, defense: 250, speed: 65 }, skill: "Meteoro Ancestral", skillPower: 5.0, fragmentsToSummon: 40, vipTier: 1, gemPrice: 1200, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  { key: "genghis_khan", name: "Kharzun Ventobravo", title: "Senhor das Mil Selas", pantheon: "Estepes", rarity: "purple", type: "cavalaria", stats: { hp: 3200, attack: 600, defense: 300, speed: 85 }, skill: "Horda Mongol", skillPower: 4.8, fragmentsToSummon: 40, vipTier: 1, gemPrice: 1200, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  { key: "rei_artur", name: "Arthelion de Aurendal", title: "Soberano das Sete Lâminas", pantheon: "Aurendal", rarity: "purple", type: "infantaria", stats: { hp: 3500, attack: 500, defense: 400, speed: 55 }, skill: "Lâmina do Juramento", skillPower: 4.5, fragmentsToSummon: 40, vipTier: 1, gemPrice: 1200, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  { key: "joana_darc", name: "Serah Valen", title: "Sentinela da Chama Viva", pantheon: "Aurendal", rarity: "purple", type: "infantaria", stats: { hp: 4000, attack: 450, defense: 550, speed: 60 }, skill: "Fé Divina", skillPower: 4.0, fragmentsToSummon: 40, vipTier: 1, gemPrice: 1200, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  // --- Deuses egípcios, roxo / Épico — REAL (hero-catalog.js) — VIP 2 ---
  { key: "sekhmet_crimson_lioness", name: "Sekhmet", title: "A Leoa Carmesim", pantheon: "Egito", rarity: "purple", type: "cavalaria", stats: { hp: 4500, attack: 690, defense: 450, speed: 76 }, skill: "Fúria da Leoa", skillPower: 4.9, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói-deusa do Egito; nível máx. 70, 7 estrelas" },
  { key: "horus_eternal_eye", name: "Hórus", title: "Olho da Eternidade", pantheon: "Egito", rarity: "purple", type: "arqueiro", stats: { hp: 3900, attack: 700, defense: 420, speed: 70 }, skill: "Olho Celeste", skillPower: 4.8, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói-deus do Egito; nível máx. 70, 7 estrelas" },
  { key: "amun_ra_solar", name: "Amon-Rá", title: "Soberano do Disco Solar", pantheon: "Egito", rarity: "purple", type: "infantaria", stats: { hp: 4100, attack: 640, defense: 430, speed: 62 }, skill: "Presença do Meio-Dia", skillPower: 4.7, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói-deus do Egito; nível máx. 70, 7 estrelas" },
  { key: "isis_eternal_wings", name: "Ísis", title: "Senhora das Asas Eternas", pantheon: "Egito", rarity: "purple", type: "suporte", stats: { hp: 4300, attack: 520, defense: 560, speed: 60 }, skill: "Manto de Ísis", skillPower: 4.6, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói-deusa do Egito; nível máx. 70, 7 estrelas" },
  { key: "anubis_duat", name: "Anúbis", title: "Guardião das Balanças do Duat", pantheon: "Egito", rarity: "purple", type: "infantaria", stats: { hp: 4700, attack: 430, defense: 650, speed: 50 }, skill: "Vigília do Duat", skillPower: 4.5, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói-deus do Egito; nível máx. 70, 7 estrelas" },
  // --- Roxo / Épico de expansão — REAL (hero-expansion.js) — VIP 2 ---
  { key: "eldoria_purple_34", name: "Keldra Pratocéu", title: "Arqueira do Firmamento", pantheon: "Clash of Izzy", rarity: "purple", type: "arqueiro", stats: { hp: 4420, attack: 857, defense: 581, speed: 71 }, skill: "Dom de Patrulha Celeste", skillPower: 4.98, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  { key: "eldoria_purple_29", name: "Aelira Valnox", title: "Sentinela das Estrelas", pantheon: "Clash of Izzy", rarity: "purple", type: "suporte", stats: { hp: 4540, attack: 697, defense: 633, speed: 65 }, skill: "Dom de Vale Celeste", skillPower: 5.1, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  { key: "eldoria_purple_28", name: "Eldrin Setearcos", title: "Comandante dos Sete Arcos", pantheon: "Clash of Izzy", rarity: "purple", type: "arqueiro", stats: { hp: 4355, attack: 785, defense: 545, speed: 71 }, skill: "Dom de Fortaleza Alada", skillPower: 4.98, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "real", unlocks: "Herói épico jogável; nível máx. 70, 7 estrelas" },
  // --- Deuses sumérios / Anunnaki — proposta de design, sem dados do servidor.
  // Os retratos exibidos usam os caminhos ativos abaixo. Raridade e fragmentos seguem a
  // regra real de HERO_RARITY (ouro 65 fragmentos, roxo 40).
  { key: "enlil", name: "Enlil", title: "Senhor do Vento e da Tempestade", pantheon: "Suméria · Anunnaki", rarity: "gold", type: "dano", portrait: "/assets/art/heroes/izzy-enlil.webp", stats: { hp: 3400, attack: 680, defense: 320, speed: 60 }, skill: "Tempestade de Enlil", skillPower: 5.0, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "proposta", unlocks: "Herói-deus sumério (Anunnaki); nível máx. 90, 8 estrelas" },
  { key: "inanna", name: "Inanna", title: "Rainha do Céu e da Guerra", pantheon: "Suméria · Anunnaki", rarity: "gold", type: "dano", portrait: "/assets/art/heroes/izzy-inanna.webp", stats: { hp: 3200, attack: 700, defense: 300, speed: 80 }, skill: "Fúria de Inanna", skillPower: 5.2, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "proposta", unlocks: "Herói-deusa suméria (Anunnaki); nível máx. 90, 8 estrelas" },
  { key: "anu", name: "Anu", title: "Pai do Céu", pantheon: "Suméria · Anunnaki", rarity: "gold", type: "suporte", portrait: "/assets/art/heroes/izzy-anu.webp", stats: { hp: 3800, attack: 480, defense: 420, speed: 50 }, skill: "Decreto Celeste", skillPower: 4.6, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "proposta", unlocks: "Herói-deus sumério (Anunnaki); nível máx. 90, 8 estrelas" },
  { key: "enki", name: "Enki", title: "Senhor das Águas e da Sabedoria", pantheon: "Suméria · Anunnaki", rarity: "purple", type: "suporte", portrait: "/assets/art/heroes/izzy-enki.webp", stats: { hp: 3000, attack: 620, defense: 280, speed: 70 }, skill: "Corrente da Sabedoria", skillPower: 4.7, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "proposta", unlocks: "Herói-deus sumério (Anunnaki); nível máx. 70, 7 estrelas" },
  { key: "gilgamesh", name: "Gilgamesh", title: "Rei de Uruk, Dois Terços Divino", pantheon: "Suméria · Anunnaki", rarity: "purple", type: "tanque", portrait: "/assets/art/heroes/izzy-gilgamesh.webp", stats: { hp: 4200, attack: 560, defense: 480, speed: 55 }, skill: "Muralha de Uruk", skillPower: 4.4, fragmentsToSummon: 40, vipTier: 2, gemPrice: 1800, source: "proposta", unlocks: "Herói semidivino (não deus); nível máx. 70, 7 estrelas" },
  // --- Deuses gregos — PROPOSTA, ALINHADA ao mesmo catálogo entregue ---
  { key: "zeus", name: "Zeus", title: "Pai dos Deuses", pantheon: "Grécia", rarity: "gold", type: "dano", portrait: "/assets/art/heroes/izzy-zeus.webp", stats: { hp: 3600, attack: 740, defense: 340, speed: 62 }, skill: "Raio de Zeus", skillPower: 5.4, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "proposta", unlocks: "Herói-deus grego; maior multiplicador da linha de deuses (×5,4); nível máx. 90, 8 estrelas" },
  { key: "atena", name: "Atena", title: "Deusa da Estratégia", pantheon: "Grécia", rarity: "gold", type: "tanque", portrait: "/assets/art/heroes/izzy-atena.webp", stats: { hp: 3800, attack: 580, defense: 520, speed: 58 }, skill: "Égide de Atena", skillPower: 4.6, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "proposta", unlocks: "Herói-deusa grega; nível máx. 90, 8 estrelas" },
  { key: "hades", name: "Hades", title: "Senhor do Submundo", pantheon: "Grécia", rarity: "gold", type: "cerco", portrait: "/assets/art/heroes/izzy-hades.webp", stats: { hp: 3900, attack: 640, defense: 440, speed: 48 }, skill: "Portões do Submundo", skillPower: 5.0, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "proposta", unlocks: "Herói-deus grego; nível máx. 90, 8 estrelas" },
  { key: "ares", name: "Ares", title: "Deus da Guerra", pantheon: "Grécia", rarity: "purple", type: "dano", portrait: "/assets/art/heroes/izzy-ares.webp", stats: { hp: 3600, attack: 710, defense: 360, speed: 68 }, skill: "Fúria de Ares", skillPower: 5.0, fragmentsToSummon: 40, vipTier: 3, gemPrice: 2400, source: "proposta", unlocks: "Herói-deus grego; nível máx. 70, 7 estrelas" },
  { key: "apolo", name: "Apolo", title: "Arqueiro do Sol", pantheon: "Grécia", rarity: "purple", type: "dano", portrait: "/assets/art/heroes/izzy-apolo.webp", stats: { hp: 2800, attack: 700, defense: 240, speed: 78 }, skill: "Flecha Solar", skillPower: 4.9, fragmentsToSummon: 40, vipTier: 3, gemPrice: 2400, source: "proposta", unlocks: "Herói-deus grego; nível máx. 70, 7 estrelas" },
  // --- Deuses egípcios NOVOS (sem correspondente no catálogo real) — PROPOSTA ---
  // O catálogo de deuses entregue também propõe versões alternativas de Anúbis,
  // Ísis e Hórus — NÃO incluídas aqui: esses três já existem em hero-catalog.js
  // com números reais, e o catálogo real é canônico. Os retratos
  // dos três heróis seguem o catálogo oficial.
  { key: "ra", name: "Rá", title: "Senhor do Sol", pantheon: "Egito", rarity: "gold", type: "dano", portrait: "/assets/art/heroes/izzy-ra.webp", stats: { hp: 3400, attack: 720, defense: 300, speed: 60 }, skill: "Disco Solar", skillPower: 5.3, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "proposta", unlocks: "Herói-deus egípcio; nível máx. 90, 8 estrelas" },
  { key: "bastet", name: "Bastet", title: "Protetora do Lar", pantheon: "Egito", rarity: "blue", type: "suporte", portrait: "/assets/art/heroes/izzy-bastet.webp", stats: { hp: 2600, attack: 640, defense: 240, speed: 90 }, skill: "Garras da Deusa-Gata", skillPower: 4.2, fragmentsToSummon: 15, vipTier: 1, gemPrice: 900, source: "proposta", unlocks: "Herói-deusa egípcia; nível máx. 50, 6 estrelas" },
  // --- Dourado / Lendário — REAL (hero-expansion.js) — VIP 3 e VIP 4 ---
  // Nível máx. 90, 8 estrelas, 65 fragmentos para invocar. Faixa de bônus de
  // combate real (hero-catalog.js): ataque/defesa 13–20% no máximo da progressão.
  { key: "eldoria_gold_41", name: "Tyren Valcar", title: "Cavaleiro da Coroa", pantheon: "Clash of Izzy", rarity: "gold", type: "cavalaria", stats: { hp: 7365, attack: 1287, defense: 988, speed: 95 }, skill: "Dom de Estepes Reais", skillPower: 6.6, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_47", name: "Saryndra Infinitaflor", title: "Dama da Rosa Dourada", pantheon: "Clash of Izzy", rarity: "gold", type: "suporte", stats: { hp: 7410, attack: 1205, defense: 1059, speed: 80 }, skill: "Dom de Jardins Eternos", skillPower: 6.6, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_39", name: "Vhaldrin Espadaestelar", title: "General das Estrelas", pantheon: "Clash of Izzy", rarity: "gold", type: "infantaria", stats: { hp: 7620, attack: 1223, defense: 1079, speed: 73 }, skill: "Dom de Trono Astral", skillPower: 6.36, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_45", name: "Fenrion Tormenta", title: "Lança da Tempestade", pantheon: "Clash of Izzy", rarity: "gold", type: "cavalaria", stats: { hp: 7300, attack: 1251, defense: 988, speed: 93 }, skill: "Dom de Céu das Torres", skillPower: 6.36, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_40", name: "Iskaria Alvorada", title: "Senhora dos Mil Ventos", pantheon: "Clash of Izzy", rarity: "gold", type: "arqueiro", stats: { hp: 7160, attack: 1305, defense: 935, speed: 86 }, skill: "Dom de Jardim Celeste", skillPower: 6.48, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_46", name: "Orarya Tronoalto", title: "Protetora do Firmamento", pantheon: "Clash of Izzy", rarity: "gold", type: "suporte", stats: { hp: 7345, attack: 1193, defense: 1041, speed: 79 }, skill: "Dom de Palácio dos Ventos", skillPower: 6.48, fragmentsToSummon: 65, vipTier: 3, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_37", name: "Aurelion Auriforte", title: "Rei da Primeira Aurora", pantheon: "Clash of Izzy", rarity: "gold", type: "infantaria", stats: { hp: 7490, attack: 1199, defense: 1043, speed: 71 }, skill: "Dom da Coroa Real", skillPower: 6.12, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_43", name: "Caldor Lendaurora", title: "Mestre das Lâminas", pantheon: "Clash of Izzy", rarity: "gold", type: "infantaria", stats: { hp: 7555, attack: 1187, defense: 1079, speed: 71 }, skill: "Dom de Salões Radiantes", skillPower: 6.12, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_38", name: "Zerya Coroasolar", title: "Imperatriz da Alvorada", pantheon: "Clash of Izzy", rarity: "gold", type: "suporte", stats: { hp: 7475, attack: 1181, defense: 1041, speed: 77 }, skill: "Dom de Templo Radiante", skillPower: 6.24, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_44", name: "Lysandra Coronalume", title: "Vigia do Sol Duplo", pantheon: "Clash of Izzy", rarity: "gold", type: "arqueiro", stats: { hp: 7420, attack: 1269, defense: 935, speed: 84 }, skill: "Dom de Observatório Solar", skillPower: 6.24, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
  { key: "eldoria_gold_42", name: "Maeritha Fênixmar", title: "Guardião da Fênix", pantheon: "Clash of Izzy", rarity: "gold", type: "suporte", stats: { hp: 7410, attack: 1145, defense: 1041, speed: 75 }, skill: "Dom de Ninho das Chamas", skillPower: 6.0, fragmentsToSummon: 65, vipTier: 4, gemPrice: 3500, source: "real", unlocks: "Herói lendário dourado; nível máx. 90, 8 estrelas" },
]);

// ---------------------------------------------------------------------------
// DRAGÕES na Loja VIP — REAL (dragon-catalog.js). Só o dragão equipado dá bônus.
// ---------------------------------------------------------------------------
export const VIP_DRAGONS = Object.freeze([
  { key: "storm_rune", name: "Fúria Rúnica", rarity: "purple", element: "Raio", attack: 2.9, defense: 2.2, skill: "Fulgor Rúnico", unlockCost: { food: 22000, wood: 18000, stone: 15000, gold: 8500, castle: 12 }, vipTier: 2, gemPrice: 2000, source: "real", unlocks: "Dragão roxo; bônus só quando equipado" },
  { key: "jade_guardian", name: "Guardião Esmeralda", rarity: "purple", element: "Terra", attack: 2.2, defense: 3.0, skill: "Muralha Esmeralda", unlockCost: { food: 24000, wood: 16000, stone: 18000, gold: 9000, castle: 12 }, vipTier: 2, gemPrice: 2000, source: "real", unlocks: "Dragão roxo; bônus só quando equipado" },
  { key: "abyss_wing", name: "Asa do Abismo", rarity: "purple", element: "Sombra", attack: 2.7, defense: 2.7, skill: "Véu do Abismo", unlockCost: { food: 23000, wood: 20000, stone: 16000, gold: 9000, castle: 12 }, vipTier: 2, gemPrice: 2000, source: "real", unlocks: "Dragão roxo; bônus só quando equipado" },
  { key: "sun_ascendant", name: "Ascendente Solar", rarity: "gold", element: "Sol", attack: 5.4, defense: 4.3, skill: "Coroa Solar", master: true, vipTier: 4, gemPrice: null, brlPrice: 399.0, source: "real", unlocks: "Dragão dourado do Pacote Master (R$ 399,00 — real); bônus só quando equipado" },
  { key: "astral_aegis", name: "Égide Astral", rarity: "gold", element: "Estrelas", attack: 4.2, defense: 5.5, skill: "Égide Estelar", master: true, vipTier: 4, gemPrice: null, brlPrice: 399.0, source: "real", unlocks: "Dragão dourado do Pacote Master (R$ 399,00 — real); bônus só quando equipado" },
  { key: "imperial_drake", name: "Dragão da Coroa", rarity: "gold", element: "Ouro", attack: 5.0, defense: 5.0, skill: "Juramento Imperial", master: true, vipTier: 4, gemPrice: null, brlPrice: 399.0, source: "real", unlocks: "Dragão dourado do Pacote Master (R$ 399,00 — real); bônus só quando equipado" },
]);


// Pacotes VIP de dragões (artes pintadas enviadas por Jorge em 10/12/2026,
// sem identidade de expansão correspondente): vitrine somente leitura,
// preço em Diamantes como proposta e bônus % desenhados dentro do teto
// real de dragão (5,5%). Os mais fortes são dourados VIP 5-6. Nenhum
// poder aplicado e nenhum botão de compra até os gates de lançamento.
export const VIP_DRAGON_PACKS = Object.freeze([
  { id: "dragon_pack_dourado_castelo", name: "Dragão Dourado do Castelo de Eldoria", title: "Pacote VIP de dragão dourado · Clash of Izzy Oficial", rarity: "gold", element: "Ouro", skill: "Guardião do Castelo Dourado", attack: 5.2, defense: 4.8, vipTier: 6, gemPrice: 20000, source: "proposta", unlocks: "Dragão dourado de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
  { id: "dragon_pack_celestial_branco", name: "Dragão Celestial Branco de Eldoria", title: "Pacote VIP de dragão celestial · Clash of Izzy Oficial", rarity: "gold", element: "Luz", skill: "Aurora Celestial", attack: 4.6, defense: 5.2, vipTier: 6, gemPrice: 19000, source: "proposta", unlocks: "Dragão celestial dourado de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
  { id: "dragon_pack_vulcanico_lava", name: "Dragão Vulcânico de Eldoria", title: "Pacote VIP de dragão vulcânico · Clash of Izzy Oficial", rarity: "gold", element: "Fogo", skill: "Erupção de Eldoria", attack: 5.5, defense: 3.8, vipTier: 5, gemPrice: 17000, source: "proposta", unlocks: "Dragão vulcânico dourado de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
  { id: "dragon_pack_cristal_esmeralda", name: "Dragão Cristal Esmeralda de Eldoria", title: "Pacote VIP de dragão de cristal · Clash of Izzy Oficial", rarity: "purple", element: "Cristal", skill: "Prisma Esmeralda", attack: 4.2, defense: 4.6, vipTier: 4, gemPrice: 14000, source: "proposta", unlocks: "Dragão de cristal de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
  { id: "dragon_pack_neon", name: "Dragão Neon de Eldoria", title: "Pacote VIP de dragão neon · Clash of Izzy Oficial", rarity: "purple", element: "Raio", skill: "Circuito Neon", attack: 4.8, defense: 3.6, vipTier: 4, gemPrice: 13000, source: "proposta", unlocks: "Dragão neon de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
  { id: "dragon_pack_azul_mares", name: "Dragão Azul das Marés de Eldoria", title: "Pacote VIP de dragão das marés · Clash of Izzy Oficial", rarity: "purple", element: "Água", skill: "Maré Serena", attack: 3.8, defense: 4.4, vipTier: 4, gemPrice: 12000, source: "proposta", unlocks: "Dragão das marés de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
  { id: "dragon_pack_areias", name: "Dragão das Areias de Eldoria", title: "Pacote VIP de dragão do deserto · Clash of Izzy Oficial", rarity: "purple", element: "Terra", skill: "Tempestade de Areia", attack: 4, defense: 4, vipTier: 3, gemPrice: 10000, source: "proposta", unlocks: "Dragão do deserto de pacote VIP; bônus desenhado só quando equipado, aguardando homologação" },
]);

// ---------------------------------------------------------------------------
// SKINS — conjuntos de panteão: REAL (skin-sets.js, preços e bônus do catálogo).
// A moeda do preço não é rotulada no arquivo; nesta proposta ela é tratada como
// gemas e precisa ser confirmada no Worker antes de qualquer venda.
// Skins de castelo: PROPOSTA (visuais dos estágios P1–P7, direção do pacote visual).
// ---------------------------------------------------------------------------
export const VIP_SKIN_SETS = Object.freeze([
  {
    id: "egyptian_solar_court", name: "Corte Solar do Egito", theme: "Egito", vipTier: 2,
    pieces: Object.freeze([
      { id: "eg_ra_crown", name: "Diadema do Meio-Dia", slot: "head", price: 1400, rarity: "lendária" },
      { id: "eg_anubis_armor", name: "Égide do Guardião do Duat", slot: "body", price: 1600, rarity: "lendária" },
      { id: "eg_horus_blade", name: "Lança do Olho Celeste", slot: "weapon", price: 1500, rarity: "lendária" },
      { id: "eg_isis_ankh", name: "Ankh das Asas Eternas", slot: "relic", price: 1300, rarity: "lendária" },
      { id: "eg_sekhmet_aura", name: "Aura da Leoa Carmesim", slot: "aura", price: 1800, rarity: "mítica" },
    ]),
    thresholds: Object.freeze([
      { pieces: 2, label: "Juramento do Nilo", bonuses: { defensePercent: 0.5 } },
      { pieces: 3, label: "Bênção das Duas Terras", bonuses: { attackPercent: 0.75, defensePercent: 0.5 } },
      { pieces: 5, label: "Ascensão do Panteão Solar", bonuses: { attackPercent: 1.5, defensePercent: 1, healthPercent: 1, criticalChancePercent: 0.5 } },
    ]),
    source: "real",
  },
  {
    id: "sumerian_first_light", name: "Aurora dos Anunnaki", theme: "Suméria", vipTier: 2,
    pieces: Object.freeze([
      { id: "su_enlil_crown", name: "Coroa dos Ventos de Enlil", slot: "head", price: 1200, rarity: "lendária" },
      { id: "su_inanna_armor", name: "Manto Estelar de Inanna", slot: "body", price: 1500, rarity: "lendária" },
      { id: "su_enki_scepter", name: "Cetro das Águas de Enki", slot: "weapon", price: 1400, rarity: "lendária" },
      { id: "su_utu_disc", name: "Disco Solar de Utu", slot: "relic", price: 1300, rarity: "lendária" },
      { id: "su_ninhursag_aura", name: "Aura da Montanha-Mãe", slot: "aura", price: 1700, rarity: "mítica" },
    ]),
    thresholds: Object.freeze([
      { pieces: 2, label: "Pacto de Uruk", bonuses: { healthPercent: 0.5 } },
      { pieces: 3, label: "Sabedoria das Tábuas", bonuses: { attackPercent: 0.5, defensePercent: 0.5 } },
      { pieces: 5, label: "Despertar dos Anunnaki", bonuses: { attackPercent: 1, defensePercent: 0.5, healthPercent: 1.5 } },
    ]),
    source: "real",
  },
  {
    id: "mesopotamian_ishtar_gate", name: "Portões de Ishtar", theme: "Mesopotâmia", vipTier: 3,
    pieces: Object.freeze([
      { id: "me_marduk_crown", name: "Coroa do Dragão de Marduk", slot: "head", price: 1450, rarity: "lendária" },
      { id: "me_ishtar_armor", name: "Couraça da Estrela de Ishtar", slot: "body", price: 1550, rarity: "lendária" },
      { id: "me_gilgamesh_axe", name: "Machado do Rei Gilgamesh", slot: "weapon", price: 1500, rarity: "lendária" },
      { id: "me_tiamat_scale", name: "Escama Abissal de Tiamat", slot: "relic", price: 1350, rarity: "lendária" },
      { id: "me_nergal_aura", name: "Aura do Leão de Nergal", slot: "aura", price: 1750, rarity: "mítica" },
    ]),
    thresholds: Object.freeze([
      { pieces: 2, label: "Guardiões da Porta Azul", bonuses: { defensePercent: 0.5 } },
      { pieces: 3, label: "Realeza da Babilônia", bonuses: { attackPercent: 0.5, defensePercent: 0.75 } },
      { pieces: 5, label: "Império das Duas Margens", bonuses: { attackPercent: 1, defensePercent: 1.5, healthPercent: 1 } },
    ]),
    source: "real",
  },
  {
    id: "poseidon_abyssal_tide", name: "Maré Abissal de Poseidon", theme: "Grécia · Oceano", vipTier: 3,
    pieces: Object.freeze([
      { id: "po_poseidon_crown", name: "Diadema das Marés", slot: "head", price: 1450, rarity: "lendária" },
      { id: "po_amphitrite_armor", name: "Armadura de Anfitrite", slot: "body", price: 1550, rarity: "lendária" },
      { id: "po_trident", name: "Tridente da Fenda Oceânica", slot: "weapon", price: 1650, rarity: "lendária" },
      { id: "po_tethys_pearl", name: "Pérola de Tétis", slot: "relic", price: 1300, rarity: "lendária" },
      { id: "po_abyss_aura", name: "Aura do Abismo Atlântico", slot: "aura", price: 1850, rarity: "mítica" },
    ]),
    thresholds: Object.freeze([
      { pieces: 2, label: "Chamado das Correntes", bonuses: { healthPercent: 0.5, defensePercent: 0.25 } },
      { pieces: 3, label: "Proteção de Anfitrite", bonuses: { defensePercent: 1, healthPercent: 0.5 } },
      { pieces: 5, label: "Soberania dos Sete Mares", bonuses: { attackPercent: 1, defensePercent: 0.5, healthPercent: 1, criticalChancePercent: 0.25 } },
    ]),
    source: "real",
  },
]);

// Skins de castelo — PROPOSTA. São visuais: o poder do castelo vem do Prestígio
// P1–P7 (castle-vip.js, real), não da compra da skin. A skin P7 é a mais forte
// visualmente e só muda a aparência + moldura do nome no mapa.
export const VIP_CASTLE_SKINS = Object.freeze([
  { id: "castle_skin_solar", name: "Castelo Solar de Aurendal", prestigeRequired: 1, vipTier: 4, gemPrice: 4000, bonus: "somente visual", source: "proposta", unlocks: "Templo solar dourado flutuante no mapa e na cidade" },
  { id: "castle_skin_obsidian", name: "Castelo de Obsidiana do Duat", prestigeRequired: 3, vipTier: 4, gemPrice: 6000, bonus: "somente visual", source: "proposta", unlocks: "Castelo sombrio de obsidiana, asas negras e olhos de brasa" },
  { id: "castle_skin_throne", name: "Castelo do Trono Apocalíptico", prestigeRequired: 5, vipTier: 5, gemPrice: 9000, bonus: "somente visual", source: "proposta", unlocks: "Trono apocalíptico de fera alada em chamas; moldura do nome" },
  { id: "castle_skin_guardiao_alado", name: "Castelo Guardião Alado de Eldoria", prestigeRequired: 7, vipTier: 6, gemPrice: 15000, bonus: "somente visual", source: "proposta", unlocks: "Visual do castelo guardião alado no mapa e na cidade" },
  { id: "castle_skin_sol_nascente", name: "Castelo do Sol Nascente de Eldoria", prestigeRequired: 4, vipTier: 5, gemPrice: 8000, bonus: "somente visual", source: "proposta", unlocks: "Cidade solar dourada sob o disco do amanhecer" },
  { id: "castle_skin_cacador_ancestral", name: "Castelo do Caçador Ancestral de Eldoria", prestigeRequired: 5, vipTier: 5, gemPrice: 10000, bonus: "somente visual", source: "proposta", unlocks: "Zigurate do caçador ancestral, leões e touros de pedra" },
  { id: "castle_skin_julgamento_eterno", name: "Castelo do Julgamento Eterno", prestigeRequired: 5, vipTier: 5, gemPrice: 11000, bonus: "somente visual", source: "proposta", unlocks: "Templo do julgamento eterno, obeliscos e guardiões negros" },
  { id: "castle_skin_abismo_violeta", name: "Castelo do Abismo Violeta", prestigeRequired: 6, vipTier: 6, gemPrice: 13000, bonus: "somente visual", source: "proposta", unlocks: "Fortaleza do abismo violeta sob relâmpagos roxos" },
  { id: "castle_skin_tempestade_celeste", name: "Castelo da Tempestade Celeste", prestigeRequired: 6, vipTier: 6, gemPrice: 14000, bonus: "somente visual", source: "proposta", unlocks: "Palácio da tempestade celeste, águias e raios dourados" },
  { id: "castle_skin_sovereign", name: "Castelo do Soberano", prestigeRequired: 7, vipTier: 6, gemPrice: 12000, bonus: "somente visual", source: "proposta", unlocks: "Castelo alebrije do Soberano, fera alada pintada; moldura exclusiva VIP Máximo" },
]);

// Skin VIP de fera (arte enviada por Jorge em 10/12/2026): vitrine somente
// leitura, preço em Diamantes como proposta e bônus % desenhados dentro dos
// tetos reais de skin (VIP_BALANCE_CAPS = SKIN_BONUS_CAPS). Nenhum poder
// aplicado e nenhum botão de compra até os gates de lançamento.
export const VIP_BEAST_SKINS = Object.freeze([
  { id: "beast_skin_fera_juizo_sombria", name: "Fera do Juízo Sombria de Eldoria", title: "Skin VIP de fera apocalíptica sombria · Clash of Izzy Oficial", rarity: "dourado", vipTier: 6, gemPrice: 24000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.5, defensePercent: 2.5, healthPercent: 2, criticalChancePercent: 0.75 }), unlocks: "Visual sombrio máximo da fera companheira no perfil, na Companhia de mascotes e no marcador de marcha" },
  { id: "beast_skin_guardiao_blindado", name: "Guardião Blindado de Eldoria", title: "Skin VIP de fera guardiã blindada · Clash of Izzy Oficial", rarity: "dourado", vipTier: 6, gemPrice: 20000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.4, defensePercent: 2.3, healthPercent: 1.7, criticalChancePercent: 0.65 }), unlocks: "Visual de guardião blindado da fera companheira no perfil, na Companhia de mascotes e no marcador de marcha" },
  { id: "beast_skin_fera_juizo", name: "Fera do Juízo de Eldoria", title: "Skin VIP de fera apocalíptica · Clash of Izzy Oficial", rarity: "dourado", vipTier: 6, gemPrice: 22000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.5, defensePercent: 2.2, healthPercent: 2, criticalChancePercent: 0.7 }), unlocks: "Visual apocalíptico da fera companheira no perfil, na Companhia de mascotes e no marcador de marcha" },
  { id: "beast_skin_pantera_alada_blindada", name: "Pantera Alada Blindada de Eldoria", title: "Skin VIP de fera blindada · Clash of Izzy Oficial", rarity: "dourado", vipTier: 6, gemPrice: 18000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.34, defensePercent: 2, healthPercent: 1.6, criticalChancePercent: 0.6 }), unlocks: "Versão blindada da fera companheira no perfil, na Companhia de mascotes e no marcador de marcha" },
  { id: "beast_skin_pantera_alada", name: "Pantera Alada de Eldoria", title: "Skin VIP de fera · Clash of Izzy Oficial", rarity: "dourado", vipTier: 6, gemPrice: 15000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 1.5, healthPercent: 1.2, criticalChancePercent: 0.5 }), unlocks: "Visual lendário da fera companheira no perfil, na Companhia de mascotes e no marcador de marcha" },
]);

// Kits Soberano (artes pintadas enviadas por Jorge em 10/12/2026): conjuntos
// completos de armadura do Lorde na vitrine somente leitura, preço em
// Diamantes como proposta e bônus % desenhados dentro dos tetos reais de
// skin/equipamento (SKIN_BONUS_CAPS: ATQ/DEF 2,5% · Vida 2% · Crítico
// 0,75%). Nenhum poder aplicado e nenhum botão de compra até os gates.
export const VIP_SOVEREIGN_KITS = Object.freeze([
  { id: "sovereign_kit_diamante", name: "Kit Soberano de Diamante de Eldoria", title: "Conjunto VIP de armadura de diamante · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 28000, source: "proposta", pieces: Object.freeze(["Coroa de Diamante", "Armadura de Diamante", "Escudo de Diamante", "Espada de Diamante"]), bonuses: Object.freeze({ attackPercent: 2.5, defensePercent: 2.5, healthPercent: 2, criticalChancePercent: 0.75 }), unlocks: "Conjunto completo de diamante do Lorde no perfil e na tela do Lorde; bônus desenhado, aguardando homologação" },
  { id: "sovereign_kit_ouro", name: "Kit Soberano de Ouro de Eldoria", title: "Conjunto VIP de armadura de ouro · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 25000, source: "proposta", pieces: Object.freeze(["Coroa de Ouro", "Armadura de Ouro", "Escudo do Dragão Dourado", "Espada de Ouro", "Cetro de Ouro"]), bonuses: Object.freeze({ attackPercent: 2.4, defensePercent: 2.3, healthPercent: 1.8, criticalChancePercent: 0.7 }), unlocks: "Conjunto completo de ouro do Lorde no perfil e na tela do Lorde; bônus desenhado, aguardando homologação" },
  { id: "sovereign_kit_roxo", name: "Kit Soberano Roxo de Eldoria", title: "Conjunto VIP de armadura roxa arcana · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 20000, source: "proposta", pieces: Object.freeze(["Coroa Roxa Arcana", "Manto e Armadura Roxos", "Escudo Roxo", "Espada Roxa", "Cajado Roxo"]), bonuses: Object.freeze({ attackPercent: 2.2, defensePercent: 2, healthPercent: 1.6, criticalChancePercent: 0.65 }), unlocks: "Conjunto completo roxo arcano do Lorde no perfil e na tela do Lorde; bônus desenhado, aguardando homologação" },
  { id: "sovereign_kit_prata", name: "Kit Soberano de Prata de Eldoria", title: "Conjunto VIP de armadura de prata · Clash of Izzy Oficial", rarity: "blue", vipTier: 4, gemPrice: 16000, source: "proposta", pieces: Object.freeze(["Elmo de Prata", "Armadura de Prata", "Escudo da Águia de Prata", "Espada de Prata"]), bonuses: Object.freeze({ attackPercent: 1.8, defensePercent: 2, healthPercent: 1.4, criticalChancePercent: 0.5 }), unlocks: "Conjunto completo de prata do Lorde no perfil e na tela do Lorde; bônus desenhado, aguardando homologação" },
]);


// Equipamentos Épicos por peça (artes pintadas enviadas por Jorge em
// 10/12/2026): conjunto roxo completo na vitrine somente leitura, preço em
// Diamantes como proposta e bônus % desenhados dentro dos tetos reais
// (SKIN_BONUS_CAPS: ATQ/DEF 2,5% · Vida 2% · Crítico 0,75%). Nenhum poder
// aplicado e nenhum botão de compra até os gates.
export const VIP_EPIC_EQUIPMENT = Object.freeze([
  { id: "epic_arma", name: "Lâmina Épica do Abismo de Eldoria", title: "Arma épica · Clash of Izzy Oficial", slot: "weapon", rarity: "purple", vipTier: 4, gemPrice: 12000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0.3 }), unlocks: "Arma épica do conjunto roxo na forja e no perfil do Lorde; bônus desenhado, aguardando homologação" },
  { id: "epic_elmo", name: "Elmo Épico do Abismo de Eldoria", title: "Capacete épico · Clash of Izzy Oficial", slot: "helmet", rarity: "purple", vipTier: 4, gemPrice: 10000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0.9, healthPercent: 0.6, criticalChancePercent: 0 }), unlocks: "Capacete épico do conjunto roxo; bônus desenhado, aguardando homologação" },
  { id: "epic_armadura", name: "Armadura Épica do Abismo de Eldoria", title: "Armadura épica · Clash of Izzy Oficial", slot: "armor", rarity: "purple", vipTier: 4, gemPrice: 12000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 1, healthPercent: 0.8, criticalChancePercent: 0 }), unlocks: "Armadura épica do conjunto roxo; bônus desenhado, aguardando homologação" },
  { id: "epic_botas", name: "Botas Épicas do Abismo de Eldoria", title: "Botas épicas · Clash of Izzy Oficial", slot: "boots", rarity: "purple", vipTier: 4, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.3, defensePercent: 0.3, healthPercent: 0.3, criticalChancePercent: 0.1 }), unlocks: "Botas épicas do conjunto roxo; bônus desenhado, aguardando homologação" },
  { id: "epic_luvas", name: "Luvas Épicas do Abismo de Eldoria", title: "Luvas épicas · Clash of Izzy Oficial", slot: "gloves", rarity: "purple", vipTier: 4, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.6, defensePercent: 0.2, healthPercent: 0, criticalChancePercent: 0.2 }), unlocks: "Luvas épicas do conjunto roxo; bônus desenhado, aguardando homologação" },
  { id: "epic_amuleto", name: "Amuleto Épico do Abismo de Eldoria", title: "Acessório épico · Clash of Izzy Oficial", slot: "accessory", rarity: "purple", vipTier: 4, gemPrice: 10000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.5, defensePercent: 0.5, healthPercent: 0.4, criticalChancePercent: 0.15 }), unlocks: "Amuleto épico do conjunto roxo; bônus desenhado, aguardando homologação" },
  { id: "epic_anel", name: "Anel Épico do Abismo de Eldoria", title: "Anel épico · Clash of Izzy Oficial", slot: "ring", rarity: "purple", vipTier: 4, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 0.2, healthPercent: 0.2, criticalChancePercent: 0.2 }), unlocks: "Anel épico do conjunto roxo; bônus desenhado, aguardando homologação" },
  { id: "epic_escudo", name: "Escudo Épico do Abismo de Eldoria", title: "Escudo épico · Clash of Izzy Oficial", slot: "shield", rarity: "purple", vipTier: 4, gemPrice: 11000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 1.1, healthPercent: 0.7, criticalChancePercent: 0 }), unlocks: "Escudo épico do conjunto roxo; bônus desenhado, aguardando homologação" },
]);

// Coleção Abismo Violeta (12 artes pintadas enviadas por Jorge em 10/12/2026):
// equipamentos, skins de personagem, variantes de monstro e conjunto completo
// na Loja VIP somente leitura. São artes novas, sem substituir monstros,
// equipamentos épicos ou heróis já aplicados. Preço em Diamantes como
// proposta e bônus % desenhados dentro dos tetos reais (SKIN_BONUS_CAPS:
// ATQ/DEF 2,5% · Vida 2% · Crítico 0,75%). Sem poder aplicado nem compra.
export const VIP_ABYSS_COLLECTION = Object.freeze([
  { id: "abyss_set_completo", name: "Conjunto Completo do Abismo Violeta de Eldoria", title: "Conjunto VIP completo · Clash of Izzy Oficial", category: "Conjunto completo", rarity: "gold", vipTier: 6, gemPrice: 30000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.5, defensePercent: 2.5, healthPercent: 2, criticalChancePercent: 0.75 }), unlocks: "Visual do conjunto completo do Abismo Violeta no perfil e na tela do Lorde; bônus desenhado, aguardando homologação" },
  { id: "abyss_cavaleiro", name: "Skin do Cavaleiro do Abismo Violeta", title: "Skin VIP de personagem · Clash of Izzy Oficial", category: "Skin de personagem", rarity: "gold", vipTier: 6, gemPrice: 24000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.3, defensePercent: 2.2, healthPercent: 1.7, criticalChancePercent: 0.6 }), unlocks: "Visual de cavaleiro do Abismo Violeta no perfil e nas marchas; bônus desenhado, aguardando homologação" },
  { id: "abyss_mago", name: "Skin do Mago do Abismo Violeta", title: "Skin VIP de personagem · Clash of Izzy Oficial", category: "Skin de personagem", rarity: "gold", vipTier: 6, gemPrice: 24000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.4, defensePercent: 1.8, healthPercent: 1.5, criticalChancePercent: 0.7 }), unlocks: "Visual de mago do Abismo Violeta no perfil e nas marchas; bônus desenhado, aguardando homologação" },
  { id: "abyss_rogue", name: "Skin do Batedor das Cinzas de Eldoria", title: "Skin VIP de personagem · Clash of Izzy Oficial", category: "Skin de personagem", rarity: "purple", vipTier: 5, gemPrice: 19000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.1, defensePercent: 1.7, healthPercent: 1.3, criticalChancePercent: 0.75 }), unlocks: "Visual de batedor das cinzas no perfil e nas marchas; bônus desenhado, aguardando homologação" },
  { id: "abyss_espadas", name: "Espadas Gêmeas da Ascensão Ígnea", title: "Skin VIP de arma · Clash of Izzy Oficial", category: "Equipamento", rarity: "gold", vipTier: 6, gemPrice: 22000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.6, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0.5 }), unlocks: "Visual das espadas gêmeas ígneas na forja e no perfil; bônus desenhado, aguardando homologação" },
  { id: "abyss_armadura", name: "Armadura do Guerreiro do Abismo Violeta", title: "Skin VIP de armadura · Clash of Izzy Oficial", category: "Equipamento", rarity: "gold", vipTier: 6, gemPrice: 23000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 1.5, healthPercent: 1.1, criticalChancePercent: 0 }), unlocks: "Visual da armadura do Abismo Violeta na forja e no perfil; bônus desenhado, aguardando homologação" },
  { id: "abyss_elmo_luvas", name: "Elmo e Manoplas do Abismo Violeta", title: "Skin VIP de elmo e luvas · Clash of Izzy Oficial", category: "Equipamento", rarity: "purple", vipTier: 5, gemPrice: 18000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 1, healthPercent: 0.7, criticalChancePercent: 0.25 }), unlocks: "Visual do elmo e das manoplas do Abismo Violeta; bônus desenhado, aguardando homologação" },
  { id: "abyss_escudo_botas", name: "Escudo e Botas do Guardião do Abismo", title: "Skin VIP de escudo e botas · Clash of Izzy Oficial", category: "Equipamento", rarity: "purple", vipTier: 5, gemPrice: 19000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.2, defensePercent: 1.4, healthPercent: 0.9, criticalChancePercent: 0.1 }), unlocks: "Visual do escudo e das botas do guardião do Abismo; bônus desenhado, aguardando homologação" },
  { id: "abyss_amuleto_anel", name: "Amuleto e Anel do Vínculo Violeta", title: "Skin VIP de acessórios · Clash of Izzy Oficial", category: "Equipamento", rarity: "purple", vipTier: 5, gemPrice: 17000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.8, defensePercent: 0.8, healthPercent: 0.6, criticalChancePercent: 0.3 }), unlocks: "Visual do amuleto e do anel do Vínculo Violeta; bônus desenhado, aguardando homologação" },
  { id: "abyss_golem", name: "Skin do Golem de Pedra Violeta", title: "Skin VIP de monstro · Clash of Izzy Oficial", category: "Skin de monstro", rarity: "purple", vipTier: 5, gemPrice: 16000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.6, defensePercent: 1.3, healthPercent: 1, criticalChancePercent: 0 }), unlocks: "Variante visual do golem na coleção VIP, sem substituir o monstro do mapa; bônus desenhado, aguardando homologação" },
  { id: "abyss_hidra", name: "Skin da Hidra Negra de Eldoria", title: "Skin VIP de monstro · Clash of Izzy Oficial", category: "Skin de monstro", rarity: "purple", vipTier: 5, gemPrice: 17000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 0.8, healthPercent: 0.9, criticalChancePercent: 0.3 }), unlocks: "Variante visual da hidra negra na coleção VIP, sem substituir o monstro do mapa; bônus desenhado, aguardando homologação" },
  { id: "abyss_lobo_cinzas", name: "Skin do Lobo das Cinzas Ancestral", title: "Skin VIP de monstro · Clash of Izzy Oficial", category: "Skin de monstro", rarity: "gold", vipTier: 6, gemPrice: 21000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.4, defensePercent: 1, healthPercent: 1, criticalChancePercent: 0.45 }), unlocks: "Variante ancestral do Lobo das Cinzas na coleção VIP, sem substituir o monstro e o evento já aplicados; bônus desenhado, aguardando homologação" },
]);

// Paladino Celestial de Eldoria (configuração enviada por Jorge em
// 10/12/2026): escada P1–P7 SVIP de castelos e asas T1–T7 na vitrine somente
// leitura. Os bônus originais inflados (ATQ/DEF até 55% e marcha até 20%)
// foram normalizados aos tetos reais (ATQ/DEF 2,5%; marcha desenhada até
// 0,80%, teto das botas douradas) para não inflar a economia. Sem as folhas
// de sprites enviada por Jorge (10/12/2026) foi recortada limpa, sem título
// nem rótulo: a escada celestial é a referência principal visual do
// Prestígio P1–P7 (mesmo castelo evoluindo, asas em P6/P7), sem substituir
// as skins VIP de castelo já aplicadas. A folha de asas enviada por Jorge
// (bronze → prata → ouro → dragão → fênix → celestial, fundo limpo sem
// texto) foi recortada célula a célula: T1–T7 com as mais bonitas no topo
// SVIP (T7 = par celestial azul-dourado) e o restante (27 asas + 2 pares de
// estandartes) na Coleção de Asas VIP abaixo, tudo vitrine somente leitura.
// Preço em Diamantes como proposta, sem poder aplicado nem compra.
export const VIP_CELESTIAL_PALADIN = Object.freeze([
  { id: "celestial_castelo_p1", category: "Castelo Celestial", tier: "P1", name: "Fortaleza Celestial de Eldoria P1", title: "Skin VIP de castelo · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, prestigeRequired: 1, gemPrice: 6000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1, bonuses: Object.freeze({ attackPercent: 0.35, defensePercent: 0.35, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), unlocks: "Visual celestial P1 do castelo no mapa e na cidade; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_castelo_p2", category: "Castelo Celestial", tier: "P2", name: "Bastião Celestial de Eldoria P2", title: "Skin VIP de castelo · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, prestigeRequired: 2, gemPrice: 8000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1.05, bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 0.7, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), unlocks: "Visual celestial P2 do castelo no mapa e na cidade; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_castelo_p3", category: "Castelo Celestial", tier: "P3", name: "Santuário Celestial de Eldoria P3", title: "Skin VIP de castelo · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, prestigeRequired: 3, gemPrice: 10000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1.1, bonuses: Object.freeze({ attackPercent: 1.05, defensePercent: 1.05, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), unlocks: "Visual celestial P3 do castelo no mapa e na cidade; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_castelo_p4", category: "Castelo Celestial", tier: "P4", name: "Fortaleza do Paladino Celestial P4", title: "Skin VIP de castelo · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, prestigeRequired: 4, gemPrice: 13000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1.15, bonuses: Object.freeze({ attackPercent: 1.4, defensePercent: 1.4, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), unlocks: "Visual celestial P4 do castelo no mapa e na cidade; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_castelo_p5", category: "Castelo Celestial", tier: "P5", name: "Cidadela do Arconte Celestial P5", title: "Skin VIP de castelo · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, prestigeRequired: 5, gemPrice: 16000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1.2, bonuses: Object.freeze({ attackPercent: 1.75, defensePercent: 1.75, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), unlocks: "Visual celestial P5 do castelo no mapa e na cidade; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_castelo_p6", category: "Castelo Celestial", tier: "P6", name: "Cidadela do Soberano Celestial P6", title: "Skin VIP de castelo · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, prestigeRequired: 6, gemPrice: 20000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1.25, bonuses: Object.freeze({ attackPercent: 2.1, defensePercent: 2.1, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), unlocks: "Visual celestial P6 do castelo no mapa e na cidade; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_castelo_p7_svip", category: "Castelo Celestial", tier: "P7 SVIP", name: "Cidadela Eterna Celestial P7 SVIP", title: "Skin SVIP de castelo · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, prestigeRequired: 7, gemPrice: 26000, source: "proposta", anchor: Object.freeze([0.5, 0.85]), scale: 1.35, bonuses: Object.freeze({ attackPercent: 2.34, defensePercent: 2.34, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.8 }), unlocks: "Visual celestial máximo P7 SVIP do castelo; arte pintada recortada da folha oficial, referência principal do Prestígio, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t1", art: "/assets/art/equipment/izzy-asa-celestial-t1.webp", category: "Asas Celestiais", tier: "T1", name: "Asas Nascentes de Eldoria", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 5000, source: "proposta", offsetY: -120, bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.1 }), unlocks: "Visual das asas nascentes no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t2", art: "/assets/art/equipment/izzy-asa-celestial-t2.webp", category: "Asas Celestiais", tier: "T2", name: "Asas da Vanguarda de Eldoria", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 7000, source: "proposta", offsetY: -125, bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.2 }), unlocks: "Visual das asas da vanguarda no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t3", art: "/assets/art/equipment/izzy-asa-celestial-t3.webp", category: "Asas Celestiais", tier: "T3", name: "Asas do Guardião Celestial", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 9000, source: "proposta", offsetY: -130, bonuses: Object.freeze({ attackPercent: 0.3, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.3 }), unlocks: "Visual das asas do guardião no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t4", art: "/assets/art/equipment/izzy-asa-celestial-t4.webp", category: "Asas Celestiais", tier: "T4", name: "Asas do Arconte Celestial", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 12000, source: "proposta", offsetY: -135, bonuses: Object.freeze({ attackPercent: 0.6, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.45 }), unlocks: "Visual das asas do arconte no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t5", art: "/assets/art/equipment/izzy-asa-celestial-t5.webp", category: "Asas Celestiais", tier: "T5", name: "Asas do Campeão Celestial", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 15000, source: "proposta", offsetY: -145, bonuses: Object.freeze({ attackPercent: 0.9, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.55 }), unlocks: "Visual das asas do campeão no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t6_svip", art: "/assets/art/equipment/izzy-asa-celestial-t6-svip.webp", category: "Asas Celestiais", tier: "T6 SVIP", name: "Asas do Soberano Celestial SVIP", title: "Skin SVIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 19000, source: "proposta", offsetY: -155, bonuses: Object.freeze({ attackPercent: 1.3, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.65 }), unlocks: "Visual das asas do soberano no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
  { id: "celestial_asa_t7_svip", art: "/assets/art/equipment/izzy-asa-celestial-t7-svip.webp", category: "Asas Celestiais", tier: "T7 SVIP", name: "Asas Eternas Celestiais SVIP", title: "Skin SVIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 24000, source: "proposta", offsetY: -165, bonuses: Object.freeze({ attackPercent: 1.7, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.8 }), unlocks: "Visual máximo das asas eternas no perfil e nas marchas; arte pintada recortada da folha oficial, bônus desenhado, aguardando homologação" },
]);

// Coleção de Asas VIP: restante da folha de asas de Jorge (o que sobrou da
// escada T1–T7), incluindo os pares de estandartes. Vitrine somente
// leitura, preço em Diamantes como proposta, % nos tetos reais
// (ATQ até 1,40% < 2,5%; marcha até 0,70% < 0,80%), sem poder aplicado
// nem botão de compra até os gates.
export const VIP_WING_COLLECTION = Object.freeze([
  { id: "wing_vip_r1c2", art: "/assets/art/equipment/izzy-asa-vip-r1c2.webp", category: "Asas VIP", name: "Asas de Bronze Alado de Eldoria", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 5000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.1 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r1c3", art: "/assets/art/equipment/izzy-asa-vip-r1c3.webp", category: "Asas VIP", name: "Asas de Bronze da Aurora", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 5500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.1 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r1c4", art: "/assets/art/equipment/izzy-asa-vip-r1c4.webp", category: "Asas VIP", name: "Asas de Prata Nascente", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 6000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.1 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r1c5", art: "/assets/art/equipment/izzy-asa-vip-r1c5.webp", category: "Asas VIP", name: "Asas de Prata da Vanguarda", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 6500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.1 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r1c6", art: "/assets/art/equipment/izzy-asa-vip-r1c6.webp", category: "Estandarte VIP", name: "Estandartes de Eldoria", title: "Skin VIP de estandarte · Clash of Izzy Oficial", rarity: "blue", vipTier: 3, gemPrice: 7000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.1 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r2c1", art: "/assets/art/equipment/izzy-asa-vip-r2c1.webp", category: "Asas VIP", name: "Asas de Prata do Escudo", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 7000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.1, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.2 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r2c2", art: "/assets/art/equipment/izzy-asa-vip-r2c2.webp", category: "Asas VIP", name: "Asas de Prata Blindada", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 7500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.1, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.2 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r2c4", art: "/assets/art/equipment/izzy-asa-vip-r2c4.webp", category: "Asas VIP", name: "Asas de Prata Gêmeas", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 8500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.1, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.2 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r2c5", art: "/assets/art/equipment/izzy-asa-vip-r2c5.webp", category: "Asas VIP", name: "Asas de Prata do Brasão", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.1, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.2 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r2c6", art: "/assets/art/equipment/izzy-asa-vip-r2c6.webp", category: "Estandarte VIP", name: "Estandartes da Aliança", title: "Skin VIP de estandarte · Clash of Izzy Oficial", rarity: "purple", vipTier: 4, gemPrice: 9500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.1, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.2 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r3c1", art: "/assets/art/equipment/izzy-asa-vip-r3c1.webp", category: "Asas VIP", name: "Asas de Ouro Nascente", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 10000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.35 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r3c2", art: "/assets/art/equipment/izzy-asa-vip-r3c2.webp", category: "Asas VIP", name: "Asas de Ouro da Faixa Real", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 10500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.35 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r3c4", art: "/assets/art/equipment/izzy-asa-vip-r3c4.webp", category: "Asas VIP", name: "Asas de Ouro do Escudo", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 11500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.35 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r3c5", art: "/assets/art/equipment/izzy-asa-vip-r3c5.webp", category: "Asas VIP", name: "Asas de Ouro da Esmeralda", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 12000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.35 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r3c6", art: "/assets/art/equipment/izzy-asa-vip-r3c6.webp", category: "Asas VIP", name: "Asas de Ouro da Safira", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 12500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.35 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r4c1", art: "/assets/art/equipment/izzy-asa-vip-r4c1.webp", category: "Asas VIP", name: "Asas de Dragão Dourado", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 13000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.45 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r4c2", art: "/assets/art/equipment/izzy-asa-vip-r4c2.webp", category: "Asas VIP", name: "Asas de Dragão do Deserto", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 13500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.45 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r4c3", art: "/assets/art/equipment/izzy-asa-vip-r4c3.webp", category: "Asas VIP", name: "Asas de Dragão de Lava", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 14000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.45 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r4c4", art: "/assets/art/equipment/izzy-asa-vip-r4c4.webp", category: "Asas VIP", name: "Asas de Dragão de Brasas", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 14500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.45 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r4c6", art: "/assets/art/equipment/izzy-asa-vip-r4c6.webp", category: "Asas VIP", name: "Asas de Dragão Ancestral", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "purple", vipTier: 5, gemPrice: 15500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.7, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.45 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r5c1", art: "/assets/art/equipment/izzy-asa-vip-r5c1.webp", category: "Asas VIP", name: "Asas de Fênix Rubi", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 16000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.55 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r5c2", art: "/assets/art/equipment/izzy-asa-vip-r5c2.webp", category: "Asas VIP", name: "Asas de Fênix Escarlate", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 16500, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.55 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r5c3", art: "/assets/art/equipment/izzy-asa-vip-r5c3.webp", category: "Asas VIP", name: "Asas de Fênix Solar", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 17000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.55 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r5c4", art: "/assets/art/equipment/izzy-asa-vip-r5c4.webp", category: "Asas VIP", name: "Asas de Fênix Gêmeas", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 17500, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.55 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r5c5", art: "/assets/art/equipment/izzy-asa-vip-r5c5.webp", category: "Asas VIP", name: "Asas de Fênix Real", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 18000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.55 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r6c1", art: "/assets/art/equipment/izzy-asa-vip-r6c1.webp", category: "Asas VIP", name: "Asas Celestiais do Cristal", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 19000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.7 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r6c2", art: "/assets/art/equipment/izzy-asa-vip-r6c2.webp", category: "Asas VIP", name: "Asas Celestiais Serafim", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 19500, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.7 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r6c4", art: "/assets/art/equipment/izzy-asa-vip-r6c4.webp", category: "Asas VIP", name: "Asas Celestiais Serena", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 20500, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.7 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
  { id: "wing_vip_r6c6", art: "/assets/art/equipment/izzy-asa-vip-r6c6.webp", category: "Asas VIP", name: "Asas Celestiais Fragmentadas", title: "Skin VIP de asas · Clash of Izzy Oficial", rarity: "gold", vipTier: 6, gemPrice: 21500, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.4, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.7 }), unlocks: "Visual recortado da folha oficial de asas; bônus desenhado dentro dos tetos reais, aguardando homologação" },
]);


// Sobras da folha de 16 edifícios pintados enviada por Jorge em 10/12/2026:
// castelo de bandeiras e muralha com balista não têm edifício próprio no
// manifesto, então entram como skins de edifício na vitrine somente leitura,
// preço em Diamantes como proposta, bônus % desenhados dentro dos tetos
// reais (ATQ/DEF 2,5% · Vida 2% · Crítico 0,75%), sem poder aplicado nem
// botão de compra até os gates.
export const VIP_BUILDING_SKINS = Object.freeze([
  { id: "edificio_castelo_bandeiras", name: "Castelo das Bandeiras de Eldoria", title: "Skin VIP de castelo · Clash of Izzy Oficial", category: "Skin de edifício", rarity: "purple", vipTier: 5, gemPrice: 14000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 1.8, healthPercent: 1, criticalChancePercent: 0.3 }), unlocks: "Visual do castelo de bandeiras vermelhas na cidade e no mapa, sem substituir o castelo nem a escada celestial P1–P7; bônus desenhado, aguardando homologação" },
  { id: "edificio_muralha_balista", name: "Muralha da Balista de Eldoria", title: "Skin VIP de muralha · Clash of Izzy Oficial", category: "Skin de edifício", rarity: "purple", vipTier: 4, gemPrice: 11000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.8, defensePercent: 2, healthPercent: 0.8, criticalChancePercent: 0.2 }), unlocks: "Visual da muralha com balista na defesa da cidade, sem duplicar o sistema da muralha e portão; bônus desenhado, aguardando homologação" },
]);

// Ampulhetas de aceleração enviadas por Jorge em 11/12/2026 (8h dourada
// azul, 12h prata azul, 24h roxa alada, 3 dias dourada alada com coroa):
// arte pintada com selo próprio em português sobre o texto embutido.
// 8h (acc_8h) e 24h (acc_1d) são itens REAIS do servidor, com preço real
// em Diamantes do catálogo da loja; 12h e 3 dias são proposta rotulada,
// sem item no servidor, sem uso nem cobrança até os gates.
export const VIP_SPEEDUPS = Object.freeze([
  { id: "acc_8h", name: "Ampulheta de Aceleração de 8 Horas", title: "Aceleração · Clash of Izzy Oficial", category: "Aceleração", rarity: "blue", vipTier: 1, gemPrice: 200, source: "real", seconds: 28800, durationLabel: "8 horas", unlocks: "Item real do servidor: reduz 8 horas da fila de construção pelo sistema existente; arte pintada oficial ligada na mochila e na vitrine" },
  { id: "acc_12h", name: "Ampulheta de Aceleração de 12 Horas", title: "Aceleração · Clash of Izzy Oficial", category: "Aceleração", rarity: "blue", vipTier: 2, gemPrice: 300, source: "proposta", seconds: 43200, durationLabel: "12 horas", unlocks: "Reduziria 12 horas de fila; item desenhado, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "acc_1d", name: "Ampulheta de Aceleração de 24 Horas", title: "Aceleração · Clash of Izzy Oficial", category: "Aceleração", rarity: "purple", vipTier: 2, gemPrice: 400, source: "real", seconds: 86400, durationLabel: "24 horas", unlocks: "Item real do servidor: reduz 24 horas da fila de construção pelo sistema existente; arte pintada oficial ligada na mochila e na vitrine" },
  { id: "acc_3d", name: "Ampulheta de Aceleração de 3 Dias", title: "Aceleração · Clash of Izzy Oficial", category: "Aceleração", rarity: "gold", vipTier: 3, gemPrice: 1000, source: "proposta", seconds: 259200, durationLabel: "3 dias", unlocks: "Reduziria 3 dias de fila; item desenhado, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
]);

// Aceleradores de Marcha pintados enviados por Jorge em 11/12/2026
// (folha 2x2 sem texto/marca: couro, aço azul, roxo/dourado com
// ampulheta e celestial dourado). São a evolução em 4 níveis do item
// Marcha já catalogado nos itens do reino (frente isolada) — na
// reconciliação substituem o item genérico, sem duplicar sistema.
// Vitrine somente leitura e mochila: bônus de marcha desenhado dentro
// do teto real (+0,80% máximo), preço em Diamantes como proposta,
// economia valorizada — sem item no servidor, sem uso, sem poder
// aplicado e sem cobrança até os gates.
export const VIP_MARCH_ACCELERATORS = Object.freeze([
  { id: "acelerador_marcha_1", name: "Acelerador de Marcha I", title: "Marcha · Clash of Izzy Oficial", category: "Acelerador de Marcha", rarity: "blue", vipTier: 2, gemPrice: 800, source: "proposta", level: 1, bonuses: Object.freeze({ marchSpeedPercent: 0.2 }), effectLabel: "Marcha +0,20% desenhado", unlocks: "Bota de couro alada desenhada para acelerar a marcha, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "acelerador_marcha_2", name: "Acelerador de Marcha II", title: "Marcha · Clash of Izzy Oficial", category: "Acelerador de Marcha", rarity: "blue", vipTier: 3, gemPrice: 1500, source: "proposta", level: 2, bonuses: Object.freeze({ marchSpeedPercent: 0.4 }), effectLabel: "Marcha +0,40% desenhado", unlocks: "Bota de aço azul alada desenhada para acelerar a marcha, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "acelerador_marcha_3", name: "Acelerador de Marcha III", title: "Marcha · Clash of Izzy Oficial", category: "Acelerador de Marcha", rarity: "purple", vipTier: 4, gemPrice: 3000, source: "proposta", level: 3, bonuses: Object.freeze({ marchSpeedPercent: 0.6 }), effectLabel: "Marcha +0,60% desenhado", unlocks: "Bota roxa e dourada alada com ampulheta desenhada para acelerar a marcha, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "acelerador_marcha_supremo", name: "Acelerador de Marcha Supremo", title: "Marcha · Clash of Izzy Oficial", category: "Acelerador de Marcha", rarity: "gold", vipTier: 5, gemPrice: 6000, source: "proposta", level: 4, bonuses: Object.freeze({ marchSpeedPercent: 0.8 }), effectLabel: "Marcha +0,80% desenhado, teto real", unlocks: "Bota celestial dourada alada desenhada para acelerar a marcha no teto real, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
]);

// Baús de tesouro pintados enviados por Jorge em 11/12/2026: arte oficial
// das moedas do reino (Diamantes = contrato `gems`, Ouro = contrato `gold`).
// Vitrine somente leitura: quantidade fixa definida pelo servidor quando
// concedido, economia valorizada e escassa — sem ouro nem Diamantes
// ilimitados, sem uso, sem poder aplicado e sem cobrança até os gates.
export const VIP_TREASURE_CHESTS = Object.freeze([
  { id: "bau_diamantes", name: "Baú de Diamantes de Eldoria", title: "Tesouro · Clash of Izzy Oficial", category: "Tesouro", rarity: "purple", vipTier: 2, source: "proposta", currency: "diamante", contract: "gems", amountLabel: "Quantidade fixa de Diamantes definida pelo servidor", unlocks: "Arte oficial dos Diamantes na mochila e na vitrine; baú desenhado, aguardando servidor e homologação, sem concessão nem cobrança até os gates" },
  { id: "bau_ouro", name: "Baú de Ouro de Eldoria", title: "Tesouro · Clash of Izzy Oficial", category: "Tesouro", rarity: "gold", vipTier: 1, source: "proposta", currency: "ouro", contract: "gold", amountLabel: "Quantidade fixa de Ouro definida pelo servidor", unlocks: "Arte oficial do Ouro na mochila e na vitrine; baú desenhado, aguardando servidor e homologação, sem ouro ilimitado, sem concessão nem cobrança até os gates" },
]);

// Itens de evolução de tropas pintados enviados por Jorge em 11/12/2026
// (folha 2×2 sem texto): Pergaminho de Evolução, Insígnia de Elite,
// Cristal de Guerra e Estandarte de Promoção. Vitrine somente leitura e
// apresentação no painel de evolução T1–T19: preço em Diamantes como
// proposta, efeito desenhado rotulado — sem item no servidor, sem uso,
// sem poder aplicado e sem cobrança até os gates. A evolução real segue
// pela rota troop_evolve com custo do servidor.
export const VIP_TROOP_EVOLUTION_ITEMS = Object.freeze([
  { id: "pergaminho_evolucao", name: "Pergaminho de Evolução de Eldoria", title: "Evolução de tropas · Clash of Izzy Oficial", category: "Evolução de tropas", rarity: "blue", vipTier: 2, gemPrice: 1500, source: "proposta", effectLabel: "Desenhado para apoiar a evolução de tier das tropas", unlocks: "Item desenhado para a evolução T1–T19, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "insignia_elite", name: "Insígnia de Elite de Eldoria", title: "Evolução de tropas · Clash of Izzy Oficial", category: "Evolução de tropas", rarity: "purple", vipTier: 3, gemPrice: 3000, source: "proposta", effectLabel: "Desenhada para marcar tropas de elite promovidas", unlocks: "Item desenhado para a evolução T1–T19, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "cristal_guerra", name: "Cristal de Guerra de Eldoria", title: "Evolução de tropas · Clash of Izzy Oficial", category: "Evolução de tropas", rarity: "purple", vipTier: 4, gemPrice: 5000, source: "proposta", effectLabel: "Desenhado para os tiers altos da evolução de tropas", unlocks: "Item desenhado para a evolução T1–T19, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "estandarte_promocao", name: "Estandarte de Promoção de Eldoria", title: "Evolução de tropas · Clash of Izzy Oficial", category: "Evolução de tropas", rarity: "gold", vipTier: 5, gemPrice: 8000, source: "proposta", effectLabel: "Desenhado para a promoção máxima das tropas do reino", unlocks: "Item desenhado para a evolução T1–T19, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
]);

// Folha da aliança pintada enviada por Jorge em 11/12/2026 (2×2 sem texto):
// Forte, Brasão de Guerra, Estandarte e Torre de Vigia da Aliança.
// Apresentação na tela da aliança/território e vitrine VIP somente leitura:
// preço em Diamantes como proposta e bônus % desenhados dentro dos tetos
// reais (ATQ/DEF 2,5% · Vida 2% · Crítico 0,75%) — sem item no servidor,
// sem uso, sem poder aplicado e sem cobrança até os gates. O território
// real segue reivindicado no mapa pela liderança, sem duplicar sistema.
export const VIP_ALLIANCE_ITEMS = Object.freeze([
  { id: "forte_alianca", name: "Forte da Aliança de Eldoria", title: "Aliança · Clash of Izzy Oficial", category: "Aliança", rarity: "purple", vipTier: 4, gemPrice: 6000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 2, healthPercent: 1.2, criticalChancePercent: 0.3 }), unlocks: "Sede desenhada da aliança no território, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "brasao_guerra_alianca", name: "Brasão de Guerra de Eldoria", title: "Aliança · Clash of Izzy Oficial", category: "Aliança", rarity: "gold", vipTier: 5, gemPrice: 8000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 1.5, healthPercent: 1, criticalChancePercent: 0.5 }), unlocks: "Brasão desenhado da aliança em guerras e no perfil, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "estandarte_alianca", name: "Estandarte da Aliança de Eldoria", title: "Aliança · Clash of Izzy Oficial", category: "Aliança", rarity: "purple", vipTier: 4, gemPrice: 5000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.5, defensePercent: 1.5, healthPercent: 1, criticalChancePercent: 0.3 }), unlocks: "Estandarte desenhado da aliança nas marchas e no território, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "torre_vigia_alianca", name: "Torre de Vigia da Aliança de Eldoria", title: "Aliança · Clash of Izzy Oficial", category: "Aliança", rarity: "blue", vipTier: 3, gemPrice: 4000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.8, defensePercent: 1.8, healthPercent: 1, criticalChancePercent: 0.2 }), unlocks: "Torre desenhada de vigilância do território da aliança, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
]);

// Folha de prêmios de monstro pintada enviada por Jorge em 11/12/2026
// (2×2 sem texto): Troféu de Caçada, Presa de Chefe, Escama de Dragão e
// Baú de Caçada. Apresentação nos monstros/chefes do mapa e vitrine VIP
// somente leitura: recompensa desenhada rotulada aguardando homologação,
// preço em Diamantes como proposta — sem item no servidor, sem uso, sem
// saque, sem poder aplicado e sem cobrança até os gates.
export const VIP_MONSTER_PRIZES = Object.freeze([
  { id: "trofeu_cacada", name: "Troféu de Caçada de Eldoria", title: "Prêmio de monstro · Clash of Izzy Oficial", category: "Prêmios de monstro", rarity: "blue", vipTier: 2, gemPrice: 2500, source: "proposta", effectLabel: "Desenhado como prêmio das caçadas comuns do mapa", unlocks: "Prêmio desenhado de monstro, recompensa aguardando homologação, sem uso nem cobrança até os gates" },
  { id: "presa_chefe", name: "Presa de Chefe de Eldoria", title: "Prêmio de monstro · Clash of Izzy Oficial", category: "Prêmios de monstro", rarity: "purple", vipTier: 4, gemPrice: 5000, source: "proposta", effectLabel: "Desenhada como prêmio dos Anciões e chefes do mapa", unlocks: "Prêmio desenhado de chefe, recompensa aguardando homologação, sem uso nem cobrança até os gates" },
  { id: "escama_dragao", name: "Escama de Dragão de Eldoria", title: "Prêmio de monstro · Clash of Izzy Oficial", category: "Prêmios de monstro", rarity: "purple", vipTier: 4, gemPrice: 6000, source: "proposta", effectLabel: "Desenhada como prêmio das feras dracônicas do mapa", unlocks: "Prêmio desenhado de fera dracônica, recompensa aguardando homologação, sem uso nem cobrança até os gates" },
  { id: "bau_cacada", name: "Baú de Caçada de Eldoria", title: "Prêmio de monstro · Clash of Izzy Oficial", category: "Prêmios de monstro", rarity: "gold", vipTier: 5, gemPrice: 9000, source: "proposta", effectLabel: "Desenhado como prêmio máximo dos chefes do mapa", unlocks: "Prêmio desenhado de chefe do mapa, recompensa aguardando homologação, sem uso nem cobrança até os gates" },
]);

// Folha do trono pintada enviada por Jorge em 11/12/2026 (2×2 sem texto):
// Trono Imperial, Coroa do Soberano, Cetro Real e Salão do Trono.
// Apresentação no painel do Lorde e vitrine VIP somente leitura: preço em
// Diamantes como proposta e bônus % desenhados dentro dos tetos reais
// (ATQ/DEF 2,5% · Vida 2% · Crítico 0,75%) — sem item no servidor, sem
// uso, sem poder aplicado e sem cobrança até os gates.
export const VIP_THRONE_ITEMS = Object.freeze([
  { id: "trono_imperial", name: "Trono Imperial de Eldoria", title: "Trono · Clash of Izzy Oficial", category: "Trono", rarity: "gold", vipTier: 6, gemPrice: 12000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 2, healthPercent: 1.5, criticalChancePercent: 0.6 }), unlocks: "Trono desenhado do Lorde no salão real, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "coroa_soberano", name: "Coroa do Soberano de Eldoria", title: "Trono · Clash of Izzy Oficial", category: "Trono", rarity: "gold", vipTier: 6, gemPrice: 10000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.8, defensePercent: 1.8, healthPercent: 1.2, criticalChancePercent: 0.6 }), unlocks: "Coroa desenhada do Soberano no perfil do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "cetro_real", name: "Cetro Real de Eldoria", title: "Trono · Clash of Izzy Oficial", category: "Trono", rarity: "purple", vipTier: 5, gemPrice: 8000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 1.2, healthPercent: 1, criticalChancePercent: 0.75 }), unlocks: "Cetro desenhado do Lorde nas cerimônias do reino, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "salao_trono", name: "Salão do Trono de Eldoria", title: "Trono · Clash of Izzy Oficial", category: "Trono", rarity: "purple", vipTier: 5, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 2, healthPercent: 1.5, criticalChancePercent: 0.3 }), unlocks: "Salão desenhado do trono como cenário do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
]);

// Conjuntos de trono pintados enviados por Jorge em 11/12/2026: Imperial
// dourado (já aplicado acima, sem duplicar), Gelo prata/azul e Dragão
// sombrio — cada conjunto com trono, coroa, cetro e salão, sem texto.
// Vitrine VIP somente leitura: preço em Diamantes como proposta e bônus %
// desenhados dentro dos tetos reais (ATQ/DEF 2,5% · Vida 2% · Crítico
// 0,75%) — sem item no servidor, sem uso, sem poder aplicado e sem
// cobrança até os gates.
export const VIP_THRONE_SET_ITEMS = Object.freeze([
  { id: "trono_gelo", name: "Trono de Gelo de Eldoria", title: "Conjunto do Trono de Gelo · Clash of Izzy Oficial", category: "Trono de Gelo", rarity: "purple", vipTier: 5, gemPrice: 11000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.6, defensePercent: 2, healthPercent: 1.5, criticalChancePercent: 0.45 }), unlocks: "Trono de gelo desenhado do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "coroa_gelo", name: "Coroa de Gelo de Eldoria", title: "Conjunto do Trono de Gelo · Clash of Izzy Oficial", category: "Trono de Gelo", rarity: "purple", vipTier: 5, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.5, defensePercent: 1.8, healthPercent: 1.2, criticalChancePercent: 0.45 }), unlocks: "Coroa de gelo desenhada do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "cetro_gelo", name: "Cetro de Gelo de Eldoria", title: "Conjunto do Trono de Gelo · Clash of Izzy Oficial", category: "Trono de Gelo", rarity: "purple", vipTier: 5, gemPrice: 8000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.8, defensePercent: 1.2, healthPercent: 1, criticalChancePercent: 0.6 }), unlocks: "Cetro de gelo desenhado do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "salao_gelo", name: "Salão de Gelo de Eldoria", title: "Conjunto do Trono de Gelo · Clash of Izzy Oficial", category: "Trono de Gelo", rarity: "purple", vipTier: 5, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 1.8, healthPercent: 1.5, criticalChancePercent: 0.3 }), unlocks: "Salão de gelo desenhado como cenário do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "trono_dragao_sombrio", name: "Trono do Dragão Sombrio de Eldoria", title: "Conjunto do Trono do Dragão · Clash of Izzy Oficial", category: "Trono do Dragão", rarity: "gold", vipTier: 6, gemPrice: 14000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.2, defensePercent: 1.8, healthPercent: 1.5, criticalChancePercent: 0.6 }), unlocks: "Trono do dragão sombrio desenhado do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "coroa_dragao", name: "Coroa do Dragão de Eldoria", title: "Conjunto do Trono do Dragão · Clash of Izzy Oficial", category: "Trono do Dragão", rarity: "gold", vipTier: 6, gemPrice: 11000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 1.6, healthPercent: 1.2, criticalChancePercent: 0.6 }), unlocks: "Coroa do dragão desenhada do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "cetro_dragao", name: "Cetro do Dragão de Eldoria", title: "Conjunto do Trono do Dragão · Clash of Izzy Oficial", category: "Trono do Dragão", rarity: "gold", vipTier: 6, gemPrice: 10000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2.2, defensePercent: 1.2, healthPercent: 1, criticalChancePercent: 0.75 }), unlocks: "Cetro do dragão desenhado do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
  { id: "salao_dragao", name: "Salão do Dragão de Eldoria", title: "Conjunto do Trono do Dragão · Clash of Izzy Oficial", category: "Trono do Dragão", rarity: "purple", vipTier: 5, gemPrice: 10000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.6, defensePercent: 2, healthPercent: 1.5, criticalChancePercent: 0.45 }), unlocks: "Salão do dragão desenhado como cenário do Lorde, aguardando servidor e homologação, sem uso nem cobrança até os gates" },
]);

// Folha de Natal pintada enviada por Jorge em 11/12/2026 (2x2 com rotulos
// em portugues removidos no recorte): Arvore de Eldoria, Presente Real,
// Rena de Guerra e Castelo Nevado. Evento preparado e DESLIGADO: janela
// 18/12/2026 a 01/01/2027 e flag CHRISTMAS_EVENT_ENABLED desligada;
// ativacao automatica so na janela com a flag ligada pelo fluxo protegido
// (scripts/christmas-activation.js). Vitrine VIP somente leitura: bonus %
// desenhados nos tetos reais (ATQ/DEF +2,00% - Vida +1,60% - Marcha
// +0,80%), recompensa fixa sem ilimitado - sem item no servidor, sem uso,
// sem poder aplicado e sem cobranca ate os gates.
export const VIP_CHRISTMAS_ITEMS = Object.freeze([
  { id: "arvore_eldoria", name: "Árvore de Eldoria", title: "Natal de Eldoria · Clash of Izzy Oficial", category: "Natal", rarity: "purple", vipTier: 4, gemPrice: 6000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.2, defensePercent: 2, healthPercent: 1.6, criticalChancePercent: 0.3, marchSpeedPercent: 0.4 }), effectLabel: "Recompensa fixa desenhada do evento, sem ilimitado", unlocks: "Árvore desenhada do Natal de Eldoria, evento desligado até a janela e a flag pelo fluxo protegido, sem uso nem cobrança até os gates" },
  { id: "presente_real", name: "Presente Real de Eldoria", title: "Natal de Eldoria · Clash of Izzy Oficial", category: "Natal", rarity: "gold", vipTier: 5, gemPrice: 9000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 1.6, healthPercent: 1.2, criticalChancePercent: 0.5, marchSpeedPercent: 0.4 }), effectLabel: "Recompensa fixa desenhada do evento, sem ilimitado", unlocks: "Presente desenhado do Natal de Eldoria, evento desligado até a janela e a flag pelo fluxo protegido, sem uso nem cobrança até os gates" },
  { id: "rena_guerra", name: "Rena de Guerra de Eldoria", title: "Natal de Eldoria · Clash of Izzy Oficial", category: "Natal", rarity: "purple", vipTier: 4, gemPrice: 7000, source: "proposta", bonuses: Object.freeze({ attackPercent: 2, defensePercent: 1.2, healthPercent: 1.6, criticalChancePercent: 0.45, marchSpeedPercent: 0.8 }), effectLabel: "Recompensa fixa desenhada do evento, sem ilimitado", unlocks: "Rena desenhada do Natal de Eldoria, evento desligado até a janela e a flag pelo fluxo protegido, sem uso nem cobrança até os gates" },
  { id: "castelo_nevado", name: "Castelo Nevado de Eldoria", title: "Natal de Eldoria · Clash of Izzy Oficial", category: "Natal", rarity: "gold", vipTier: 6, gemPrice: 12000, source: "proposta", bonuses: Object.freeze({ attackPercent: 1.6, defensePercent: 2, healthPercent: 1.6, criticalChancePercent: 0.6, marchSpeedPercent: 0.4 }), effectLabel: "Recompensa fixa desenhada do evento, sem ilimitado", unlocks: "Castelo nevado desenhado do Natal de Eldoria, evento desligado até a janela e a flag pelo fluxo protegido, sem uso nem cobrança até os gates" },
]);

// Itens do reino enviados por Jorge em 11/12/2026 (4 folhas 2x2 pintadas):
// Recursos/Escudo/Teleporte/Reconhecimento, Marcha/Ataque/Defesa/Expansão,
// VIP/Chave Baú/Construtor/EXP Herói e Moedas de Ouro/Acelerações. Vitrine
// somente leitura, preço em Diamantes como proposta, % permanentes
// normalizados aos tetos reais (ATQ/DEF 2,5% · Vida 2% · Crítico 0,75% ·
// Marcha 0,8%), economia valorizada sem ouro ilimitado, sem uso/cobrança
// até os gates. Ataque/Defesa (Jorge, 11/12/2026): bônus TEMPORÁRIO de
// item em campo próprio (temporaryBonus), fora do teto permanente de
// skin/equipamento — ATQ +25% e DEF +30% por 1 hora, não acumulável,
// proposta aguardando homologação do servidor, sem poder aplicado.
export const VIP_KINGDOM_ITEMS = Object.freeze([
  { id: "item_recursos", name: "Pacote de Recursos de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Recursos", rarity: "blue", vipTier: 2, gemPrice: 800, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Comida e madeira em quantidade modesta desenhada, economia valorizada", unlocks: "Comida e madeira em quantidade modesta desenhada, economia valorizada; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_escudo", name: "Escudo de Paz de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Proteção", rarity: "purple", vipTier: 3, gemPrice: 2500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 1.5, healthPercent: 0.5, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Proteção temporária da cidade desenhada, aguardando servidor", unlocks: "Proteção temporária da cidade desenhada, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_teleporte", name: "Pergaminho de Teleporte de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Mobilidade", rarity: "purple", vipTier: 3, gemPrice: 2000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Mover a cidade no mapa, desenhado, aguardando servidor", unlocks: "Mover a cidade no mapa, desenhado, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_reconhecimento", name: "Kit de Reconhecimento de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Exploração", rarity: "blue", vipTier: 2, gemPrice: 900, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.3 }), effect: "Espionagem e leitura do mapa desenhadas, aguardando servidor", unlocks: "Espionagem e leitura do mapa desenhadas, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_ataque", name: "Estandarte de Ataque de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Batalha", rarity: "gold", vipTier: 4, gemPrice: 4000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), temporaryBonus: Object.freeze({ kind: "temporario", attackPercent: 25, durationHours: 1, stackable: false }), effect: "ATQ +25% TEMPORÁRIO por 1 hora, não acumulável, proposta aguardando homologação do servidor; fora do teto permanente de skin/equipamento", unlocks: "ATQ +25% temporário por 1 hora, não acumulável; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_defesa", name: "Muralha de Defesa de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Batalha", rarity: "gold", vipTier: 4, gemPrice: 4000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), temporaryBonus: Object.freeze({ kind: "temporario", defensePercent: 30, durationHours: 1, stackable: false }), effect: "DEF +30% TEMPORÁRIO por 1 hora, não acumulável, proposta aguardando homologação do servidor; fora do teto permanente de skin/equipamento", unlocks: "DEF +30% temporário por 1 hora, não acumulável; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_expansao", name: "Trombeta de Expansão de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Expansão", rarity: "purple", vipTier: 3, gemPrice: 3000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.5, defensePercent: 0.5, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0.4 }), effect: "Expansão de território desenhada, aguardando servidor", unlocks: "Expansão de território desenhada, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_vip", name: "Brasão VIP de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "VIP", rarity: "gold", vipTier: 5, gemPrice: 5000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0.5, defensePercent: 0.5, healthPercent: 0.5, criticalChancePercent: 0.2, marchSpeedPercent: 0 }), effect: "Pontos VIP desenhados, sem ativar VIP nem cobrança", unlocks: "Pontos VIP desenhados, sem ativar VIP nem cobrança; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_chave_bau", name: "Chave do Baú Real", title: "Item do reino · Clash of Izzy Oficial", category: "Baú", rarity: "purple", vipTier: 3, gemPrice: 1500, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Abrir baú de recompensas desenhado, aguardando servidor", unlocks: "Abrir baú de recompensas desenhado, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_construtor", name: "Kit do Construtor de Eldoria", title: "Item do reino · Clash of Izzy Oficial", category: "Construção", rarity: "purple", vipTier: 3, gemPrice: 2200, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Fila/velocidade de construção desenhadas, aguardando servidor", unlocks: "Fila/velocidade de construção desenhadas, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_exp_heroi", name: "Tomo de EXP do Herói", title: "Item do reino · Clash of Izzy Oficial", category: "Herói", rarity: "purple", vipTier: 3, gemPrice: 1800, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Experiência de herói em quantidade modesta desenhada", unlocks: "Experiência de herói em quantidade modesta desenhada; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_moedas_ouro", name: "Baú de Moedas de Ouro", title: "Item do reino · Clash of Izzy Oficial", category: "Ouro", rarity: "gold", vipTier: 4, gemPrice: 3000, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Ouro em quantidade fixa e modesta desenhada, sem ouro ilimitado", unlocks: "Ouro em quantidade fixa e modesta desenhada, sem ouro ilimitado; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_acel_pesquisa", name: "Aceleração de Pesquisa", title: "Item do reino · Clash of Izzy Oficial", category: "Aceleração", rarity: "blue", vipTier: 2, gemPrice: 1200, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Reduzir tempo de pesquisa desenhado, aguardando servidor", unlocks: "Reduzir tempo de pesquisa desenhado, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_acel_treino", name: "Aceleração de Treino", title: "Item do reino · Clash of Izzy Oficial", category: "Aceleração", rarity: "blue", vipTier: 2, gemPrice: 1200, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Reduzir tempo de treino desenhado, aguardando servidor", unlocks: "Reduzir tempo de treino desenhado, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
  { id: "item_acel_cura", name: "Aceleração de Cura", title: "Item do reino · Clash of Izzy Oficial", category: "Aceleração", rarity: "blue", vipTier: 2, gemPrice: 1200, source: "proposta", bonuses: Object.freeze({ attackPercent: 0, defensePercent: 0, healthPercent: 0.5, criticalChancePercent: 0, marchSpeedPercent: 0 }), effect: "Reduzir tempo de cura no hospital desenhado, aguardando servidor", unlocks: "Reduzir tempo de cura no hospital desenhado, aguardando servidor; item de mochila desenhado, aguardando homologação, sem uso nem poder aplicado" },
]);

// ---------------------------------------------------------------------------
// MOEDAS DA LOJA — Ouro e Diamante (atualização 07/12/2026, pedido do usuário).
// REAL (repo): market.js rotula gold → "Ouro" (moeda do jogo, recurso) e
// gems → "Diamantes" (moeda premium); tests/diamond-nomenclature.test.js
// exige "Diamantes" na UI pública e proíbe "gemas" nela — o contrato interno
// continua `gems`, o nome público é Diamante. Por isso `gemPrice` nos demais
// itens do catálogo = preço em Diamantes. Ouro compra verde/azul; Diamante
// compra roxo/dourado. Vendas continuam DESLIGADAS (VIP_SALES_LOCK).
// ---------------------------------------------------------------------------
export const EQUIPMENT_CURRENCIES = Object.freeze({
  ouro: { key: "ouro", label: "Ouro", kind: "soft", contract: "gold", source: "real", art: "/assets/art/items/izzy-bau-ouro.webp", note: "Recurso do jogo. Compra equipamentos verde e azul." },
  diamante: { key: "diamante", label: "Diamante", kind: "premium", contract: "gems", source: "real", art: "/assets/art/items/izzy-bau-diamantes.webp", note: "Moeda premium da loja; nome público do contrato `gems`. Compra equipamentos roxo e dourado." },
});

// ---------------------------------------------------------------------------
// RARIDADES DE EQUIPAMENTO — Dourado > Roxo > Azul > Verde (07/12/2026).
// ATENÇÃO — ordem a confirmar com o dono do jogo: na mensagem de voz o verde
// foi chamado de "terceiro, o mais fraquinho", mas com 4 raridades (azul, roxo,
// verde, dourado) o verde é o 4º e mais fraco. Adotado o padrão do gênero
// (verde < azul < roxo < dourado — o mesmo de RoK: comum < avançado < elite <
// épico < lendário; e de Lords Mobile: comum < incomum < raro < épico <
// lendário < mítico). Se Jorge quiser verde acima do azul, trocar rank 3/4.
// MAPEAMENTO REAL: o ladder existente do repo (equipment-system.js e
// migrations/0045: comum/raro/épico/lendário) mapeia 1:1 — verde=comum,
// azul=raro, roxo=épico, dourado=lendário. Nada do código precisa mudar de
// chave; só a apresentação (cor + nome) passa a usar as 4 cores.
// ---------------------------------------------------------------------------
export const EQUIPMENT_RARITIES = Object.freeze([
  { key: "dourado", label: "Dourado", rank: 1, mapsTo: "lendario", color: "#f5b301", source: "real", note: "Mais alto. Arte lendária real: mjolnir_fragment, coroa_izzy, aegis_asgard, asgardian_greaves, valkyrie_charm." },
  { key: "roxo", label: "Roxo", rank: 2, mapsTo: "epico", color: "#9b4dff", source: "real", note: "Segundo mais alto." },
  { key: "azul", label: "Azul", rank: 3, mapsTo: "raro", color: "#3f8cff", source: "real", note: "Terceiro." },
  { key: "verde", label: "Verde", rank: 4, mapsTo: "comum", color: "#3fae5a", source: "real", note: "Mais fraco. Porta de entrada da forja." },
]);

// ---------------------------------------------------------------------------
// EQUIPAMENTOS — 4 raridades × 5 slots + 4 pacotes de fragmentos = 24 itens.
// REAL (equipment-system.js): slots arma/capacete/armadura/botas/acessório;
// forja por raridade (a próxima raridade só libera com a anterior possuída no
// mesmo slot); conjunto dourado completo: +1% ATQ / +1% DEF / +0,5% Vida.
// Bônus por peça + bônus de conjunto somam DENTRO dos tetos reais
// (skins+equipamentos: ATQ ≤2,5% / DEF ≤2,5% / Vida ≤2% / Crítico ≤0,75%):
// dourado completo = peças (ATQ 1,2% / DEF 1,2% / Vida 0,8%) + conjunto
// (1,0% / 1,0% / 0,5%) = 2,2% / 2,2% / 1,3% — dentro do teto.
// Preços: PROPOSTA. O catálogo de equipamentos do servidor não é estático —
// vem do estado do Worker; confirmar valores antes de qualquer venda.
// `price` é o campo canônico; `gemPrice` (diamante) e `goldPrice` (ouro) são
// aliases de compatibilidade com o restante do catálogo.
// ---------------------------------------------------------------------------
export const VIP_EQUIPMENT = Object.freeze([
  // --- VERDE (comum) — Conjunto do Recruta de Izzy · Ouro · VIP 1 ---
  { id: "vip_gear_verde_arma", name: "Espada de Ferro do Recruta", set: "Recruta de Izzy", slot: "weapon", rarity: "verde", bonus: "ATQ +0,2%", setBonus: "Conjunto verde completo: ATQ +0,4% / DEF +0,4% / Vida +0,2%", requiresItem: "nenhum", vipTier: 1, price: { currency: "ouro", amount: 120000 }, goldPrice: 120000, gemPrice: null, source: "proposta", unlocks: "Arma verde; base da forja — libera a azul do mesmo slot" },
  { id: "vip_gear_verde_capacete", name: "Elmo de Ferro do Recruta", set: "Recruta de Izzy", slot: "helmet", rarity: "verde", bonus: "DEF +0,2%", setBonus: "Conjunto verde completo: ATQ +0,4% / DEF +0,4% / Vida +0,2%", requiresItem: "nenhum", vipTier: 1, price: { currency: "ouro", amount: 100000 }, goldPrice: 100000, gemPrice: null, source: "proposta", unlocks: "Capacete verde; base da forja" },
  { id: "vip_gear_verde_armadura", name: "Couraça de Ferro do Recruta", set: "Recruta de Izzy", slot: "armor", rarity: "verde", bonus: "Vida +0,2%", setBonus: "Conjunto verde completo: ATQ +0,4% / DEF +0,4% / Vida +0,2%", requiresItem: "nenhum", vipTier: 1, price: { currency: "ouro", amount: 120000 }, goldPrice: 120000, gemPrice: null, source: "proposta", unlocks: "Armadura verde; base da forja" },
  { id: "vip_gear_verde_botas", name: "Botas de Couro do Recruta", set: "Recruta de Izzy", slot: "boots", rarity: "verde", bonus: "Velocidade de marcha +0,2%", setBonus: "Conjunto verde completo: ATQ +0,4% / DEF +0,4% / Vida +0,2%", requiresItem: "nenhum", vipTier: 1, price: { currency: "ouro", amount: 80000 }, goldPrice: 80000, gemPrice: null, source: "proposta", unlocks: "Botas verdes; base da forja" },
  { id: "vip_gear_verde_acessorio", name: "Amuleto de Pedra do Recruta", set: "Recruta de Izzy", slot: "accessory", rarity: "verde", bonus: "ATQ +0,1% / DEF +0,1%", setBonus: "Conjunto verde completo: ATQ +0,4% / DEF +0,4% / Vida +0,2%", requiresItem: "nenhum", vipTier: 1, price: { currency: "ouro", amount: 90000 }, goldPrice: 90000, gemPrice: null, source: "proposta", unlocks: "Acessório verde; base da forja" },
  { id: "vip_gear_verde_fragmentos", name: "Pacote de Fragmentos Verdes", set: "Recruta de Izzy", slot: "fragmentos", rarity: "verde", bonus: "Fragmentos para forjar equipamento verde", setBonus: "—", requiresItem: "nenhum", vipTier: 1, price: { currency: "ouro", amount: 50000 }, goldPrice: 50000, gemPrice: null, source: "proposta", unlocks: "Fragmentos para a forja verde (mecânica real do jogo)" },
  // --- AZUL (raro) — Conjunto do Guardião de Aurendal · Ouro · VIP 1–2 ---
  { id: "vip_gear_azul_arma", name: "Lâmina do Guardião", set: "Guardião de Aurendal", slot: "weapon", rarity: "azul", bonus: "ATQ +0,4%", setBonus: "Conjunto azul completo: ATQ +0,6% / DEF +0,6% / Vida +0,3%", requiresItem: "arma verde do mesmo slot possuída", vipTier: 1, price: { currency: "ouro", amount: 300000 }, goldPrice: 300000, gemPrice: null, source: "proposta", unlocks: "Arma azul; libera a roxa do mesmo slot" },
  { id: "vip_gear_azul_capacete", name: "Elmo do Guardião", set: "Guardião de Aurendal", slot: "helmet", rarity: "azul", bonus: "DEF +0,4%", setBonus: "Conjunto azul completo: ATQ +0,6% / DEF +0,6% / Vida +0,3%", requiresItem: "capacete verde do mesmo slot possuído", vipTier: 1, price: { currency: "ouro", amount: 250000 }, goldPrice: 250000, gemPrice: null, source: "proposta", unlocks: "Capacete azul" },
  { id: "vip_gear_azul_armadura", name: "Couraça do Guardião", set: "Guardião de Aurendal", slot: "armor", rarity: "azul", bonus: "Vida +0,4%", setBonus: "Conjunto azul completo: ATQ +0,6% / DEF +0,6% / Vida +0,3%", requiresItem: "armadura verde do mesmo slot possuída", vipTier: 2, price: { currency: "ouro", amount: 300000 }, goldPrice: 300000, gemPrice: null, source: "proposta", unlocks: "Armadura azul" },
  { id: "vip_gear_azul_botas", name: "Botas do Guardião", set: "Guardião de Aurendal", slot: "boots", rarity: "azul", bonus: "Velocidade de marcha +0,4%", setBonus: "Conjunto azul completo: ATQ +0,6% / DEF +0,6% / Vida +0,3%", requiresItem: "botas verdes do mesmo slot possuídas", vipTier: 2, price: { currency: "ouro", amount: 200000 }, goldPrice: 200000, gemPrice: null, source: "proposta", unlocks: "Botas azuis" },
  { id: "vip_gear_azul_acessorio", name: "Amuleto do Guardião", set: "Guardião de Aurendal", slot: "accessory", rarity: "azul", bonus: "ATQ +0,2% / DEF +0,2%", setBonus: "Conjunto azul completo: ATQ +0,6% / DEF +0,6% / Vida +0,3%", requiresItem: "acessório verde do mesmo slot possuído", vipTier: 2, price: { currency: "ouro", amount: 220000 }, goldPrice: 220000, gemPrice: null, source: "proposta", unlocks: "Acessório azul" },
  { id: "vip_gear_azul_fragmentos", name: "Pacote de Fragmentos Azuis", set: "Guardião de Aurendal", slot: "fragmentos", rarity: "azul", bonus: "Fragmentos para forjar equipamento azul", setBonus: "—", requiresItem: "nenhum", vipTier: 2, price: { currency: "ouro", amount: 120000 }, goldPrice: 120000, gemPrice: null, source: "proposta", unlocks: "Fragmentos para a forja azul (mecânica real do jogo)" },
  // --- ROXO (épico) — Conjunto do Campeão do Trono · Diamante · VIP 2–3 ---
  { id: "vip_gear_roxo_arma", name: "Lâmina do Campeão", set: "Campeão do Trono", slot: "weapon", rarity: "roxo", bonus: "ATQ +0,6%", setBonus: "Conjunto roxo completo: ATQ +0,8% / DEF +0,8% / Vida +0,4%", requiresItem: "arma azul do mesmo slot possuída", vipTier: 2, price: { currency: "diamante", amount: 900 }, goldPrice: null, gemPrice: 900, source: "proposta", unlocks: "Arma roxa; libera a dourada do mesmo slot" },
  { id: "vip_gear_roxo_capacete", name: "Elmo do Campeão", set: "Campeão do Trono", slot: "helmet", rarity: "roxo", bonus: "DEF +0,6%", setBonus: "Conjunto roxo completo: ATQ +0,8% / DEF +0,8% / Vida +0,4%", requiresItem: "capacete azul do mesmo slot possuído", vipTier: 2, price: { currency: "diamante", amount: 800 }, goldPrice: null, gemPrice: 800, source: "proposta", unlocks: "Capacete roxo" },
  { id: "vip_gear_roxo_armadura", name: "Couraça do Campeão", set: "Campeão do Trono", slot: "armor", rarity: "roxo", bonus: "Vida +0,6%", setBonus: "Conjunto roxo completo: ATQ +0,8% / DEF +0,8% / Vida +0,4%", requiresItem: "armadura azul do mesmo slot possuída", vipTier: 3, price: { currency: "diamante", amount: 900 }, goldPrice: null, gemPrice: 900, source: "proposta", unlocks: "Armadura roxa" },
  { id: "vip_gear_roxo_botas", name: "Botas do Campeão", set: "Campeão do Trono", slot: "boots", rarity: "roxo", bonus: "Velocidade de marcha +0,6%", setBonus: "Conjunto roxo completo: ATQ +0,8% / DEF +0,8% / Vida +0,4%", requiresItem: "botas azuis do mesmo slot possuídas", vipTier: 3, price: { currency: "diamante", amount: 700 }, goldPrice: null, gemPrice: 700, source: "proposta", unlocks: "Botas roxas" },
  { id: "vip_gear_roxo_acessorio", name: "Amuleto do Campeão", set: "Campeão do Trono", slot: "accessory", rarity: "roxo", bonus: "ATQ +0,3% / DEF +0,3%", setBonus: "Conjunto roxo completo: ATQ +0,8% / DEF +0,8% / Vida +0,4%", requiresItem: "acessório azul do mesmo slot possuído", vipTier: 3, price: { currency: "diamante", amount: 750 }, goldPrice: null, gemPrice: 750, source: "proposta", unlocks: "Acessório roxo" },
  { id: "vip_gear_roxo_fragmentos", name: "Pacote de Fragmentos Roxos", set: "Campeão do Trono", slot: "fragmentos", rarity: "roxo", bonus: "Fragmentos para forjar equipamento roxo", setBonus: "—", requiresItem: "nenhum", vipTier: 2, price: { currency: "diamante", amount: 600 }, goldPrice: null, gemPrice: 600, source: "proposta", unlocks: "Fragmentos para a forja roxa (mecânica real do jogo)" },
  // --- DOURADO (lendário) — Conjunto do Soberano · Diamante · VIP 3–4 ---
  { id: "vip_gear_dourado_arma", name: "Lâmina Lendária do Soberano", set: "Soberano", slot: "weapon", rarity: "dourado", bonus: "ATQ +0,8%", setBonus: "Conjunto dourado completo: +1% ATQ / +1% DEF / +0,5% Vida (REAL)", requiresItem: "arma roxa do mesmo slot possuída", vipTier: 3, price: { currency: "diamante", amount: 2500 }, goldPrice: null, gemPrice: 2500, source: "proposta", unlocks: "Arma dourada (lendária); conta para o conjunto dourado (+1% ATQ / +1% DEF / +0,5% Vida, real)" },
  { id: "vip_gear_dourado_capacete", name: "Elmo Lendário da Coroa", set: "Soberano", slot: "helmet", rarity: "dourado", bonus: "DEF +0,8%", setBonus: "Conjunto dourado completo: +1% ATQ / +1% DEF / +0,5% Vida (REAL)", requiresItem: "capacete roxo do mesmo slot possuído", vipTier: 3, price: { currency: "diamante", amount: 2500 }, goldPrice: null, gemPrice: 2500, source: "proposta", unlocks: "Capacete dourado (lendário); conta para o conjunto dourado" },
  { id: "vip_gear_dourado_armadura", name: "Couraça Lendária de Aurendal", set: "Soberano", slot: "armor", rarity: "dourado", bonus: "Vida +0,8%", setBonus: "Conjunto dourado completo: +1% ATQ / +1% DEF / +0,5% Vida (REAL)", requiresItem: "armadura roxa do mesmo slot possuída", vipTier: 3, price: { currency: "diamante", amount: 2500 }, goldPrice: null, gemPrice: 2500, source: "proposta", unlocks: "Armadura dourada (lendária); conta para o conjunto dourado" },
  { id: "vip_gear_dourado_botas", name: "Botas Lendárias do Vento", set: "Soberano", slot: "boots", rarity: "dourado", bonus: "Velocidade de marcha +0,8%", setBonus: "Conjunto dourado completo: +1% ATQ / +1% DEF / +0,5% Vida (REAL)", requiresItem: "botas roxas do mesmo slot possuídas", vipTier: 4, price: { currency: "diamante", amount: 2500 }, goldPrice: null, gemPrice: 2500, source: "proposta", unlocks: "Botas douradas (lendárias); conta para o conjunto dourado" },
  { id: "vip_gear_dourado_acessorio", name: "Amuleto Lendário do Trono", set: "Soberano", slot: "accessory", rarity: "dourado", bonus: "ATQ +0,4% / DEF +0,4%", setBonus: "Conjunto dourado completo: +1% ATQ / +1% DEF / +0,5% Vida (REAL)", requiresItem: "acessório roxo do mesmo slot possuído", vipTier: 4, price: { currency: "diamante", amount: 2500 }, goldPrice: null, gemPrice: 2500, source: "proposta", unlocks: "Acessório dourado (lendário); conta para o conjunto dourado" },
  { id: "vip_gear_dourado_fragmentos", name: "Pacote de Fragmentos Dourados", set: "Soberano", slot: "fragmentos", rarity: "dourado", bonus: "Fragmentos para forjar equipamento dourado", setBonus: "—", requiresItem: "nenhum", vipTier: 2, price: { currency: "diamante", amount: 900 }, goldPrice: null, gemPrice: 900, source: "proposta", unlocks: "Fragmentos para forjar equipamento dourado na forja (mecânica real do jogo)" },
]);

// Benefícios de conveniência por tier (PROPOSTA) — nunca decidem batalha.
export const VIP_PERKS = Object.freeze([
  { level: 1, perks: ["Recompensa diária VIP (recursos, teto diário)", "Moldura de nome bronze no mapa"] },
  { level: 2, perks: ["+1 fila de construção", "Acesso antecipado de 30 dias a heróis novos"] },
  { level: 3, perks: ["+1 slot de marcha", "Recompensa diária VIP maior (recursos, teto diário)"] },
  { level: 4, perks: ["Efeito de marcha dourado", "Moldura de nome prata no mapa"] },
  { level: 5, perks: ["Aura do Trono na cidade", "Moldura de nome ouro no mapa"] },
  { level: 6, perks: ["Aura do Soberano", "Nome com moldura exclusiva VIP Máximo", "Prioridade no suporte"] },
]);

export const VIP_RULES = Object.freeze({
  howToEarnPoints: Object.freeze([
    "1 ponto VIP por gema gasta na Loja VIP (PROPOSTA).",
    "Caminho gratuito: login diário 100 + missões diárias 150 + evento semanal 1.000 pontos (PROPOSTA).",
    "Nível VIP nunca é comprado direto: ele é consequência dos pontos acumulados.",
  ]),
  vipExclusive: Object.freeze([
    "Visuais: skins de castelo, moldura de nome, aura do Trono, efeito de marcha.",
    "Acesso antecipado de 30 dias a heróis novos (depois entram no caminho gratuito).",
    "Conveniência: +1 fila de construção e +1 slot de marcha, no máximo.",
  ]),
  alwaysFree: Object.freeze([
    "Todos os heróis (invocação gratuita com as chances reais: comum 55%, raro 30%, épico 13%, dourado 2%).",
    "Todos os dragões, todos os equipamentos e todos os conjuntos de skins.",
    "Castelo até o nível 30 e Prestígio P1–P7 (progressão real de castle-vip.js).",
    "Mapa mundial, coleta, monstros, alianças, Trono e eventos.",
  ]),
  notSold: Object.freeze([
    "Preços em BRL de itens novos da Loja VIP: a definir após homologação comercial.",
    "Nada desta loja é vendido enquanto VIP_SALES_LOCK.enabled === false.",
  ]),
});

export function vipTierForPoints(points) {
  const value = Math.max(0, Math.floor(Number(points) || 0));
  let current = null;
  for (const tier of VIP_TIERS) {
    if (value >= tier.cumulativePointsRequired) current = tier;
  }
  return current;
}

export function vipShopView() {
  return {
    salesLock: VIP_SALES_LOCK,
    purchaseAvailable: VIP_SALES_LOCK.enabled === true,
    tiers: VIP_TIERS,
    freePath: VIP_FREE_PATH,
    balanceCaps: VIP_BALANCE_CAPS,
    rules: VIP_RULES,
    heroes: VIP_HEROES,
    dragons: VIP_DRAGONS,
    skinSets: VIP_SKIN_SETS,
    castleSkins: VIP_CASTLE_SKINS,
    beastSkins: VIP_BEAST_SKINS,
    dragonPacks: VIP_DRAGON_PACKS,
    sovereignKits: VIP_SOVEREIGN_KITS,
    epicEquipment: VIP_EPIC_EQUIPMENT,
    abyssCollection: VIP_ABYSS_COLLECTION,
    celestialPaladin: VIP_CELESTIAL_PALADIN,
    buildingSkins: VIP_BUILDING_SKINS,
    speedups: VIP_SPEEDUPS,
    marchAccelerators: VIP_MARCH_ACCELERATORS,
    treasureChests: VIP_TREASURE_CHESTS,
    troopEvolutionItems: VIP_TROOP_EVOLUTION_ITEMS,
    allianceItems: VIP_ALLIANCE_ITEMS,
    monsterPrizes: VIP_MONSTER_PRIZES,
    throneItems: VIP_THRONE_ITEMS,
    throneSetItems: VIP_THRONE_SET_ITEMS,
    christmasItems: VIP_CHRISTMAS_ITEMS,
    wingCollection: VIP_WING_COLLECTION,
    kingdomItems: VIP_KINGDOM_ITEMS,
    equipment: VIP_EQUIPMENT,
    equipmentRarities: EQUIPMENT_RARITIES,
    equipmentCurrencies: EQUIPMENT_CURRENCIES,
    perks: VIP_PERKS,
    counts: {
      heroes: VIP_HEROES.length,
      heroesReal: VIP_HEROES.filter((h) => h.source === "real").length,
      heroesProposed: VIP_HEROES.filter((h) => h.source === "proposta").length,
      dragons: VIP_DRAGONS.length,
      skinSets: VIP_SKIN_SETS.length,
      skinPieces: VIP_SKIN_SETS.reduce((n, s) => n + s.pieces.length, 0),
      castleSkins: VIP_CASTLE_SKINS.length,
      beastSkins: VIP_BEAST_SKINS.length,
      dragonPacks: VIP_DRAGON_PACKS.length,
      sovereignKits: VIP_SOVEREIGN_KITS.length,
      epicEquipment: VIP_EPIC_EQUIPMENT.length,
      abyssCollection: VIP_ABYSS_COLLECTION.length,
      celestialPaladin: VIP_CELESTIAL_PALADIN.length,
      buildingSkins: VIP_BUILDING_SKINS.length,
      speedups: VIP_SPEEDUPS.length,
      marchAccelerators: VIP_MARCH_ACCELERATORS.length,
      treasureChests: VIP_TREASURE_CHESTS.length,
      troopEvolutionItems: VIP_TROOP_EVOLUTION_ITEMS.length,
      allianceItems: VIP_ALLIANCE_ITEMS.length,
      monsterPrizes: VIP_MONSTER_PRIZES.length,
      throneItems: VIP_THRONE_ITEMS.length,
      throneSetItems: VIP_THRONE_SET_ITEMS.length,
      christmasItems: VIP_CHRISTMAS_ITEMS.length,
      wingCollection: VIP_WING_COLLECTION.length,
      kingdomItems: VIP_KINGDOM_ITEMS.length,
      equipment: VIP_EQUIPMENT.length,
      equipmentByRarity: Object.fromEntries(
        EQUIPMENT_RARITIES.map((r) => [r.key, VIP_EQUIPMENT.filter((e) => e.rarity === r.key).length]),
      ),
    },
  };
}

// Resolução honesta da vitrine: todo item aponta para um item real do jogo
// ou é marcado "em_producao". Nenhum ID órfão é apresentado como comprável.
const VIP_RARITY_TO_REAL = { verde: "comum", azul: "raro", roxo: "epico", dourado: "lendario" };
export function resolveVipEquipment(item) {
  const realRarity = VIP_RARITY_TO_REAL[item?.rarity];
  const path = EQUIPMENT_PROGRESSION.find((entry) => entry.slot === item?.slot);
  const realId = path?.items.find((id) => EQUIPMENT_CATALOG[id]?.rarity === realRarity) || null;
  if (!realId) return { ...item, realItemId: null, status: "em_producao", percentStats: null };
  return { ...item, realItemId: realId, realName: EQUIPMENT_CATALOG[realId].name,
    status: "vitrine", percentStats: equipmentPercentStats(EQUIPMENT_CATALOG[realId]) };
}
export function resolveVipHero(hero) {
  const real = hero?.key ? HERO_TEMPLATES[hero.key] : null;
  const summonable = Boolean(real) && real.status !== "design";
  return { ...hero, realHeroKey: summonable ? hero.key : null,
    status: summonable ? "vitrine" : "em_producao" };
}
export function vipShowcase() {
  const view = vipShopView();
  return { ...view, purchaseAvailable: false,
    heroes: VIP_HEROES.map(resolveVipHero),
    equipment: VIP_EQUIPMENT.map(resolveVipEquipment) };
}
