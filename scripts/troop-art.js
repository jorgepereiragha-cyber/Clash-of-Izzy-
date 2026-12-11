// Arte pintada das tropas — Clash of Izzy Oficial.
// Folha enviada pelo Jorge: 4 ramos (infantaria, cavalaria, arquearia,
// cerco) × 7 faixas visuais de evolução, recortadas limpas sem texto nem
// marca. Apresentação somente: nenhuma regra, poder ou custo muda aqui;
// o servidor (troop-catalog.js) continua dono de T1–T19. A arte é da
// faixa de tier, rotulada como tal — não é retrato de cada tipo.
// Magos não têm coluna própria na folha: sem arte fingida para eles.

export const TROOP_ART_BRANCHES = Object.freeze([
  "infantaria", "cavalaria", "arquearia", "cerco",
]);

export const TROOP_ART_BRANCH_LABELS = Object.freeze({
  infantaria: "Infantaria",
  cavalaria: "Cavalaria",
  arquearia: "Arquearia",
  cerco: "Cerco",
});

// 7 faixas visuais cobrindo T1–T19 sem buraco nem sobreposição.
export const TROOP_ART_STAGES = Object.freeze([
  Object.freeze({ stage: 1, fromTier: 1, toTier: 3 }),
  Object.freeze({ stage: 2, fromTier: 4, toTier: 6 }),
  Object.freeze({ stage: 3, fromTier: 7, toTier: 9 }),
  Object.freeze({ stage: 4, fromTier: 10, toTier: 12 }),
  Object.freeze({ stage: 5, fromTier: 13, toTier: 15 }),
  Object.freeze({ stage: 6, fromTier: 16, toTier: 17 }),
  Object.freeze({ stage: 7, fromTier: 18, toTier: 19 }),
]);

// Ramo visual de cada tipo real do catálogo. Mago fica de fora de
// propósito: a folha não traz magos e arte de arqueiro não é mago.
export const TROOP_ART_UNIT_BRANCH = Object.freeze({
  militia: "infantaria",
  swordsman: "infantaria",
  spearman: "infantaria",
  cavalry: "cavalaria",
  knight: "cavalaria",
  archer: "arquearia",
  crossbowman: "arquearia",
  catapult: "cerco",
  ram: "cerco",
  trebuchet: "cerco",
});

export function troopArtStageForTier(tier) {
  const value = Math.trunc(Number(tier) || 0);
  if (value < 1 || value > 19) return null;
  return TROOP_ART_STAGES.find(
    (stage) => value >= stage.fromTier && value <= stage.toTier,
  ) || null;
}

export function troopArtFor(branch, tier) {
  if (!TROOP_ART_BRANCHES.includes(branch)) return null;
  const stage = troopArtStageForTier(tier);
  if (!stage) return null;
  return {
    branch,
    branchLabel: TROOP_ART_BRANCH_LABELS[branch],
    stage: stage.stage,
    fromTier: stage.fromTier,
    toTier: stage.toTier,
    src: "/assets/art/troops/izzy-tropa-" + branch + "-faixa" + stage.stage + ".webp",
    caption: "Formação pintada da faixa T" + stage.fromTier + "–T" + stage.toTier
      + " · " + TROOP_ART_BRANCH_LABELS[branch],
  };
}

export function troopArtForUnit(unitType, tier) {
  const branch = TROOP_ART_UNIT_BRANCH[unitType];
  return branch ? troopArtFor(branch, tier) : null;
}

export const TROOP_ART_PATHS = Object.freeze(
  TROOP_ART_BRANCHES.flatMap((branch) =>
    TROOP_ART_STAGES.map(
      (stage) => "/assets/art/troops/izzy-tropa-" + branch + "-faixa" + stage.stage + ".webp",
    )),
);

// Segunda folha do Jorge: tropas especializadas e formações especiais.
// Galeria de apresentação junto da primeira folha, sem sistema novo:
// nenhum bônus, custo ou tipo jogável nasce daqui. O título embutido da
// folha foi recortado fora; nomes próprios de Eldoria em português.
const formation = (slug, label, branch) => Object.freeze({
  slug, label, branch,
  src: "/assets/art/troops/izzy-formacao-" + slug + ".webp",
});

export const SPECIALIZED_FORMATIONS = Object.freeze([
  formation("milicia-fronteira", "Milícia de fronteira", "infantaria"),
  formation("machado-mercenario", "Machado mercenário", "infantaria"),
  formation("lanceiros-vigia", "Lanceiros de vigia", "infantaria"),
  formation("mercenarios-eldoria", "Mercenários de Eldoria", "infantaria"),
  formation("muralha-escudos", "Muralha de escudos", "infantaria"),
  formation("alabardeiros", "Alabardeiros", "infantaria"),
  formation("espadachins-aco", "Espadachins de aço", "infantaria"),
  formation("guarda-elite", "Guarda de elite", "infantaria"),
  formation("cavalaria-leve", "Cavalaria leve", "cavalaria"),
  formation("lanceiros-montados", "Lanceiros montados", "cavalaria"),
  formation("cavalaria-patrulha", "Cavalaria de patrulha", "cavalaria"),
  formation("cavaleiros-estandarte", "Cavaleiros de estandarte", "cavalaria"),
  formation("escudeiros-cerco", "Escudeiros de cerco", "infantaria"),
  formation("arqueiros-cavalo", "Arqueiros a cavalo", "arquearia"),
  formation("arqueiros-eldoria", "Arqueiros de Eldoria", "arquearia"),
  formation("besteiros-eldoria", "Besteiros de Eldoria", "arquearia"),
  formation("cavalaria-alada", "Cavalaria alada", "cavalaria"),
  formation("cavaleiros-grifo", "Cavaleiros de grifo", "cavalaria"),
  formation("lanceiros-deserto", "Lanceiros do deserto", "cavalaria"),
  formation("cavaleiros-prata", "Cavaleiros de prata", "cavalaria"),
  formation("ariete-blindado", "Aríete blindado", "cerco"),
  formation("balista-cerco", "Balista de cerco", "cerco"),
  formation("trabuco-eldoria", "Trabuco de Eldoria", "cerco"),
  formation("torre-cerco", "Torre de cerco", "cerco"),
  formation("infantaria-dourada", "Infantaria dourada", "infantaria"),
  formation("cavalaria-dourada", "Cavalaria dourada", "cavalaria"),
  formation("arquearia-dourada", "Arquearia dourada", "arquearia"),
  formation("canhao-dourado", "Canhão dourado", "cerco"),
]);

// Formação especializada que representa cada tipo jogável no
// recrutamento. Mago segue sem arte própria nas duas folhas.
export const TROOP_UNIT_FORMATION = Object.freeze({
  militia: "milicia-fronteira",
  swordsman: "espadachins-aco",
  spearman: "lanceiros-vigia",
  archer: "arqueiros-eldoria",
  crossbowman: "besteiros-eldoria",
  cavalry: "cavalaria-leve",
  knight: "cavaleiros-prata",
  catapult: "balista-cerco",
  ram: "ariete-blindado",
  trebuchet: "trabuco-eldoria",
});

export function specializedFormationForUnit(unitType) {
  const slug = TROOP_UNIT_FORMATION[unitType];
  return SPECIALIZED_FORMATIONS.find((item) => item.slug === slug) || null;
}

export const SPECIALIZED_FORMATION_PATHS = Object.freeze(
  SPECIALIZED_FORMATIONS.map((item) => item.src),
);
