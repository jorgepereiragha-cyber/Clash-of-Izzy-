// Manifesto de edifícios da cidade (tema Paladino Celestial), aplicado na
// ordem enviada: quartéis, principais, internos e recursos/muralha.
// Cada edifício liga ao sistema que já existe no jogo (sem duplicar); os que
// ainda não têm sistema próprio entram como proposta rotulada, sem bônus
// aplicado e sem cobrança. Folha de 16 edifícios isométricos pintados
// enviada por Jorge em 10/12/2026 foi recortada limpa (fundo transparente,
// sem texto/marca) e mapeada por identidade visual; a mina de cristais
// azuis enviada depois entrou como Mina de Mitril pela identidade do
// cristal; depois hospital, taverna, fazenda, serraria e mina de ferro
// pintados fecharam os 20 edifícios do manifesto com arte. As 2 sobras da folha (castelo
// de bandeiras e muralha com balista) foram para a vitrine VIP somente
// leitura (VIP_BUILDING_SKINS em vip-shop-catalog.js), sem duplicar sistema.
import { BUILDING_CATALOG, buildingUpgradeCost } from "./castle-catalog.js";

export const CITY_BUILDING_SHEETS = Object.freeze([
  Object.freeze({ id: "sheet_01_quarteis", title: "Quartéis de treino", grid: Object.freeze([2, 2]), artFile: "sheet_01_quarteis.jpg" }),
  Object.freeze({ id: "sheet_02_principais", title: "Edifícios principais", grid: Object.freeze([2, 2]), artFile: "sheet_02_principais.jpg" }),
  Object.freeze({ id: "sheet_03_internos", title: "Edifícios internos", grid: Object.freeze([2, 3]), artFile: "sheet_03_internos.jpg" }),
  Object.freeze({ id: "sheet_04_recursos_muralha", title: "Recursos e muralha", grid: Object.freeze([2, 3]), artFile: "sheet_04_recursos_muralha.jpg" }),
]);


// Arte pintada recortada da folha de 16 edifícios (grade 4x4) enviada por
// Jorge; mapeamento por identidade visual, sem inventar bônus.
export const CITY_BUILDING_ART = Object.freeze({
  infantry_barracks: "/assets/art/buildings/izzy-edificio-quartel-infantaria.webp",
  cavalry_stables: "/assets/art/buildings/izzy-edificio-estabulo-cavalaria.webp",
  archery_range: "/assets/art/buildings/izzy-edificio-campo-arquearia.webp",
  siege_workshop: "/assets/art/buildings/izzy-edificio-oficina-cerco.webp",
  academy: "/assets/art/buildings/izzy-edificio-academia.webp",
  traveling_merchant: "/assets/art/buildings/izzy-edificio-mercador-viajante.webp",
  dragon_lair: "/assets/art/buildings/izzy-edificio-covil-dragoes.webp",
  hall_of_war: "/assets/art/buildings/izzy-edificio-salao-guerra.webp",
  embassy: "/assets/art/buildings/izzy-edificio-embaixada.webp",
  blacksmith: "/assets/art/buildings/izzy-edificio-forja.webp",
  watchtower: "/assets/art/buildings/izzy-edificio-torre-vigia.webp",
  storehouse: "/assets/art/buildings/izzy-edificio-armazem.webp",
  city_wall_gate: "/assets/art/buildings/izzy-edificio-muralha-portao.webp",
  crystal_spire: "/assets/art/buildings/izzy-edificio-torre-cristal.webp",
  mithril_mine: "/assets/art/buildings/izzy-edificio-mina-mitril.webp",
  hospital: "/assets/art/buildings/izzy-edificio-hospital.webp",
  wishing_well_tavern: "/assets/art/buildings/izzy-edificio-taverna.webp",
  farm: "/assets/art/buildings/izzy-edificio-fazenda.webp",
  sawmill: "/assets/art/buildings/izzy-edificio-serraria.webp",
  iron_mine: "/assets/art/buildings/izzy-edificio-mina-ferro.webp",
});

const b = (sheet, cell, id, name, footprint, anchor, system, status, role, extra = {}) =>
  Object.freeze({ sheet, cell: Object.freeze(cell), id, name, footprint: Object.freeze(footprint), anchor: Object.freeze(anchor), system, status, role, art: CITY_BUILDING_ART[id] || "em produção", ...extra });

export const CITY_BUILDINGS_MANIFEST = Object.freeze([
  // Folha 01 — quartéis de treino por tipo de tropa (sistemas já ativos).
  b("sheet_01_quarteis", [0, 0], "infantry_barracks", "Quartel de Infantaria de Eldoria", [3, 3], [0.5, 0.85], "barracks", "ativo", "Treina milícia, espadachim e lanceiro; capacidade total do exército.", { trainingBranch: "infantaria", units: Object.freeze(["militia", "swordsman", "spearman"]) }),
  b("sheet_01_quarteis", [0, 1], "cavalry_stables", "Estábulo de Cavalaria de Eldoria", [3, 3], [0.5, 0.85], "stable", "ativo", "Treina cavalaria e cavaleiros.", { trainingBranch: "cavalaria", units: Object.freeze(["cavalry", "knight"]) }),
  b("sheet_01_quarteis", [1, 0], "archery_range", "Campo de Arquearia de Eldoria", [3, 3], [0.5, 0.85], "archery_range", "ativo", "Treina arqueiros e besteiros.", { trainingBranch: "arqueiros", units: Object.freeze(["archer", "crossbowman"]) }),
  b("sheet_01_quarteis", [1, 1], "siege_workshop", "Oficina de Cerco de Eldoria", [3, 3], [0.5, 0.85], "siege_workshop", "ativo", "Constrói catapulta, aríete e trabuquete.", { trainingBranch: "cerco", units: Object.freeze(["catapult", "ram", "trebuchet"]) }),
  // Folha 02 — principais.
  b("sheet_02_principais", [0, 0], "academy", "Academia de Ciência de Eldoria", [3, 3], [0.5, 0.85], "academy", "ativo", "Pesquisa científica e treinamento de magos.", { trainingBranch: "magos", units: Object.freeze(["mage"]) }),
  b("sheet_02_principais", [0, 1], "traveling_merchant", "Mercador Viajante de Eldoria", [3, 3], [0.5, 0.85], "market", "ativo", "Mercado da cidade e produção de ouro.", { href: "/market.html#merchant" }),
  b("sheet_02_principais", [1, 0], "dragon_lair", "Covil de Treino de Dragões de Eldoria", [4, 4], [0.5, 0.85], "dragon_nest", "ativo", "Ninho de Dragões: coleção, liberar e equipar dragões para as marchas.", { href: "#coiDragonPanel" }),
  b("sheet_02_principais", [1, 1], "hall_of_war", "Salão da Guerra de Eldoria", [3, 3], [0.5, 0.85], null, "proposta", "Conselho de guerra e formações — proposta aguardando sistema no servidor, sem bônus aplicado."),
  // Folha 03 — internos.
  b("sheet_03_internos", [0, 0], "embassy", "Embaixada de Eldoria", [3, 3], [0.5, 0.85], "embassy", "ativo", "Aliança e capacidade coletiva de rally.", { href: "/alliance.html" }),
  b("sheet_03_internos", [0, 1], "blacksmith", "Forja do Ferreiro de Eldoria", [3, 3], [0.5, 0.85], null, "proposta", "Ligada à forja de equipamentos já existente; edifício próprio aguardando sistema, sem bônus aplicado.", { href: "/equipment-ui.html" }),
  b("sheet_03_internos", [0, 2], "watchtower", "Torre de Vigia de Eldoria", [2, 2], [0.5, 0.88], "watchtower", "ativo", "Contribui para a defesa do reino."),
  b("sheet_03_internos", [1, 0], "hospital", "Hospital de Eldoria", [3, 3], [0.5, 0.85], "hospital", "ativo", "Tratamento de tropas feridas."),
  b("sheet_03_internos", [1, 1], "storehouse", "Armazém de Eldoria", [3, 3], [0.5, 0.85], "warehouse", "ativo", "Capacidade de armazenamento dos recursos."),
  b("sheet_03_internos", [1, 2], "wishing_well_tavern", "Poço dos Desejos e Taverna de Eldoria", [3, 3], [0.5, 0.85], null, "proposta", "Sorte diária e viajantes — proposta aguardando sistema no servidor, sem recompensa prometida."),
  // Folha 04 — recursos e muralha.
  b("sheet_04_recursos_muralha", [0, 0], "farm", "Fazenda de Eldoria", [2, 2], [0.5, 0.85], "farm", "ativo", "Produção de comida."),
  b("sheet_04_recursos_muralha", [0, 1], "sawmill", "Serraria de Eldoria", [2, 2], [0.5, 0.85], "lumber_mill", "ativo", "Produção de madeira."),
  b("sheet_04_recursos_muralha", [0, 2], "iron_mine", "Mina de Ferro de Eldoria", [2, 2], [0.5, 0.85], "iron_mine", "ativo", "Produção de ferro."),
  b("sheet_04_recursos_muralha", [1, 0], "mithril_mine", "Mina de Mitril de Eldoria", [2, 2], [0.5, 0.85], null, "proposta", "Recurso raro de fim de jogo — proposta aguardando economia no servidor, sem produção inventada."),
  b("sheet_04_recursos_muralha", [1, 1], "city_wall_gate", "Muralha e Portão de Eldoria", [4, 2], [0.5, 0.85], "wall", "ativo", "Resistência da muralha e defesa da cidade."),
  b("sheet_04_recursos_muralha", [1, 2], "crystal_spire", "Torre de Cristal de Eldoria", [2, 2], [0.5, 0.85], null, "proposta", "Energia arcana da cidade — proposta aguardando sistema no servidor, sem bônus aplicado."),
]);

// ---------------------------------------------------------------------------
// Evolução de todos os edifícios: nível 1–30 e depois Prestígio P1–P7.
// Espelho do sistema real: edifício nunca supera o nível do castelo (máx.
// 30, buildingUpgradeCheck em castle-catalog.js) e o custo ativo é a fórmula
// do servidor ceil(base × nível atual), via buildingUpgradeCost. Prestígio
// por edifício ainda não tem backend (só o do castelo existe): P1–P7 é
// proposta rotulada, com referência visual dos castelos celestiais P1–P7.
// Edifícios sem sistema de evolução (proposta e Covil) têm a escada inteira
// como proposta, com custo desenhado na mesma fórmula e magnitude dos
// edifícios reais. O % de eficiência é desenhado, aguardando homologação,
// sem poder aplicado: 0,05% por nível (1,50% no 30) + 0,10% por Prestígio
// (2,20% no P7), abaixo do teto real de 2,5% (SKIN_BONUS_CAPS em
// skin-catalog.js). Sem botão de compra nem de evoluir neste painel.
export const BUILDING_EVOLUTION_CAPS = Object.freeze({
  maxLevel: 30, maxPrestige: 7, bonusCapPercent: 2.5,
  levelBonusPercent: 0.05, prestigeBonusPercent: 0.1,
});
const PROPOSED_BASE_COSTS = Object.freeze({
  dragon_lair: Object.freeze({ wood: 300, stone: 220, food: 0, iron: 40 }),
  hall_of_war: Object.freeze({ wood: 280, stone: 200, food: 0, iron: 30 }),
  blacksmith: Object.freeze({ wood: 240, stone: 160, food: 0, iron: 60 }),
  wishing_well_tavern: Object.freeze({ wood: 200, stone: 120, food: 100, iron: 0 }),
  mithril_mine: Object.freeze({ wood: 260, stone: 180, food: 0, iron: 80 }),
  crystal_spire: Object.freeze({ wood: 240, stone: 200, food: 0, iron: 40 }),
});
const EFFICIENCY_LABELS = Object.freeze({
  farm: "produção de comida", sawmill: "produção de madeira",
  iron_mine: "produção de ferro", mithril_mine: "produção de mitril",
  city_wall_gate: "defesa da muralha", watchtower: "defesa da vigia",
  hospital: "recuperação de feridos", storehouse: "capacidade do armazém",
  academy: "velocidade de pesquisa", traveling_merchant: "comércio do mercado",
  embassy: "capacidade de rally", dragon_lair: "vínculo com dragões",
  hall_of_war: "formações de guerra", blacksmith: "velocidade da forja",
  wishing_well_tavern: "sorte da taverna", crystal_spire: "energia arcana",
});
const PRESTIGE_MATERIALS = Object.freeze([
  Object.freeze({ power_crystal: 1 }),
  Object.freeze({ power_crystal: 2 }),
  Object.freeze({ imperial_seal: 1, power_crystal: 2 }),
  Object.freeze({ imperial_seal: 2, power_crystal: 2 }),
  Object.freeze({ imperial_crest: 1, power_crystal: 2 }),
  Object.freeze({ imperial_crest: 2, power_crystal: 2 }),
  Object.freeze({ imperial_crest: 3, power_crystal: 3 }),
]);
const round2 = (n) => Number(n.toFixed(2));
const scaleCost = (base, factor) => Object.freeze(Object.fromEntries(
  ["wood", "stone", "food", "iron"].map((r) => [r, Math.ceil((base[r] || 0) * factor)])));

export function buildingEvolution(building) {
  const systemDef = building.system ? BUILDING_CATALOG[building.system] : null;
  const baseCost = systemDef ? systemDef.baseCost : PROPOSED_BASE_COSTS[building.id];
  const levelsActive = Boolean(systemDef);
  const efficiency = building.trainingBranch
    ? "velocidade de treino" : (EFFICIENCY_LABELS[building.id] || "eficiência do edifício");
  const levels = Array.from({ length: 30 }, (_, i) => {
    const level = i + 1;
    return Object.freeze({
      stage: "nivel", level, label: "Nv. " + level,
      status: levelsActive ? "ativo" : "proposta",
      requirement: level === 1 ? "Fundação do edifício" : "Castelo nível " + level,
      costToReach: level === 1 ? null
        : levelsActive ? buildingUpgradeCost(building.system, level - 1).cost
        : scaleCost(baseCost, level - 1),
      bonusPercent: round2(level * BUILDING_EVOLUTION_CAPS.levelBonusPercent),
      efficiency,
    });
  });
  const prestige = Array.from({ length: 7 }, (_, i) => {
    const tier = i + 1;
    return Object.freeze({
      stage: "prestigio", prestige: tier, label: "P" + tier,
      status: "proposta",
      requirement: tier === 1
        ? "Edifício nível 30 e castelo nível 30"
        : "Prestígio P" + (tier - 1) + " deste edifício e castelo nível 30",
      costToReach: scaleCost(baseCost, 30 * tier),
      materials: PRESTIGE_MATERIALS[i],
      bonusPercent: round2(30 * BUILDING_EVOLUTION_CAPS.levelBonusPercent
        + tier * BUILDING_EVOLUTION_CAPS.prestigeBonusPercent),
      efficiency,
      visualReference: "Castelo celestial P" + tier + (tier === 7 ? " SVIP" : ""),
    });
  });
  return Object.freeze({
    buildingId: building.id, levels: Object.freeze(levels),
    prestige: Object.freeze(prestige),
    levelsStatus: levelsActive ? "ativo" : "proposta",
    prestigeStatus: "proposta",
    maxBonusPercent: prestige[6].bonusPercent,
    bonusNote: "Bônus desenhado, aguardando homologação, sem poder aplicado",
    milestones: Object.freeze([levels[0], levels[9], levels[19], levels[29], prestige[0], prestige[6]]),
  });
}
export const CITY_BUILDINGS_EVOLUTION = Object.freeze(
  Object.fromEntries(CITY_BUILDINGS_MANIFEST.map((b) => [b.id, buildingEvolution(b)])));

export function cityBuildingsView() {
  return {
    title: "Edifícios da cidade · Clash of Izzy Oficial",
    sheets: CITY_BUILDING_SHEETS.map((sheet) => ({
      ...sheet,
      buildings: CITY_BUILDINGS_MANIFEST.filter((item) => item.sheet === sheet.id)
        .map((item) => ({ ...item, evolution: CITY_BUILDINGS_EVOLUTION[item.id] })),
    })),
    counts: {
      total: CITY_BUILDINGS_MANIFEST.length,
      active: CITY_BUILDINGS_MANIFEST.filter((i) => i.status === "ativo").length,
      proposal: CITY_BUILDINGS_MANIFEST.filter((i) => i.status === "proposta").length,
      training: CITY_BUILDINGS_MANIFEST.filter((i) => i.trainingBranch).length,
      evolutionLevels: 30, evolutionPrestige: 7,
      evolutionActive: CITY_BUILDINGS_MANIFEST.filter((i) => CITY_BUILDINGS_EVOLUTION[i.id].levelsStatus === "ativo").length,
      artApplied: CITY_BUILDINGS_MANIFEST.filter((i) => i.art !== "em produção").length,
      artPending: CITY_BUILDINGS_MANIFEST.filter((i) => i.art === "em produção").length,
    },
    artPending: CITY_BUILDINGS_MANIFEST.filter((i) => i.art === "em produção").map((i) => i.id),
  };
}
