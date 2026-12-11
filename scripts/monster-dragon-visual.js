// Apresentação profissional de dragões e monstros do mapa — Clash of Izzy Oficial.
// Somente apresentação: nenhum poder, recompensa ou preço é criado aqui.
// Dragões usam a arte pintada própria do catálogo canônico (dragon-catalog.js,
// módulo do servidor); este espelho é conferido por trava anti-divergência em teste.
// Cada espécie canônica usa retrato pintado próprio (base e Ancião, folha do
// Jorge 11/12/2026); faixa de nível e chefe genérico são só reserva para
// tipo desconhecido. Nunca arte de outra criatura nem emoji como ícone.
export const MONSTER_BOSS_ART = Object.freeze({
  elder: "/assets/art/monsters/izzy-fera-juizo-chefe.webp",
  apex: "/assets/art/monsters/izzy-pantera-alebrije-chefe.webp",
});

// Lobo das Cinzas com arte pintada própria do pacote do Jorge: retrato no
// monstro do mapa e closeup feroz no Ancião/Chefe. Nunca arte de outra fera.
export const MONSTER_SPECIES_ART = Object.freeze({
  iron_boar: Object.freeze({ base: "/assets/art/monsters/izzy-monstro-javali-ferro.webp", elder: "/assets/art/monsters/izzy-monstro-javali-ferro-anciao.webp", baseName: "Javali de Ferro", elderName: "Javali Ancião de Ferro" }),
  frost_bear: Object.freeze({ base: "/assets/art/monsters/izzy-monstro-urso-geada.webp", elder: "/assets/art/monsters/izzy-monstro-urso-geada-anciao.webp", baseName: "Urso da Geada", elderName: "Urso Ancião da Geada" }),
  marsh_wyrm: Object.freeze({ base: "/assets/art/monsters/izzy-monstro-serpe-pantano.webp", elder: "/assets/art/monsters/izzy-monstro-serpe-pantano-ancia.webp", baseName: "Serpe do Pântano", elderName: "Serpe Anciã do Pântano" }),
  stone_golem: Object.freeze({ base: "/assets/art/monsters/izzy-monstro-guardiao-pedra.webp", elder: "/assets/art/monsters/izzy-monstro-guardiao-pedra-anciao.webp", baseName: "Guardião de Pedra", elderName: "Guardião Ancião de Pedra" }),
  ember_drake: Object.freeze({ base: "/assets/art/monsters/izzy-monstro-draco-brasas.webp", elder: "/assets/art/monsters/izzy-monstro-draco-brasas-anciao.webp", baseName: "Draco das Brasas", elderName: "Draco Ancião das Brasas" }),
});

export const ASH_WOLF_ART = Object.freeze({
  base: "/assets/art/monsters/izzy-lobo-cinzas-retrato.webp",
  elder: "/assets/art/monsters/izzy-lobo-cinzas-anciao.webp",
  event: "/assets/art/events/izzy-lobo-cinzas-evento.webp",
  landscape: "/assets/art/events/izzy-lobo-cinzas-paisagem.webp",
});

// Retratos pintados por faixa de nível (pacote do Jorge, 10/12/2026). O Lobo
// Atroz da faixa 6-10 é arte distinta do Lobo das Cinzas (ash_wolf mantém a
// arte própria acima, sem duplicar).
export const MONSTER_BAND_ART = Object.freeze([
  Object.freeze({ minLevel: 1, maxLevel: 5, name: "Goblin Saqueador", art: "/assets/art/monsters/izzy-monstro-goblin-saqueador.webp" }),
  Object.freeze({ minLevel: 6, maxLevel: 10, name: "Lobo Atroz", art: "/assets/art/monsters/izzy-monstro-lobo-atroz.webp" }),
  Object.freeze({ minLevel: 11, maxLevel: 15, name: "Esqueleto Guerreiro", art: "/assets/art/monsters/izzy-monstro-esqueleto-guerreiro.webp" }),
  Object.freeze({ minLevel: 16, maxLevel: 20, name: "Troll da Montanha", art: "/assets/art/monsters/izzy-monstro-troll-montanha.webp" }),
  Object.freeze({ minLevel: 21, maxLevel: 25, name: "Grifo Real", art: "/assets/art/monsters/izzy-monstro-grifo-real.webp" }),
  Object.freeze({ minLevel: 26, maxLevel: 30, name: "Golem de Magma", art: "/assets/art/monsters/izzy-monstro-golem-magma.webp" }),
  Object.freeze({ minLevel: 31, maxLevel: 40, name: "Hidra do Veneno", art: "/assets/art/monsters/izzy-monstro-hidra-veneno.webp" }),
]);

export function monsterBandArt(level) {
  const lv = Math.max(0, Math.floor(Number(level) || 0));
  return MONSTER_BAND_ART.find((b) => lv >= b.minLevel && lv <= b.maxLevel) || null;
}

// Prêmios de monstro pintados (Jorge, 11/12/2026): apresentação do prêmio
// desenhado por tipo de alvo. Não cria saque nem recompensa: a recompensa
// real continua sendo somente a do catálogo enviado pelo servidor.
export const MONSTER_PRIZE_ART = Object.freeze({
  trofeu_cacada: "/assets/art/items/izzy-premio-monstro-trofeu.webp",
  presa_chefe: "/assets/art/items/izzy-premio-monstro-presa.webp",
  escama_dragao: "/assets/art/items/izzy-premio-monstro-escama.webp",
  bau_cacada: "/assets/art/items/izzy-premio-monstro-bau.webp",
});

export const MONSTER_PRIZES = Object.freeze({
  trofeu_cacada: Object.freeze({ id: "trofeu_cacada", name: "Troféu de Caçada de Eldoria", art: MONSTER_PRIZE_ART.trofeu_cacada }),
  presa_chefe: Object.freeze({ id: "presa_chefe", name: "Presa de Chefe de Eldoria", art: MONSTER_PRIZE_ART.presa_chefe }),
  escama_dragao: Object.freeze({ id: "escama_dragao", name: "Escama de Dragão de Eldoria", art: MONSTER_PRIZE_ART.escama_dragao }),
  bau_cacada: Object.freeze({ id: "bau_cacada", name: "Baú de Caçada de Eldoria", art: MONSTER_PRIZE_ART.bau_cacada }),
});

export function monsterPrizePresentation(row, { elder = false, apex = false } = {}) {
  const prize = apex
    ? MONSTER_PRIZES.bau_cacada
    : row?.monster_key === "ember_drake"
      ? MONSTER_PRIZES.escama_dragao
      : elder
        ? MONSTER_PRIZES.presa_chefe
        : MONSTER_PRIZES.trofeu_cacada;
  return {
    ...prize,
    note: "Prêmio desenhado · recompensa aguardando homologação, sem saque ativo",
  };
}

export const DRAGON_ART = Object.freeze({
  ember_wyrm: "/assets/art/dragons/izzy-dragao-brasa-de-arven.webp",
  mist_talon: "/assets/art/dragons/izzy-dragao-garra-da-nevoa.webp",
  frost_glimmer: "/assets/art/dragons/izzy-dragao-aurora-glacial.webp",
  storm_rune: "/assets/art/dragons/izzy-dragao-furia-runica.webp",
  jade_guardian: "/assets/art/dragons/izzy-dragao-guardiao-esmeralda.webp",
  abyss_wing: "/assets/art/dragons/izzy-dragao-asa-do-abismo.webp",
  sun_ascendant: "/assets/art/dragons/izzy-dragao-ascendente-solar.webp",
  astral_aegis: "/assets/art/dragons/izzy-dragao-egide-astral.webp",
  imperial_drake: "/assets/art/dragons/izzy-dragao-da-coroa.webp",
});

export const DRAGON_SCENE_ART = "/assets/art/dragons/izzy-dragao-sombras-cena.webp";

export function dragonArt(key) {
  return Object.hasOwn(DRAGON_ART, key) ? DRAGON_ART[key] : null;
}

export function dragonRarityClass(rarity) {
  return rarity === "gold" ? "rarity-legendary" : rarity === "purple" ? "rarity-epic" : "rarity-rare";
}

// Tipos canônicos do mapa (monster-catalog.js): elemento e habitat são os do
// catálogo do servidor; a silhueta gravada de cada tipo vive em monsters.svg.
export const MONSTER_TYPE_VISUAL = Object.freeze({
  ash_wolf: Object.freeze({ element: "Cinza e brasa", habitat: "Bosque das Cinzas, ao norte", stageClass: "monster-stage--ash" }),
  iron_boar: Object.freeze({ element: "Ferro e fogo", habitat: "Planícies ferruginosas, a leste", stageClass: "monster-stage--iron" }),
  frost_bear: Object.freeze({ element: "Gelo", habitat: "Floresta de gelo, a oeste", stageClass: "monster-stage--frost" }),
  marsh_wyrm: Object.freeze({ element: "Veneno e pântano", habitat: "Pântano do sul", stageClass: "monster-stage--marsh" }),
  stone_golem: Object.freeze({ element: "Pedra e runa", habitat: "Ruínas de pedra, ao norte", stageClass: "monster-stage--stone" }),
  ember_drake: Object.freeze({ element: "Fogo", habitat: "Caldeira vulcânica, a leste", stageClass: "monster-stage--ember" }),
});

export const MONSTER_RARITY_CLASS = Object.freeze({
  comum: "rarity-common",
  raro: "rarity-rare",
  épico: "rarity-epic",
  lendário: "rarity-legendary",
});

const REWARD_LABELS = Object.freeze([
  ["food", "Comida"],
  ["wood", "Madeira"],
  ["stone", "Pedra"],
  ["gems", "Diamantes"],
  ["heroFragments", "Fragmentos de herói"],
  ["monsterEssence", "Essência de Monstro"],
]);

export function formatCount(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)).toLocaleString("pt-BR") : "0";
}

// Vida em % para a barra do chefe/monstro: sempre a partir do HP real do servidor.
export function hpPercent(hp, maxHp) {
  const max = Number(maxHp);
  if (!Number.isFinite(max) || max <= 0) return 0;
  const current = Number(hp);
  if (!Number.isFinite(current)) return 0;
  return Math.max(0, Math.min(100, (current / max) * 100));
}

export function hpPercentLabel(hp, maxHp) {
  return hpPercent(hp, maxHp).toFixed(1).replace(".", ",") + "%";
}

// Recompensas visíveis somente as do catálogo enviado pelo servidor.
// Entrada fora do estado "real" é desenho/proposta e aparece rotulada.
export function monsterRewardLines(catalog) {
  const rewards = catalog?.rewards;
  if (!rewards || typeof rewards !== "object") return [];
  return REWARD_LABELS
    .filter(([key]) => Number(rewards[key]) > 0)
    .map(([key, label]) => ({ key, label, amount: Number(rewards[key]), text: formatCount(rewards[key]) + " " + label }));
}

export function monsterPresentation(row) {
  const catalog = row?.catalog && typeof row.catalog === "object" ? row.catalog : null;
  const level = Math.max(0, Math.floor(Number(row?.level) || 0));
  const rarity = typeof catalog?.rarity === "string" && Object.hasOwn(MONSTER_RARITY_CLASS, catalog.rarity)
    ? catalog.rarity
    : level >= 24 ? "lendário" : level >= 18 ? "épico" : level >= 8 ? "raro" : "comum";
  const elder = catalog?.stage === "anciao" || level >= 20;
  const apex = level >= 30;
  const visual = Object.hasOwn(MONSTER_TYPE_VISUAL, row?.monster_key)
    ? MONSTER_TYPE_VISUAL[row.monster_key]
    : null;
  const rewardLines = monsterRewardLines(catalog);
  return {
    name: String(row?.name || catalog?.name || "Criatura de Eldoria"),
    level,
    rarity,
    rarityClass: MONSTER_RARITY_CLASS[rarity],
    elder,
    apex,
    seal: apex ? "Chefe do mapa" : elder ? "Ancião" : null,
    element: visual?.element || null,
    habitat: visual?.habitat || null,
    stageClass: visual?.stageClass || "monster-stage--ash",
    hp: Math.max(0, Number(row?.hp) || 0),
    maxHp: Math.max(1, Number(row?.max_hp) || 1),
    hpPercent: hpPercent(row?.hp, row?.max_hp),
    hpPercentLabel: hpPercentLabel(row?.hp, row?.max_hp),
    coordsLabel: "X " + Math.trunc(Number(row?.x) || 0) + " · Z " + Math.trunc(Number(row?.z) || 0),
    rewardLines,
    prize: monsterPrizePresentation(row, { elder, apex }),
    rewardNote: !rewardLines.length
      ? null
      : catalog?.status === "real"
        ? "Recompensa da caçada"
        : "Recompensa prevista · aguardando homologação",
    art: row?.monster_key === "ash_wolf"
      ? (elder || apex ? ASH_WOLF_ART.elder : ASH_WOLF_ART.base)
      : Object.hasOwn(MONSTER_SPECIES_ART, row?.monster_key)
        ? (elder || apex ? MONSTER_SPECIES_ART[row.monster_key].elder : MONSTER_SPECIES_ART[row.monster_key].base)
        : apex ? MONSTER_BOSS_ART.apex : elder ? MONSTER_BOSS_ART.elder
        : monsterBandArt(level)?.art || null,
    artNote: row?.monster_key === "ash_wolf"
      ? (elder || apex ? "Retrato pintado do Ancião das Cinzas" : "Retrato pintado do Lobo das Cinzas")
      : Object.hasOwn(MONSTER_SPECIES_ART, row?.monster_key)
        ? "Retrato pintado próprio · " + (elder || apex ? MONSTER_SPECIES_ART[row.monster_key].elderName : MONSTER_SPECIES_ART[row.monster_key].baseName)
        : apex || elder ? "Retrato pintado do chefe"
        : monsterBandArt(level)
          ? "Retrato pintado da faixa Nv. " + monsterBandArt(level).minLevel + "–" + monsterBandArt(level).maxLevel + " · " + monsterBandArt(level).name
          : "Retrato em produção",
  };
}
