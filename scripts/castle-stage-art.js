// Arte de estágio do castelo do Clash of Izzy Oficial na tela do reino.
//
// Liga o catálogo oficial (castle-catalog.js) à interface: a arte pintada
// do estágio atual aparece no painel do castelo/Prestígio e troca
// automaticamente conforme o nível do castelo e o Prestígio do jogador.
// Prestígio iniciado manda no estágio; sem Prestígio, vale o nível.
// Se a imagem falhar, cai para a arte máxima oficial e, em último caso,
// esconde a figura — a cidade 3D continua sendo a superfície principal.
import { visualStageForPrestige, visualStageForCastleLevel, CASTLE_ART } from "../castle-catalog.js";

export function castleStageFor(castleLevel = 1, prestige = 0) {
  const p = Math.max(0, Math.min(7, Math.trunc(Number(prestige) || 0)));
  return p > 0 ? visualStageForPrestige(p) : visualStageForCastleLevel(castleLevel);
}

export function renderCastleStageArt(root, { castleLevel = 1, prestige = 0 } = {}) {
  if (!root) return null;
  const stage = castleStageFor(castleLevel, prestige);
  const level = Math.max(1, Math.min(30, Math.trunc(Number(castleLevel) || 1)));
  const p = Math.max(0, Math.min(7, Math.trunc(Number(prestige) || 0)));
  let figure = root.querySelector("figure.coi-castle-stage-art");
  if (!figure) {
    figure = document.createElement("figure");
    figure.className = "coi-castle-stage-art";
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    const caption = document.createElement("figcaption");
    figure.append(img, caption);
    root.prepend(figure);
  }
  const img = figure.querySelector("img");
  const caption = figure.querySelector("figcaption");
  const alt = "Castelo do Clash of Izzy Oficial — estágio " + stage.stage +
    (p > 0 ? ", Prestígio P" + p : ", nível " + level);
  if (img.dataset.stageArt !== stage.art) {
    img.dataset.stageArt = stage.art;
    img.onerror = () => {
      if (img.dataset.stageArt !== CASTLE_ART.stageMax) {
        img.dataset.stageArt = CASTLE_ART.stageMax;
        img.src = CASTLE_ART.stageMax;
      } else {
        figure.hidden = true;
      }
    };
    img.src = stage.art;
  }
  figure.hidden = false;
  img.alt = alt;
  caption.textContent = "🏰 " + stage.stage + (p > 0 ? " · Prestígio P" + p : " · Castelo nível " + level);
  return stage;
}

function castleLevelFrom(detail) {
  const castle = (detail?.buildings || []).find(b => b.building_type === "castle");
  return Number(castle?.level) || 1;
}

const root = typeof document !== "undefined" ? document.getElementById("castleStageArt") : null;
if (root) {
  const update = detail => renderCastleStageArt(root, {
    castleLevel: castleLevelFrom(detail),
    prestige: Number(detail?.castleVipLevel ?? window.__coiKingdomCastleVipLevel) || 0
  });
  window.addEventListener("coi:kingdom-render", event => update(event.detail));
  if (window.__coiKingdomBuildings) {
    update({ buildings: window.__coiKingdomBuildings, castleVipLevel: window.__coiKingdomCastleVipLevel });
  }
}
