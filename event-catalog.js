const EVENT_CATALOG = [
  {
    key: "angel_of_death",
    name: "Anjo da Morte",
    epithet: "O Ceifador do Fim",
    image: "/assets/art/events/angel-of-death-cinematic.webp",
    androidImage: "/assets/art/events/angel-eclipse.webp",
    androidImageAlt: "Anjo de armadura escura, asas abertas e foice, sobre um selo de pedra",
    fallbackImage: "/assets/art/events/angel-of-death.svg",
    imageAlt: "Ceifador alado diante de uma lua rubra",
    description: "Chefe mundial de fim de semana. O dano, as baixas e a classificação são calculados pelo Worker.",
    rewardMode: "actual",
    rewardText: "Prêmios reais por colocação: até 12.000 gemas e 500 Essências da Morte para o 1º lugar; a faixa após o 100º lugar prevê 100 gemas e 30 essências.",
    href: "#angel-event",
    action: "Abrir batalha"
  },
  {
    key: "valhalla",
    name: "Ascensão de Valhalla",
    epithet: "Temporada das Runas",
    image: "/assets/art/events/valhalla.svg",
    imageAlt: "Coroa rúnica dourada diante de montanhas e aurora",
    description: "Modo sazonal com Runas do Destino, catálogo próprio, tropas e heróis de temporada. A ativação depende da configuração Master no servidor.",
    rewardMode: "conditional",
    rewardText: "Quando habilitado, a configuração atual prevê Runas diárias e acesso ao catálogo sazonal; o valor vem do servidor.",
    href: "/kingdom.html",
    action: "Abrir reino"
  },
  {
    key: "wild_hunt",
    name: "Caçada Selvagem",
    epithet: "Rastros de Fenrir",
    image: "/assets/art/events/wild-hunt.svg",
    androidImage: "/assets/art/events/fenrir-rastro.webp",
    androidImageAlt: "Lobo colossal de olhos verdes avança sobre um círculo de pedra marcado por runas",
    fallbackImage: "/assets/art/events/wild-hunt.svg",
    imageAlt: "Lobo colossal de olhos verdes em uma floresta nevada",
    description: "Caçada cooperativa planejada para o mapa compartilhado. O banco já possui tabelas de caçada, mas o controlador de combate e a distribuição ainda não estão conectados.",
    rewardMode: "preview",
    rewardText: "Prévia: runas por contribuição, baú de participação e bônus por chefe derrotado. Não há saque ativo nesta edição."
  },
  {
    key: "shiva",
    name: "Shiva",
    epithet: "O Despertar Cósmico",
    image: "/assets/art/events/shiva.svg",
    androidImage: "/assets/art/events/circulo-aurora.webp",
    androidImageAlt: "Três fragmentos de um selo dourado flutuam sobre uma plataforma rúnica",
    fallbackImage: "/assets/art/events/shiva.svg",
    imageAlt: "Sábio em meditação diante de um selo celeste fraturado",
    description: "Chefe mundial de tema cósmico, com arte original respeitosa inspirada em símbolos de criação e transformação.",
    rewardMode: "preview",
    rewardText: "Prévia: fragmentos do Trishula, Essência Cósmica, recursos do reino e título Guardião da Aurora. Recompensas ainda não são creditadas."
  },
  {
    key: "khali",
    name: "Khali",
    epithet: "A Rainha do Véu",
    image: "/assets/art/events/khali.svg",
    androidImage: "/assets/art/events/khali-espelhos.webp",
    androidImageAlt: "Rainha de armadura violeta em meio a três espelhos de obsidiana",
    fallbackImage: "/assets/art/events/khali.svg",
    imageAlt: "Rainha de armadura violeta diante de reflexos de obsidiana",
    description: "Desafio lendário de progressão, com identidade visual própria e encontro dedicado em preparação.",
    rewardMode: "preview",
    rewardText: "Prévia: Fragmentos do Véu, baús de ouro, cosmético exclusivo e título Rainha do Crepúsculo. Recompensas ainda não são creditadas."
  },
  {
    key: "siege_of_eldoria",
    name: "Cerco de Izzy",
    epithet: "Alianças em Guerra",
    image: "/assets/art/events/siege-of-eldoria.svg",
    imageAlt: "Castelo medieval fortificado sob cerco com estandartes azuis e dourados",
    description: "Evento de objetivos entre alianças. A base de alianças e guerras existe; calendário sazonal, pontuação e premiação do evento precisam de integração.",
    rewardMode: "preview",
    rewardText: "Prévia: Medalhas de Aliança, caixas de recursos, estandarte e título Marechal de Izzy. Ainda não há distribuição de evento."
  },
  {
    key: "champions_tournament",
    name: "Torneio dos Campeões",
    epithet: "Provação dos Heróis",
    image: "/assets/art/events/champions-tournament.svg",
    imageAlt: "Duas espadas cruzadas diante de um louro dourado",
    description: "Competição de habilidade inspirada na Arena existente. Chaveamento, temporada, antitrapaça e pagamento de prêmios ainda precisam ser integrados.",
    rewardMode: "preview",
    rewardText: "Prévia: Insígnias de Campeão, fragmentos de herói, molduras e título Campeão de Izzy. Ainda não há prêmios ativos."
  }
];

export { EVENT_CATALOG };

// Informações de guia, não regras de combate: as prévias não criam
// encontros, pontuação, saque nem comandos de ataque.
const EVENT_BOSS_DOSSIERS = Object.freeze({
  angel_of_death: Object.freeze({
    status: "Guia do encontro",
    title: "A Última Vigília",
    lines: Object.freeze([
      "Chefe mundial. O reino inteiro contribui para a mesma barra de vida; a classificação é individual.",
      "Janela prevista: sexta às 18h até segunda à 0h (Brasília). Consulte o status do servidor antes de preparar o ataque.",
      "Até 50.000 tropas por ataque. Há baixas; confira o relatório do servidor antes de enviar outra formação."
    ])
  }),
  wild_hunt: Object.freeze({
    status: "Conceito · não jogável",
    title: "Fenrir · O Rastro Partido",
    lines: Object.freeze([
      "Proposta: alianças seguem rastros e cercam a fera em três clareiras antes que ela atravesse o nevoeiro.",
      "Diferencial: equipes menores ajudam a fechar rotas; o encontro não se resume a disputar o maior dano.",
      "Sem combate ou recompensas deste evento. Não confundir com a caça comum do mapa."
    ])
  }),
  shiva: Object.freeze({
    status: "Conceito · não jogável",
    title: "O Círculo da Aurora",
    lines: Object.freeze([
      "Proposta: provação simbólica, sem combate contra a divindade. O alvo seria a Fenda da Aurora.",
      "Diferencial: três selos alternam entre amparo, equilíbrio e restauração. O grupo vence recuperando o círculo.",
      "Sem encontro ativo nem saque."
    ])
  }),
  khali: Object.freeze({
    status: "Conceito · não jogável",
    title: "A Rainha do Véu",
    lines: Object.freeze([
      "Proposta: personagem fictícia que projeta três reflexos sobre um espelho de obsidiana.",
      "Diferencial: as pistas mostram qual reflexo é real; identificar o alvo importa mais que atacar rápido.",
      "Sem encontro ativo nem saque."
    ])
  })
});


// Presentation gate only. Authentication and game rules stay server-side.
export function isIzzyAndroidApp(userAgent = "") {
  return /(?:^|\s)ClashOfIzzyAndroid\/\d+(?:\s|$)/.test(userAgent);
}

export function eventHp(raw) {
  if (typeof raw !== "number" && !(typeof raw === "string" && /^\d+$/.test(raw))) return null;
  const hp = Number(raw);
  return Number.isSafeInteger(hp) && hp >= 0 ? hp : null;
}

function getStatus(definition, eventState, valhallaConfig) {
  if (definition.key === "angel_of_death") {
    const runtime = eventState?.event;
    if (!runtime) return { label: "Sincronizando", tone: "checking" };
    const hp = eventHp(runtime.boss_hp_remaining);
    if (runtime.status === "active" && hp === 0) {
      return { label: "Chefe derrotado", tone: "closed" };
    }
    if (runtime.status === "completed") return { label: "Encerrado", tone: "closed" };
    if (runtime.status === "scheduled") return { label: "Agendado", tone: "scheduled" };
    if (runtime.status === "active" && hp === null) return { label: "Vida não confirmada", tone: "checking" };
    if (runtime.status === "active") return { label: "Em andamento", tone: "live" };
    return { label: "Aguardando ciclo", tone: "checking" };
  }
  if (definition.key === "valhalla") {
    if (valhallaConfig?.active === true) return { label: "Ativo no servidor", tone: "live" };
    if (valhallaConfig?.active === false) return { label: "Desativado no servidor", tone: "closed" };
    return { label: "Verificando servidor", tone: "checking" };
  }
  return { label: "Em preparação", tone: "planned" };
}

export function getEventPresentation({ eventState = null, valhallaConfig = null } = {}) {
  return EVENT_CATALOG.map(definition => ({
    ...definition,
    bossDossier: EVENT_BOSS_DOSSIERS[definition.key] ?? null,
    status: getStatus(definition, eventState, valhallaConfig),
    rewardText: definition.rewardMode === "conditional" && valhallaConfig?.active === true
      ? `Modo ativo: ${Number(valhallaConfig.dailyRunesReward || 0).toLocaleString("pt-BR")} Runas diárias configuradas pelo servidor, além do catálogo sazonal.`
      : definition.rewardText
  }));
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

export function renderWorldEventCards({ eventState = null, valhallaConfig = null, androidArt = false } = {}) {
  const root = document.getElementById("worldEventGrid");
  if (!root) return;
  const openDossiers = new Set(Array.from(root.querySelectorAll(".world-event-dossier[open]"), element => element.closest("[data-event-key]").dataset.eventKey));
  const focusedDossier = document.activeElement?.closest?.(".world-event-dossier")?.closest?.("[data-event-key]")?.dataset.eventKey;
  const cards = document.createDocumentFragment();
  const presentations = new Map(getEventPresentation({ eventState, valhallaConfig }).map(item => [item.key, item]));

  for (const event of EVENT_CATALOG) {
    const presentation = presentations.get(event.key);
    const article = makeElement("article", "world-event-card");
    article.dataset.eventKey = event.key;
    article.dataset.rewardMode = event.rewardMode;

    const artwork = makeElement("img", "world-event-art");
    const artworkSrc = androidArt && event.androidImage ? event.androidImage : event.image;
    const cinematic = Boolean(androidArt && event.androidImage);
    artwork.alt = cinematic ? event.androidImageAlt ?? event.imageAlt : event.imageAlt;
    if (cinematic) article.classList.add("world-event-cinematic");
    artwork.width = cinematic ? 720 : 640;
    artwork.height = cinematic ? 480 : 360;
    artwork.loading = "lazy";
    artwork.decoding = "async";
    if (event.fallbackImage && artworkSrc !== event.fallbackImage) artwork.addEventListener("error", () => {
      artwork.alt = event.imageAlt;
      artwork.src = event.fallbackImage;
    }, { once: true });
    artwork.src = artworkSrc;

    const body = makeElement("div", "world-event-body");
    const top = makeElement("div", "world-event-topline");
    top.append(
      makeElement("span", "world-event-kicker", event.epithet),
      makeElement("span", "world-event-status tone-" + presentation.status.tone, presentation.status.label)
    );
    const title = makeElement("h3", "world-event-title", event.name);
    const description = makeElement("p", "world-event-description", event.description);
    const reward = makeElement("p", "world-event-reward", presentation.rewardText);
    reward.append(makeElement("span", "world-event-reward-label",
      event.rewardMode === "actual" ? "Prêmios do servidor" :
      event.rewardMode === "conditional" ? "Prêmios condicionais" : "Prévia de prêmios"));

    body.append(top, title, description, reward);
    if (presentation.bossDossier) {
      const dossier = presentation.bossDossier;
      const details = makeElement("details", "world-event-dossier");
      details.open = openDossiers.has(event.key);
      const summary = makeElement("summary", "world-event-dossier-summary", "Dossiê: " + dossier.title);
      const status = makeElement("p", "world-event-dossier-status", dossier.status);
      const list = makeElement("ul", "world-event-dossier-lines");
      for (const line of dossier.lines) list.append(makeElement("li", "", line));
      details.append(summary, status, list);
      body.append(details);
    }
    if (event.href) {
      const action = makeElement("a", "world-event-action", event.action);
      action.href = event.href;
      body.append(action);
    } else {
      body.append(makeElement("span", "world-event-action is-disabled", "Integração em preparação"));
    }

    article.append(artwork, body);
    cards.append(article);
  }
  root.replaceChildren(cards);
  if (focusedDossier) {
    const card = Array.from(root.children).find(article => article.dataset.eventKey === focusedDossier);
    card?.querySelector("summary")?.focus({ preventScroll: true });
  }
  root.setAttribute("aria-busy", "false");
}

export async function loadValhallaEventConfig({signal} = {}) {
  try {
    const response = await fetch("/api/config/valhalla", {
      method: "GET",
      signal,
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    if (!response.ok) return null;
    const config = await response.json();
    if (typeof config?.active !== "boolean") return null;
    return {
      active: config.active,
      dailyRunesReward: Math.max(0, Math.floor(Number(config.dailyRunesReward) || 0))
    };
  } catch {
    return null;
  }
}
