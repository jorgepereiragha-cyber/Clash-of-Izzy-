// Jornada de Entrada — Clash of Izzy.
// Guia visual da entrada: E1 splash, E2 herói, E3 login, E4 interface,
// E5 castelo, E6 treino, E7 dragão, E8 ciência.
// Regra: o cliente só exibe e guia. Progresso, recompensa e crédito são
// confirmados no servidor (onboarding-bonus.js, daily-rewards.js).
// Sem dados do servidor, nenhum passo é marcado como feito.
(() => {
  "use strict";
  const FLOW = [
    { id: "E1", title: "A entradinha", text: "Seu reino amanhece. Toque em Entrar no reino.", target: null },
    { id: "E2", title: "O herói", text: "Este é o seu comandante. Escolha o nome do reino.", target: "#nicknameForm", art: "/assets/art/entrada/goat23-entrada-comandante.webp" },
    { id: "E3", title: "O login do jogador", text: "Proteja seu reino: Google, usuário e senha — ou jogue agora e proteja depois.", target: "/account.html" },
    { id: "E4", title: "A interface do castelo", text: "Recursos, castelo, prestígio, poder e exército — tudo com número, nada com '—'.", target: "#coiRoyalJourney" },
    { id: "E5", title: "O castelo", text: "Evolua a Fazenda: é a primeira missão e o primeiro passo do tutorial.", target: "#buildings" },
    { id: "E6", title: "O treino de tropas", text: "Treine sua primeira leva no Quartel. Tropa parada é tropa desperdiçada.", target: "#trainingForm" },
    { id: "E7", title: "O dragão", text: "Conheça o dragão do reino. Somente o equipado luta ao seu lado.", target: "#coiDragonPanel" },
    { id: "E8", title: "A ciência", text: "Inicie a primeira pesquisa na Academia e resgate a recompensa do dia.", target: "#dailyRewardsPanel" },
  ];
  const KEY = "coi_entrada_step";
  const root = document.getElementById("goat23Entrada");
  if (!root) return;
  let step = 0;
  let dismissed = false;
  let started = false;
  try {
    const saved = localStorage.getItem(KEY);
    dismissed = saved === "done";
    step = Math.min(FLOW.length - 1, Math.max(0, Math.floor(Number(saved) || 0)));
  } catch {}
  function save() { try { localStorage.setItem(KEY, String(step)); } catch {} }
  function dismiss() {
    dismissed = true;
    root.hidden = true;
    try { localStorage.setItem(KEY, "done"); } catch {}
  }
  function render() {
    const item = FLOW[step];
    root.hidden = false;
    root.innerHTML = "";
    const card = document.createElement("div");
    card.className = "goat23-entrada-card";
    const art = document.createElement("div");
    art.className = "goat23-entrada-art";
    if (step === 0) art.style.backgroundImage = "url(/assets/art/entrada/goat23-entrada-splash.webp)";
    else if (item.art) art.style.backgroundImage = "url(" + item.art + ")";
    else art.classList.add("goat23-entrada-art--sigla");
    const copy = document.createElement("div");
    copy.className = "goat23-entrada-copy";
    const kicker = document.createElement("small");
    kicker.textContent = "Jornada de entrada · " + item.id + " de E8";
    const title = document.createElement("h2");
    title.textContent = item.title;
    const text = document.createElement("p");
    text.textContent = item.text;
    const progress = document.createElement("progress");
    progress.max = FLOW.length; progress.value = step + 1;
    progress.setAttribute("aria-label", "Etapa " + (step + 1) + " de " + FLOW.length + " da entrada");
    const actions = document.createElement("div");
    actions.className = "goat23-entrada-actions";
    const next = document.createElement("button");
    next.type = "button";
    next.textContent = step === FLOW.length - 1 ? "Entrar no reino" : "Continuar";
    next.addEventListener("click", () => {
      if (item.target) {
        const el = item.target.startsWith("#") ? document.querySelector(item.target) : null;
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
        else if (item.target.startsWith("/")) location.href = item.target;
      }
      step = Math.min(FLOW.length - 1, step + 1);
      if (step === FLOW.length - 1 && next.textContent === "Entrar no reino") { dismiss(); return; }
      save(); render();
    });
    const skip = document.createElement("button");
    skip.type = "button"; skip.className = "secondary";
    skip.textContent = "Pular a jornada";
    skip.addEventListener("click", dismiss);
    actions.append(next, skip);
    copy.append(kicker, title, text, progress, actions);
    card.append(art, copy);
    root.append(card);
    root.setAttribute("aria-live", "polite");
  }
  // A jornada visual só inicia com um reino sincronizado de nível inicial.
  // O emissor é window, não document. Erros de conexão e reinos existentes
  // não podem ser cobertos pelo modal. Nenhuma recompensa é marcada aqui.
  function startIfEligible(buildings) {
    if (started || dismissed || !Array.isArray(buildings)) return;
    const castle = buildings.find(building => building.building_type === "castle");
    const level = Number(castle?.level);
    if (!Number.isInteger(level) || level < 1) return;
    started = true;
    if (level === 1) render();
  }
  root.hidden = true;
  window.addEventListener("coi:kingdom-render", event => startIfEligible(event.detail?.buildings));
  startIfEligible(window.__coiKingdomBuildings);
})();
