// Manifesto de edifícios da cidade (tema Paladino Celestial), aplicado na
// ordem enviada: quartéis, principais, internos e recursos/muralha.
// Cada edifício liga ao sistema que já existe no jogo (sem duplicar); os que
// ainda não têm sistema próprio entram como proposta rotulada, sem bônus
// aplicado e sem cobrança. As folhas de arte (sheet_01..04) não vieram com
// o manifesto: arte em produção até Jorge enviar as imagens para recorte.
export const CITY_BUILDING_SHEETS = Object.freeze([
  Object.freeze({ id: "sheet_01_quarteis", title: "Quartéis de treino", grid: Object.freeze([2, 2]), artFile: "sheet_01_quarteis.jpg" }),
  Object.freeze({ id: "sheet_02_principais", title: "Edifícios principais", grid: Object.freeze([2, 2]), artFile: "sheet_02_principais.jpg" }),
  Object.freeze({ id: "sheet_03_internos", title: "Edifícios internos", grid: Object.freeze([2, 3]), artFile: "sheet_03_internos.jpg" }),
  Object.freeze({ id: "sheet_04_recursos_muralha", title: "Recursos e muralha", grid: Object.freeze([2, 3]), artFile: "sheet_04_recursos_muralha.jpg" }),
]);

const b = (sheet, cell, id, name, footprint, anchor, system, status, role, extra = {}) =>
  Object.freeze({ sheet, cell: Object.freeze(cell), id, name, footprint: Object.freeze(footprint), anchor: Object.freeze(anchor), system, status, role, art: "em produção", ...extra });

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

export function cityBuildingsView() {
  return {
    title: "Edifícios da cidade · Clash of Izzy Oficial",
    sheets: CITY_BUILDING_SHEETS.map((sheet) => ({
      ...sheet,
      buildings: CITY_BUILDINGS_MANIFEST.filter((item) => item.sheet === sheet.id),
    })),
    counts: {
      total: CITY_BUILDINGS_MANIFEST.length,
      active: CITY_BUILDINGS_MANIFEST.filter((i) => i.status === "ativo").length,
      proposal: CITY_BUILDINGS_MANIFEST.filter((i) => i.status === "proposta").length,
      training: CITY_BUILDINGS_MANIFEST.filter((i) => i.trainingBranch).length,
    },
    artPending: CITY_BUILDING_SHEETS.map((s) => s.artFile),
  };
}
