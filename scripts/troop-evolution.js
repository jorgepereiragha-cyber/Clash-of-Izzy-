// Evolução de tropas T1–T19 do Clash of Izzy Oficial, no padrão das
// referências do Jorge: pilhas por tipo/tier, poder e % por tier, custos,
// requisitos e botão Evoluir. Apresentação somente — o servidor
// (troop-catalog.js / worker.js, rota troop_evolve) continua dono das
// regras, do custo debitado e da guarda de homologação T11–T19.
// troop-catalog.js é módulo do servidor (oculto nos assets), então os dados
// abaixo são um espelho com trava anti-divergência em
// tests/evolucao-tropas-t19.test.js. Nenhum poder é inventado: poder/vida
// por unidade = base × tier (fórmula do combate), bônus % = régua do
// catálogo, custo = base × tier de origem.
import { troopArtForUnit, SPECIALIZED_FORMATIONS, specializedFormationForUnit, MAGE_FORMATIONS } from "./troop-art.js";

// Itens de evolução de tropas pintados (Jorge, 11/12/2026): apresentação
// no painel e na Loja VIP somente leitura, preço em Diamantes como
// proposta — sem item no servidor, sem uso nem poder aplicado até os
// gates. A evolução real segue pela rota troop_evolve.
export const TROOP_EVOLUTION_ITEMS = Object.freeze([
  Object.freeze({ id: "pergaminho_evolucao", name: "Pergaminho de Evolução de Eldoria", src: "/assets/art/items/izzy-item-pergaminho-evolucao.webp", note: "Apoio desenhado à evolução de tier · proposta, sem uso até os gates" }),
  Object.freeze({ id: "insignia_elite", name: "Insígnia de Elite de Eldoria", src: "/assets/art/items/izzy-item-insignia-elite.webp", note: "Marca desenhada das tropas de elite · proposta, sem uso até os gates" }),
  Object.freeze({ id: "cristal_guerra", name: "Cristal de Guerra de Eldoria", src: "/assets/art/items/izzy-item-cristal-guerra.webp", note: "Item desenhado para os tiers altos · proposta, sem uso até os gates" }),
  Object.freeze({ id: "estandarte_promocao", name: "Estandarte de Promoção de Eldoria", src: "/assets/art/items/izzy-item-estandarte-promocao.webp", note: "Promoção máxima desenhada · proposta, sem uso até os gates" }),
]);

export const TIER_EPITHETS = Object.freeze([
  "Recruta", "Vigia", "Guarda", "Sentinela", "Juramentado", "Veterano",
  "Escolhido", "Campeão", "Invicto", "Soberano", "Auroral", "Rúnico",
  "Celeste", "Imperial", "Eterno", "Titânico", "Mítico", "Divino",
  "Transcendente",
]);

// Espelho de TROOP_TYPES (troop-catalog.js): poder/vida/custo/facilidade.
export const TROOP_TYPES = Object.freeze({
  militia: Object.freeze({ label: "Milícia", branch: "infantaria", power: 2, hp: 100, cost: Object.freeze({ food: 12, wood: 2, iron: 0 }), trainingSeconds: 2, facility: "barracks", facilityLabel: "Quartel" }),
  swordsman: Object.freeze({ label: "Espadachim", branch: "infantaria", power: 5, hp: 150, cost: Object.freeze({ food: 22, wood: 4, iron: 3 }), trainingSeconds: 3, facility: "barracks", facilityLabel: "Quartel" }),
  spearman: Object.freeze({ label: "Lanceiro", branch: "infantaria", power: 4, hp: 130, cost: Object.freeze({ food: 18, wood: 5, iron: 2 }), trainingSeconds: 3, facility: "barracks", facilityLabel: "Quartel" }),
  archer: Object.freeze({ label: "Arqueiro", branch: "arqueiros", power: 5, hp: 85, cost: Object.freeze({ food: 20, wood: 7, iron: 1 }), trainingSeconds: 3, facility: "archery_range", facilityLabel: "Campo de arqueiros" }),
  crossbowman: Object.freeze({ label: "Besteiro", branch: "arqueiros", power: 7, hp: 95, cost: Object.freeze({ food: 28, wood: 9, iron: 5 }), trainingSeconds: 4, facility: "archery_range", facilityLabel: "Campo de arqueiros" }),
  cavalry: Object.freeze({ label: "Cavalaria", branch: "cavalaria", power: 9, hp: 180, cost: Object.freeze({ food: 35, wood: 8, iron: 8 }), trainingSeconds: 6, facility: "stable", facilityLabel: "Estábulo" }),
  knight: Object.freeze({ label: "Cavaleiro", branch: "cavalaria", power: 14, hp: 240, cost: Object.freeze({ food: 50, wood: 10, iron: 15 }), trainingSeconds: 8, facility: "stable", facilityLabel: "Estábulo" }),
  mage: Object.freeze({ label: "Mago", branch: "arqueiros", power: 12, hp: 90, cost: Object.freeze({ food: 42, wood: 18, iron: 10 }), trainingSeconds: 7, facility: "academy", facilityLabel: "Academia" }),
  catapult: Object.freeze({ label: "Catapulta", branch: "cerco", power: 22, hp: 260, cost: Object.freeze({ food: 70, wood: 45, iron: 20 }), trainingSeconds: 15, facility: "siege_workshop", facilityLabel: "Oficina de cerco" }),
  ram: Object.freeze({ label: "Aríete", branch: "cerco", power: 20, hp: 300, cost: Object.freeze({ food: 60, wood: 55, iron: 18 }), trainingSeconds: 13, facility: "siege_workshop", facilityLabel: "Oficina de cerco" }),
  trebuchet: Object.freeze({ label: "Trabuco", branch: "cerco", power: 30, hp: 220, cost: Object.freeze({ food: 90, wood: 75, iron: 30 }), trainingSeconds: 18, facility: "siege_workshop", facilityLabel: "Oficina de cerco" }),
});

// Espelho de TIER_UNLOCKS (troop-catalog.js).
export const TIER_UNLOCKS = Object.freeze([
  Object.freeze({ tier: 1, castleLevel: 1, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 2, castleLevel: 4, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 3, castleLevel: 7, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 4, castleLevel: 10, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 5, castleLevel: 13, prestige: 0, academyLevel: 0, research: null }),
  Object.freeze({ tier: 6, castleLevel: 16, prestige: 0, academyLevel: 0, research: Object.freeze({ key: "military", level: 1 }) }),
  Object.freeze({ tier: 7, castleLevel: 19, prestige: 0, academyLevel: 0, research: Object.freeze({ key: "military", level: 2 }) }),
  Object.freeze({ tier: 8, castleLevel: 22, prestige: 0, academyLevel: 0, research: Object.freeze({ key: "military", level: 3 }) }),
  Object.freeze({ tier: 9, castleLevel: 25, prestige: 0, academyLevel: 0, research: Object.freeze({ key: "military", level: 4 }) }),
  Object.freeze({ tier: 10, castleLevel: 28, prestige: 0, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 11, castleLevel: 30, prestige: 1, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 12, castleLevel: 30, prestige: 2, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 13, castleLevel: 30, prestige: 3, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 14, castleLevel: 30, prestige: 4, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 15, castleLevel: 30, prestige: 5, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 16, castleLevel: 30, prestige: 6, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 17, castleLevel: 30, prestige: 7, academyLevel: 0, research: Object.freeze({ key: "military", level: 5 }) }),
  Object.freeze({ tier: 18, castleLevel: 30, prestige: 7, academyLevel: 10, research: Object.freeze({ key: "military", level: 10 }) }),
  Object.freeze({ tier: 19, castleLevel: 30, prestige: 7, academyLevel: 10, research: Object.freeze({ key: "military", level: 10, also: Object.freeze({ key: "defense", level: 10 }) }) }),
]);

const BRANCH_MODIFIERS = Object.freeze({
  infantaria: Object.freeze({ attack: 0.2, defense: 0.4 }),
  cavalaria: Object.freeze({ attack: 0.5, defense: 0.1 }),
  arqueiros: Object.freeze({ attack: 0, defense: 0 }),
  cerco: Object.freeze({ attack: 0, defense: 0 }),
});
const round2 = (value) => Math.round(value * 100) / 100;

export function tierBonusPercent(tier, branch) {
  const steps = tier - 1;
  const mod = BRANCH_MODIFIERS[branch];
  return {
    attack: round2(steps * (0.6 + mod.attack)),
    defense: round2(steps * (0.6 + mod.defense)),
  };
}

export function troopName(unitType, tier) {
  return TROOP_TYPES[unitType].label + " " + TIER_EPITHETS[tier - 1];
}

export function evolveCost(unitType, fromTier, quantity) {
  const def = TROOP_TYPES[unitType];
  return {
    food: Math.ceil(def.cost.food * fromTier) * quantity,
    wood: Math.ceil(def.cost.wood * fromTier) * quantity,
    iron: Math.ceil(def.cost.iron * fromTier) * quantity,
  };
}

export function evolveDurationSeconds(unitType, quantity, fromTier, facilityLevel = 1) {
  const def = TROOP_TYPES[unitType];
  const level = Math.max(1, Math.min(30, Math.floor(Number(facilityLevel) || 1)));
  const reduction = Math.min(0.35, (level - 1) * 0.015);
  return Math.max(15, Math.ceil(def.trainingSeconds * quantity * fromTier * (1 - reduction)));
}

// Faixa visual por tier (apresentação; o poder vem da fórmula do servidor).
export function tierBand(tier) {
  if (tier >= 15) return { key: "lendario", label: "Lendário" };
  if (tier >= 10) return { key: "epico", label: "Épico" };
  if (tier >= 5) return { key: "raro", label: "Raro" };
  return { key: "comum", label: "Comum" };
}

const RESEARCH_LABELS = Object.freeze({ military: "Doutrina militar", defense: "Defesa" });

// Pilhas possuídas por tipo/tier, ordenadas por tipo e tier. Feridos não
// evoluem (o servidor debita de quantity) e são mostrados à parte.
export function stacksFromState(state = {}) {
  const stacks = [];
  for (const row of state.troops || []) {
    const unitType = row.unit_type;
    const tier = Math.trunc(Number(row.tier) || 0);
    const quantity = Math.max(0, Math.trunc(Number(row.quantity) || 0));
    const wounded = Math.max(0, Math.trunc(Number(row.wounded) || 0));
    if (!TROOP_TYPES[unitType] || tier < 1 || tier > 19) continue;
    if (quantity === 0 && wounded === 0) continue;
    stacks.push({ unitType, tier, quantity, wounded });
  }
  return stacks.sort((a, b) =>
    Object.keys(TROOP_TYPES).indexOf(a.unitType) - Object.keys(TROOP_TYPES).indexOf(b.unitType)
    || a.tier - b.tier);
}

function buildingLevel(state, type) {
  return Math.trunc(Number((state.buildings || []).find((row) => row.building_type === type)?.level) || 0);
}
function researchLevel(state, key) {
  return Math.trunc(Number((state.research || []).find((row) => row.research_key === key)?.level) || 0);
}

// Visão de evolução de uma pilha: destino, poder/% antes e depois, custo,
// duração e requisitos com estado cumprido/faltando. Espelha canEvolve do
// servidor, incluindo a guarda T11–T19 (só liberada quando o servidor
// informa troopEvolutionT1119Enabled === true, na prévia homologada).
export function evolutionView(state = {}, stack, quantity) {
  const def = TROOP_TYPES[stack.unitType];
  const fromTier = stack.tier;
  const toTier = fromTier + 1;
  const maxed = fromTier >= 19;
  const qty = Math.max(1, Math.min(100, Math.trunc(Number(quantity) || 1)));
  const kingdom = state.kingdom || {};
  const homologated = state.troopEvolutionT1119Enabled === true;
  const facilityLevel = buildingLevel(state, def.facility);
  const unlock = maxed ? null : TIER_UNLOCKS[toTier - 1];
  const cost = maxed ? null : evolveCost(stack.unitType, fromTier, qty);
  const queuesUsed = (state.queues || []).filter((q) => q.queue_type === "training" && q.status === "running").length;

  const requirements = [];
  if (!maxed) {
    if (toTier >= 11) {
      requirements.push({
        key: "homologacao",
        label: "Homologação T11–T19 na prévia (issue #746)",
        met: homologated,
      });
    }
    requirements.push({ key: "castelo", label: "Castelo nível " + unlock.castleLevel, met: buildingLevel(state, "castle") >= unlock.castleLevel || Math.trunc(Number(kingdom.castle_level) || 0) >= unlock.castleLevel });
    if (unlock.prestige > 0) {
      requirements.push({ key: "prestigio", label: "Prestígio P" + unlock.prestige, met: Math.trunc(Number(kingdom.prestige) || 0) >= unlock.prestige });
    }
    if (unlock.academyLevel > 0) {
      requirements.push({ key: "academia", label: "Academia nível " + unlock.academyLevel, met: buildingLevel(state, "academy") >= unlock.academyLevel });
    }
    if (unlock.research) {
      requirements.push({ key: "pesquisa", label: RESEARCH_LABELS[unlock.research.key] + " nível " + unlock.research.level, met: researchLevel(state, unlock.research.key) >= unlock.research.level });
      if (unlock.research.also) {
        requirements.push({ key: "pesquisa2", label: RESEARCH_LABELS[unlock.research.also.key] + " nível " + unlock.research.also.level, met: researchLevel(state, unlock.research.also.key) >= unlock.research.also.level });
      }
    }
    requirements.push({ key: "edificio", label: def.facilityLabel + " nível " + toTier, met: facilityLevel >= toTier });
    requirements.push({ key: "tropas", label: qty.toLocaleString("pt-BR") + " × " + troopName(stack.unitType, fromTier) + " em serviço", met: stack.quantity >= qty });
    const enough = ["food", "wood", "iron"].every((key) => Number(kingdom[key] || 0) >= cost[key]);
    requirements.push({ key: "recursos", label: "Recursos suficientes", met: enough });
    requirements.push({ key: "fila", label: "Fila de treinamento livre (" + queuesUsed + "/2 ocupadas)", met: queuesUsed < 2 });
  }

  return {
    unitType: stack.unitType,
    label: def.label,
    branch: def.branch,
    fromTier,
    toTier: maxed ? null : toTier,
    maxed,
    quantity: qty,
    owned: stack.quantity,
    wounded: stack.wounded,
    fromName: troopName(stack.unitType, fromTier),
    toName: maxed ? null : troopName(stack.unitType, toTier),
    band: tierBand(fromTier),
    toBand: maxed ? null : tierBand(toTier),
    powerFrom: def.power * fromTier,
    powerTo: maxed ? null : def.power * toTier,
    hpFrom: def.hp * fromTier,
    hpTo: maxed ? null : def.hp * toTier,
    bonusFrom: tierBonusPercent(fromTier, def.branch),
    bonusTo: maxed ? null : tierBonusPercent(toTier, def.branch),
    cost,
    durationSeconds: maxed ? null : evolveDurationSeconds(stack.unitType, qty, fromTier, facilityLevel),
    facilityLabel: def.facilityLabel,
    facilityLevel,
    homologated,
    lockedT1119: !maxed && toTier >= 11 && !homologated,
    requirements,
    canEvolve: !maxed && requirements.every((req) => req.met),
  };
}

// ---------------------------------------------------------------------------
// Renderização (somente no navegador)
// ---------------------------------------------------------------------------

const fmt = (value) => Number(value || 0).toLocaleString("pt-BR");
const pct = (value) => "+" + Number(value).toFixed(2).replace(".", ",") + "%";
const RESOURCE_LABELS = Object.freeze({ food: "Comida", wood: "Madeira", iron: "Ferro" });

function formatDuration(seconds) {
  const total = Math.max(0, Math.trunc(seconds));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  if (h) return h + "h " + String(m).padStart(2, "0") + "min";
  if (m) return m + "min " + String(s).padStart(2, "0") + "s";
  return s + "s";
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function tierLadder(view) {
  const ladder = el("div", "coi-evo-ladder");
  ladder.setAttribute("aria-label", "Escada de tiers T1 a T19");
  for (let tier = 1; tier <= 19; tier++) {
    const cell = el("span", "coi-evo-step band-" + tierBand(tier).key, "T" + tier);
    if (tier === view.fromTier) cell.classList.add("is-current");
    if (tier === view.toTier) cell.classList.add("is-next");
    if (tier >= 11 && !view.homologated) cell.classList.add("is-locked");
    cell.title = troopName(view.unitType, tier)
      + (tier >= 11 && !view.homologated ? " · aguardando homologação" : "");
    ladder.append(cell);
  }
  return ladder;
}

function statLine(label, from, to, format) {
  const row = el("div", "coi-evo-stat");
  row.append(el("span", null, label), el("b", null, format(from) + " → " + format(to)));
  return row;
}

function renderCard(state, stack) {
  const card = el("article", "coi-evo-card");
  let quantity = Math.max(1, Math.min(10, stack.quantity || 1));

  const draw = () => {
    const view = evolutionView(state, stack, quantity);
    card.className = "coi-evo-card band-" + view.band.key;
    card.replaceChildren();

    const head = el("header", "coi-evo-head");
    const title = el("div");
    title.append(
      el("strong", null, view.fromName),
      el("small", null, view.label + " · T" + view.fromTier + " · " + view.band.label
        + " · " + fmt(view.owned) + " em serviço"
        + (view.wounded ? " · " + fmt(view.wounded) + " feridos (não evoluem)" : "")),
    );
    head.append(title, el("span", "coi-evo-tier", "T" + view.fromTier));
    card.append(head);
    const art = troopArtForUnit(view.unitType, view.fromTier);
    if (art) {
      const figure = el("figure", "coi-evo-art");
      const img = document.createElement("img");
      img.src = art.src;
      img.alt = art.caption;
      img.width = 480; img.height = 360;
      img.loading = "lazy"; img.decoding = "async";
      figure.append(img, el("figcaption", null,
        art.caption + (view.wounded ? " · feridos não evoluem" : "")));
      card.append(figure);
    }
    card.append(tierLadder(view));

    if (view.maxed) {
      card.append(el("p", "coi-evo-maxed", "Tier máximo T19 alcançado. Poder " + fmt(view.powerFrom)
        + " e vida " + fmt(view.hpFrom) + " por unidade, ATQ " + pct(view.bonusFrom.attack)
        + " · DEF " + pct(view.bonusFrom.defense) + "."));
      return;
    }

    const target = el("p", "coi-evo-target");
    target.append(
      document.createTextNode("Evoluir para "),
      el("strong", null, view.toName + " (T" + view.toTier + " · " + view.toBand.label + ")"),
    );
    card.append(target);

    const stats = el("div", "coi-evo-stats");
    stats.append(
      statLine("Poder por unidade", view.powerFrom, view.powerTo, fmt),
      statLine("Vida por unidade", view.hpFrom, view.hpTo, fmt),
      statLine("Bônus de ataque", view.bonusFrom.attack, view.bonusTo.attack, pct),
      statLine("Bônus de defesa", view.bonusFrom.defense, view.bonusTo.defense, pct),
    );
    card.append(stats);

    if (view.lockedT1119) {
      card.append(el("p", "coi-evo-locked",
        "T" + view.toTier + " aguardando homologação na prévia (issue #746). "
        + "O combate já aceita T1–T19; a obtenção de T11+ abre após a homologação. "
        + "Nenhum pacote pago concede T19."));
    }

    const reqs = el("ul", "coi-evo-reqs");
    for (const req of view.requirements) {
      const item = el("li", req.met ? "is-met" : "is-missing", (req.met ? "Cumprido: " : "Falta: ") + req.label);
      reqs.append(item);
    }
    card.append(reqs);

    const controls = el("div", "coi-evo-controls");
    const qtyLabel = el("label", null, "Quantidade (1–100)");
    const qtyInput = document.createElement("input");
    qtyInput.type = "number";
    qtyInput.min = "1";
    qtyInput.max = String(Math.max(1, Math.min(100, view.owned || 1)));
    qtyInput.step = "1";
    qtyInput.inputMode = "numeric";
    qtyInput.value = String(quantity);
    qtyInput.setAttribute("aria-label", "Quantidade de " + view.fromName + " para evoluir");
    qtyInput.addEventListener("input", () => {
      const next = qtyInput.valueAsNumber;
      if (Number.isSafeInteger(next) && next >= 1 && next <= 100) {
        quantity = next;
        draw();
        const fresh = card.querySelector("input[type=number]");
        if (fresh) { fresh.focus(); fresh.setSelectionRange(fresh.value.length, fresh.value.length); }
      }
    });
    qtyLabel.append(qtyInput);

    const costText = ["food", "wood", "iron"]
      .filter((key) => view.cost[key] > 0)
      .map((key) => RESOURCE_LABELS[key] + " " + fmt(view.cost[key]))
      .join(" · ");
    const quote = el("p", "coi-evo-quote",
      costText + " · " + formatDuration(view.durationSeconds)
      + " · " + view.facilityLabel + " nível " + fmt(view.facilityLevel));

    const button = el("button", "coi-evo-button",
      view.lockedT1119 ? "Evolução T" + view.toTier + " em homologação" : "Evoluir para T" + view.toTier);
    button.type = "button";
    button.disabled = !view.canEvolve;
    button.addEventListener("click", async () => {
      if (button.disabled) return;
      button.disabled = true;
      try {
        if (typeof window.__coiSubmitQueue !== "function") throw new Error("Sincronize o reino e tente novamente.");
        await window.__coiSubmitQueue("troop_evolve",
          { unit: view.unitType, toTier: view.toTier, quantity },
          "Evolução iniciada: " + fmt(quantity) + " × " + view.fromName + " → " + view.toName + ".");
      } catch (error) {
        const status = document.getElementById("troopEvolutionStatus");
        if (status) status.textContent = error.message;
        button.disabled = false;
      }
    });

    controls.append(qtyLabel, quote, button);
    card.append(controls);
  };

  draw();
  return card;
}

function specializedGallery() {
  const section = el("section", "coi-formations");
  section.append(el("h3", null, "Formações especializadas de Eldoria"),
    el("p", "muted",
      "Tropas de elite, mercenários e divisões em arte pintada. "
      + "Apresentação das formações do reino; o sistema de tropas segue T1–T19."));
  const grid = el("div", "coi-formations-grid");
  for (const item of SPECIALIZED_FORMATIONS) {
    const figure = el("figure", "coi-evo-art coi-formation-card");
    const img = document.createElement("img");
    img.src = item.src; img.alt = item.label;
    img.width = 480; img.height = 360;
    img.loading = "lazy"; img.decoding = "async";
    figure.append(img, el("figcaption", null, item.label));
    grid.append(figure);
  }
  section.append(grid);
  return section;
}

function mageGallery() {
  const section = el("section", "coi-formations");
  section.append(el("h3", null, "Magos de Eldoria"),
    el("p", "muted",
      "Fogo, gelo, raio e cura em arte pintada, do aprendiz ao arquimago alado. "
      + "Apresentação das escolas do reino; o mago segue um tipo só, treinado na Academia."));
  const grid = el("div", "coi-formations-grid");
  for (const item of MAGE_FORMATIONS) {
    const figure = el("figure", "coi-evo-art coi-formation-card");
    const img = document.createElement("img");
    img.src = item.src; img.alt = item.label;
    img.width = 480; img.height = 360;
    img.loading = "lazy"; img.decoding = "async";
    figure.append(img, el("figcaption", null, item.label));
    grid.append(figure);
  }
  section.append(grid);
  return section;
}

function evolutionItemsGallery() {
  const section = el("section", "coi-formations");
  section.append(el("h3", null, "Itens de evolução de tropas"),
    el("p", "muted",
      "Pergaminho, insígnia, cristal e estandarte em arte pintada. "
      + "Itens desenhados, aguardando servidor e homologação: sem uso, sem poder aplicado e sem cobrança até os gates. "
      + "A evolução real segue pelo botão Evoluir, com custo do servidor."));
  const grid = el("div", "coi-formations-grid");
  for (const item of TROOP_EVOLUTION_ITEMS) {
    const figure = el("figure", "coi-evo-art coi-formation-card");
    const img = document.createElement("img");
    img.src = item.src; img.alt = item.name + " · Clash of Izzy Oficial";
    img.width = 480; img.height = 480;
    img.loading = "lazy"; img.decoding = "async";
    figure.append(img, el("figcaption", null, item.name + " — " + item.note));
    grid.append(figure);
  }
  section.append(grid);
  return section;
}

export function renderTroopEvolution(root, state) {
  if (!root) return;
  root.replaceChildren();
  const stacks = stacksFromState(state || {});
  if (!stacks.length) {
    root.append(el("p", "muted",
      "Nenhuma tropa em serviço. Treine tropas T1 no recrutamento; depois evolua tier a tier até T19 aqui."),
      specializedGallery(), mageGallery(), evolutionItemsGallery());
    return;
  }
  const homologated = state?.troopEvolutionT1119Enabled === true;
  root.append(el("p", "muted",
    "Treino direto produz T1; a evolução converte T → T+1 na fila de treinamento, sem mudar o total do exército. "
    + (homologated
      ? "Homologação T11–T19 ativa neste ambiente."
      : "T11–T19 aguardam homologação na prévia; até lá a evolução vai até T10.")));
  const grid = el("div", "coi-evo-grid");
  for (const stack of stacks) grid.append(renderCard(state, stack));
  root.append(grid, specializedGallery(), mageGallery(), evolutionItemsGallery());
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.__coiRenderTroopEvolution = renderTroopEvolution;
  const paintTrainingArt = () => {
    const select = document.getElementById("unitType");
    if (!select) return;
    let host = document.getElementById("coiTroopPaintedPreview");
    if (!host) {
      host = document.createElement("figure");
      host.id = "coiTroopPaintedPreview";
      host.className = "coi-evo-art coi-training-art";
      select.before(host);
    }
    const formation = specializedFormationForUnit(select.value);
    const art = troopArtForUnit(select.value, 1);
    host.replaceChildren();
    host.hidden = !formation && !art;
    if (!formation && !art) return;
    const img = document.createElement("img");
    img.src = formation ? formation.src : art.src;
    img.alt = formation ? formation.label : art.caption;
    img.width = 480; img.height = 360;
    img.loading = "lazy"; img.decoding = "async";
    const caption = document.createElement("figcaption");
    caption.textContent = (formation ? formation.label : art.caption)
      + " · treino direto produz T1";
    host.append(img, caption);
  };
  document.addEventListener("change", (event) => {
    if (event.target?.id === "unitType") paintTrainingArt();
  });
  queueMicrotask(paintTrainingArt);
  const draw = () => {
    const root = document.getElementById("troopEvolution");
    const state = typeof window.__coiCityLayoutState === "function" ? window.__coiCityLayoutState() : null;
    if (root && state) renderTroopEvolution(root, state);
  };
  addEventListener("coi:kingdom-render", draw);
}
