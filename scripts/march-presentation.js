// Apresentação da marcha — Clash of Izzy Oficial.
// Referência visual apenas: rota dourada, formação legível e cartão do
// exército. Nenhum número daqui altera combate, velocidade ou chegada;
// tropas e % vêm do estado/fotografia que o servidor já expõe.
import { readMarchComposition } from "./march-visual-path.js";
import { troopArtFor, mageArtFor } from "./troop-art.js";

const CATEGORIES = Object.freeze([
  ["infantaria", "Infantaria", ["militia", "swordsman", "spearman"]],
  ["cavalaria", "Cavalaria", ["cavalry", "knight"]],
  ["arquearia", "Arquearia", ["archer", "crossbowman"]],
  ["cerco", "Cerco", ["catapult", "ram", "trebuchet"]],
  ["magos", "Magos", ["mage"]],
]);

// Resumo limitado da formação: total real + até 5 categorias, para o
// cartão caber no celular sem virar parede de texto.
export function marchFormationSummary(unitsJson) {
  const composition = readMarchComposition(unitsJson);
  const total = composition.reduce((sum, unit) => sum + unit.count, 0);
  const categories = CATEGORIES.map(([key, label, types]) => {
    const units = composition.filter(unit => types.includes(unit.type));
    const highestTier = units.reduce((max, unit) => Math.max(max, unit.tier), 0);
    // Arte pintada da faixa do maior tier da categoria; magos usam a
    // arte de fogo da folha dos magos na mesma faixa.
    const art = key === "magos"
      ? mageArtFor("fogo", highestTier)
      : troopArtFor(key, highestTier);
    return {
      key,
      label,
      count: units.reduce((sum, unit) => sum + unit.count, 0),
      highestTier,
      art: art ? art.src : null,
      artCaption: art ? art.caption : null,
    };
  }).filter(category => category.count > 0);
  const highestTier = composition.reduce((max, unit) => Math.max(max, unit.tier), 0);
  return { total, categories, highestTier, stacks: composition.length };
}

// Geometria da rota no mapa tático (fallback 2D): origem e destino já
// projetados em % do quadro; devolve comprimento/ângulo em px do quadro
// para uma única div por marcha — sem canvas novo nem custo por quadro.
export function marchRouteGeometry(origin, target, width, height) {
  if (![origin?.left, origin?.top, target?.left, target?.top, width, height]
    .every(Number.isFinite) || width <= 0 || height <= 0) return null;
  const x1 = origin.left / 100 * width, y1 = origin.top / 100 * height;
  const x2 = target.left / 100 * width, y2 = target.top / 100 * height;
  const dx = x2 - x1, dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  if (length < 8) return null;
  return {
    left: origin.left,
    top: origin.top,
    length,
    angle: Math.atan2(dy, dx),
  };
}

// Progresso visual preso a 0–1 para o degradê da rota (trecho percorrido
// dourado forte, restante suave). Sem datas válidas, rota neutra.
export function marchRouteProgress(now, start, end) {
  if (![now, start, end].every(Number.isFinite) || end <= start) return 0;
  return Math.max(0, Math.min(1, (now - start) / (end - start)));
}
