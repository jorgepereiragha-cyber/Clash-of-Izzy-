/* Clash of Izzy — arte Trono e Eventos (folha do Jorge).
   Só apresentação: não muda preços, itens, estado nem regras. */
(function () {
  "use strict";
  var BASE = "/assets/art/pintado/trono-eventos/";
  var ART = {
    trono: BASE + "trono-monumental.webp",
    escudo: BASE + "escudo-protecao.webp",
    teletransporte: BASE + "teletransporte.webp",
    bandeira: BASE + "bandeira-alianca.webp",
    coroa: BASE + "coroa-rei.webp",
    medalha: BASE + "medalha-evento.webp"
  };
  var style = document.createElement("style");
  style.textContent =
    ".te-arte{object-fit:cover;border-radius:10px;display:block}" +
    ".te-item{width:56px;height:56px;float:left;margin-right:10px}" +
    ".te-card{width:100%;height:110px;margin-bottom:8px}" +
    ".te-bandeira{width:120px;height:120px;margin:0 auto 8px}" +
    ".te-medalha{width:34px;height:34px;display:inline-block;vertical-align:middle;margin-right:8px;border-radius:50%}" +
    ".te-medalha-ranking{width:26px;height:26px;display:inline-block;vertical-align:middle;margin-left:6px;border-radius:50%}" +
    ".te-coroa{width:44px;height:44px;display:inline-block;vertical-align:middle;margin-right:8px;border-radius:50%}" +
    ".territory-pin.throne .te-monumento{width:64px;height:64px;object-fit:cover;border-radius:12px;pointer-events:none}" +
    ".territory-pin.throne{border-radius:14px}" +
    ".territory-pin.throne .te-coroa-pin{position:absolute;top:-14px;right:-14px;width:30px;height:30px;object-fit:cover;border-radius:50%;border:2px solid #f6d58a;pointer-events:none}" +
    ".te-rei{display:flex;align-items:center;gap:8px;margin-top:6px;font-weight:800;color:#f5d794}";
  document.head.appendChild(style);

  function img(src, alt, cls) {
    var el = document.createElement("img");
    el.src = src; el.alt = alt; el.className = "te-arte " + cls;
    el.loading = "lazy"; el.decoding = "async";
    return el;
  }
  function mark(el, key) {
    if (!el || el.dataset.teArte === key) return false;
    el.dataset.teArte = key; return true;
  }
  var reigningKingdom = null, throneChecked = false;
  function checkThrone() {
    if (throneChecked) return; throneChecked = true;
    fetch("/api/throne/status?realm=1", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (t) {
        reigningKingdom = (t && t.reigningKingdom) || null;
        if (reigningKingdom) apply();
      })
      .catch(function () { /* sem rei conhecido: coroa não aparece */ });
  }

  function apply() {
    /* Sala do Trono (kingdom): monumento + coroa do rei reinante, se houver */
    document.querySelectorAll(".coi-throne-art").forEach(function (el) {
      if (el.getAttribute("src") !== ART.trono) {
        el.src = ART.trono; el.alt = "Trono Monumental de Clash of Izzy";
      }
    });
    var identity = document.querySelector(".coi-command-identity");
    if (identity && reigningKingdom && mark(identity, "rei")) {
      var rei = document.createElement("span");
      rei.className = "te-rei";
      rei.appendChild(img(ART.coroa, "Coroa do Rei", "te-coroa"));
      rei.appendChild(document.createTextNode("Rei do Trono: " + reigningKingdom));
      identity.appendChild(rei);
    }
    /* Mochila (kingdom): escudo e teletransporte */
    document.querySelectorAll("#kingdomBackpack .event").forEach(function (card) {
      var text = card.textContent || "";
      var src = /teletransporte/i.test(text) ? ART.teletransporte
        : /escudo/i.test(text) ? ART.escudo : null;
      if (!src || !mark(card, src)) return;
      var existing = card.querySelector("img");
      if (existing) { existing.src = src; }
      else card.insertBefore(img(src, /teletransporte/i.test(text) ? "Teletransporte" : "Escudo de Proteção", "te-item"), card.firstChild);
    });
    /* Mapa (world): monumento no pin do Trono + coroa se houver rei */
    document.querySelectorAll(".territory-pin.throne").forEach(function (pin) {
      if (!pin.querySelector(".te-monumento")) {
        pin.querySelectorAll("span").forEach(function (s) { s.style.display = "none"; });
        pin.insertBefore(img(ART.trono, "Trono Monumental", "te-monumento"), pin.firstChild);
      }
      if (reigningKingdom && !pin.querySelector(".te-coroa-pin")) {
        pin.appendChild(img(ART.coroa, "Coroa do Rei: " + reigningKingdom, "te-coroa-pin"));
      }
    });
    /* Aliança: bandeira */
    ["#alliancePanel .panel", "#noAlliance"].forEach(function (sel) {
      var box = document.querySelector(sel);
      if (box && mark(box, "bandeira")) {
        box.insertBefore(img(ART.bandeira, "Bandeira de Aliança", "te-bandeira"), box.firstChild);
      }
    });
    var title = document.getElementById("title");
    if (title && /alian/i.test(title.textContent || "") && mark(title, "bandeira")) {
      title.parentNode.insertBefore(img(ART.bandeira, "Bandeira de Aliança", "te-bandeira"), title);
    }
    /* Eventos e ranking: medalha */
    document.querySelectorAll("h1, h2").forEach(function (h) {
      var text = h.textContent || "";
      if (/eventos mundiais|classifica|recompensas/i.test(text) && mark(h, "medalha")) {
        h.insertBefore(img(ART.medalha, "Medalha de Evento", "te-medalha"), h.firstChild);
      }
    });
    var firstRow = document.querySelector("#leaderboard tbody tr:first-child td:first-child");
    if (firstRow && mark(firstRow, "medalha")) {
      firstRow.appendChild(img(ART.medalha, "Medalha de Evento — 1º lugar", "te-medalha-ranking"));
    }
    /* Loja do jogo (market): escudo e teletransporte nos cartões */
    document.querySelectorAll(".market-card").forEach(function (card) {
      var h = card.querySelector("h3");
      var name = h ? h.textContent || "" : "";
      var src = /teletransporte/i.test(name) ? ART.teletransporte
        : /escudo|proteção do castelo/i.test(name) ? ART.escudo : null;
      if (!src || !mark(card, src)) return;
      var existing = card.querySelector("img.te-arte, img[src*='folha-final']");
      if (existing && existing.classList.contains("te-arte")) return;
      card.insertBefore(img(src, name.trim(), "te-card"), card.firstChild);
    });
  }

  checkThrone();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else apply();
  var pending = false;
  new MutationObserver(function () {
    if (pending) return; pending = true;
    (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 50); })(function () { pending = false; apply(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
