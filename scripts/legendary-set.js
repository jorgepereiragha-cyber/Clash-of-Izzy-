// Conjunto lendário de equipamentos — Clash of Izzy Oficial.
// Vitrine no padrão da arte de referência do Jorge (6 peças numeradas,
// amuleto central, bônus de conjunto 2/4/6 e traços), com arte e nomes
// próprios. Honestidade de sistema:
// - As 5 peças lendárias reais do servidor têm arte própria existente
//   (assets/art/eldoria/legendary-forge.svg) e bônus base reais do
//   catálogo canônico (worker.js), convertidos com a mesma régua do
//   servidor: ataque/defesa ÷10, vida ÷25, crítico/marcha/produção já
//   em %.
// - A 6ª peça (escudo) está DESENHADA e em produção: ainda não existe
//   slot de escudo no servidor, então ela não concede poder nenhum.
// - O bônus aplicado pelo servidor hoje é o conjunto completo das 5
//   peças (+1% Ataque / +1% Defesa / +0,5% Vida) mais os estágios de
//   reforço +2..+10. Os marcos 2/4/6 são desenho validado dentro dos
//   tetos reais, aguardando o servidor — a tela rotula isso, sem
//   inventar poder aplicado nem cobrança.

export const SET_CAPS = Object.freeze({
  attack: 30, defense: 30, health: 30, critical: 15, march: 25, resource: 50,
});

// Bônus base (nível 1) espelhados do catálogo canônico do servidor.
// A trava anti-divergência vive em tests/conjunto-lendario.test.js.
export const LEGENDARY_PIECES = Object.freeze([
  Object.freeze({
    order: 1, id: "coroa_izzy", name: "Coroa Real", slot: "Elmo", status: "servidor",
    art: "/assets/art/equipment/izzy-coroa-real.webp",
    epithet: "Equilíbrio de ataque, defesa e produção do reino.",
    base: Object.freeze({ attack: 8, defense: 24, health: 25, resourceBonus: 5 }),
  }),
  Object.freeze({
    order: 2, id: "aegis_asgard", name: "Égide de Asgard", slot: "Armadura", status: "servidor",
    art: "/assets/art/equipment/izzy-egide-asgard.webp",
    epithet: "Armadura lendária de proteção e vigor.",
    base: Object.freeze({ attack: 5, defense: 26, health: 50 }),
  }),
  Object.freeze({
    order: 3, id: "asgardian_greaves", name: "Grevas da Valquíria", slot: "Botas", status: "servidor",
    art: "/assets/art/equipment/izzy-grevas-valquiria.webp",
    epithet: "Ataque, defesa e mobilidade nas marchas de Eldoria.",
    base: Object.freeze({ attack: 4, defense: 8, health: 30, march: 1.5 }),
  }),
  Object.freeze({
    order: 4, id: "mjolnir_fragment", name: "Mjölnir — Martelo do Trovão", slot: "Arma", status: "servidor",
    art: "/assets/art/eldoria/legendary-forge.svg#mjolnir_fragment",
    epithet: "Relíquia suprema de ataque e acerto crítico.",
    base: Object.freeze({ attack: 32, defense: 5, critical: 0.8 }),
  }),
  Object.freeze({
    order: 5, id: "valkyrie_charm", name: "Talismã das Valquírias", slot: "Acessório", status: "servidor",
    art: "/assets/art/equipment/izzy-talisma-valquirias.webp",
    epithet: "Relíquia lendária de ataque, defesa e vitalidade.",
    base: Object.freeze({ attack: 12, defense: 16, health: 45, critical: 0.35 }),
  }),
  Object.freeze({
    order: 6, id: "escudo_guardiao", name: "Escudo do Guardião de Eldoria", slot: "Escudo", status: "producao",
    art: "/assets/art/equipment/izzy-escudo-guardiao.webp",
    epithet: "Sexta peça desenhada do conjunto, com arte pintada própria; slot em produção.",
    base: Object.freeze({}),
  }),
]);

// Amuleto central da vitrine: a peça real de acessório do conjunto.
export const SET_AMULET = LEGENDARY_PIECES[4];

// Bônus que o servidor já aplica hoje (conjunto completo das 5 peças).
export const APPLIED_SET_BONUS = Object.freeze({ attack: 1, defense: 1, health: 0.5 });

// Estágios reais de reforço do conjunto (menor reforço entre as 5 peças).
export const REINFORCEMENT_STAGES = Object.freeze([
  Object.freeze({ stage: 2, bonus: Object.freeze({ attack: 1 }) }),
  Object.freeze({ stage: 4, bonus: Object.freeze({ defense: 2 }) }),
  Object.freeze({ stage: 6, bonus: Object.freeze({ health: 3 }) }),
  Object.freeze({ stage: 8, bonus: Object.freeze({ attack: 4, defense: 4 }) }),
  Object.freeze({ stage: 10, bonus: Object.freeze({ attack: 5, defense: 5, health: 5 }) }),
]);

// Marcos 2/4/6 desenhados dentro dos tetos reais, aguardando servidor.
export const DESIGNED_MILESTONES = Object.freeze([
  Object.freeze({ pieces: 2, bonus: Object.freeze({ attack: 0.5, defense: 0.5 }) }),
  Object.freeze({ pieces: 4, bonus: Object.freeze({ health: 0.5, critical: 0.5 }) }),
  Object.freeze({ pieces: 6, bonus: Object.freeze({ march: 1, resource: 2 }) }),
]);

export const SET_TRAITS = Object.freeze([
  Object.freeze({
    name: "Presença da Coroa", status: "servidor",
    text: "Conjunto completo das 5 peças: +1,00% Ataque, +1,00% Defesa e +0,50% Vida aplicados pelo servidor.",
  }),
  Object.freeze({
    name: "Juramento do Reforço", status: "servidor",
    text: "Reforçar as 5 peças juntas libera estágios +2 a +10, até +10,00% Ataque, +11,00% Defesa e +8,00% Vida somados.",
  }),
  Object.freeze({
    name: "Legado do Leão", status: "producao",
    text: "Traço desenhado para a 6ª peça: marcha e produção do reino. Sem efeito até o escudo entrar no servidor.",
  }),
]);

const STAT_LABELS = Object.freeze({
  attack: "Ataque", defense: "Defesa", health: "Vida",
  critical: "Crítico", march: "Marcha", resource: "Produção",
});

// Mesma conversão do servidor (equipmentBonuses em worker.js).
export function percentStats(base = {}) {
  const out = {};
  if (base.attack) out.attack = base.attack / 10;
  if (base.defense) out.defense = base.defense / 10;
  if (base.health) out.health = base.health / 25;
  if (base.critical) out.critical = base.critical;
  if (base.march) out.march = base.march;
  if (base.resourceBonus) out.resource = base.resourceBonus;
  return out;
}

export function formatPercent(value) {
  return "+" + Number(value).toFixed(2).replace(".", ",") + "%";
}

export function bonusLines(bonus = {}) {
  return Object.entries(bonus).map(([key, value]) => ({
    key, label: STAT_LABELS[key] || key, value, text: formatPercent(value),
  }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function artNode(piece, className) {
  if (piece.art.endsWith(".webp")) {
    const img = document.createElement("img");
    img.src = piece.art;
    img.alt = "";
    img.loading = "lazy";
    if (className) img.classList.add(className);
    return img;
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 96 96");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.classList.add(className);
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", piece.art);
  svg.append(use);
  return svg;
}

function pieceCard(piece) {
  const card = el("article", "legendary-piece" + (piece.status === "producao" ? " is-production" : ""));
  const head = el("header", "legendary-piece-head");
  head.append(el("span", "legendary-piece-order", String(piece.order)));
  head.append(el("span", "legendary-piece-slot", piece.slot));
  card.append(head, artNode(piece, "legendary-piece-art"));
  card.append(el("h3", "legendary-piece-name", piece.name));
  if (piece.status === "producao") {
    card.append(el("p", "legendary-piece-status", "Em produção · sem poder aplicado"));
    card.append(el("p", "legendary-piece-epithet", piece.epithet));
  } else {
    const list = el("ul", "legendary-piece-bonus");
    for (const line of bonusLines(percentStats(piece.base))) {
      const item = el("li", null);
      item.append(el("span", null, line.label), el("strong", null, line.text));
      list.append(item);
    }
    card.append(list);
    card.append(el("p", "legendary-piece-note", "Bônus base · nível 1"));
  }
  return card;
}

export function renderLegendarySet(host) {
  if (!host) return;
  host.replaceChildren();
  const section = el("section", "legendary-set");
  section.setAttribute("aria-labelledby", "legendary-set-title");

  const header = el("header", "legendary-set-header");
  header.append(el("p", "legendary-set-kicker", "Clash of Izzy Oficial"));
  const title = el("h2", "legendary-set-title", "Conjunto Lendário de Eldoria");
  title.id = "legendary-set-title";
  header.append(title);
  header.append(el("p", "legendary-set-subtitle",
    "Regalia do soberano de Eldoria, forjada peça a peça na trilha da forja."));
  section.append(header);

  const grid = el("div", "legendary-set-grid");
  for (const piece of LEGENDARY_PIECES) grid.append(pieceCard(piece));
  section.append(grid);

  const panels = el("div", "legendary-set-panels");

  const milestones = el("article", "legendary-panel");
  milestones.append(el("h3", null, "Bônus de conjunto"));
  const applied = el("p", "legendary-panel-applied",
    "Aplicado hoje pelo servidor · 5 peças: " +
    bonusLines(APPLIED_SET_BONUS).map((line) => line.label + " " + line.text).join(" · "));
  milestones.append(applied);
  const stageList = el("ul", "legendary-stage-list");
  for (const { stage, bonus } of REINFORCEMENT_STAGES) {
    stageList.append(el("li", null,
      "Reforço +" + stage + " nas 5 peças: " +
      bonusLines(bonus).map((line) => line.label + " " + line.text).join(" · ")));
  }
  milestones.append(stageList);
  milestones.append(el("p", "legendary-panel-designed",
    "Marcos desenhados, aguardando o servidor: " +
    DESIGNED_MILESTONES.map(({ pieces, bonus }) =>
      pieces + " peças (" + bonusLines(bonus).map((line) => line.label + " " + line.text).join(" · ") + ")",
    ).join(" · ") + "."));
  panels.append(milestones);

  const amulet = el("article", "legendary-panel legendary-amulet");
  amulet.append(el("h3", null, "Amuleto do conjunto"));
  amulet.append(artNode(SET_AMULET, "legendary-amulet-art"));
  amulet.append(el("p", "legendary-amulet-name", SET_AMULET.name));
  const amuletBonus = el("ul", "legendary-piece-bonus");
  for (const line of bonusLines(percentStats(SET_AMULET.base))) {
    const item = el("li", null);
    item.append(el("span", null, line.label), el("strong", null, line.text));
    amuletBonus.append(item);
  }
  amulet.append(amuletBonus);
  amulet.append(el("p", "legendary-piece-note", "Bônus base · nível 1 · " + SET_AMULET.epithet));
  panels.append(amulet);

  const traits = el("article", "legendary-panel");
  traits.append(el("h3", null, "Traços de equipamento"));
  for (const trait of SET_TRAITS) {
    const block = el("div", "legendary-trait");
    block.append(el("h4", null, trait.name));
    block.append(el("p", null, trait.text));
    block.append(el("span", "legendary-trait-status",
      trait.status === "servidor" ? "Aplicado pelo servidor" : "Desenhado · em produção"));
    traits.append(block);
  }
  panels.append(traits);

  section.append(panels);
  host.append(section);
}

if (typeof document !== "undefined") {
  const host = document.getElementById("legendary-set");
  if (host) renderLegendarySet(host);
}
