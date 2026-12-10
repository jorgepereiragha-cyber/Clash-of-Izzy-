// Pergaminho de estilos de cidade por facção + prévia de skins de castelo.
// Apresentação somente: nenhuma compra, nenhum bônus aplicado pelo cliente.
// A preferência de estilo fica neste dispositivo até o sistema de facções
// ativar no servidor; skins equipadas de verdade continuam em #castleSkins.
import {
  FACTION_CITY_STYLES,
  CASTLE_SKIN_PREVIEWS,
  FACTION_CHANGE_PRICE_DIAMONDS,
  bonusLines,
  factionById,
  stepFaction,
} from "./city-faction-styles.js";

const STORAGE_KEY = "coi-faction-style-preview";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function crestSvg(style) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", "Brasão: " + style.name);
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "/assets/art/factions/brasoes.svg#" + style.crest);
  svg.append(use);
  return svg;
}

function bonusGrid(bonusSet) {
  const grid = el("div", "coi-bonus-grid");
  for (const line of bonusLines(bonusSet)) {
    const cell = el("div", "coi-bonus-cell" + (line.value > 0 ? "" : " is-zero"));
    cell.append(el("span", null, line.label), el("b", null, line.text.slice(line.label.length + 1)));
    grid.append(cell);
  }
  return grid;
}

export function renderCastleStyleAtelier(root, storage = window.localStorage) {
  if (!root) return;
  let savedId = null;
  try { savedId = storage?.getItem(STORAGE_KEY); } catch { savedId = null; }
  let current = factionById(savedId) || FACTION_CITY_STYLES[0];
  let chosenId = factionById(savedId)?.id || null;

  root.replaceChildren();
  root.append(el("h3", null, "Estilo da cidade · Facções de Eldoria"));
  root.append(el("p", "coi-style-note",
    "Selecione o estilo da cidade principal do Clash of Izzy Oficial. A primeira escolha é gratuita; " +
    "trocar de facção depois custa " + FACTION_CHANGE_PRICE_DIAMONDS.toLocaleString("pt-BR") + " Diamantes. " +
    "Os bônus abaixo são os do estilo desenhado e entram em vigor com a ativação do sistema de facções no servidor; " +
    "por enquanto a escolha fica guardada como preferência neste dispositivo, sem cobrança."));

  const parchment = el("div", "coi-parchment");
  const stage = el("div", "coi-parchment-stage");
  const stageImg = document.createElement("img");
  stageImg.loading = "lazy";
  stageImg.decoding = "async";
  stage.append(stageImg);
  const body = el("div", "coi-parchment-body");
  parchment.append(stage, body);

  const crestRow = el("div", "coi-crest-row");
  crestRow.setAttribute("role", "tablist");
  crestRow.setAttribute("aria-label", "Facções de Eldoria");
  const status = el("p", "coi-style-status");
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  function paint() {
    stageImg.src = current.art;
    stageImg.alt = current.artAlt;
    body.replaceChildren(
      el("h4", "coi-parchment-name", current.name),
      el("p", "coi-parchment-epithet", current.epithet),
      el("p", "coi-parchment-desc", current.description),
      bonusGrid(current.bonuses),
      el("p", "coi-parchment-price", current.priceLabel),
    );
    const actions = el("div", "coi-parchment-actions");
    const prev = el("button", "coi-style-nav", "Anterior");
    prev.type = "button";
    prev.addEventListener("click", () => { current = stepFaction(current.id, -1); paint(); });
    const select = el("button", "coi-select-style", chosenId === current.id ? "Estilo escolhido" : "Selecione");
    select.type = "button";
    select.disabled = chosenId === current.id;
    select.addEventListener("click", () => {
      chosenId = current.id;
      try { storage?.setItem(STORAGE_KEY, chosenId); } catch { /* preferência é opcional */ }
      status.textContent = current.name + " guardado como seu estilo preferido neste dispositivo. " +
        "A escolha definitiva e os bônus serão confirmados pelo servidor na ativação das facções, sem cobrança agora.";
      paint();
    });
    const next = el("button", "coi-style-nav", "Próxima");
    next.type = "button";
    next.addEventListener("click", () => { current = stepFaction(current.id, 1); paint(); });
    actions.append(prev, select, next);
    body.append(actions);
    crestRow.replaceChildren(...FACTION_CITY_STYLES.map((style) => {
      const button = el("button", "coi-crest" + (style.id === current.id ? " is-active" : ""));
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(style.id === current.id));
      button.setAttribute("aria-label", style.name);
      button.title = style.name;
      button.append(crestSvg(style));
      button.addEventListener("click", () => { current = style; paint(); });
      return button;
    }));
  }
  paint();
  if (chosenId) {
    status.textContent = "Estilo preferido neste dispositivo: " + factionById(chosenId).name + ".";
  }

  const previewTitle = el("h3", null, "Skins de castelo · Prévia completa");
  const previewNote = el("p", "coi-style-note",
    "Bônus completos e claros de cada skin, sem número inflado: onde não há bônus, aparece +0,00%. " +
    "Skins VIP são somente visuais. Preços marcados como proposta ainda não estão à venda; " +
    "a arte final de cada skin está em produção e a prévia usa arte oficial do Clash of Izzy como cenário.");
  const grid = el("div", "coi-skin-preview-grid");
  for (const skin of CASTLE_SKIN_PREVIEWS) {
    const card = el("article", "coi-skin-preview rarity-" + skin.rarity);
    const skinStage = el("div", "coi-skin-preview-stage");
    const img = document.createElement("img");
    img.src = skin.art;
    img.alt = "Cenário oficial de prévia para " + skin.name;
    img.loading = "lazy";
    img.decoding = "async";
    skinStage.append(img, el("span", "coi-skin-preview-rarity", skin.rarity));
    const cardBody = el("div", "coi-skin-preview-body");
    const list = el("ul", "coi-skin-preview-bonuses");
    for (const line of bonusLines(skin.bonuses)) {
      const item = el("li");
      item.append(document.createTextNode(line.label + " "), el("b", null, line.text.slice(line.label.length + 1)));
      list.append(item);
    }
    cardBody.append(
      el("h4", "coi-skin-preview-name", skin.name),
      el("p", "coi-skin-preview-visual", skin.visual),
      list,
      el("p", "coi-skin-preview-price", skin.priceLabel),
      el("p", "coi-skin-preview-art-note", "Arte final da skin em produção."),
    );
    card.append(skinStage, cardBody);
    grid.append(card);
  }

  root.append(parchment, crestRow, status, previewTitle, previewNote, grid);
}

const host = document.getElementById("castleStyleAtelier");
if (host) renderCastleStyleAtelier(host);
