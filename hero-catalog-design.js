// Heróis em desenho (não entram no catálogo jogável nem nas taxas de
// invocação). Este registro existe para que nenhum herói proposto fique
// fora do catálogo: todo herói do jogo está catalogado aqui ou em
// hero-catalog.js. Promover um herói daqui para o catálogo principal exige
// homologação na prévia isolada e atualização dos testes de contagem
// (77 templates / 82 identidades).
export const HERO_DESIGN_REGISTRY = Object.freeze({
  lumina_guardia_aurora: Object.freeze({
    key: "lumina_guardia_aurora",
    name: "Lúmina",
    title: "Guardiã da Aurora",
    rarity: "gold",
    type: "suporte",
    pantheon: "inverno",
    season: "Festa das Luzes de Inverno",
    status: "design",
    portrait_status: "em_producao",
    portrait_webp: null,
    stats: { hp: 3650, attack: 610, defense: 420, speed: 72 },
    skill: "Aurora da Guardiã",
    skillDesc: "Lúmina ergue a aurora sobre o reino: os aliados ganham um escudo de luz no início de cada batalha da Festa das Luzes.",
    skillPower: 5.2,
    // Multiplicador de referência do desenho (x5,2). Não é número de combate
    // homologado: a entrada no jogo depende da confirmação do HP do chefe
    // Senhor da Nevasca e da homologação da heroína na prévia isolada.
    source: "evento-natal (Festa das Luzes de Inverno, 18/12/2026–01/01/2027)",
    notes: "Heroína sazonal da Festa das Luzes de Inverno. Retrato pintado em produção; sem retrato, a ficha usa o símbolo SVG de reserva e o selo 'Retrato em produção'.",
  }),
});

export function getDesignHero(heroKey) {
  const key = String(heroKey || "");
  return Object.hasOwn(HERO_DESIGN_REGISTRY, key) ? HERO_DESIGN_REGISTRY[key] : null;
}
