// Calendário de recompensa diária + mochila por categoria do Clash of Izzy
// Oficial, no padrão das referências do Jorge: marcos, ícones com moldura
// dourada, raridade por cor e quantidades. Apresentação somente — o servidor
// (daily-rewards.js / D1) continua dono do ciclo, do saldo e da concessão.
// Nenhuma economia nova: o calendário de 28 dias é o ciclo real de 7 dias
// repetido por 4 semanas, e os marcos são o prêmio real do dia 7.
export const DAILY_CYCLE = Object.freeze([
  Object.freeze({ day: 1, gems: 50, wood: 0, stone: 0, iron: 0, heroFragments: 0 }),
  Object.freeze({ day: 2, gems: 0, wood: 500, stone: 0, iron: 0, heroFragments: 0 }),
  Object.freeze({ day: 3, gems: 100, wood: 0, stone: 0, iron: 0, heroFragments: 0 }),
  Object.freeze({ day: 4, gems: 0, wood: 0, stone: 500, iron: 0, heroFragments: 0 }),
  Object.freeze({ day: 5, gems: 150, wood: 0, stone: 0, iron: 0, heroFragments: 0 }),
  Object.freeze({ day: 6, gems: 0, wood: 0, stone: 0, iron: 300, heroFragments: 0 }),
  Object.freeze({ day: 7, gems: 500, wood: 0, stone: 0, iron: 0, heroFragments: 1 }),
]);

export const CALENDAR_DAYS = 28;
export const MILESTONE_DAYS = Object.freeze([7, 14, 21, 28]);

// Arte oficial das moedas do reino (baús pintados do Jorge, 11/12/2026):
// Diamantes = contrato `gems`, Ouro = contrato `gold`. Apresentação somente.
export const CURRENCY_ART = Object.freeze({
  gems: "/assets/art/items/izzy-bau-diamantes.webp",
  gold: "/assets/art/items/izzy-bau-ouro.webp",
});

const REWARD_PARTS = Object.freeze([
  Object.freeze({ key: "gems", icon: "diamond", label: "Diamantes", art: "/assets/art/items/izzy-bau-diamantes.webp" }),
  Object.freeze({ key: "wood", icon: "wood", label: "Madeira" }),
  Object.freeze({ key: "stone", icon: "stone", label: "Pedra" }),
  Object.freeze({ key: "iron", icon: "iron", label: "Ferro" }),
  Object.freeze({ key: "heroFragments", icon: "fragment", label: "Fragmento de herói" }),
]);

export function rewardParts(reward) {
  return REWARD_PARTS
    .filter((part) => Number(reward?.[part.key]) > 0)
    .map((part) => ({ ...part, quantity: Number(reward[part.key]) }));
}

export function rewardLabel(reward) {
  return rewardParts(reward)
    .map((part) => part.quantity.toLocaleString("pt-BR") + " " + part.label)
    .join(" + ");
}

// Células do calendário: semana atual reflete o estado do servidor (dias
// anteriores da sequência já coletados, hoje em destaque); as semanas
// seguintes são os próximos ciclos, nunca marcados como coletados.
export function calendarCells(state = {}) {
  const day = Math.min(7, Math.max(1, Math.trunc(Number(state.day)) || 1));
  const claimed = state.claimed === true;
  const cells = [];
  for (let position = 1; position <= CALENDAR_DAYS; position++) {
    const cycleDay = ((position - 1) % 7) + 1;
    const reward = DAILY_CYCLE[cycleDay - 1];
    let status = "upcoming";
    if (position <= 7) {
      if (cycleDay < day || (cycleDay === day && claimed)) status = "claimed";
      else if (cycleDay === day) status = "today";
    }
    cells.push(Object.freeze({
      position,
      cycleDay,
      week: Math.ceil(position / 7),
      milestone: MILESTONE_DAYS.includes(position),
      status,
      reward,
      parts: rewardParts(reward),
      label: rewardLabel(reward),
    }));
  }
  return Object.freeze(cells);
}

export function milestoneTrack(state = {}) {
  const day = Math.min(7, Math.max(1, Math.trunc(Number(state.day)) || 1));
  const claimed = state.claimed === true;
  const progressDays = claimed ? day : day - 1;
  return Object.freeze({
    progressDays,
    totalDays: CALENDAR_DAYS,
    milestones: Object.freeze(MILESTONE_DAYS.map((position) => Object.freeze({
      position,
      reached: position === 7 && claimed && day === 7,
      reward: DAILY_CYCLE[6],
      label: rewardLabel(DAILY_CYCLE[6]),
    }))),
  });
}

export const RARITIES = Object.freeze({
  comum: Object.freeze({ label: "Comum", color: "#b9c2cc" }),
  raro: Object.freeze({ label: "Raro", color: "#4da3ff" }),
  epico: Object.freeze({ label: "Épico", color: "#b78bf7" }),
  lendario: Object.freeze({ label: "Lendário", color: "#f5b301" }),
});

export const BACKPACK_CATEGORIES = Object.freeze([
  Object.freeze({ id: "tudo", label: "Tudo", icon: "chest" }),
  Object.freeze({ id: "materiais", label: "Materiais", icon: "crystal" }),
  Object.freeze({ id: "herois", label: "Heróis", icon: "fragment" }),
  Object.freeze({ id: "guerra", label: "Guerra", icon: "shield" }),
  Object.freeze({ id: "acelerar", label: "Acelerar", icon: "speedup" }),
  Object.freeze({ id: "outros", label: "Outros", icon: "scroll" }),
]);

// Catálogo de apresentação dos itens reais do servidor. Nome/descrição do
// servidor têm prioridade; aqui só categoria, raridade e ícone próprio.
export const ITEM_PRESENTATION = Object.freeze({
  royal_blueprint: Object.freeze({ name: "Projeto Real", category: "materiais", rarity: "raro", icon: "blueprint" }),
  imperial_seal: Object.freeze({ name: "Brasão Imperial", category: "materiais", rarity: "epico", icon: "seal" }),
  power_crystal: Object.freeze({ name: "Cristal de Poder", category: "materiais", rarity: "epico", icon: "crystal" }),
  imperial_crest: Object.freeze({ name: "Brasão de Prestígio", category: "materiais", rarity: "lendario", icon: "crest" }),
  svip_medal: Object.freeze({ name: "Medalha SVIP", category: "materiais", rarity: "lendario", icon: "medal" }),
  hero_fragment_common: Object.freeze({ name: "Fragmento de herói", category: "herois", rarity: "comum", icon: "fragment" }),
  hero_exp: Object.freeze({ name: "Livro de experiência", category: "herois", rarity: "raro", icon: "book" }),
  death_essence: Object.freeze({ name: "Essência da Morte", category: "guerra", rarity: "epico", icon: "essence" }),
  shield_8h: Object.freeze({ name: "Escudo de 8 horas", category: "guerra", rarity: "raro", icon: "shield" }),
  shield_3d: Object.freeze({ name: "Escudo de 3 dias", category: "guerra", rarity: "epico", icon: "shield" }),
  // Ampulhetas de aceleração pintadas (Jorge, 11/12/2026), selo próprio em
  // português. acc_8h/acc_1d são itens reais do servidor; acc_12h/acc_3d
  // são apresentação de proposta — só aparecem se o servidor conceder.
  acc_8h: Object.freeze({ name: "Ampulheta de Aceleração de 8 Horas", category: "acelerar", rarity: "raro", icon: "speedup", art: "/assets/art/items/izzy-aceleracao-8h.webp" }),
  acc_12h: Object.freeze({ name: "Ampulheta de Aceleração de 12 Horas", category: "acelerar", rarity: "raro", icon: "speedup", art: "/assets/art/items/izzy-aceleracao-12h.webp" }),
  acc_1d: Object.freeze({ name: "Ampulheta de Aceleração de 24 Horas", category: "acelerar", rarity: "epico", icon: "speedup", art: "/assets/art/items/izzy-aceleracao-24h.webp" }),
  acc_3d: Object.freeze({ name: "Ampulheta de Aceleração de 3 Dias", category: "acelerar", rarity: "lendario", icon: "speedup", art: "/assets/art/items/izzy-aceleracao-3d.webp" }),
  // Aceleradores de Marcha pintados: apresentação de proposta — só
  // aparecem na mochila se o servidor um dia conceder.
  acelerador_marcha_1: Object.freeze({ name: "Acelerador de Marcha I", category: "acelerar", rarity: "raro", icon: "speedup", art: "/assets/art/items/izzy-acelerador-marcha-1.webp" }),
  acelerador_marcha_2: Object.freeze({ name: "Acelerador de Marcha II", category: "acelerar", rarity: "raro", icon: "speedup", art: "/assets/art/items/izzy-acelerador-marcha-2.webp" }),
  acelerador_marcha_3: Object.freeze({ name: "Acelerador de Marcha III", category: "acelerar", rarity: "epico", icon: "speedup", art: "/assets/art/items/izzy-acelerador-marcha-3.webp" }),
  acelerador_marcha_supremo: Object.freeze({ name: "Acelerador de Marcha Supremo", category: "acelerar", rarity: "lendario", icon: "speedup", art: "/assets/art/items/izzy-acelerador-marcha-supremo.webp" }),
  // Baús de tesouro pintados: apresentação de proposta — só aparecem na
  // mochila se o servidor um dia conceder; nenhuma concessão inventada.
  bau_diamantes: Object.freeze({ name: "Baú de Diamantes de Eldoria", category: "materiais", rarity: "epico", icon: "diamond", art: "/assets/art/items/izzy-bau-diamantes.webp" }),
  bau_ouro: Object.freeze({ name: "Baú de Ouro de Eldoria", category: "materiais", rarity: "lendario", icon: "chest", art: "/assets/art/items/izzy-bau-ouro.webp" }),
});

const CATEGORY_PATTERNS = Object.freeze([
  Object.freeze({ category: "acelerar", icon: "speedup", rarity: "raro", pattern: /accelerator|speedup|acelerador/i }),
  Object.freeze({ category: "guerra", icon: "shield", rarity: "raro", pattern: /shield|escudo/i }),
  Object.freeze({ category: "herois", icon: "fragment", rarity: "raro", pattern: /fragment|hero/i }),
  Object.freeze({ category: "materiais", icon: "crystal", rarity: "comum", pattern: /crystal|crest|seal|blueprint|medal|material/i }),
]);

export function classifyItem(key, meta = {}) {
  const itemKey = String(key || "");
  const known = ITEM_PRESENTATION[itemKey];
  const fallback = CATEGORY_PATTERNS.find((entry) => entry.pattern.test(itemKey));
  const presentation = known || fallback || { category: "outros", rarity: "comum", icon: "scroll" };
  const name = String(meta.name || known?.name || itemKey.replaceAll("_", " ").trim() || "Item do reino");
  return Object.freeze({
    key: itemKey,
    name,
    description: String(meta.description || "Guardado na mochila do reino."),
    category: presentation.category,
    rarity: presentation.rarity,
    rarityLabel: RARITIES[presentation.rarity].label,
    icon: presentation.icon,
    art: presentation.art || null,
  });
}

// Une inventário de materiais e itens da loja do estado do servidor,
// somente quantidades positivas, ordenado por raridade e nome.
export function backpackItems(state = {}) {
  const rarityRank = { lendario: 0, epico: 1, raro: 2, comum: 3 };
  const items = [];
  for (const row of Array.isArray(state.inventoryItems) ? state.inventoryItems : []) {
    const quantity = Number(row?.quantity);
    if (!(quantity > 0)) continue;
    const meta = state.castleMaterials?.[String(row.item_key)] || {};
    items.push({ ...classifyItem(row.item_key, meta), quantity });
  }
  for (const row of Array.isArray(state.shop?.inventory) ? state.shop.inventory : []) {
    const quantity = Number(row?.quantity);
    if (!(quantity > 0)) continue;
    const meta = state.shop?.items?.[String(row.item_id)] || {};
    items.push({ ...classifyItem(row.item_id, meta), quantity });
  }
  return Object.freeze(items.sort((a, b) =>
    rarityRank[a.rarity] - rarityRank[b.rarity] || a.name.localeCompare(b.name, "pt-BR")));
}

export function backpackCounts(items) {
  const counts = { tudo: items.length };
  for (const category of BACKPACK_CATEGORIES.slice(1)) counts[category.id] = 0;
  for (const item of items) counts[item.category] = (counts[item.category] || 0) + 1;
  return Object.freeze(counts);
}

/* ---------- apresentação (navegador) ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function iconSvg(icon, label) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  if (label) svg.setAttribute("role", "img"), svg.setAttribute("aria-label", label);
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "/assets/art/items/icons.svg#" + icon);
  svg.append(use);
  return svg;
}

export function renderDailyCalendar(root, state = {}) {
  if (!root) return;
  const track = milestoneTrack(state);
  root.replaceChildren();

  const milestones = el("div", "coi-milestones");
  milestones.setAttribute("aria-label", "Marcos de presença do ciclo");
  const bar = el("div", "coi-milestone-bar");
  const fill = el("div", "coi-milestone-fill");
  fill.style.width = Math.round((track.progressDays / 7) * 100) + "%";
  bar.append(fill);
  milestones.append(bar);
  for (const milestone of track.milestones) {
    const node = el("div", "coi-milestone" + (milestone.reached ? " is-reached" : ""));
    node.title = "Dia " + milestone.position + " · " + milestone.label;
    node.append(iconSvg("chest"), el("b", null, String(milestone.position)));
    milestones.append(node);
  }
  root.append(milestones);
  root.append(el("p", "coi-calendar-note",
    "Marcos a cada 7 dias de sequência: " + track.milestones[0].label +
    ". O calendário repete o ciclo semanal do servidor; faltar um dia reinicia a sequência."));

  const grid = el("ol", "coi-calendar-grid");
  grid.setAttribute("aria-label", "Calendário de recompensas de 28 dias");
  for (const cell of calendarCells(state)) {
    const item = el("li", "coi-calendar-day is-" + cell.status + (cell.milestone ? " is-milestone" : ""));
    item.title = "Dia " + cell.position + " · " + cell.label +
      (cell.status === "claimed" ? " · coletado" : cell.status === "today" ? " · hoje" : "");
    const frame = el("span", "coi-item-frame");
    frame.append(iconSvg(cell.parts[0]?.icon || "chest"));
    const quantity = el("b", "coi-item-qty",
      cell.parts.map((part) => part.quantity.toLocaleString("pt-BR")).join(" + "));
    item.append(el("small", "coi-calendar-daynum", String(cell.position)), frame, quantity,
      el("span", "coi-calendar-label", cell.parts.map((part) => part.label).join(" + ")));
    if (cell.status === "claimed") item.append(el("span", "coi-calendar-check", "Coletado"));
    grid.append(item);
  }
  root.append(grid);
}

let activeCategory = "tudo";

export function renderBackpack(root, state = {}) {
  if (!root) return;
  const items = backpackItems(state);
  const counts = backpackCounts(items);
  if (!BACKPACK_CATEGORIES.some((category) => category.id === activeCategory)) activeCategory = "tudo";
  root.replaceChildren();

  const tabs = el("div", "coi-backpack-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Categorias da mochila");
  for (const category of BACKPACK_CATEGORIES) {
    const tab = el("button", "coi-backpack-tab" + (category.id === activeCategory ? " is-active" : ""));
    tab.type = "button";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", String(category.id === activeCategory));
    tab.append(iconSvg(category.icon), el("span", null, category.label),
      el("b", null, String(counts[category.id] || 0)));
    tab.addEventListener("click", () => { activeCategory = category.id; renderBackpack(root, state); });
    tabs.append(tab);
  }
  root.append(tabs);

  const visible = activeCategory === "tudo" ? items : items.filter((item) => item.category === activeCategory);
  if (!visible.length) {
    root.append(el("p", "coi-backpack-empty",
      items.length
        ? "Nenhum item nesta categoria. Exploração, eventos e melhorias rendem itens."
        : "A mochila está vazia. Exploração, eventos e melhorias rendem materiais."));
    return;
  }
  const grid = el("div", "coi-backpack-grid");
  for (const item of visible) {
    const card = el("article", "coi-backpack-item rarity-" + item.rarity);
    card.title = item.name + " · " + item.rarityLabel + " · " + item.description;
    const frame = el("span", "coi-item-frame");
    if (item.art) {
      const img = el("img", "coi-item-art");
      img.src = item.art;
      img.alt = item.name + " · Clash of Izzy Oficial";
      img.loading = "lazy";
      frame.append(img);
    } else {
      frame.append(iconSvg(item.icon, item.name));
    }
    card.append(frame,
      el("b", "coi-item-qty", item.quantity.toLocaleString("pt-BR")),
      el("strong", null, item.name),
      el("small", null, item.rarityLabel));
    grid.append(card);
  }
  root.append(grid);
}

if (typeof window !== "undefined") {
  window.__coiRenderDailyCalendar = renderDailyCalendar;
  const drawBackpack = () => {
    const root = document.getElementById("kingdomBackpack");
    const state = typeof window.__coiCityLayoutState === "function" ? window.__coiCityLayoutState() : null;
    if (root && state) renderBackpack(root, state);
  };
  addEventListener("coi:kingdom-render", drawBackpack);
}
