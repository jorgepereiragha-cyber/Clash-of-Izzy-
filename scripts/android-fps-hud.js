// HUD de FPS do Clash of Izzy — só diagnóstico, nunca em produção por padrão.
//
// Lê os diagnósticos que o jogo já expõe:
//   - reino:  window.__coiKingdomDiagnostics().animationLoop.session.averageFps
//   - mapa:   window.__coiWorldMap3D.diagnostics().animationLoop.session.averageFps
// Ativação: URL com ?fps=1 ou localStorage "coi-fps" = "1" (QA em aparelho físico).
// Sem ?fps=1, o arquivo não faz nada visível e não toca em nenhum outro código.
// O selo é pointer-events:none, canto superior direito, 11 px, e some sozinho
// depois de 60 s sem uma nova leitura válida — nunca cobre botão do jogo.

(function () {
  "use strict";
  var enabled = false;
  try {
    var params = new URLSearchParams(window.location.search);
    enabled = params.get("fps") === "1" || window.localStorage.getItem("coi-fps") === "1";
  } catch (e) { enabled = false; }
  if (!enabled || typeof document === "undefined") return;

  var badge = document.createElement("div");
  badge.setAttribute("id", "coi-fps-hud");
  badge.setAttribute("aria-hidden", "true");
  badge.style.cssText = [
    "position:fixed", "top:calc(6px + env(safe-area-inset-top, 0px))",
    "right:calc(6px + env(safe-area-inset-right, 0px))", "z-index:9999",
    "pointer-events:none", "font:600 11px/1.5 system-ui, sans-serif",
    "color:#f5edda", "background:rgba(8,24,49,.82)",
    "border:1px solid #b88b45", "border-radius:8px", "padding:4px 8px",
    "letter-spacing:.02em", "white-space:nowrap"
  ].join(";");
  badge.textContent = "FPS …";
  var lastGoodAt = 0;

  function readFps() {
    var diag = null;
    try {
      if (typeof window.__coiKingdomDiagnostics === "function") {
        diag = window.__coiKingdomDiagnostics();
      } else if (window.__coiWorldMap3D && typeof window.__coiWorldMap3D.diagnostics === "function") {
        diag = window.__coiWorldMap3D.diagnostics();
      }
    } catch (e) { diag = null; }
    if (!diag || !diag.animationLoop || !diag.animationLoop.session) return null;
    var s = diag.animationLoop.session;
    return {
      fps: s.averageFps,
      p95: s.worstWindowP95Ms,
      tier: diag.tier || diag.animationLoop.tier || ""
    };
  }

  function tick() {
    var r = readFps();
    if (r && typeof r.fps === "number") {
      lastGoodAt = Date.now();
      var text = "FPS " + r.fps;
      if (typeof r.p95 === "number") text += " · p95 " + r.p95 + " ms";
      if (r.tier) text += " · " + r.tier;
      badge.textContent = text;
      badge.style.color = r.fps >= 30 ? "#9fe6a0" : (r.fps >= 20 ? "#f5cf86" : "#ff9a8a");
    } else if (Date.now() - lastGoodAt > 60000) {
      badge.textContent = "FPS —";
      badge.style.color = "#cbd5e1";
    }
  }

  if (document.body) document.body.appendChild(badge);
  else document.addEventListener("DOMContentLoaded", function () { document.body.appendChild(badge); });
  window.setInterval(tick, 500);
  tick();
})();
