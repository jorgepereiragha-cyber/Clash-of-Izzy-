// Entrada animada do herói — Clash of Izzy Oficial.
// Abertura no padrão de grande jogo de estratégia, só com arte própria:
// Rovan Brasaferro pintado em movimento (279 KB, sob demanda, fora do
// precache). Regras: nunca trava login nem jogo — o reino carrega atrás,
// toque/botão Pular sai na hora, fim do vídeo ou teto de 6,5 s fecham
// sozinhos, erro de vídeo cai para o retrato pintado estático e fecha.
// Uma vez por sessão; movimento reduzido ou economia de dados = sem vídeo.
(() => {
  "use strict";
  const KEY = "coi_hero_entrada_vista";
  const MAX_MS = 6500;
  const root = document.getElementById("coiHeroEntrada");
  if (!root) return;
  try {
    if (sessionStorage.getItem(KEY) === "1") { root.remove(); return; }
  } catch {}
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const saveData = navigator.connection?.saveData === true;
  const slow = /(^|-)2g$/.test(navigator.connection?.effectiveType || "");
  let closed = false;
  let timer = 0;
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    try { sessionStorage.setItem(KEY, "1"); } catch {}
    root.classList.add("coi-hero-entrada--saindo");
    const video = root.querySelector("video");
    if (video) { video.pause(); video.removeAttribute("src"); video.load?.(); }
    setTimeout(() => root.remove(), 320);
  }
  root.hidden = false;
  const skip = root.querySelector("[data-hero-entrada-pular]");
  skip?.addEventListener("click", close);
  root.addEventListener("click", event => { if (event.target === root) close(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") close(); }, { once: true });
  timer = setTimeout(close, MAX_MS);
  const video = root.querySelector("video");
  if (!video || reduced || saveData || slow) {
    // Fallback estático: retrato pintado (poster) por um instante e sai.
    if (video) video.remove();
    root.classList.add("coi-hero-entrada--estatica");
    clearTimeout(timer);
    timer = setTimeout(close, 1400);
    return;
  }
  video.addEventListener("ended", close);
  video.addEventListener("error", () => {
    video.remove();
    root.classList.add("coi-hero-entrada--estatica");
    clearTimeout(timer);
    timer = setTimeout(close, 1200);
  }, { once: true });
  const play = video.play();
  if (play?.catch) play.catch(() => {
    // Autoplay recusado: mantém o retrato pintado e sai rápido, sem travar.
    root.classList.add("coi-hero-entrada--estatica");
    clearTimeout(timer);
    timer = setTimeout(close, 1400);
  });
})();
