// Estilos de cidade por facção e prévia de skins de castelo — Clash of Izzy Oficial.
// Módulo público de apresentação (o catálogo canônico skin-catalog.js é só do
// servidor e fica fora dos assets). Os valores de skins abaixo ESPELHAM a
// fonte canônica e o teste tests/estilos-cidade-faccoes.test.js trava qualquer
// divergência de nome, bônus ou preço.
//
// Honestidade de estado:
// - Estilos de facção: DESENHADOS (bônus dentro dos tetos reais de skins:
//   ATQ 2,5% / DEF 2,5% / Vida 2%). A escolha definitiva e a aplicação dos
//   bônus são do servidor quando o sistema de facções ativar; aqui o jogador
//   vê a prévia completa e guarda a preferência neste dispositivo.
// - Skins pagas de castelo: bônus ATQ/DEF desenhados na faixa real da
//   migração 0028 (0,35–2,34%); Vida/Dano/Marcha são 0 de verdade e aparecem
//   como +0,00%, nunca inventados. Preço em R$ é PROPOSTA do catálogo.
// - Skins VIP de castelo: somente visuais, sem bônus de combate; preço em
//   Diamantes e tier são proposta. Nada aqui vende, cobra ou concede item:
//   Pix, VIP e cobrança seguem desligados até os gates de lançamento.

export const FACTION_BONUS_CAPS = Object.freeze({
  attackPercent: 2.5,
  defensePercent: 2.5,
  healthPercent: 2,
  damagePercent: 1.5,
  marchPercent: 3,
});

// Trocar de facção depois da primeira escolha: custo desenhado, valorizado.
export const FACTION_CHANGE_PRICE_DIAMONDS = 1000;

function bonuses(attackPercent, defensePercent, healthPercent, damagePercent, marchPercent) {
  return Object.freeze({ attackPercent, defensePercent, healthPercent, damagePercent, marchPercent });
}

export const FACTION_CITY_STYLES = Object.freeze([
  Object.freeze({
    id: "leao_dourado",
    name: "Corte do Leão Dourado",
    epithet: "Capital de Eldoria",
    description:
      "Muralhas de pedra clara, cúpulas douradas e o estandarte do Leão sobre a praça central. O estilo da capital: equilibrado em guerra, defesa e marcha.",
    crest: "brasao-leao",
    art: "/assets/art/castle/izzy-capital-eldoria.webp",
    artAlt: "Capital de Eldoria cercada por muralha, torres azuis e campos",
    palette: Object.freeze({ primary: "#c7a86f", deep: "#5a3d16", accent: "#f1d078" }),
    bonuses: bonuses(1.0, 1.0, 0.8, 0.5, 1.0),
    priceDiamonds: 0,
    priceLabel: "Escolha inicial gratuita",
  }),
  Object.freeze({
    id: "vento_norte",
    name: "Clã do Vento Norte",
    epithet: "Filhos da tundra de Eldoria",
    description:
      "Madeira escura, telhados de ardósia e flâmulas brancas batendo no vento gelado. Casas, batalhas e viagens: o clã marcha rápido e bate primeiro.",
    crest: "brasao-vento",
    art: "/assets/art/castle/izzy-castelo-p1.webp",
    artAlt: "Castelo oficial de pedra simples sob céu frio",
    palette: Object.freeze({ primary: "#9fb8ca", deep: "#17385f", accent: "#dcecf5" }),
    bonuses: bonuses(1.6, 0.6, 0.6, 0.8, 2.0),
    priceDiamonds: 2500,
    priceLabel: "2.500 Diamantes",
  }),
  Object.freeze({
    id: "mare_abissal",
    name: "Casa da Maré Abissal",
    epithet: "Guardiões do porto profundo",
    description:
      "Pedra azul-esverdeada, canais de água viva e torres que vigiam a maré. Quem ataca a Casa da Maré encontra muralha, fôlego e paciência.",
    crest: "brasao-mare",
    art: "/assets/art/skins/izzy-conjunto-mare-abissal.webp",
    artAlt: "Arte oficial do conjunto Maré Abissal",
    palette: Object.freeze({ primary: "#3e7d8c", deep: "#0e2f3d", accent: "#a0e6f0" }),
    bonuses: bonuses(0.6, 1.6, 1.2, 0.4, 0.8),
    priceDiamonds: 2500,
    priceLabel: "2.500 Diamantes",
  }),
  Object.freeze({
    id: "corte_solar",
    name: "Corte Solar de Aurendal",
    epithet: "Luz que fere",
    description:
      "Ouro branco, vidro âmbar e o sol gravado em cada portão. A Corte Solar não vence pelo tamanho do exército, e sim pelo dano de cada golpe.",
    crest: "brasao-sol",
    art: "/assets/art/skins/izzy-conjunto-corte-solar.webp",
    artAlt: "Arte oficial do conjunto Corte Solar",
    palette: Object.freeze({ primary: "#d29b3a", deep: "#6e4510", accent: "#ffe3a1" }),
    bonuses: bonuses(1.2, 0.8, 0.6, 1.2, 1.2),
    priceDiamonds: 4000,
    priceLabel: "4.000 Diamantes",
  }),
  Object.freeze({
    id: "guardioes_portoes",
    name: "Guardiões dos Portões",
    epithet: "Nenhuma estrada sem vigia",
    description:
      "Torres gêmeas em cada estrada, sinos de bronze e patrulhas que nunca dormem. Defesa alta e marcha firme: o reino inteiro sob um só olhar.",
    crest: "brasao-portao",
    art: "/assets/art/castle/izzy-cidade-guardioes-portoes.webp",
    artAlt: "Cidade muralhada de torres azuis sobre o penhasco, portão vigiado e cachoeiras",
    palette: Object.freeze({ primary: "#8c6a4a", deep: "#3d2a16", accent: "#e8cfa0" }),
    bonuses: bonuses(0.8, 1.4, 1.0, 0.6, 1.6),
    priceDiamonds: 4000,
    priceLabel: "4.000 Diamantes",
  }),
]);

// Prévia das skins de castelo. Espelho de skin-catalog.js (pagas) e de
// vip-shop-catalog.js (VIP). As 10 têm arte pintada própria enviada por
// Jorge em 10/12/2026, recorte limpo sem texto embutido. As 5 últimas
// (mitologia como inspiração, nomes próprios de Eldoria) idem.
export const CASTLE_SKIN_PREVIEWS = Object.freeze([
  Object.freeze({ id: "castelo_pago_01", name: "Bastião da Primeira Pedra", rarity: "rara", kind: "paga", bonuses: bonuses(0.85, 1.1, 0, 0, 0), priceLabel: "R$ 79,00 · proposta", visual: "Pedra antiga tomada pela floresta, runas verdes e névoa", art: "/assets/art/castle/izzy-castelo-bastiao-primeira-pedra.webp" }),
  Object.freeze({ id: "castelo_pago_02", name: "Torreão do Vento Norte", rarity: "rara", kind: "paga", bonuses: bonuses(1.2, 0.7, 0, 0, 0), priceLabel: "R$ 129,00 · proposta", visual: "Torreões de gelo sob aurora do norte, cristal azul", art: "/assets/art/castle/izzy-castelo-torreao-vento-norte.webp" }),
  Object.freeze({ id: "castelo_pago_03", name: "Cidadela do Lago Espelhado", rarity: "épica", kind: "paga", bonuses: bonuses(0.6, 1.45, 0, 0, 0), priceLabel: "R$ 199,00 · proposta", visual: "Cidadela de cristal ao pôr do sol, fera alada sobre as torres", art: "/assets/art/castle/izzy-castelo-cidadela-lago-espelhado.webp" }),
  Object.freeze({ id: "castelo_pago_04", name: "Fortaleza da Chama Serena", rarity: "épica", kind: "paga", bonuses: bonuses(1.55, 0.55, 0, 0, 0), priceLabel: "R$ 299,00 · proposta", visual: "Fortaleza vulcânica, rios de lava e dragão de pedra", art: "/assets/art/castle/izzy-castelo-fortaleza-chama-serena.webp" }),
  Object.freeze({ id: "castelo_pago_05", name: "Muralha da Estrela Guia", rarity: "lendária", kind: "paga", bonuses: bonuses(0.95, 1.8, 0, 0, 0), priceLabel: "R$ 449,00 · proposta", visual: "Cidadela celeste prateada entre nuvens e relâmpagos", art: "/assets/art/castle/izzy-castelo-muralha-estrela-guia.webp" }),
  Object.freeze({ id: "castelo_pago_06", name: "Palácio do Horizonte Dourado", rarity: "lendária", kind: "paga", bonuses: bonuses(1.9, 1.95, 0, 0, 0), priceLabel: "R$ 599,00 · proposta", visual: "Palácio dourado de torres aladas e estandarte do Trono", art: "/assets/art/castle/izzy-castelo-palacio-horizonte-dourado.webp" }),
  Object.freeze({ id: "castle_skin_solar", name: "Castelo Solar de Aurendal", rarity: "épica", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "4.000 Diamantes · proposta VIP", visual: "Templo solar dourado flutuante. Somente visual.", art: "/assets/art/castle/izzy-castelo-solar-aurendal.webp" }),
  Object.freeze({ id: "castle_skin_obsidian", name: "Castelo de Obsidiana do Duat", rarity: "épica", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "6.000 Diamantes · proposta VIP", visual: "Castelo sombrio de obsidiana, asas negras e olhos de brasa. Somente visual.", art: "/assets/art/castle/izzy-castelo-obsidiana-duat.webp" }),
  Object.freeze({ id: "castle_skin_throne", name: "Castelo do Trono Apocalíptico", rarity: "lendária", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "9.000 Diamantes · proposta VIP", visual: "Trono apocalíptico de fera alada em chamas. Somente visual.", art: "/assets/art/castle/izzy-castelo-trono-apocaliptico.webp" }),
  Object.freeze({ id: "castle_skin_sovereign", name: "Castelo do Soberano", rarity: "mítica", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "12.000 Diamantes · proposta VIP", visual: "Castelo alebrije do Soberano, fera alada pintada. Somente visual.", art: "/assets/art/castle/izzy-castelo-soberano-alebrije.webp" }),
  Object.freeze({ id: "castle_skin_sol_nascente", name: "Castelo do Sol Nascente de Eldoria", rarity: "lendária", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "8.000 Diamantes · proposta VIP", visual: "Cidade solar dourada sob o disco do amanhecer. Somente visual.", art: "/assets/art/castle/izzy-castelo-sol-nascente.webp" }),
  Object.freeze({ id: "castle_skin_cacador_ancestral", name: "Castelo do Caçador Ancestral de Eldoria", rarity: "lendária", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "10.000 Diamantes · proposta VIP", visual: "Zigurate do caçador ancestral, leões e touros de pedra. Somente visual.", art: "/assets/art/castle/izzy-castelo-cacador-ancestral.webp" }),
  Object.freeze({ id: "castle_skin_julgamento_eterno", name: "Castelo do Julgamento Eterno", rarity: "lendária", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "11.000 Diamantes · proposta VIP", visual: "Templo do julgamento eterno, obeliscos e guardiões negros. Somente visual.", art: "/assets/art/castle/izzy-castelo-julgamento-eterno.webp" }),
  Object.freeze({ id: "castle_skin_abismo_violeta", name: "Castelo do Abismo Violeta", rarity: "mítica", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "13.000 Diamantes · proposta VIP", visual: "Fortaleza do abismo violeta sob relâmpagos roxos. Somente visual.", art: "/assets/art/castle/izzy-castelo-abismo-violeta.webp" }),
  Object.freeze({ id: "castle_skin_tempestade_celeste", name: "Castelo da Tempestade Celeste", rarity: "mítica", kind: "vip", bonuses: bonuses(0, 0, 0, 0, 0), priceLabel: "14.000 Diamantes · proposta VIP", visual: "Palácio da tempestade celeste, águias e raios dourados. Somente visual.", art: "/assets/art/castle/izzy-castelo-tempestade-celeste.webp" }),
]);

export const BONUS_LINES = Object.freeze([
  Object.freeze({ key: "attackPercent", label: "Ataque de todas as tropas" }),
  Object.freeze({ key: "defensePercent", label: "Defesa de todas as tropas" }),
  Object.freeze({ key: "healthPercent", label: "Vida de todas as tropas" }),
  Object.freeze({ key: "damagePercent", label: "Dano no ataque" }),
  Object.freeze({ key: "marchPercent", label: "Velocidade de marcha" }),
]);

export function formatPercent(value) {
  return "+" + Number(value || 0).toFixed(2).replace(".", ",") + "%";
}

export function bonusLines(bonusSet) {
  return BONUS_LINES.map(({ key, label }) => Object.freeze({
    key,
    label,
    value: Number(bonusSet?.[key] || 0),
    text: `${label} ${formatPercent(bonusSet?.[key])}`,
  }));
}

export function factionById(id) {
  return FACTION_CITY_STYLES.find((style) => style.id === id) || null;
}

export function factionIndex(id) {
  const index = FACTION_CITY_STYLES.findIndex((style) => style.id === id);
  return index >= 0 ? index : 0;
}

export function stepFaction(currentId, delta) {
  const total = FACTION_CITY_STYLES.length;
  const next = ((factionIndex(currentId) + Number(delta || 0)) % total + total) % total;
  return FACTION_CITY_STYLES[next];
}

export function validateFactionStyles(styles = FACTION_CITY_STYLES) {
  const violations = [];
  const seen = new Set();
  const profiles = new Set();
  for (const style of styles) {
    if (!style.id || seen.has(style.id)) violations.push(`facção sem id único: ${style.id}`);
    seen.add(style.id);
    if (!/^\/assets\/[a-z0-9/_-]+\.webp$/.test(style.art || "")) violations.push(`arte fora do padrão oficial em ${style.id}`);
    if (!style.crest || !style.description || !style.priceLabel) violations.push(`facção incompleta: ${style.id}`);
    if (!Number.isInteger(style.priceDiamonds) || style.priceDiamonds < 0 || style.priceDiamonds > 12000) {
      violations.push(`preço fora da faixa valorizada em ${style.id}: ${style.priceDiamonds}`);
    }
    for (const { key } of BONUS_LINES) {
      const value = Number(style.bonuses?.[key]);
      if (!Number.isFinite(value) || value < 0 || value > FACTION_BONUS_CAPS[key]) {
        violations.push(`bônus fora do teto em ${style.id}: ${key}=${style.bonuses?.[key]}`);
      }
    }
    const profile = BONUS_LINES.map(({ key }) => style.bonuses[key]).join("/");
    if (profiles.has(profile)) violations.push(`perfil de bônus repetido: ${style.id}`);
    profiles.add(profile);
  }
  if (styles.filter((style) => style.priceDiamonds === 0).length !== 1) {
    violations.push("exatamente um estilo inicial gratuito");
  }
  return violations;
}
