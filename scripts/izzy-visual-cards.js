// Clash of Izzy — Cards padronizados de herói / dragão (dados canônicos do repo)
// Fontes lidas em 07/12/2026, main 080b1f8:
//  - hero-catalog.js: HERO_TEMPLATES (nome, título, raridade, tipo, stats, skill)
//  - dragon-catalog.js: DRAGON_CATALOG + DRAGON_ELEMENTAL_SKILLS
// Regra: sem dado real, o card não é renderizado. Nunca exibir "—" permanente.
// Os retratos abaixo são os arquivos individuais a obter do recorte da folha
// 2x2 (ver integration/INTEGRATION.md); o caminho segue o padrão do repo.

export const IZZY_HERO_PORTRAITS = Object.freeze({
  arqueiro_comum: "/assets/art/heroes/izzy-lyria-falcobruma.webp",
  rei_artur: "/assets/art/heroes/izzy-arthelion-aurendal.webp",
  merlin_arquimago: "/assets/art/heroes/izzy-meridran-astrolume.webp",
  genghis_khan: "/assets/art/heroes/izzy-kharzun-ventobravo.webp",
});

export const IZZY_HEROES = Object.freeze([
  { key: "arqueiro_comum", name: "Lyria Falcobruma", title: "Batedora de Folhavento", rarity: "white", type: "arqueiro", hp: 400, attack: 100, defense: 40, speed: 45, skill: "Flecha Simples", skillDesc: "Disparo básico", skillPower: 1.3 },
  { key: "rei_artur", name: "Arthelion de Aurendal", title: "Soberano das Sete Lâminas", rarity: "purple", type: "infantaria", hp: 3500, attack: 500, defense: 400, speed: 55, skill: "Lâmina do Juramento", skillDesc: "Lâmina ancestral de Aurendal causa dano massivo", skillPower: 4.5 },
  { key: "merlin_arquimago", name: "Meridran Astrolume", title: "Arquiteto dos Arcanos", rarity: "purple", type: "suporte", hp: 2800, attack: 650, defense: 250, speed: 65, skill: "Meteoro Ancestral", skillDesc: "Invoca destruição dos céus", skillPower: 5 },
  { key: "genghis_khan", name: "Kharzun Ventobravo", title: "Senhor das Mil Selas", rarity: "purple", type: "cavalaria", hp: 3200, attack: 600, defense: 300, speed: 85, skill: "Horda Mongol", skillDesc: "Convoca exército de cavalaria", skillPower: 4.8 },
]);

export const IZZY_DRAGONS = Object.freeze([
  { key: "ember_wyrm", name: "Brasa de Arven", rarity: "blue", element: "Fogo", attack: 1.1, defense: 1.5, skill: "Chama Guardiã" },
  { key: "mist_talon", name: "Garra da Névoa", rarity: "blue", element: "Ar", attack: 1.5, defense: 1.1, skill: "Rajada Cortante" },
  { key: "frost_glimmer", name: "Aurora Glacial", rarity: "blue", element: "Gelo", attack: 1.3, defense: 1.4, skill: "Escudo Glacial" },
  { key: "storm_rune", name: "Fúria Rúnica", rarity: "purple", element: "Raio", attack: 2.9, defense: 2.2, skill: "Fulgor Rúnico" },
  { key: "jade_guardian", name: "Guardião Esmeralda", rarity: "purple", element: "Terra", attack: 2.2, defense: 3, skill: "Muralha Esmeralda" },
  { key: "abyss_wing", name: "Asa do Abismo", rarity: "purple", element: "Sombra", attack: 2.7, defense: 2.7, skill: "Véu do Abismo" },
  { key: "sun_ascendant", name: "Ascendente Solar", rarity: "gold", element: "Sol", attack: 5.4, defense: 4.3, skill: "Coroa Solar" },
  { key: "astral_aegis", name: "Égide Astral", rarity: "gold", element: "Estrelas", attack: 4.2, defense: 5.5, skill: "Égide Estelar" },
  { key: "imperial_drake", name: "Dragão da Coroa", rarity: "gold", element: "Ouro", attack: 5, defense: 5, skill: "Juramento Imperial" },
]);

const esc = (v) => String(v ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");

export function heroCard(hero) {
  if (!hero?.name || hero?.hp == null) return "";
  const portrait = IZZY_HERO_PORTRAITS[hero.key] || "";
  return `<article class="izzy-card" data-hero="${esc(hero.key)}">
    ${portrait ? `<img class="izzy-portrait" src="${esc(portrait)}" alt="${esc(hero.name)} — ${esc(hero.title)}" loading="lazy">` : ""}
    <h3>${esc(hero.name)}</h3>
    <p class="izzy-subtitle">${esc(hero.title)} · ${esc(hero.type)}</p>
    <p><span class="izzy-rarity izzy-rarity--${esc(hero.rarity)}">${esc(hero.rarity)}</span></p>
    <div class="izzy-stats">
      <div><span>Vida</span><b>${fmt(hero.hp)}</b></div>
      <div><span>Ataque</span><b>${fmt(hero.attack)}</b></div>
      <div><span>Defesa</span><b>${fmt(hero.defense)}</b></div>
      <div><span>Veloc.</span><b>${fmt(hero.speed)}</b></div>
    </div>
    <p class="izzy-skill"><strong>${esc(hero.skill)}</strong> · ${esc(hero.skillDesc)} · ×${hero.skillPower}</p>
  </article>`;
}

export function dragonCard(dragon) {
  if (!dragon?.name) return "";
  return `<article class="izzy-card" data-dragon="${esc(dragon.key)}">
    <h3>${esc(dragon.name)}</h3>
    <p class="izzy-subtitle">${esc(dragon.element)} · <span class="izzy-rarity izzy-rarity--${esc(dragon.rarity)}">${esc(dragon.rarity)}</span></p>
    <div class="izzy-stats">
      <div><span>Ataque</span><b>${dragon.attack}</b></div>
      <div><span>Defesa</span><b>${dragon.defense}</b></div>
    </div>
    <p class="izzy-skill"><strong>${esc(dragon.skill)}</strong> · habilidade elemental</p>
  </article>`;
}

// Renderização defensiva: só preenche contêineres que existem; sem dados,
// o contêiner fica vazio (e o CSS o oculta), sem placeholder.
export function renderIzzyCards(root = document) {
  const heroes = root.querySelector("#izzyHeroCards");
  if (heroes) heroes.innerHTML = IZZY_HEROES.map(heroCard).join("");
  const dragons = root.querySelector("#izzyDragonCards");
  if (dragons) dragons.innerHTML = IZZY_DRAGONS.map(dragonCard).join("");
}
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => renderIzzyCards(document));
}
