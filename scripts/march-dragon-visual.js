// Apresentação do dragão acompanhante da marcha — Clash of Izzy Oficial.
// Só consome a visão que o servidor manda em march.companion (arte, nome,
// nível e % recalculados do catálogo no servidor). Arte fora do caminho
// oficial de dragões é recusada: marcador volta ao glifo, sem imagem forjada.
const DRAGON_ART = /^\/assets\/art\/dragons\/izzy-[a-z0-9-]+\.webp$/;
const RARITIES = new Set(["blue", "purple", "gold"]);

export function marchDragonArt(dragon) {
  return typeof dragon?.art === "string" && DRAGON_ART.test(dragon.art) ? dragon.art : null;
}
export function marchDragonRarity(dragon) {
  return RARITIES.has(dragon?.rarity) ? dragon.rarity : "blue";
}
const percent = value => {
  const n = Number(value);
  return Number.isFinite(n) ? "+" + n.toFixed(2).replace(".", ",") + "%" : null;
};
// Linha honesta do cartão: nome, nível e % reais; congelado no despacho
// quando o servidor confirma a fotografia, sem prometer o que não vale.
export function marchCompanionLabel(companion) {
  const hero = companion?.hero, dragon = companion?.dragon;
  const parts = [];
  if (hero) parts.push("Herói: " + (hero.name || hero.key) + (hero.level ? " · Nv. " + hero.level : ""));
  if (dragon) {
    const atk = percent(dragon.attackPercent), def = percent(dragon.defensePercent);
    parts.push("Dragão: " + dragon.name + " · Nv. " + dragon.level +
      (atk && def ? " · ATQ " + atk + " · DEF " + def : "") +
      (dragon.frozen ? " · congelado no despacho" : ""));
  }
  return parts.join("  |  ");
}
export function marchDragonTitle(companion) {
  const dragon = companion?.dragon;
  if (!dragon) return "";
  const hero = companion?.hero;
  return dragon.name + " Nv. " + dragon.level + (hero ? " com " + (hero.name || hero.key) : "");
}
