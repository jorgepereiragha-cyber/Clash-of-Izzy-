// Centro de Benefícios, chefes mundiais e degraus VIP/SVIP — Clash of Izzy Oficial.
// Arte própria existente, % claros, sem emoji como ícone. Benefício real é
// rotulado como real; o resto é prévia/proposta, sem recompensa prometida.
// Degraus VIP/SVIP vêm de GET /api/vip-showcase (somente leitura);
// o módulo de tiers é do servidor, nunca asset público.

export const BENEFIT_BANNERS = Object.freeze([
  { id: "daily", title: "Recompensa diária", seal: "Real", art: "/assets/art/events/festa-luzes-inverno-card.webp",
    line: "Ciclo real de 7 dias do servidor: até 500 Diamantes e 1 fragmento de herói no dia 7.",
    countdown: "daily-reset", href: "/kingdom.html", action: "Abrir reino" },
  { id: "angel", title: "Anjo da Morte · Chefe mundial", seal: "Real", art: "/assets/art/events/angel-of-death-cinematic.webp",
    line: "Sexta 18:00 até segunda 00:00 (Brasília). Vida global, dano e prêmios calculados pelo servidor.",
    countdown: "angel-cycle", href: "#angel-event", action: "Abrir batalha" },
  { id: "lobo-cinzas", title: "Lobo das Cinzas · Caçada do Ancião", seal: "Em preparação", art: "/assets/art/events/izzy-lobo-cinzas-evento.webp",
    line: "Covil do Lobo Ancião das Cinzas em X -30 · Z -20, vida em % no mapa. Janela e recompensas aguardando homologação do servidor, sem saque ativo.",
    countdown: "ash-wolf-cycle", href: "/world.html", action: "Ver no mapa" },
  { id: "valhalla", title: "Ascensão de Valhalla", seal: "Condicional", art: "/assets/art/events/valhalla.svg",
    line: "Temporada das Runas: só vale quando o servidor confirma o modo ativo.",
    countdown: null, href: "/kingdom.html", action: "Abrir reino" },
  { id: "vip", title: "Loja VIP e degraus SVIP", seal: "Em breve", art: "/assets/art/izzy-banner-loja-vip-herois.webp",
    line: "Vitrine somente leitura: bônus % desenhados atrás dos gates, sem botão de compra.",
    countdown: null, href: "/market.html#vip-svip", action: "Ver degraus" },
]);
export const WORLD_BOSSES = Object.freeze([
  { id: "angel", name: "Anjo da Morte", epithet: "O Ceifador do Fim", art: "/assets/art/events/angel-of-death-cinematic.webp",
    status: "real", hpNote: "Vida global real no painel abaixo, com % restante do servidor.",
    rewards: "1º lugar: 12.000 Diamantes · 5 milhões de ouro · 500 Essências da Morte. Participação: 100 Diamantes · 30 Essências." },
  { id: "nevasca", name: "Senhor da Nevasca", epithet: "Chefe da Festa das Luzes", art: "/assets/art/events/senhor-da-nevasca.webp",
    status: "preview", hpNote: "Vida definida pelo servidor na abertura do evento sazonal.",
    rewards: "Prévia: Estrelas de Inverno e marcos até a Guardiã da Aurora. Ainda não creditado." },
  { id: "fera", name: "A Fera da Caçada", epithet: "Caçada Selvagem", art: "/assets/art/events/izzy-fera-cacada-selvagem.webp",
    status: "preview", hpNote: "Vida definida pelo servidor quando a caçada cooperativa abrir.",
    rewards: "Prévia: runas por contribuição e baú de participação. Sem saque ativo." },
  { id: "lobo-cinzas", name: "Lobo Ancião das Cinzas", epithet: "O Uivo do Bosque Queimado", art: "/assets/art/events/izzy-lobo-cinzas-paisagem.webp",
    status: "preview", hpNote: "Covil em X -30 · Z -20. Vida em % no card do mapa, a partir do HP do servidor quando a caçada abrir.",
    rewards: "Prévia do catálogo (Nv. 20): 25 Diamantes · 5 fragmentos de herói · 1 Essência de Monstro · 5.600 comida · 3.700 madeira · 2.000 pedra. Aguardando homologação, ainda não creditado." },
]);
// Ciclo real do Anjo da Morte: sexta 18:00 BRT (UTC-3) até segunda 00:00 BRT.
export function angelCycleCountdown(now = new Date()) {
  const brt = new Date(now.getTime() - 3 * 3600e3);
  const day = brt.getUTCDay(), mins = brt.getUTCHours() * 60 + brt.getUTCMinutes();
  const active = (day === 5 && mins >= 1080) || day === 6 || day === 0;
  const target = new Date(brt);
  if (active) { // próxima segunda 00:00 BRT
    target.setUTCDate(target.getUTCDate() + ((8 - day) % 7 || 7));
    target.setUTCHours(0, 0, 0, 0);
  } else { // próxima sexta 18:00 BRT
    target.setUTCDate(target.getUTCDate() + ((5 - day + 7) % 7 || (mins >= 1080 ? 7 : 0)));
    target.setUTCHours(18, 0, 0, 0);
    if (target <= brt) target.setUTCDate(target.getUTCDate() + 7);
  }
  return { active, seconds: Math.max(0, Math.floor((target - brt) / 1000)) };
}
// Janela proposta da caçada do Lobo das Cinzas: sexta 18:00 até domingo
// 23:59 BRT. É desenho aguardando o servidor — a contagem não ativa evento
// nem promete recompensa.
export function ashWolfCycleCountdown(now = new Date()) {
  const brt = new Date(now.getTime() - 3 * 3600e3);
  const day = brt.getUTCDay(), mins = brt.getUTCHours() * 60 + brt.getUTCMinutes();
  const active = (day === 5 && mins >= 1080) || day === 6 || day === 0;
  const target = new Date(brt);
  if (active) { // próxima segunda 00:00 BRT
    target.setUTCDate(target.getUTCDate() + ((8 - day) % 7 || 7));
    target.setUTCHours(0, 0, 0, 0);
  } else { // próxima sexta 18:00 BRT
    target.setUTCDate(target.getUTCDate() + ((5 - day + 7) % 7 || (mins >= 1080 ? 7 : 0)));
    target.setUTCHours(18, 0, 0, 0);
    if (target <= brt) target.setUTCDate(target.getUTCDate() + 7);
  }
  return { active, seconds: Math.max(0, Math.floor((target - brt) / 1000)) };
}
export function dailyResetCountdown(now = new Date()) {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.max(0, Math.floor((next - now.getTime()) / 1000));
}
export function formatCountdown(seconds) {
  const d = Math.floor(seconds / 86400), h = Math.floor(seconds % 86400 / 3600),
    m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
  return [d ? d + "d" : "", h + "h", String(m).padStart(2, "0") + "m", String(s).padStart(2, "0") + "s"]
    .filter(Boolean).join(" ");
}
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = v => "+" + Number(v).toFixed(2).replace(".", ",") + "%";

export function renderBenefitsCenter(el) {
  if (!el) return;
  el.innerHTML = BENEFIT_BANNERS.map(b => `
    <article class="qf-banner">
      <img src="${b.art}" alt="" loading="lazy">
      <div class="qf-banner-body">
        <span class="qf-seal">${esc(b.seal)}</span>
        <h3>${esc(b.title)}</h3><p>${esc(b.line)}</p>
        ${b.countdown ? `<p class="qf-count" data-countdown="${b.countdown}">Calculando…</p>` : ""}
        <a class="qf-btn" href="${b.href}">${esc(b.action)}</a>
      </div>
    </article>`).join("");
  const tick = () => el.querySelectorAll("[data-countdown]").forEach(node => {
    if (node.dataset.countdown === "daily-reset")
      node.textContent = "Novo dia em " + formatCountdown(dailyResetCountdown());
    else if (node.dataset.countdown === "ash-wolf-cycle") {
      const c = ashWolfCycleCountdown();
      node.textContent = (c.active ? "Janela proposta termina em " : "Janela proposta começa em ")
        + formatCountdown(c.seconds) + " · aguardando servidor";
    } else {
      const c = angelCycleCountdown();
      node.textContent = (c.active ? "Termina em " : "Começa em ") + formatCountdown(c.seconds);
    }
  });
  tick(); setInterval(tick, 1000);
}
export function renderWorldBosses(el) {
  if (!el) return;
  el.innerHTML = WORLD_BOSSES.map(b => `
    <article class="qf-boss">
      <img src="${b.art}" alt="${esc(b.name)}" loading="lazy">
      <div class="qf-boss-body">
        <span class="qf-seal">${b.status === "real" ? "Chefe real" : "Em preparação"}</span>
        <h3>${esc(b.name)} <small>${esc(b.epithet)}</small></h3>
        <div class="qf-hp" role="img" aria-label="${esc(b.hpNote)}"><div style="width:100%"></div></div>
        <p class="qf-hp-note">${esc(b.hpNote)}</p>
        <p>${esc(b.rewards)}</p>
      </div>
    </article>`).join("");
}
export function renderVipSvip(el, state) {
  if (!el || !state?.tiers) return;
  const rows = state.tiers.map(t => {
    const reached = state.current && state.points >= t.pointsRequired;
    const b = t.bonuses;
    return `<div class="qf-tier${reached ? " reached" : ""}">
      <b>${esc(t.name)}</b>
      <span>${t.pointsRequired.toLocaleString("pt-BR")} pontos</span>
      <span>Produção ${pct(b.productionPercent)} · ATQ ${pct(b.attackPercent)} · DEF ${pct(b.defensePercent)} · Marcha ${pct(b.marchPercent)} · Coleta ${pct(b.gatheringPercent)}</span>
    </div>`;
  }).join("");
  el.innerHTML = `
    <p class="qf-note">${esc(state.note)} ${esc(state.pointsSource)}</p>
    <div class="qf-progress"><div style="width:${state.progressPercent}%"></div></div>
    <p class="qf-note">Pontos atuais: ${state.points.toLocaleString("pt-BR")}${state.next ? ` · faltam ${state.next.pointsMissing.toLocaleString("pt-BR")} para ${esc(state.next.name)}` : " · degrau máximo"}</p>
    <div class="qf-tiers">${rows}</div>`;
}
if (typeof document !== "undefined") {
  renderBenefitsCenter(document.querySelector("[data-benefits-center]"));
  renderWorldBosses(document.querySelector("[data-world-bosses]"));
  const vipSvipEl = document.querySelector("[data-vip-svip]");
  if (vipSvipEl) {
    fetch("/api/vip-showcase", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((view) => { if (view?.purchaseAvailable === false) renderVipSvip(vipSvipEl, view.vipSvip); })
      .catch(() => {});
  }
}
