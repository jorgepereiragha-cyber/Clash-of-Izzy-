// Catálogo único e canônico de skins e cosméticos do Clash of Izzy.
// Versão 1.0.0 — 08/12/2026.
//
// Este arquivo é a FONTE ÚNICA de verdade sobre skins. As outras listas
// que existem no repo são espelhos ou fontes legadas e NÃO devem ganhar
// nomes novos:
//   - worker.js (COSMETIC_SKINS, SEASONAL_COSMETICS, SKIN_FUSIONS): fonte
//     legada das skins padrão/sazonais/fusões. Os ids e nomes abaixo
//     reproduzem exatamente essa fonte; qualquer divergência é bug e é
//     coberta por tests/skin-catalog-evolution.test.js.
//   - skin-sets.js: fonte canônica dos 4 conjuntos de panteão (20 peças).
//     As peças NÃO são re-listadas aqui à mão: são derivadas do módulo.
//   - vip-shop-catalog.js: vitrine. VIP_SKIN_SETS espelha os mesmos 20
//     nomes de skin-sets.js (mesma entidade, não um segundo item) e
//     VIP_CASTLE_SKINS é a fonte das 10 skins de castelo VIP (proposta).
//   - new-player-package.js: fonte canônica da Aurora dos Fundadores
//     (limite 300, 30 dias, selo de Pioneiro). Nada aqui redefine esses
//     valores: são importados.
//
// Regras travadas neste catálogo (não mudar sem decisão do dono do jogo):
//   1. Nenhum nome se repete em nenhum catálogo (validado em
//      validateSkinCatalog() e no teste).
//   2. A Aurora dos Fundadores NUNCA pode ser vendida: não tem preço,
//      não entra na tabela paga `skins`, não entra na Loja VIP e nenhuma
//      rota de compra pode devolvê-la (ver isSkinSellable() e o bloco de
//      fiação em integration/skin-worker-block.txt).
//   3. Arte original: `arte.status === "existe"` só quando o arquivo está
//      no repo e é referenciado aqui; caso contrário "em_producao" —
//      nunca se finge que a arte existe.
//   4. Efeitos de combate somam DENTRO dos tetos reais
//      (ATQ 2,5% / DEF 2,5% / Vida 2% / Crítico 0,75%). O cliente nunca
//      decide bônus nem expiração: tudo é recalculado no servidor.

import { SKIN_SET_CATALOG, getSkinSetBonuses } from "./skin-sets.js";
import { VIP_CASTLE_SKINS } from "./vip-shop-catalog.js";
import {
  FOUNDER_SKIN_ITEM_ID,
  FOUNDER_LIMIT,
  FOUNDER_DURATION_DAYS,
  FOUNDER_CLAIM_WINDOW_DAYS,
  FOUNDER_BONUSES,
  isFounderSkinActive,
  founderSkinDaysLeft,
  founderSkinExpiresAt,
} from "./new-player-package.js";

export const SKIN_CATALOG_VERSION = "1.0.0";

// Tetos reais de bônus de skins + equipamentos (skin-sets.js, new-player-package.js).
export const SKIN_BONUS_CAPS = Object.freeze({
  attackPercent: 2.5,
  defensePercent: 2.5,
  healthPercent: 2,
  criticalChancePercent: 0.75,
});

// Faixa real de bônus das skins pagas de castelo (migração 0028: 0,35–2,34%).
export const PAID_CASTLE_SKIN_BONUS_BAND = Object.freeze({ min: 0.35, max: 2.34 });

export const FOUNDER_SEAL_TITLE = "Pioneiro de Izzy";
export const FOUNDER_SKIN_NAME = "Aurora dos Fundadores";
export const FOUNDER_NEVER_SELLABLE = true;

const ZERO_EFFECT = Object.freeze({
  attackPercent: 0,
  defensePercent: 0,
  healthPercent: 0,
  criticalChancePercent: 0,
});

function effect(overrides = {}, visual = "") {
  return Object.freeze({
    attackPercent: Number(overrides.attackPercent || 0),
    defensePercent: Number(overrides.defensePercent || 0),
    healthPercent: Number(overrides.healthPercent || 0),
    criticalChancePercent: Number(overrides.criticalChancePercent || 0),
    visual: String(visual || ""),
  });
}

function svgArt(group, id) {
  return Object.freeze({
    status: "existe",
    tipo: "icone_svg",
    file: `/assets/art/skins/${group}.svg#${id}`,
    nota: "Ícone SVG licenciado (CC BY 3.0, Lorc / game-icons.net) — iconografia, não retrato pintado original.",
  });
}

function inProduction(note) {
  return Object.freeze({
    status: "em_producao",
    tipo: null,
    file: null,
    nota: String(note || "Arte original ainda não produzida."),
  });
}

// ---------------------------------------------------------------------------
// 1. SKINS PADRÃO — fonte legada worker.js (COSMETIC_SKINS). Ids e nomes
// reproduzidos exatamente. Efeito: somente visual; o valor de jogo está na
// coleção (gems + fragmentos ao completar) e no preço em Diamantes.
// 11 delas (c1–c6, r1–r3, e1–e2) são entregues na primeira leitura do
// estado do reino (ensureCosmeticDefaults, worker.js).
// ---------------------------------------------------------------------------
const LEGACY_STANDARD = [
  // Comuns — 250 Diamantes. Coleção Medieval (c1–c3): 500 gemas + 20 fragmentos.
  { id: "c1", name: "Pedra Antiga", rarity: "comum", theme: "Medieval", price: 250, visual: "Pedra clara, bandeiras de reino e acabamento clássico", artGroup: "common", collection: "col_medieval", starter: true },
  { id: "c2", name: "Madeira Rústica", rarity: "comum", theme: "Viking", price: 250, visual: "Madeira escura, cordas e escudos nórdicos", artGroup: "common", collection: "col_medieval", starter: true },
  { id: "c3", name: "Aço Forjado", rarity: "comum", theme: "Industrial", price: 250, visual: "Aço escovado e rebites de ferreiro", artGroup: "common", collection: "col_medieval", starter: true },
  { id: "c4", name: "Areia do Deserto", rarity: "comum", theme: "Egípcio", price: 250, visual: "Pedra dourada e tecidos do deserto", artGroup: "common", collection: null, starter: false },
  { id: "c5", name: "Gelo Eterno", rarity: "comum", theme: "Nórdico", price: 250, visual: "Cristais de gelo e brilho azul", artGroup: "common", collection: "col_elemental", starter: true },
  { id: "c6", name: "Floresta Verde", rarity: "comum", theme: "Élfico", price: 250, visual: "Madeira viva e folhagens", artGroup: "common", collection: "col_elemental", starter: true },
  { id: "c7", name: "Vulcão", rarity: "comum", theme: "Vulcânico", price: 250, visual: "Rocha escura e veios incandescentes", artGroup: "common", collection: "col_elemental", starter: false },
  { id: "c8", name: "Oceano", rarity: "comum", theme: "Marinho", price: 250, visual: "Pedra azul e reflexos de água", artGroup: "common", collection: "col_elemental", starter: false },
  // Raras — 700 Diamantes. Coleção Mestre das Raras (r1–r5): 2.000 gemas + 60 fragmentos.
  { id: "r1", name: "Ouro Envelhecido", rarity: "rara", theme: "Real", price: 700, visual: "Ouro antigo e ornamentos reais", artGroup: "rare-epic", collection: "col_rara", starter: true },
  { id: "r2", name: "Cristal Azul", rarity: "rara", theme: "Cristalino", price: 700, visual: "Cristais azuis translúcidos", artGroup: "rare-epic", collection: "col_rara", starter: true },
  { id: "r3", name: "Esmeralda", rarity: "rara", theme: "Élfico", price: 700, visual: "Jade e entalhes élficos", artGroup: "rare-epic", collection: "col_rara", starter: true },
  { id: "r4", name: "Rubi Sangrento", rarity: "rara", theme: "Vampírico", price: 700, visual: "Rubi escuro e detalhes carmesim", artGroup: "rare-epic", collection: "col_rara", starter: false },
  { id: "r5", name: "Ametista", rarity: "rara", theme: "Arcano", price: 700, visual: "Ametista e inscrições arcanas", artGroup: "rare-epic", collection: "col_rara", starter: false },
  // Épicas — 1.500 Diamantes. Coleção Lenda Épica (e1–e4): 5.000 gemas + 100 fragmentos.
  { id: "e1", name: "Diamante Eterno", rarity: "épica", theme: "Supremo", price: 1500, visual: "Facetas cristalinas e luz prateada", artGroup: "rare-epic", collection: "col_epica", starter: true },
  { id: "e2", name: "Fogo Dracônico", rarity: "épica", theme: "Dragão", price: 1500, visual: "Escamas e veios de fogo", artGroup: "rare-epic", collection: "col_epica", starter: true },
  { id: "e3", name: "Trovão Divino", rarity: "épica", theme: "Tempestade", price: 1500, visual: "Metal de tempestade e faíscas", artGroup: "rare-epic", collection: "col_epica", starter: false },
  { id: "e4", name: "Sombra Demoníaca", rarity: "épica", theme: "Abissal", price: 1500, visual: "Obsidiana e fumaça sombria", artGroup: "rare-epic", collection: "col_epica", starter: false },
  // Lendárias — 3.000 Diamantes. Coleção Panteão Lendário (l1–l3): 15.000 gemas + 300 fragmentos.
  { id: "l1", name: "Dragão Primordial", rarity: "lendária", theme: "Supremo", price: 3000, visual: "Escamas ancestrais e brilho dracônico", artGroup: "legendary-fusion", collection: "col_lendaria", starter: false },
  { id: "l2", name: "Celestial Divino", rarity: "lendária", theme: "Celestial", price: 3000, visual: "Ouro branco e luz celestial", artGroup: "legendary-fusion", collection: "col_lendaria", starter: false },
  { id: "l3", name: "Caos Primordial", rarity: "lendária", theme: "Caos", price: 3000, visual: "Runas instáveis e energia cósmica", artGroup: "legendary-fusion", collection: "col_lendaria", starter: false },
  // Nórdicas — Coleção Panteão de Asgard (n1–n6): 5.000 gemas + 200 fragmentos.
  { id: "n1", name: "Odin — Pai de Todos", rarity: "lendária", theme: "Panteão Nórdico", price: 2400, visual: "Manto azul-escuro, lança rúnica, dois corvos e brilho de sabedoria", artGroup: "norse", collection: "col_norse", starter: false },
  { id: "n2", name: "Thor — Senhor do Trovão", rarity: "lendária", theme: "Panteão Nórdico", price: 2400, visual: "Armadura de tempestade, Mjölnir e arcos elétricos", artGroup: "norse", collection: "col_norse", starter: false },
  { id: "n3", name: "Freyja — Brilho de Fólkvangr", rarity: "épica", theme: "Panteão Nórdico", price: 1800, visual: "Manto dourado, colar Brísingamen e motivos de falcão", artGroup: "norse", collection: "col_norse", starter: false },
  { id: "n4", name: "Loki — Véu da Trapaça", rarity: "épica", theme: "Panteão Nórdico", price: 1800, visual: "Armadura verde e negra, runas mutáveis e ilusões", artGroup: "norse", collection: "col_norse", starter: false },
  { id: "n5", name: "Týr — Juramento de Fenrir", rarity: "épica", theme: "Panteão Nórdico", price: 1800, visual: "Armadura de juramento, escudo rúnico e luz dourada", artGroup: "norse", collection: "col_norse", starter: false },
  { id: "n6", name: "Heimdall — Guardião do Bifröst", rarity: "épica", theme: "Panteão Nórdico", price: 1800, visual: "Armadura dourada, espada Hofund e aurora Bifröst", artGroup: "norse", collection: "col_norse", starter: false },
];

// ---------------------------------------------------------------------------
// 2. SKINS SAZONAIS — fonte legada worker.js (SEASONAL_COSMETICS).
// Temporada de Halloween encerrada em 30/11/2026 (SEASON_END). Não estão à
// venda fora de temporada; reabertura só por evento futuro, com nova data.
// ---------------------------------------------------------------------------
const SEASON_END = "2026-11-30T23:59:59.000Z";
const LEGACY_SEASONAL = [
  { id: "s1", name: "Abóbora Assombrada", rarity: "comum", theme: "Halloween", price: 3000, visual: "Lanterna de abóbora, névoa e luz espectral" },
  { id: "s2", name: "Castelo dos Mortos", rarity: "comum", theme: "Necromante", price: 4500, visual: "Pedra tumular, estandartes gastos e névoa" },
  { id: "s3", name: "Fortaleza Vampírica", rarity: "comum", theme: "Vampiro Lorde", price: 6000, visual: "Veludo escuro, rubis e vitrais carmesim" },
  { id: "s4", name: "Mansão Fantasma", rarity: "comum", theme: "Assombração", price: 5000, visual: "Arquitetura espectral e luz fria" },
  { id: "s5", name: "Teia Demoníaca", rarity: "comum", theme: "Aracnídeo", price: 5500, visual: "Obsidiana, seda e detalhes venenosos" },
  { id: "s6", name: "Noite Eterna", rarity: "lendária", theme: "Lenda Sombria", price: 12000, visual: "Asas de morcego, lua negra e aura assombrada" },
];

// ---------------------------------------------------------------------------
// 3. FUSÕES — fonte legada worker.js (SKIN_FUSIONS). Não são vendidas: são
// forjadas com 3 skins possuídas + 50 fragmentos, uma vez por reino (a
// segunda tentativa é rejeitada porque a saída já existe). As 3 entradas
// são consumidas (DELETE) e a saída é kind='fused'.
// ---------------------------------------------------------------------------
const LEGACY_FUSIONS = [
  { id: "f_medieval", name: "Fortaleza Medieval Suprema", rarity: "fundida", inputs: ["c1", "c2", "c3"], visual: "Pedra nobre, madeira entalhada e aço polido" },
  { id: "f_elemental", name: "Convergência Elemental", rarity: "fundida", inputs: ["c5", "c6", "c7"], visual: "Gelo, folhas e rocha vulcânica em harmonia" },
  { id: "f_gemmaster", name: "Mestre dos Diamantes", rarity: "fundida", inputs: ["r1", "r2", "r3"], visual: "Ouro, cristal azul e esmeralda" },
  { id: "f_ascendant", name: "Ascensão Divina", rarity: "fundida lendária", inputs: ["e1", "e2", "e3"], visual: "Cristal, fogo dracônico e relâmpagos" },
  { id: "f_demonlord", name: "Senhor Demônio", rarity: "fundida lendária", inputs: ["e2", "e4", "r4"], visual: "Chamas, obsidiana e rubi" },
  { id: "f_cosmos", name: "Entidade Cósmica", rarity: "fundida mítica", inputs: ["l1", "l2", "l3"], visual: "Escamas ancestrais, luz celestial e runas cósmicas" },
];

// ---------------------------------------------------------------------------
// 4. CONJUNTOS DE PANTEÃO — derivados de skin-sets.js (fonte canônica).
// A peça em si é visual; o bônus vem dos limiares do conjunto (2/3/5
// peças equipadas) e é calculado por getSkinSetBonuses(). Cada conjunto
// tem uma tabela de limiares DISTINTA (ver teste). Arte da peça: ícone
// SVG; arte do conjunto: vitrine WebP original existente.
// ---------------------------------------------------------------------------
function buildPantheonEntries() {
  const entries = [];
  for (const set of SKIN_SET_CATALOG) {
    const thresholds = Object.freeze(
      set.thresholds.map((t) => Object.freeze({ pieces: t.pieces, label: t.label, bonuses: Object.freeze({ ...t.bonuses }) })),
    );
    for (const item of set.items) {
      entries.push(Object.freeze({
        id: item.id,
        name: item.name,
        kind: "panteao",
        setId: set.id,
        setName: set.name,
        theme: set.theme,
        slot: item.slot,
        slotLabel: item.slotLabel,
        rarity: item.rarity,
        efeito: Object.freeze({
          ...ZERO_EFFECT,
          visual: item.visual,
          conjunto: Object.freeze({ setId: set.id, setName: set.name, limiares: thresholds }),
        }),
        arte: svgArt("pantheon-relics", item.id),
        arteConjunto: Object.freeze({ status: "existe", tipo: "webp", file: set.art, nota: "Vitrine original do conjunto." }),
        obtencao: Object.freeze({ tipo: "diamantes", precoDiamantes: item.price, vipTier: null, nota: "Compra por Diamantes; o preço é o do catálogo real (skin-sets.js)." }),
        vendavel: true,
        nuncaVendavel: false,
        limitePorReino: 1,
        fonte: "real",
      }));
    }
  }
  return entries;
}

// ---------------------------------------------------------------------------
// 5. SKINS PAGAS DE CASTELO — edição inicial (tabela D1 `skins`).
// DESENHO: a tabela `skins` NÃO tem nenhuma linha semeada no repo (só a
// rota admin /api/admin/skins a alimenta) e o comentário da migração 0028
// fala em "200 skins de lançamento" sem nenhum seed. Estas 6 são as ÚNICAS
// que a edição inicial pode expor (INITIAL_PAID_SKIN_LIMIT = 6) e a ÚNICA
// lista que o servidor deve aceitar (allowlist no bloco de fiação).
// Bônus DESENHADOS por skin (par ATQ/DEF distinto, dentro da faixa real
// 0,35–2,34% da migração 0028) — substituem o bônus por fórmula
// (id*37 % 200), que era genérico e indistinguível por skin.
// Preço em BRL: PROPOSTA (só o Pacote Master R$ 399,00 é real no repo).
// Arte: pintada própria enviada por Jorge em 10/12/2026, recorte limpo
// sem texto embutido, uma por skin.
// ---------------------------------------------------------------------------
const PAID_CASTLE_SKINS = [
  { id: "castelo_pago_01", name: "Bastião da Primeira Pedra", rarity: "rara", attackPercent: 0.85, defensePercent: 1.1, priceBrl: 79, visual: "Pedra antiga tomada pela floresta, runas verdes e névoa", art: "/assets/art/castle/izzy-castelo-bastiao-primeira-pedra.webp" },
  { id: "castelo_pago_02", name: "Torreão do Vento Norte", rarity: "rara", attackPercent: 1.2, defensePercent: 0.7, priceBrl: 129, visual: "Torreões de gelo sob aurora do norte, cristal azul", art: "/assets/art/castle/izzy-castelo-torreao-vento-norte.webp" },
  { id: "castelo_pago_03", name: "Cidadela do Lago Espelhado", rarity: "épica", attackPercent: 0.6, defensePercent: 1.45, priceBrl: 199, visual: "Cidadela de cristal ao pôr do sol, fera alada sobre as torres", art: "/assets/art/castle/izzy-castelo-cidadela-lago-espelhado.webp" },
  { id: "castelo_pago_04", name: "Fortaleza da Chama Serena", rarity: "épica", attackPercent: 1.55, defensePercent: 0.55, priceBrl: 299, visual: "Fortaleza vulcânica, rios de lava e dragão de pedra", art: "/assets/art/castle/izzy-castelo-fortaleza-chama-serena.webp" },
  { id: "castelo_pago_05", name: "Muralha da Estrela Guia", rarity: "lendária", attackPercent: 0.95, defensePercent: 1.8, priceBrl: 449, visual: "Cidadela celeste prateada entre nuvens e relâmpagos", art: "/assets/art/castle/izzy-castelo-muralha-estrela-guia.webp" },
  { id: "castelo_pago_06", name: "Palácio do Horizonte Dourado", rarity: "lendária", attackPercent: 1.9, defensePercent: 1.95, priceBrl: 599, visual: "Palácio dourado de torres aladas e estandarte do Trono", art: "/assets/art/castle/izzy-castelo-palacio-horizonte-dourado.webp" },
];

// ---------------------------------------------------------------------------
// 6. SKINS DE CASTELO VIP — derivadas de vip-shop-catalog.js (proposta).
// Somente visuais: o poder do castelo vem do Prestígio P1–P7, não da skin.
// Arte: as 10 têm arte pintada própria enviada por Jorge, recorte limpo.
// ---------------------------------------------------------------------------
const VIP_CASTLE_RARITY = Object.freeze({
  castle_skin_solar: "épica",
  castle_skin_obsidian: "épica",
  castle_skin_throne: "lendária",
  castle_skin_sovereign: "mítica",
  castle_skin_guardiao_alado: "mítica",
  castle_skin_sol_nascente: "lendária",
  castle_skin_cacador_ancestral: "lendária",
  castle_skin_julgamento_eterno: "lendária",
  castle_skin_abismo_violeta: "mítica",
  castle_skin_tempestade_celeste: "mítica",
});
const VIP_CASTLE_PAINTED_ART = Object.freeze({
  castle_skin_solar: "/assets/art/castle/izzy-castelo-solar-aurendal.webp",
  castle_skin_obsidian: "/assets/art/castle/izzy-castelo-obsidiana-duat.webp",
  castle_skin_throne: "/assets/art/castle/izzy-castelo-trono-apocaliptico.webp",
  castle_skin_sovereign: "/assets/art/castle/izzy-castelo-soberano-alebrije.webp",
  castle_skin_guardiao_alado: "/assets/art/castle/izzy-castelo-guardiao-alado-vip.webp",
  castle_skin_sol_nascente: "/assets/art/castle/izzy-castelo-sol-nascente.webp",
  castle_skin_cacador_ancestral: "/assets/art/castle/izzy-castelo-cacador-ancestral.webp",
  castle_skin_julgamento_eterno: "/assets/art/castle/izzy-castelo-julgamento-eterno.webp",
  castle_skin_abismo_violeta: "/assets/art/castle/izzy-castelo-abismo-violeta.webp",
  castle_skin_tempestade_celeste: "/assets/art/castle/izzy-castelo-tempestade-celeste.webp",
});

function buildVipCastleEntries() {
  return VIP_CASTLE_SKINS.map((skin) => Object.freeze({
    id: skin.id,
    name: skin.name,
    kind: "castelo_vip",
    setId: null,
    setName: null,
    theme: "Castelo",
    slot: "castelo",
    slotLabel: "Castelo",
    rarity: VIP_CASTLE_RARITY[skin.id] || "épica",
    efeito: effect({}, `${skin.unlocks}. Somente visual: nenhum bônus de combate.`),
    arte: VIP_CASTLE_PAINTED_ART[skin.id]
      ? Object.freeze({ status: "existe", tipo: "pintada", file: VIP_CASTLE_PAINTED_ART[skin.id], nota: "Arte pintada própria enviada por Jorge, recorte limpo sem texto embutido." })
      : inProduction("Skin de castelo VIP sem arte original produzida; não usar prévia genérica."),
    obtencao: Object.freeze({
      tipo: "diamantes",
      precoDiamantes: skin.gemPrice,
      vipTier: skin.vipTier,
      prestigioRequerido: skin.prestigeRequired,
      nota: "PROPOSTA (vip-shop-catalog.js). Preço em Diamantes e tier VIP a homologar antes de qualquer venda.",
    }),
    vendavel: true,
    nuncaVendavel: false,
    limitePorReino: 1,
    fonte: "proposta",
  }));
}

// ---------------------------------------------------------------------------
// 7. AURORA DOS FUNDADORES + SELO DE PIONEIRO — fonte new-player-package.js.
// A skin NUNCA pode ser vendida (trava neste catálogo e no bloco de fiação).
// O selo é permanente e deriva da linha de founder_skin_grants, que NUNCA
// é apagada: quando a skin expira, só o slot é limpo; o selo fica.
// ---------------------------------------------------------------------------
const FOUNDER_ENTRY = Object.freeze({
  id: FOUNDER_SKIN_ITEM_ID,
  name: FOUNDER_SKIN_NAME,
  kind: "fundadora",
  setId: null,
  setName: null,
  theme: "Fundador",
  slot: "castelo",
  slotLabel: "Castelo",
  rarity: "mítica",
  efeito: effect(
    { attackPercent: FOUNDER_BONUSES.attackPercent, defensePercent: FOUNDER_BONUSES.defensePercent, healthPercent: FOUNDER_BONUSES.healthPercent },
    "Aurora dourada sobre o castelo, estandarte dos 300 primeiros reinos.",
  ),
  arte: Object.freeze({ status: "existe", tipo: "webp", file: "/assets/art/skins/izzy-aurora-fundadores.webp", nota: "Arte original existente." }),
  obtencao: Object.freeze({
    tipo: "fundador",
    precoDiamantes: null,
    precoBrl: null,
    limite: FOUNDER_LIMIT,
    duracaoDias: FOUNDER_DURATION_DAYS,
    janelaDias: FOUNDER_CLAIM_WINDOW_DAYS,
    nota: "Só os 300 primeiros reinos criados após a ativação do pacote de novo jogador (migração 0064). Nunca vendida, nunca renovada, nunca cobrada.",
  }),
  vendavel: false,
  nuncaVendavel: true,
  limitePorReino: 1,
  fonte: "real",
});

const FOUNDER_SEAL_ENTRY = Object.freeze({
  id: "selo_pioneiro_izzy",
  name: FOUNDER_SEAL_TITLE,
  kind: "selo",
  setId: null,
  setName: null,
  theme: "Fundador",
  slot: "titulo",
  slotLabel: "Título",
  rarity: "mítica",
  efeito: effect({}, "Selo permanente de Pioneiro de Izzy com o número de série 1–300. Título, sem bônus de combate."),
  arte: Object.freeze({ status: "existe", tipo: "webp", file: "/assets/art/seals/izzy-selo-pioneiro.webp", nota: "Arte original existente." }),
  obtencao: Object.freeze({
    tipo: "automatico",
    precoDiamantes: null,
    precoBrl: null,
    nota: "Concedido junto com a Aurora dos Fundadores e PERMANENTE: sobrevive à expiração da skin. Nunca vendido, nunca removido.",
  }),
  vendavel: false,
  nuncaVendavel: true,
  limitePorReino: 1,
  fonte: "real",
});

// ---------------------------------------------------------------------------
// 8. VALHALLA — fonte migração 0019 (valhalla_catalog). Cosmético de tropa
// e título comprados com runas do evento (não Diamantes, não BRL).
// Arte: em_producao — o CREDITS.md proíbe adivinhar arte para esses ids.
// ---------------------------------------------------------------------------
const VALHALLA_ENTRIES = Object.freeze([
  Object.freeze({
    id: "troop_skin_rune_armor",
    name: "Armadura Rúnica",
    kind: "valhalla",
    setId: null,
    setName: null,
    theme: "Valhalla",
    slot: "tropa",
    slotLabel: "Tropa",
    rarity: "épica",
    efeito: effect({}, "Visual rúnico exclusivo para a infantaria do evento Valhalla. Somente visual."),
    arte: inProduction("Sem arte aprovada para este id (assets/art/skins/CREDITS.md: ids de Valhalla não são adivinhados)."),
    obtencao: Object.freeze({ tipo: "runas", precoRunas: 2500, estoquePorReino: 1, catalogoId: "skin_rune_armor", nota: "Loja do evento Valhalla, por runas do destino." }),
    vendavel: true,
    nuncaVendavel: false,
    limitePorReino: 1,
    fonte: "real",
  }),
  Object.freeze({
    id: "valhalla_champion",
    name: "Campeão de Valhalla",
    kind: "titulo",
    setId: null,
    setName: null,
    theme: "Valhalla",
    slot: "titulo",
    slotLabel: "Título",
    rarity: "lendária",
    efeito: effect({}, "Título sazonal exibido no reino. Somente visual."),
    arte: inProduction("Sem arte aprovada para este id (assets/art/skins/CREDITS.md: ids de Valhalla não são adivinhados)."),
    obtencao: Object.freeze({ tipo: "runas", precoRunas: 3000, estoquePorReino: 1, catalogoId: "title_valhalla_champion", nota: "Loja do evento Valhalla, por runas do destino." }),
    vendavel: true,
    nuncaVendavel: false,
    limitePorReino: 1,
    fonte: "real",
  }),
]);

// ---------------------------------------------------------------------------
// CATÁLOGO COMPLETO
// ---------------------------------------------------------------------------
function buildSkinCatalog() {
  const entries = [];
  for (const item of LEGACY_STANDARD) {
    entries.push(Object.freeze({
      id: item.id,
      name: item.name,
      kind: "padrao",
      setId: null,
      setName: null,
      theme: item.theme,
      slot: "castelo",
      slotLabel: "Castelo",
      rarity: item.rarity,
      efeito: effect({}, item.visual),
      arte: svgArt(item.artGroup, item.id),
      obtencao: Object.freeze({
        tipo: "diamantes",
        precoDiamantes: item.price,
        colecao: item.collection,
        inicialGratis: item.starter,
        nota: item.starter
          ? "Entregue na primeira leitura do estado do reino (ensureCosmeticDefaults)."
          : "Compra por Diamantes na loja de cosméticos.",
      }),
      vendavel: true,
      nuncaVendavel: false,
      limitePorReino: 1,
      fonte: "real",
    }));
  }
  for (const item of LEGACY_SEASONAL) {
    entries.push(Object.freeze({
      id: item.id,
      name: item.name,
      kind: "sazonal",
      setId: null,
      setName: null,
      theme: item.theme,
      slot: "castelo",
      slotLabel: "Castelo",
      rarity: item.rarity,
      efeito: effect({}, item.visual),
      arte: svgArt("seasonal", item.id),
      obtencao: Object.freeze({
        tipo: "diamantes",
        precoDiamantes: item.price,
        temporada: "halloween_2026",
        temporadaFim: SEASON_END,
        nota: "Temporada encerrada em 30/11/2026. Fora de temporada, não está à venda.",
      }),
      vendavel: true,
      nuncaVendavel: false,
      limitePorReino: 1,
      fonte: "real",
    }));
  }
  for (const item of LEGACY_FUSIONS) {
    entries.push(Object.freeze({
      id: item.id,
      name: item.name,
      kind: "fusao",
      setId: null,
      setName: null,
      theme: "Fusão",
      slot: "castelo",
      slotLabel: "Castelo",
      rarity: item.rarity,
      efeito: effect({}, item.visual),
      arte: svgArt("legendary-fusion", item.id),
      obtencao: Object.freeze({
        tipo: "fusao",
        entradas: Object.freeze([...item.inputs]),
        custoFragmentos: 50,
        nota: "Forjada com as 3 skins de entrada (consumidas) + 50 fragmentos. Uma vez por reino.",
      }),
      vendavel: false,
      nuncaVendavel: false,
      limitePorReino: 1,
      fonte: "real",
    }));
  }
  entries.push(...buildPantheonEntries());
  for (const item of PAID_CASTLE_SKINS) {
    entries.push(Object.freeze({
      id: item.id,
      name: item.name,
      kind: "castelo_pago",
      setId: null,
      setName: null,
      theme: "Castelo",
      slot: "castelo",
      slotLabel: "Castelo",
      rarity: item.rarity,
      efeito: effect({ attackPercent: item.attackPercent, defensePercent: item.defensePercent }, item.visual),
      arte: Object.freeze({ status: "existe", tipo: "pintada", file: item.art, nota: "Arte pintada própria enviada por Jorge, recorte limpo sem texto embutido." }),
      obtencao: Object.freeze({
        tipo: "reais",
        precoBrl: item.priceBrl,
        precoStatus: "proposta",
        nota: "Edição inicial: só as 6 entram na exposição (INITIAL_PAID_SKIN_LIMIT). Preço em BRL é PROPOSTA — só o Pacote Master R$ 399,00 é real no repo.",
      }),
      vendavel: true,
      nuncaVendavel: false,
      limitePorReino: 1,
      fonte: "proposta",
    }));
  }
  entries.push(...buildVipCastleEntries());
  entries.push(FOUNDER_ENTRY, FOUNDER_SEAL_ENTRY);
  entries.push(...VALHALLA_ENTRIES);
  return Object.freeze(entries);
}

export const SKIN_CATALOG = buildSkinCatalog();

export const SKIN_BY_ID = Object.freeze(
  Object.fromEntries(SKIN_CATALOG.map((skin) => [skin.id, skin])),
);

export const SKIN_CATALOG_COUNTS = Object.freeze({
  total: SKIN_CATALOG.length,
  porKind: Object.freeze(
    SKIN_CATALOG.reduce((acc, skin) => {
      acc[skin.kind] = (acc[skin.kind] || 0) + 1;
      return acc;
    }, {}),
  ),
  vendaveis: SKIN_CATALOG.filter((s) => s.vendavel).length,
  nuncaVendaveis: SKIN_CATALOG.filter((s) => s.nuncaVendavel).length,
  arteExiste: SKIN_CATALOG.filter((s) => s.arte.status === "existe").length,
  arteEmProducao: SKIN_CATALOG.filter((s) => s.arte.status === "em_producao").length,
  fonteReal: SKIN_CATALOG.filter((s) => s.fonte === "real").length,
  fonteProposta: SKIN_CATALOG.filter((s) => s.fonte === "proposta").length,
});

// Nomes das 6 skins pagas que a edição inicial pode expor. Qualquer linha
// da tabela D1 `skins` com nome fora desta lista NÃO pode ser exposta,
// vendida nem equipada (allowlist aplicada no bloco de fiação).
export const PAID_CASTLE_SKIN_NAMES = Object.freeze(
  PAID_CASTLE_SKINS.map((skin) => skin.name),
);

export function normalizeSkinName(name) {
  return String(name || "").trim().toLowerCase();
}

export function skinById(id) {
  return Object.hasOwn(SKIN_BY_ID, String(id)) ? SKIN_BY_ID[String(id)] : null;
}

export function skinByName(name) {
  const wanted = normalizeSkinName(name);
  return SKIN_CATALOG.find((skin) => normalizeSkinName(skin.name) === wanted) || null;
}

// Uma skin é vendável quando tem preço/moeda de obtenção e não é travada.
// A Aurora dos Fundadores e o selo NUNCA são vendáveis, em nenhuma rota,
// por nenhum preço, em nenhum ambiente.
export function isSkinSellable(skinOrId) {
  const skin = typeof skinOrId === "string" ? skinById(skinOrId) : skinOrId;
  if (!skin) return false;
  if (skin.nuncaVendavel === true) return false;
  return skin.vendavel === true;
}

// ---------------------------------------------------------------------------
// VALIDAÇÃO DO CATÁLOGO (pura; o teste exige zero violações)
// ---------------------------------------------------------------------------
export function validateSkinCatalog(catalog = SKIN_CATALOG) {
  const violations = [];
  const seenIds = new Map();
  const seenNames = new Map();
  for (const skin of catalog) {
    if (!skin.id || typeof skin.id !== "string") violations.push(`skin sem id: ${JSON.stringify(skin?.name)}`);
    if (seenIds.has(skin.id)) violations.push(`id repetido: ${skin.id}`);
    seenIds.set(skin.id, skin.name);
    const nameKey = normalizeSkinName(skin.name);
    if (!nameKey) violations.push(`skin sem nome: ${skin.id}`);
    if (seenNames.has(nameKey)) violations.push(`nome repetido: "${skin.name}" (${seenNames.get(nameKey)} / ${skin.id})`);
    seenNames.set(nameKey, skin.id);
    if (!["existe", "em_producao"].includes(skin.arte?.status)) violations.push(`arte sem status válido: ${skin.id}`);
    if (skin.arte?.status === "existe" && !skin.arte.file) violations.push(`arte "existe" sem arquivo: ${skin.id}`);
    if (skin.arte?.status === "em_producao" && skin.arte.file) violations.push(`arte "em_producao" com arquivo: ${skin.id}`);
    for (const key of ["attackPercent", "defensePercent", "healthPercent", "criticalChancePercent"]) {
      const value = Number(skin.efeito?.[key]);
      if (!Number.isFinite(value) || value < 0 || value > SKIN_BONUS_CAPS[key]) {
        violations.push(`efeito fora do teto em ${skin.id}: ${key}=${skin.efeito?.[key]}`);
      }
    }
    if (skin.kind === "castelo_pago") {
      if (skin.efeito.attackPercent < PAID_CASTLE_SKIN_BONUS_BAND.min || skin.efeito.attackPercent > PAID_CASTLE_SKIN_BONUS_BAND.max) {
        violations.push(`bônus pago fora da faixa 0028 em ${skin.id}: ATQ ${skin.efeito.attackPercent}%`);
      }
      if (skin.efeito.defensePercent < PAID_CASTLE_SKIN_BONUS_BAND.min || skin.efeito.defensePercent > PAID_CASTLE_SKIN_BONUS_BAND.max) {
        violations.push(`bônus pago fora da faixa 0028 em ${skin.id}: DEF ${skin.efeito.defensePercent}%`);
      }
    }
    if (skin.vendavel && !skin.obtencao?.tipo) violations.push(`skin vendável sem regra de obtenção: ${skin.id}`);
    if (skin.nuncaVendavel && (skin.vendavel || skin.obtencao?.precoDiamantes || skin.obtencao?.precoBrl)) {
      violations.push(`skin travada como nunca vendável tem preço: ${skin.id}`);
    }
  }
  // Trava da fundadora: exatamente uma entrada, id canônico, nunca vendável.
  const founder = catalog.filter((s) => s.id === FOUNDER_SKIN_ITEM_ID);
  if (founder.length !== 1) violations.push(`Aurora dos Fundadores deve aparecer exatamente 1 vez (achadas: ${founder.length})`);
  if (founder[0] && (founder[0].vendavel !== false || founder[0].nuncaVendavel !== true)) {
    violations.push("Aurora dos Fundadores precisa ter vendavel=false e nuncaVendavel=true");
  }
  if (FOUNDER_NEVER_SELLABLE !== true) violations.push("FOUNDER_NEVER_SELLABLE precisa ser true");
  // Pares de bônus das pagas precisam ser distintos entre si.
  const paidPairs = new Map();
  for (const skin of catalog.filter((s) => s.kind === "castelo_pago")) {
    const pair = `${skin.efeito.attackPercent}/${skin.efeito.defensePercent}`;
    if (paidPairs.has(pair)) violations.push(`par de bônus repetido nas pagas: ${pair} (${paidPairs.get(pair)} / ${skin.id})`);
    paidPairs.set(pair, skin.id);
  }
  // Tabelas de limiares dos conjuntos precisam ser distintas entre si.
  const thresholdTables = new Map();
  for (const set of SKIN_SET_CATALOG) {
    const key = JSON.stringify(set.thresholds);
    if (thresholdTables.has(key)) violations.push(`tabela de limiares repetida: ${set.id} / ${thresholdTables.get(key)}`);
    thresholdTables.set(key, set.id);
  }
  return violations;
}

// ---------------------------------------------------------------------------
// EVOLUÇÃO — funções puras e autoritativas. O servidor executa; o cliente
// nunca decide desbloqueio, ativação, expiração nem selo.
// ---------------------------------------------------------------------------

// Estado da concessão de fundador a partir da linha do D1
// (founder_skin_grants: serial, granted_at, expires_at). Puro.
export function founderGrantState(grant, nowIso) {
  if (!grant || !grant.serial) return { hasGrant: false, serial: null, active: false, daysLeft: 0, expiresAt: null, seal: null };
  const active = isFounderSkinActive(grant, nowIso);
  return {
    hasGrant: true,
    serial: Number(grant.serial),
    active,
    daysLeft: founderSkinDaysLeft(grant, nowIso),
    expiresAt: grant.expires_at || null,
    // O selo deriva da linha da concessão e é PERMANENTE: existe enquanto
    // a linha existir, ativa ou expirada a skin. A linha nunca é apagada.
    seal: pioneerSealForGrant(grant),
  };
}

// O selo de Pioneiro a partir da concessão. Sem concessão, sem selo.
// Com concessão, selo para sempre — inclusive após a expiração da skin.
export function pioneerSealForGrant(grant) {
  if (!grant || !grant.serial) return null;
  return Object.freeze({
    title: FOUNDER_SEAL_TITLE,
    serial: Number(grant.serial),
    permanent: true,
    expiresAt: null,
  });
}

// Expiração a partir da entrega (UTC, ISO 8601): entrega + 30 dias.
// Reexporta a regra canônica de new-player-package.js.
export function founderExpiresAt(grantedAtIso) {
  return founderSkinExpiresAt(grantedAtIso);
}

// Decisão pura de expiração: a skin expirou? O selo fica? O que o
// servidor precisa fazer? O SQL vive em new-player-package.js
// (sweepExpiredFounderSkinStatements), já ligado em getCosmeticState.
export function founderExpirationDecision(grant, nowIso) {
  const state = founderGrantState(grant, nowIso);
  if (!state.hasGrant) return { expired: false, sealKept: false, actions: [] };
  if (state.active) return { expired: false, sealKept: true, actions: [] };
  return {
    expired: true,
    sealKept: true,
    actions: Object.freeze([
      "limpar_slot", // UPDATE kingdom_cosmetics SET equipped_slot=NULL (só se equipada)
      "correio_despedida_uma_vez", // INSERT OR IGNORE em kingdom_mailbox, source_key='founder-skin-expired'
    ]),
  };
}

// Próximo serial de fundador a partir do contador (founder_counter.granted).
// null quando os 300 acabaram: o 301º não recebe oferta nem serial.
export function nextFounderSerial(grantedCount) {
  const granted = Math.max(0, Math.floor(Number(grantedCount) || 0));
  if (granted >= FOUNDER_LIMIT) return null;
  return granted + 1;
}

// Oferta da Aurora: decisão pura. `eligibleFrom` é a linha da migração
// 0064 (null = banco antigo, checagem ignorada). `nowIso` é o instante do
// servidor. Nenhuma destas decisões usa dado enviado pelo cliente.
export function founderOfferAvailable({ granted, existingGrant, kingdomCreatedAt, eligibleFrom = null, nowIso }) {
  if (existingGrant) return { available: false, reason: "ja_resgatada", serial: Number(existingGrant.serial) || null };
  if (Number(granted || 0) >= FOUNDER_LIMIT) return { available: false, reason: "limite_300", serial: null };
  const now = new Date(nowIso);
  const created = new Date(String(kingdomCreatedAt || ""));
  if (Number.isFinite(now.getTime()) && Number.isFinite(created.getTime())) {
    if (now.getTime() - created.getTime() > FOUNDER_CLAIM_WINDOW_DAYS * 86400000) {
      return { available: false, reason: "janela_30d", serial: null };
    }
    if (eligibleFrom && created.getTime() < Date.parse(eligibleFrom)) {
      return { available: false, reason: "antes_ativacao", serial: null };
    }
  }
  return { available: true, reason: "disponivel", serial: nextFounderSerial(granted) };
}

// Bônus de combate de skins, com tetos. Puro e determinístico.
//   castleSkin: linha da tabela `skins` já validada pela allowlist
//     ({ attackPercent, defensePercent }) ou null.
//   setPieces: linhas de kingdom_cosmetics equipadas
//     ([{ item_id, equipped_slot }]) — limiares de skin-sets.js.
//   founderGrant: linha de founder_skin_grants ou null.
// O bônus da fundadora só soma enquanto a skin estiver ativa no servidor.
export function skinCombatBonuses({ castleSkin = null, setPieces = [], founderGrant = null, nowIso = new Date().toISOString() } = {}) {
  const totals = { attackPercent: 0, defensePercent: 0, healthPercent: 0, criticalChancePercent: 0 };
  const sources = [];
  const castleAttack = Math.max(0, Math.min(SKIN_BONUS_CAPS.attackPercent, Number(castleSkin?.attackPercent) || 0));
  const castleDefense = Math.max(0, Math.min(SKIN_BONUS_CAPS.defensePercent, Number(castleSkin?.defensePercent) || 0));
  if (castleAttack > 0 || castleDefense > 0) {
    totals.attackPercent += castleAttack;
    totals.defensePercent += castleDefense;
    sources.push({ source: "castelo_pago", attackPercent: castleAttack, defensePercent: castleDefense });
  }
  const setBonuses = getSkinSetBonuses(Array.isArray(setPieces) ? setPieces : []);
  for (const key of Object.keys(totals)) totals[key] += Number(setBonuses[key] || 0);
  if (setBonuses.activeSets?.length) {
    sources.push({ source: "conjuntos_panteao", activeSets: setBonuses.activeSets.map((s) => ({ id: s.id, pieces: s.pieces, bonuses: s.bonuses })) });
  }
  if (founderGrant && isFounderSkinActive(founderGrant, nowIso)) {
    totals.attackPercent += FOUNDER_BONUSES.attackPercent;
    totals.defensePercent += FOUNDER_BONUSES.defensePercent;
    totals.healthPercent += FOUNDER_BONUSES.healthPercent;
    sources.push({ source: "fundadora", ...FOUNDER_BONUSES });
  }
  for (const key of Object.keys(totals)) totals[key] = Math.min(SKIN_BONUS_CAPS[key], Number(totals[key].toFixed(2)));
  return Object.freeze({ ...totals, sources: Object.freeze(sources), caps: { ...SKIN_BONUS_CAPS } });
}

export { FOUNDER_SKIN_ITEM_ID, FOUNDER_LIMIT, FOUNDER_DURATION_DAYS, FOUNDER_CLAIM_WINDOW_DAYS, FOUNDER_BONUSES };
