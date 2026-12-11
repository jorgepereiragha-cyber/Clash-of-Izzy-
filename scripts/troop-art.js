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
