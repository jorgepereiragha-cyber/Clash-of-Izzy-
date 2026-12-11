// Vitrine VIP dourada — Clash of Izzy Oficial.
// Apresentação somente: nenhuma compra, nenhum poder aplicado pelo cliente.
// Pix/VIP/cobrança seguem desligados até os gates; preços são proposta
// rotulada e itens "proposta" nunca aparecem como poder do servidor.
// A view vem de GET /api/vip-showcase (somente leitura); o catálogo do
// servidor nunca é asset público do navegador.

export const VIP_BANNER_ART = "/assets/art/izzy-banner-loja-vip-herois.webp";

// Retrato pintado oficial por chave do catálogo VIP. Herói sem entrada aqui
// e sem `portrait` no catálogo mostra placa "Retrato em produção" — nunca
// arte de outro herói.
export const VIP_HERO_ART = Object.freeze({
  merlin_arquimago: "/assets/art/heroes/izzy-meridran-astrolume.webp",
  genghis_khan: "/assets/art/heroes/izzy-kharzun-ventobravo.webp",
  rei_artur: "/assets/art/heroes/izzy-arthelion-aurendal.webp",
  joana_darc: "/assets/art/heroes/izzy-serah-valen.webp",
  sekhmet_crimson_lioness: "/assets/art/heroes/izzy-sekhmet.webp",
  horus_eternal_eye: "/assets/art/heroes/izzy-horus.webp",
  isis_eternal_wings: "/assets/art/heroes/izzy-isis.webp",
  anubis_duat: "/assets/art/heroes/izzy-anubis.webp",
  eldoria_gold_41: "/assets/art/heroes/izzy-tyren.webp",
  eldoria_gold_47: "/assets/art/heroes/izzy-saryndra.webp",
  eldoria_gold_39: "/assets/art/heroes/izzy-vhaldrin.webp",
  eldoria_gold_45: "/assets/art/heroes/izzy-fenrion.webp",
  eldoria_gold_37: "/assets/art/heroes/izzy-aurelion-auriforte.webp",
  eldoria_gold_43: "/assets/art/heroes/izzy-caldor-lendaurora.webp",
  eldoria_gold_38: "/assets/art/heroes/izzy-zerya-coroasolar.webp",
  eldoria_gold_44: "/assets/art/heroes/izzy-lysandra-coronalume.webp",
  amun_ra_solar: "/assets/art/heroes/izzy-amon-ra.webp",
  eldoria_purple_28: "/assets/art/heroes/izzy-eldrin-setearcos.webp",
  eldoria_purple_36: "/assets/art/heroes/izzy-thalia-neromanto.webp",
  eldoria_gold_40: "/assets/art/heroes/izzy-iskaria-alvorada.webp",
  eldoria_gold_42: "/assets/art/heroes/izzy-maeritha-fenixmar.webp",
  eldoria_gold_46: "/assets/art/heroes/izzy-orarya-tronoalto.webp",
  eldoria_purple_29: "/assets/art/heroes/izzy-aelira-valnox.webp",
  eldoria_purple_34: "/assets/art/heroes/izzy-keldra-pratoceu.webp",
});

export const VIP_DRAGON_ART = Object.freeze({
  storm_rune: "/assets/art/dragons/izzy-dragao-furia-runica.webp",
  jade_guardian: "/assets/art/dragons/izzy-dragao-guardiao-esmeralda.webp",
  abyss_wing: "/assets/art/dragons/izzy-dragao-asa-do-abismo.webp",
  sun_ascendant: "/assets/art/dragons/izzy-dragao-ascendente-solar.webp",
  astral_aegis: "/assets/art/dragons/izzy-dragao-egide-astral.webp",
  imperial_drake: "/assets/art/dragons/izzy-dragao-da-coroa.webp",
});


// Arte pintada dos pacotes VIP de dragões (Jorge, 10/12/2026): vitrine
// somente leitura, preço proposta e bônus desenhados sem poder aplicado.
export const VIP_DRAGON_PACK_ART = Object.freeze({
  dragon_pack_dourado_castelo: "/assets/art/dragons/izzy-dragao-vip-dourado-castelo.webp",
  dragon_pack_celestial_branco: "/assets/art/dragons/izzy-dragao-vip-celestial-branco.webp",
  dragon_pack_vulcanico_lava: "/assets/art/dragons/izzy-dragao-vip-vulcanico-lava.webp",
  dragon_pack_cristal_esmeralda: "/assets/art/dragons/izzy-dragao-vip-cristal-esmeralda.webp",
  dragon_pack_neon: "/assets/art/dragons/izzy-dragao-vip-neon.webp",
  dragon_pack_azul_mares: "/assets/art/dragons/izzy-dragao-vip-azul-mares.webp",
  dragon_pack_areias: "/assets/art/dragons/izzy-dragao-vip-areias.webp",
});

// Skins de castelo VIP com arte pintada própria enviada por Jorge,
// recorte limpo sem texto embutido. Vitrine somente leitura.
export const VIP_CASTLE_ART = Object.freeze({
  castle_skin_solar: "/assets/art/castle/izzy-castelo-solar-aurendal.webp",
  castle_skin_obsidian: "/assets/art/castle/izzy-castelo-obsidiana-duat.webp",
  castle_skin_throne: "/assets/art/castle/izzy-castelo-trono-apocaliptico.webp",
  castle_skin_sovereign: "/assets/art/castle/izzy-castelo-soberano-alebrije.webp",
  castle_skin_guardiao_alado: "/assets/art/castle/izzy-castelo-guardiao-alado-vip.webp",
  castle_skin_sol_nascente: "/assets/art/castle/izzy-castelo-sol-nascente.webp",
  castle_skin_cacador_ancestral: "/assets/art/castle/izzy-castelo-cacador-ancestral.webp",
  castle_skin_julgamento_eterno: "/assets/art/castle/izzy-castelo-julgamento-eterno.webp",
  castle_skin_abismo_violeta: "/assets/art/castle/izzy-castelo-abismo-violeta.webp",
  castle_skin_tempestade_celeste: "/assets/art/castle/izzy-castelo-tempestade-celeste.webp",
});

// Arte pintada das peças douradas por slot (conjunto lendário real). Arma
// dourada da vitrine é lâmina e não tem arte própria: usa ícone, sem fingir
// o martelo lendário como se fosse ela.
// Skin VIP de fera com arte própria enviada por Jorge: full-bleed na vitrine
// somente leitura, preço proposta e bônus desenhados sem poder aplicado.
export const VIP_BEAST_ART = Object.freeze({
  beast_skin_pantera_alada: "/assets/art/pets/izzy-pantera-alada-vip.webp",
  beast_skin_fera_juizo: "/assets/art/pets/izzy-fera-juizo-vip.webp",
  beast_skin_fera_juizo_sombria: "/assets/art/pets/izzy-fera-juizo-sombria-vip.webp",
  beast_skin_guardiao_blindado: "/assets/art/pets/izzy-guardiao-blindado-vip.webp",
  beast_skin_pantera_alada_blindada: "/assets/art/pets/izzy-pantera-alada-blindada-vip.webp",
});

// Kits Soberano com arte pintada própria enviada por Jorge: conjuntos
// completos de armadura do Lorde, vitrine somente leitura.
export const VIP_SOVEREIGN_KIT_ART = Object.freeze({
  sovereign_kit_diamante: "/assets/art/equipment/izzy-kit-soberano-diamante-vip.webp",
  sovereign_kit_ouro: "/assets/art/equipment/izzy-kit-soberano-ouro-vip.webp",
  sovereign_kit_roxo: "/assets/art/equipment/izzy-kit-soberano-roxo-vip.webp",
  sovereign_kit_prata: "/assets/art/equipment/izzy-kit-soberano-prata-vip.webp",
});

// Equipamentos Épicos por peça (artes pintadas do Jorge): roxo da vitrine e
// seção própria do conjunto épico completo.
export const VIP_EPIC_EQUIPMENT_ART = Object.freeze({
  epic_arma: "/assets/art/equipment/izzy-epico-arma.webp",
  epic_elmo: "/assets/art/equipment/izzy-epico-elmo.webp",
  epic_armadura: "/assets/art/equipment/izzy-epico-armadura.webp",
  epic_botas: "/assets/art/equipment/izzy-epico-botas.webp",
  epic_luvas: "/assets/art/equipment/izzy-epico-luvas.webp",
  epic_amuleto: "/assets/art/equipment/izzy-epico-amuleto.webp",
  epic_anel: "/assets/art/equipment/izzy-epico-anel.webp",
  epic_escudo: "/assets/art/equipment/izzy-epico-escudo.webp",
});

export const VIP_ABYSS_COLLECTION_ART = Object.freeze({
  abyss_amuleto_anel: "/assets/art/equipment/izzy-abismo-violeta-amuleto-anel-vip.webp",
  abyss_espadas: "/assets/art/equipment/izzy-abismo-violeta-espadas-vip.webp",
  abyss_armadura: "/assets/art/equipment/izzy-abismo-violeta-armadura-vip.webp",
  abyss_elmo_luvas: "/assets/art/equipment/izzy-abismo-violeta-elmo-luvas-vip.webp",
  abyss_escudo_botas: "/assets/art/equipment/izzy-abismo-violeta-escudo-botas-vip.webp",
  abyss_golem: "/assets/art/equipment/izzy-abismo-violeta-golem-vip.webp",
  abyss_hidra: "/assets/art/equipment/izzy-abismo-violeta-hidra-vip.webp",
  abyss_lobo_cinzas: "/assets/art/equipment/izzy-abismo-violeta-lobo-cinzas-vip.webp",
  abyss_cavaleiro: "/assets/art/equipment/izzy-abismo-violeta-cavaleiro-vip.webp",
  abyss_mago: "/assets/art/equipment/izzy-abismo-violeta-mago-vip.webp",
  abyss_rogue: "/assets/art/equipment/izzy-abismo-violeta-rogue-vip.webp",
  abyss_set_completo: "/assets/art/equipment/izzy-abismo-violeta-set-completo-vip.webp",
});

// Castelos Paladino Celestial P1–P7 SVIP: folha de sprites enviada por
// Jorge, recorte limpo sem título/rótulo. Referência principal visual da
// escada de Prestígio; skins VIP de castelo anteriores preservadas.
export const VIP_CELESTIAL_CASTLE_ART = Object.freeze({
  celestial_castelo_p1: "/assets/art/castle/izzy-castelo-celestial-p1.webp",
  celestial_castelo_p2: "/assets/art/castle/izzy-castelo-celestial-p2.webp",
  celestial_castelo_p3: "/assets/art/castle/izzy-castelo-celestial-p3.webp",
  celestial_castelo_p4: "/assets/art/castle/izzy-castelo-celestial-p4.webp",
  celestial_castelo_p5: "/assets/art/castle/izzy-castelo-celestial-p5.webp",
  celestial_castelo_p6: "/assets/art/castle/izzy-castelo-celestial-p6.webp",
  celestial_castelo_p7_svip: "/assets/art/castle/izzy-castelo-celestial-p7-svip.webp",
});


// Sobras da folha de edifícios pintados: skins VIP somente leitura.
export const VIP_BUILDING_SKIN_ART = Object.freeze({
  edificio_castelo_bandeiras: "/assets/art/buildings/izzy-edificio-castelo-bandeiras-vip.webp",
  edificio_muralha_balista: "/assets/art/buildings/izzy-edificio-muralha-balista-vip.webp",
});

// Ampulhetas de aceleração pintadas (Jorge, 11/12/2026): selo próprio em
// português sobre o texto embutido; 8h/24h itens reais, 12h/3 dias proposta.
export const VIP_SPEEDUP_ART = Object.freeze({
  acc_8h: "/assets/art/items/izzy-aceleracao-8h.webp",
  acc_12h: "/assets/art/items/izzy-aceleracao-12h.webp",
  acc_1d: "/assets/art/items/izzy-aceleracao-24h.webp",
  acc_3d: "/assets/art/items/izzy-aceleracao-3d.webp",
});

// Aceleradores de Marcha pintados (Jorge, 11/12/2026): folha 2x2 sem
// texto, recorte limpo; evolução do item Marcha, vitrine somente leitura.
export const VIP_MARCH_ACCELERATOR_ART = Object.freeze({
  acelerador_marcha_1: "/assets/art/items/izzy-acelerador-marcha-1.webp",
  acelerador_marcha_2: "/assets/art/items/izzy-acelerador-marcha-2.webp",
  acelerador_marcha_3: "/assets/art/items/izzy-acelerador-marcha-3.webp",
  acelerador_marcha_supremo: "/assets/art/items/izzy-acelerador-marcha-supremo.webp",
});

// Baús de Diamantes e de Ouro pintados (Jorge, 11/12/2026): recorte limpo
// sem moldura nem rótulo; arte oficial das moedas, vitrine somente leitura.
export const VIP_TREASURE_CHEST_ART = Object.freeze({
  bau_diamantes: "/assets/art/items/izzy-bau-diamantes.webp",
  bau_ouro: "/assets/art/items/izzy-bau-ouro.webp",
});

// Itens de evolução de tropas pintados (Jorge, 11/12/2026): folha 2×2
// sem texto, recorte limpo; vitrine somente leitura até os gates.
export const VIP_KINGDOM_ITEM_ART = Object.freeze({
  item_recursos: "/assets/art/items/izzy-item-recursos.webp",
  item_escudo: "/assets/art/items/izzy-item-escudo.webp",
  item_teleporte: "/assets/art/items/izzy-item-teleporte.webp",
  item_reconhecimento: "/assets/art/items/izzy-item-reconhecimento.webp",
  item_ataque: "/assets/art/items/izzy-item-ataque.webp",
  item_defesa: "/assets/art/items/izzy-item-defesa.webp",
  item_expansao: "/assets/art/items/izzy-item-expansao.webp",
  item_vip: "/assets/art/items/izzy-item-vip.webp",
  item_chave_bau: "/assets/art/items/izzy-item-chave-bau.webp",
  item_construtor: "/assets/art/items/izzy-item-construtor.webp",
  item_exp_heroi: "/assets/art/items/izzy-item-exp-heroi.webp",
  item_moedas_ouro: "/assets/art/items/izzy-item-moedas-ouro.webp",
  item_acel_pesquisa: "/assets/art/items/izzy-item-acel-pesquisa.webp",
  item_acel_treino: "/assets/art/items/izzy-item-acel-treino.webp",
  item_acel_cura: "/assets/art/items/izzy-item-acel-cura.webp",
});

export const VIP_TROOP_EVOLUTION_ART = Object.freeze({
  pergaminho_evolucao: "/assets/art/items/izzy-item-pergaminho-evolucao.webp",
  insignia_elite: "/assets/art/items/izzy-item-insignia-elite.webp",
  cristal_guerra: "/assets/art/items/izzy-item-cristal-guerra.webp",
  estandarte_promocao: "/assets/art/items/izzy-item-estandarte-promocao.webp",
});

// Folha da aliança pintada (Jorge, 11/12/2026): 2×2 sem texto, recorte
// limpo; vitrine somente leitura até os gates.
export const VIP_ALLIANCE_ART = Object.freeze({
  forte_alianca: "/assets/art/items/izzy-alianca-forte.webp",
  brasao_guerra_alianca: "/assets/art/items/izzy-alianca-brasao-guerra.webp",
  estandarte_alianca: "/assets/art/items/izzy-alianca-estandarte.webp",
  torre_vigia_alianca: "/assets/art/items/izzy-alianca-torre-vigia.webp",
});

// Prêmios de monstro pintados (Jorge, 11/12/2026): 2×2 sem texto, recorte
// limpo; vitrine somente leitura até os gates.
export const VIP_MONSTER_PRIZE_ART = Object.freeze({
  trofeu_cacada: "/assets/art/items/izzy-premio-monstro-trofeu.webp",
  presa_chefe: "/assets/art/items/izzy-premio-monstro-presa.webp",
  escama_dragao: "/assets/art/items/izzy-premio-monstro-escama.webp",
  bau_cacada: "/assets/art/items/izzy-premio-monstro-bau.webp",
});

export const VIP_THRONE_ART = Object.freeze({
  trono_imperial: "/assets/art/items/izzy-trono-imperial.webp",
  coroa_soberano: "/assets/art/items/izzy-trono-coroa-soberano.webp",
  cetro_real: "/assets/art/items/izzy-trono-cetro-real.webp",
  salao_trono: "/assets/art/items/izzy-trono-salao.webp",
});

// Conjuntos de trono Gelo e Dragão (Jorge, 11/12/2026): recorte limpo sem
// duplicar o Imperial; vitrine somente leitura até os gates.
export const VIP_THRONE_SET_ART = Object.freeze({
  trono_gelo: "/assets/art/items/izzy-trono-gelo.webp",
  coroa_gelo: "/assets/art/items/izzy-trono-gelo-coroa.webp",
  cetro_gelo: "/assets/art/items/izzy-trono-gelo-cetro.webp",
  salao_gelo: "/assets/art/items/izzy-trono-gelo-salao.webp",
  trono_dragao_sombrio: "/assets/art/items/izzy-trono-dragao.webp",
  coroa_dragao: "/assets/art/items/izzy-trono-dragao-coroa.webp",
  cetro_dragao: "/assets/art/items/izzy-trono-dragao-cetro.webp",
  salao_dragao: "/assets/art/items/izzy-trono-dragao-salao.webp",
});

// Folha de Natal pintada (Jorge, 11/12/2026): 2x2 com rotulos removidos
// no recorte; evento desligado, vitrine somente leitura ate os gates.
export const VIP_CHRISTMAS_ART = Object.freeze({
  arvore_eldoria: "/assets/art/items/izzy-natal-arvore-real.webp",
  presente_real: "/assets/art/items/izzy-natal-presente-real.webp",
  rena_guerra: "/assets/art/items/izzy-natal-rena-guerra.webp",
  castelo_nevado: "/assets/art/items/izzy-natal-castelo-nevado.webp",
});

export const VIP_EPIC_SLOT_ART = Object.freeze({
  weapon: VIP_EPIC_EQUIPMENT_ART.epic_arma,
  helmet: VIP_EPIC_EQUIPMENT_ART.epic_elmo,
  armor: VIP_EPIC_EQUIPMENT_ART.epic_armadura,
  boots: VIP_EPIC_EQUIPMENT_ART.epic_botas,
  accessory: VIP_EPIC_EQUIPMENT_ART.epic_amuleto,
});

export const VIP_EQUIPMENT_ART = Object.freeze({
  helmet: "/assets/art/equipment/izzy-coroa-real.webp",
  armor: "/assets/art/equipment/izzy-egide-asgard.webp",
  boots: "/assets/art/equipment/izzy-grevas-valquiria.webp",
  accessory: "/assets/art/equipment/izzy-talisma-valquirias.webp",
});

export const VIP_SLOT_ICONS = Object.freeze({
  weapon: "medal",
  helmet: "crest",
  armor: "shield",
  boots: "speedup",
  accessory: "crystal",
  fragmentos: "fragment",
});

export const VIP_SLOT_LABELS = Object.freeze({
  weapon: "Arma",
  helmet: "Capacete",
  armor: "Armadura",
  boots: "Botas",
  accessory: "Acessório",
  fragmentos: "Fragmentos",
});

export const VIP_RARITY_LABELS = Object.freeze({
  gold: "Dourado · Lendário",
  purple: "Roxo · Épico",
  blue: "Azul · Raro",
  dourado: "Dourado · Lendário",
  roxo: "Roxo · Épico",
  azul: "Azul · Raro",
  verde: "Verde · Comum",
});

// Espelho de castle-vip.js (módulo do servidor, fora dos assets servidos):
// Prestígio P1–P7 real, custo em Diamantes e bônus % por nível. A trava
// anti-divergência fica em tests/vip-vitrine-ouro.test.js.
export const PRESTIGE_LADDER = Object.freeze(
  [1000, 2500, 5000, 10000, 20000, 40000, 80000].map((gemCost, index) => {
    const level = index + 1;
    return Object.freeze({
      level,
      gemCost,
      productionPercent: level * 10,
      attackPercent: Number((level * 0.5).toFixed(2)),
      defensePercent: level,
    });
  }),
);

const fmt = (value) => Number(value || 0).toLocaleString("pt-BR");
export const formatPercent = (value) =>
  "+" + Number(value || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";

export function heroArt(hero) {
  return VIP_HERO_ART[hero?.key] || hero?.portrait || null;
}

export function priceLabel(item) {
  if (item?.price?.currency === "ouro") return fmt(item.price.amount) + " de Ouro · proposta";
  if (item?.price?.currency === "diamante") return fmt(item.price.amount) + " Diamantes · proposta";
  if (item?.gemPrice != null) return fmt(item.gemPrice) + " Diamantes · proposta";
  if (item?.brlPrice != null) return "Pacote Master · vendas desligadas";
  return "Preço em produção";
}

export function sourceLabel(item) {
  return item?.source === "real" ? "Catálogo real do jogo" : "Proposta · aguardando homologação";
}

export function thresholdLines(set) {
  const names = {
    attackPercent: "ATQ",
    defensePercent: "DEF",
    healthPercent: "Vida",
    criticalChancePercent: "Crítico",
  };
  return (set?.thresholds || []).map((threshold) => ({
    pieces: threshold.pieces,
    label: threshold.label,
    bonuses: Object.entries(threshold.bonuses || {})
      .map(([key, value]) => (names[key] || key) + " " + formatPercent(value))
      .join(" · "),
  }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function artFigure(src, alt, className, fallbackText) {
  const figure = el("figure", "vip-art " + (className || ""));
  if (src) {
    const img = document.createElement("img");
    img.src = src;
    img.alt = alt;
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      img.remove();
      figure.append(el("span", "vip-art-fallback", fallbackText || "Arte em produção"));
    }, { once: true });
    figure.append(img);
  } else {
    figure.append(el("span", "vip-art-fallback", fallbackText || "Arte em produção"));
  }
  return figure;
}

function chip(text, className) {
  return el("span", "vip-chip " + (className || ""), text);
}

function showcaseCard(rarityKey) {
  const card = el("article", "vip-card vip-rarity-" + (rarityKey || "gold"));
  return card;
}

function cardFooter(item) {
  const footer = el("div", "vip-card-footer");
  footer.append(
    el("strong", "vip-price", priceLabel(item)),
    chip("Vitrine · vendas desligadas", "vip-chip-locked"),
  );
  return footer;
}

function section(root, id, title, subtitle) {
  const wrap = el("section", "vip-block");
  wrap.id = id;
  const heading = el("div", "vip-block-heading");
  heading.append(el("h3", "", title), el("p", "", subtitle));
  const grid = el("div", "vip-grid");
  wrap.append(heading, grid);
  root.append(wrap);
  return grid;
}

export function renderVipShowcase(root, view) {
  if (!root || !view || view.purchaseAvailable !== false) return false;
  root.replaceChildren();
  root.classList.add("vip-showcase");

  const banner = el("div", "vip-banner");
  banner.append(artFigure(VIP_BANNER_ART, "Loja VIP · Clash of Izzy Oficial", "vip-banner-art"));
  const bannerText = el("div", "vip-banner-text");
  bannerText.append(
    el("h3", "", "Loja VIP · Clash of Izzy Oficial"),
    el("p", "", "Heróis, equipamentos, castelos e dragões VIP com bônus % claros e preço em Diamantes. Vitrine somente leitura: Pix, VIP e cobrança seguem desligados até os gates de lançamento."),
    chip(view.purchaseAvailable ? "Vendas ativas" : "Vendas desligadas · sem botão de compra", "vip-chip-locked"),
  );
  banner.append(bannerText);
  root.append(banner);

  const tiers = section(root, "vip-tiers", "Níveis VIP", "Pontos acumulados, caminho gratuito e benefícios de conveniência — nunca vitória automática.");
  for (const tier of view.tiers) {
    const card = showcaseCard("gold");
    const perks = view.perks.find((entry) => entry.level === tier.level)?.perks || [];
    card.append(
      chip("VIP " + tier.level, "vip-chip-tier"),
      el("h4", "", tier.name),
      el("p", "vip-bonus", fmt(tier.cumulativePointsRequired) + " pontos acumulados"),
      el("p", "", perks.join(" · ") || "Benefícios em produção"),
      el("p", "vip-note", "Caminho gratuito: cerca de " + fmt(view.freePath.estimatedPointsPerDay) + " pontos/dia · proposta"),
    );
    tiers.append(card);
  }

  const heroes = section(root, "vip-heroes", "Heróis VIP", view.counts.heroes + " heróis · poder da habilidade, fragmentos e preço em Diamantes. Proposta rotulada, sem poder inventado.");
  for (const hero of view.heroes) {
    const card = showcaseCard(hero.rarity);
    const art = heroArt(hero);
    card.append(artFigure(art, hero.name + " · Clash of Izzy Oficial", "vip-hero-art", "Retrato em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + hero.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[hero.rarity] || hero.rarity, "vip-chip-rarity"),
      el("h4", "", hero.name),
      el("p", "vip-title", hero.title + " · " + hero.pantheon),
      el("p", "vip-bonus", "Poder ×" + Number(hero.skillPower).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) + " · " + hero.skill),
      el("p", "", "Vida " + fmt(hero.stats.hp) + " · ATQ " + fmt(hero.stats.attack) + " · DEF " + fmt(hero.stats.defense) + " · Vel. " + fmt(hero.stats.speed)),
      el("p", "", fmt(hero.fragmentsToSummon) + " fragmentos para invocar"),
      el("p", "vip-note", sourceLabel(hero)),
      cardFooter(hero),
    );
    card.append(body);
    heroes.append(card);
  }

  const equipment = section(root, "vip-equipment", "Equipamentos VIP", view.counts.equipment + " peças em 4 raridades · bônus % por peça e de conjunto, dentro dos tetos reais.");
  for (const item of view.equipment) {
    const card = showcaseCard(item.rarity);
    const art = item.rarity === "dourado" ? VIP_EQUIPMENT_ART[item.slot] : item.rarity === "roxo" ? VIP_EPIC_SLOT_ART[item.slot] : null;
    if (art) {
      card.append(artFigure(art, item.name + " · Clash of Izzy Oficial", "vip-equipment-art"));
    } else {
      const figure = el("figure", "vip-art vip-equipment-art vip-icon-plate");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("aria-hidden", "true");
      const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
      use.setAttribute("href", "/assets/art/items/icons.svg#" + (VIP_SLOT_ICONS[item.slot] || "fragment"));
      svg.append(use);
      figure.append(svg);
      card.append(figure);
    }
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", (VIP_SLOT_LABELS[item.slot] || item.slot) + " · Conjunto " + item.set),
      el("p", "vip-bonus", item.bonus),
      el("p", "", item.setBonus),
      el("p", "vip-note", "Requer: " + item.requiresItem + " · " + sourceLabel(item)),
      cardFooter(item),
    );
    card.append(body);
    equipment.append(card);
  }

  const castles = section(root, "vip-castles", "Castelos VIP", "Skins de castelo somente visuais, com arte pintada própria e preço em Diamantes como proposta.");
  for (const skin of view.castleSkins) {
    const card = showcaseCard("gold");
    card.append(artFigure(VIP_CASTLE_ART[skin.id], skin.name + " · Clash of Izzy Oficial", "vip-castle-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + skin.vipTier, "vip-chip-tier"),
      chip("Prestígio P" + skin.prestigeRequired + "+", "vip-chip-rarity"),
      el("h4", "", skin.name),
      el("p", "vip-bonus", "Bônus: somente visual · ATQ +0,00% · DEF +0,00% · Vida +0,00%"),
      el("p", "", skin.unlocks),
      el("p", "vip-note", "Arte pintada própria · " + sourceLabel(skin)),
      cardFooter(skin),
    );
    card.append(body);
    castles.append(card);
  }

  const beasts = section(root, "vip-beast-skins", "Skins VIP de fera", "Arte própria full-bleed · preço em Diamantes como proposta · bônus % desenhados dentro dos tetos reais, sem poder aplicado até os gates.");
  for (const skin of view.beastSkins || []) {
    const card = showcaseCard(skin.rarity);
    card.append(artFigure(VIP_BEAST_ART[skin.id], skin.name + " · Clash of Izzy Oficial", "vip-beast-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + skin.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[skin.rarity] || skin.rarity, "vip-chip-rarity"),
      el("h4", "", skin.name),
      el("p", "vip-title", skin.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(skin.bonuses.attackPercent) + " · DEF " + formatPercent(skin.bonuses.defensePercent) + " · Vida " + formatPercent(skin.bonuses.healthPercent) + " · Crítico " + formatPercent(skin.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", skin.unlocks),
      el("p", "vip-note", sourceLabel(skin) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(skin),
    );
    card.append(body);
    beasts.append(card);
  }

  const sovereignKits = section(root, "vip-sovereign-kits", "Kits Soberano VIP", "Conjuntos completos de armadura do Lorde com arte pintada própria · preço em Diamantes como proposta · bônus % desenhados dentro dos tetos reais, sem poder aplicado até os gates.");
  for (const kit of view.sovereignKits || []) {
    const card = showcaseCard(kit.rarity);
    card.append(artFigure(VIP_SOVEREIGN_KIT_ART[kit.id], kit.name + " · Clash of Izzy Oficial", "vip-kit-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + kit.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[kit.rarity] || kit.rarity, "vip-chip-rarity"),
      el("h4", "", kit.name),
      el("p", "vip-title", kit.title),
      el("p", "", kit.pieces.join(" · ")),
      el("p", "vip-bonus", "ATQ " + formatPercent(kit.bonuses.attackPercent) + " · DEF " + formatPercent(kit.bonuses.defensePercent) + " · Vida " + formatPercent(kit.bonuses.healthPercent) + " · Crítico " + formatPercent(kit.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", kit.unlocks),
      el("p", "vip-note", sourceLabel(kit) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(kit),
    );
    card.append(body);
    sovereignKits.append(card);
  }


  const epicEquipment = section(root, "vip-epic-equipment", "Equipamentos Épicos", "Conjunto roxo completo por peça, com arte pintada própria · preço em Diamantes como proposta · bônus % desenhados dentro dos tetos reais, sem poder aplicado até os gates.");
  for (const item of view.epicEquipment || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_EPIC_EQUIPMENT_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-epic-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Crítico " + formatPercent(item.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    epicEquipment.append(card);
  }

  const abyssCollection = section(root, "vip-abyss-collection", "Coleção Abismo Violeta VIP", "Equipamentos, skins de personagem e variantes de monstro com arte pintada própria · preço em Diamantes como proposta · bônus % desenhados dentro dos tetos reais, sem poder aplicado até os gates.");
  for (const item of view.abyssCollection || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_ABYSS_COLLECTION_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-abyss-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Crítico " + formatPercent(item.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    abyssCollection.append(card);
  }

  const celestial = section(root, "vip-celestial-paladin", "Paladino Celestial de Eldoria", "Castelos P1–P7 SVIP com arte pintada recortada da folha oficial, referência principal visual do Prestígio · asas T1–T7 com arte pintada recortada da folha oficial, as mais bonitas no topo SVIP · bônus % normalizados aos tetos reais, sem poder aplicado até os gates.");
  for (const item of view.celestialPaladin || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_CELESTIAL_CASTLE_ART[item.id] || null, item.name + " · Clash of Izzy Oficial", "vip-celestial-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(item.tier, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Marcha " + formatPercent(item.bonuses.marchSpeedPercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    celestial.append(card);
  }


  const buildingSkins = section(root, "vip-building-skins", "Skins de edifício VIP", "Sobras da folha de edifícios pintados com arte própria · preço em Diamantes como proposta · bônus % desenhados dentro dos tetos reais, sem poder aplicado até os gates.");
  for (const item of view.buildingSkins || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_BUILDING_SKIN_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-celestial-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Crítico " + formatPercent(item.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    buildingSkins.append(card);
  }

  const wingCollection = section(root, "vip-wing-collection", "Coleção de Asas VIP", "Restante da folha oficial de asas de Eldoria: bronze, prata, ouro, dragão, fênix, celestial e estandartes · bônus % dentro dos tetos reais, sem poder aplicado e sem botão de compra até os gates.");
  for (const item of view.wingCollection || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(item.art || null, item.name + " · Clash of Izzy Oficial", "vip-celestial-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · Marcha " + formatPercent(item.bonuses.marchSpeedPercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    wingCollection.append(card);
  }

  const speedups = section(root, "vip-speedups", "Ampulhetas de Aceleração", "Arte pintada própria com selo em português · 8h e 24h são itens reais do servidor, 12h e 3 dias proposta rotulada · preço em Diamantes como proposta, sem uso nem cobrança até os gates.");
  for (const item of view.speedups || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_SPEEDUP_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-speedup-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.durationLabel, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "Reduz " + item.durationLabel + " de fila" + (item.source === "real" ? " pelo sistema existente" : " · desenhado, aguardando homologação")),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    speedups.append(card);
  }

  const marchAccelerators = section(root, "vip-march-accelerators", "Aceleradores de Marcha", "Arte pintada própria · evolução em 4 níveis do item Marcha, bônus desenhado até o teto real de +0,80% e preço em Diamantes como proposta · sem uso, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.marchAccelerators || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_MARCH_ACCELERATOR_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-speedup-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "Marcha " + formatPercent(item.bonuses.marchSpeedPercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    marchAccelerators.append(card);
  }

  const treasureChests = section(root, "vip-treasure-chests", "Baús de Tesouro", "Arte oficial dos Diamantes e do Ouro · quantidade fixa definida pelo servidor, economia valorizada e escassa · sem ouro ilimitado, sem concessão nem cobrança até os gates.");
  for (const item of view.treasureChests || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_TREASURE_CHEST_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    const footer = el("div", "vip-card-footer");
    footer.append(
      el("strong", "vip-price", "Sem cobrança · vitrine"),
      chip("Vitrine · vendas desligadas", "vip-chip-locked"),
    );
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", item.amountLabel),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      footer,
    );
    card.append(body);
    treasureChests.append(card);
  }

  const troopEvolutionItems = section(root, "vip-troop-evolution-items", "Itens de Evolução de Tropas", "Arte pintada própria · itens desenhados para a evolução T1–T19, preço em Diamantes como proposta · sem uso, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.troopEvolutionItems || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_TROOP_EVOLUTION_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", item.effectLabel + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    troopEvolutionItems.append(card);
  }


  const allianceItems = section(root, "vip-alliance-items", "Forte e Símbolos da Aliança", "Arte pintada própria · forte, brasão, estandarte e torre desenhados para a aliança e o território, bônus % dentro dos tetos reais e preço em Diamantes como proposta · sem uso, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.allianceItems || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_ALLIANCE_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Crítico " + formatPercent(item.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    allianceItems.append(card);
  }

  const monsterPrizes = section(root, "vip-monster-prizes", "Prêmios de Monstro", "Arte pintada própria · troféu, presa, escama e baú desenhados para monstros e chefes do mapa, recompensa aguardando homologação e preço em Diamantes como proposta · sem uso, sem saque, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.monsterPrizes || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_MONSTER_PRIZE_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", item.effectLabel + " · recompensa aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    monsterPrizes.append(card);
  }

  const throneItems = section(root, "vip-throne-items", "Trono Imperial", "Arte pintada própria · trono, coroa, cetro e salão desenhados para o Lorde, bônus % dentro dos tetos reais e preço em Diamantes como proposta · sem uso, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.throneItems || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_THRONE_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Crítico " + formatPercent(item.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    throneItems.append(card);
  }

  const throneSetItems = section(root, "vip-throne-set-items", "Conjuntos do Trono VIP", "Arte pintada própria · conjuntos de Gelo e do Dragão Sombrio com trono, coroa, cetro e salão desenhados para o Lorde, bônus % dentro dos tetos reais e preço em Diamantes como proposta · sem uso, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.throneSetItems || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_THRONE_SET_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Crítico " + formatPercent(item.bonuses.criticalChancePercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    throneSetItems.append(card);
  }


  const christmasItems = section(root, "vip-christmas-items", "Natal do Reino", "Arte pintada própria · árvore, presente, rena e castelo nevado desenhados para o evento de Natal, bônus % nos tetos reais e preço em Diamantes como proposta · evento preparado e desligado: ativa automaticamente só na janela de 18/12/2026 a 01/01/2027 com a flag ligada pelo fluxo protegido · sem uso, sem poder aplicado e sem cobrança até os gates.");
  for (const item of view.christmasItems || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_CHRISTMAS_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-treasure-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Marcha " + formatPercent(item.bonuses.marchSpeedPercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.effectLabel + " · " + item.unlocks),
      el("p", "vip-note", sourceLabel(item) + " · evento desligado · sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    christmasItems.append(card);
  }

  const kingdomItems = section(root, "vip-kingdom-items", "Itens do Reino VIP", "Recursos, escudo, teleporte, marcha, batalha, VIP, baú, ouro e acelerações com arte pintada própria · preço em Diamantes como proposta · % permanentes nos tetos reais e Ataque/Defesa como bônus temporário de 1 hora não acumulável, economia valorizada, sem uso nem cobrança até os gates.");
  for (const item of view.kingdomItems || []) {
    const card = showcaseCard(item.rarity);
    card.append(artFigure(VIP_KINGDOM_ITEM_ART[item.id], item.name + " · Clash of Izzy Oficial", "vip-celestial-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + item.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[item.rarity] || item.rarity, "vip-chip-rarity"),
      chip(item.category, "vip-chip-rarity"),
      el("h4", "", item.name),
      el("p", "vip-title", item.title),
      el("p", "vip-bonus", item.temporaryBonus
        ? (item.temporaryBonus.attackPercent ? "ATQ +" + item.temporaryBonus.attackPercent + "%" : "DEF +" + item.temporaryBonus.defensePercent + "%") + " TEMPORÁRIO por " + item.temporaryBonus.durationHours + " hora, não acumulável · proposta, aguardando homologação do servidor"
        : "ATQ " + formatPercent(item.bonuses.attackPercent) + " · DEF " + formatPercent(item.bonuses.defensePercent) + " · Vida " + formatPercent(item.bonuses.healthPercent) + " · Marcha " + formatPercent(item.bonuses.marchSpeedPercent) + " · desenhado, aguardando homologação"),
      el("p", "", item.effect),
      el("p", "vip-note", sourceLabel(item) + " · sem uso, sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(item),
    );
    card.append(body);
    kingdomItems.append(card);
  }

  const prestige = section(root, "vip-prestige", "Prestígio do castelo P1–P7", "Progressão real do servidor após o castelo nível 30: custo em Diamantes e bônus % por nível.");
  for (const step of PRESTIGE_LADDER) {
    const card = showcaseCard(step.level >= 6 ? "gold" : step.level >= 4 ? "purple" : "blue");
    card.append(artFigure(VIP_CELESTIAL_CASTLE_ART[step.level === 7 ? "celestial_castelo_p7_svip" : "celestial_castelo_p" + step.level], "Castelo Prestígio " + step.level + " · Clash of Izzy Oficial", "vip-celestial-art", "Arte em produção"));
    card.append(
      chip("Prestígio P" + step.level, "vip-chip-tier"),
      el("h4", "", "Castelo Prestígio " + step.level),
      el("p", "vip-bonus", "Produção " + formatPercent(step.productionPercent) + " · ATQ " + formatPercent(step.attackPercent) + " · DEF " + formatPercent(step.defensePercent)),
      el("p", "", fmt(step.gemCost) + " Diamantes · progressão real do servidor"),
    );
    prestige.append(card);
  }

  const dragons = section(root, "vip-dragons", "Dragões VIP", "Arte pintada oficial · bônus % só do dragão equipado, dentro do teto real.");
  for (const dragon of view.dragons) {
    const card = showcaseCard(dragon.rarity);
    card.append(artFigure(VIP_DRAGON_ART[dragon.key], dragon.name + " · Clash of Izzy Oficial", "vip-dragon-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + dragon.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[dragon.rarity] || dragon.rarity, "vip-chip-rarity"),
      el("h4", "", dragon.name),
      el("p", "vip-title", dragon.element + " · " + dragon.skill),
      el("p", "vip-bonus", "ATQ " + formatPercent(dragon.attack) + " · DEF " + formatPercent(dragon.defense) + " quando equipado"),
      el("p", "vip-note", sourceLabel(dragon)),
      cardFooter(dragon),
    );
    card.append(body);
    dragons.append(card);
  }


  const dragonPacks = section(root, "vip-dragon-packs", "Pacotes VIP de dragões", "Arte pintada própria full-bleed · preço em Diamantes como proposta · bônus % desenhados dentro do teto real de 5,5%, sem poder aplicado até os gates.");
  for (const pack of view.dragonPacks || []) {
    const card = showcaseCard(pack.rarity);
    card.append(artFigure(VIP_DRAGON_PACK_ART[pack.id], pack.name + " · Clash of Izzy Oficial", "vip-dragon-art", "Arte em produção"));
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + pack.vipTier, "vip-chip-tier"),
      chip(VIP_RARITY_LABELS[pack.rarity] || pack.rarity, "vip-chip-rarity"),
      el("h4", "", pack.name),
      el("p", "vip-title", pack.element + " · " + pack.skill),
      el("p", "vip-bonus", "ATQ " + formatPercent(pack.attack) + " · DEF " + formatPercent(pack.defense) + " quando equipado · desenhado, aguardando homologação"),
      el("p", "", pack.unlocks),
      el("p", "vip-note", sourceLabel(pack) + " · sem poder aplicado e sem botão de compra até os gates"),
      cardFooter(pack),
    );
    card.append(body);
    dragonPacks.append(card);
  }

  const sets = section(root, "vip-skin-sets", "Conjuntos de panteão", "Peças com preço em Diamantes e bônus % de conjunto por marco, dentro dos tetos reais.");
  for (const set of view.skinSets) {
    const card = showcaseCard("purple");
    const body = el("div", "vip-card-body");
    body.append(
      chip("VIP " + set.vipTier, "vip-chip-tier"),
      el("h4", "", set.name),
      el("p", "vip-title", set.theme + " · " + set.pieces.length + " peças"),
    );
    for (const piece of set.pieces) {
      body.append(el("p", "", piece.name + " · " + fmt(piece.price) + " Diamantes · proposta"));
    }
    for (const line of thresholdLines(set)) {
      body.append(el("p", "vip-bonus", line.pieces + " peças · " + line.label + ": " + line.bonuses));
    }
    body.append(el("p", "vip-note", sourceLabel(set)), chip("Vitrine · vendas desligadas", "vip-chip-locked"));
    card.append(body);
    sets.append(card);
  }

  return true;
}
