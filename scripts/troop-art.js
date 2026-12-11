// Arte pintada das tropas — Clash of Izzy Oficial.
// Folha enviada pelo Jorge: 4 ramos (infantaria, cavalaria, arquearia,
// cerco) × 7 faixas visuais de evolução, recortadas limpas sem texto nem
// marca. Apresentação somente: nenhuma regra, poder ou custo muda aqui;
// o servidor (troop-catalog.js) continua dono de T1–T19. A arte é da
// faixa de tier, rotulada como tal — não é retrato de cada tipo.
// Folha dos magos (abaixo): 4 elementos × 7 faixas, mesmo padrão.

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

// Ramo visual de cada tipo real do catálogo. Mago tem folha própria
// por elemento (mageArtFor), fora dos 4 ramos de formação.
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
  if (unitType === "mage") return mageArtFor("fogo", tier);
  const branch = TROOP_ART_UNIT_BRANCH[unitType];
  return branch ? troopArtFor(branch, tier) : null;
}

// Folha dos magos do Jorge: fogo, gelo, raio e cura × 7 faixas de
// evolução (aprendiz → arquimago alado), recortadas sem moldura de
// célula. O tipo jogável é um só (mage, Academia): o elemento é
// apresentação da escola, sem bônus, custo ou tipo novo. A arte do
// mago em evolução/recrutamento/marcha é a de fogo da faixa; as 4
// escolas aparecem na galeria de magos.
export const MAGE_ART_ELEMENTS = Object.freeze([
  "fogo", "gelo", "raio", "cura",
]);

export const MAGE_ART_ELEMENT_LABELS = Object.freeze({
  fogo: "Mago de fogo",
  gelo: "Mago de gelo",
  raio: "Mago de raio",
  cura: "Mago de cura",
});

export function mageArtFor(element, tier) {
  if (!MAGE_ART_ELEMENTS.includes(element)) return null;
  const stage = troopArtStageForTier(tier);
  if (!stage) return null;
  return {
    branch: "magos",
    branchLabel: "Magos",
    element,
    stage: stage.stage,
    fromTier: stage.fromTier,
    toTier: stage.toTier,
    src: "/assets/art/troops/izzy-mago-" + element + "-faixa" + stage.stage + ".webp",
    caption: MAGE_ART_ELEMENT_LABELS[element] + " pintado da faixa T"
      + stage.fromTier + "–T" + stage.toTier,
  };
}

export const MAGE_FORMATIONS = Object.freeze(
  MAGE_ART_ELEMENTS.flatMap((element) =>
    TROOP_ART_STAGES.map((stage) => Object.freeze({
      slug: "mago-" + element + "-faixa" + stage.stage,
      label: MAGE_ART_ELEMENT_LABELS[element]
        + " · faixa T" + stage.fromTier + "–T" + stage.toTier,
      element,
      stage: stage.stage,
      src: "/assets/art/troops/izzy-mago-" + element + "-faixa" + stage.stage + ".webp",
    }))),
);

export const MAGE_ART_PATHS = Object.freeze(
  MAGE_FORMATIONS.map((item) => item.src),
);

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
// recrutamento. Mago usa a arte da folha dos magos (mageArtFor).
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
