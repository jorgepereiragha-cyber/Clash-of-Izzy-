// Arte pintada das 11 tropas (folha enviada por Jorge) em todas as telas.
// So visual: nome, atributos, precos e regras nao mudam. Arte por unidade
// vale para todos os tiers (selo T1-T19 na tela). Se a pintura falhar,
// volta o simbolo antigo do atlas (fallback).
(function () {
  var DIR = "/assets/art/pintado/tropas/";
  var NOMES = { militia: "Milícia", swordsman: "Espadachim", spearman: "Lanceiro",
    archer: "Arqueiro", crossbowman: "Besteiro", cavalry: "Cavalaria",
    knight: "Cavaleiro", mage: "Mago", catapult: "Catapulta", ram: "Aríete",
    trebuchet: "Trabuquete" };
  var POR_NOME = {}; Object.keys(NOMES).forEach(function (k) { POR_NOME[NOMES[k]] = k; });
  function fallback(img, id) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("aria-hidden", "true");
    svg.className.baseVal = img.className;
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "/assets/art/eldoria/hud.svg#troop-" + id);
    svg.appendChild(use); img.replaceWith(svg);
  }
  function arte(id, cls) {
    var i = document.createElement("img");
    i.src = DIR + id + ".webp"; i.alt = NOMES[id] || id; i.loading = "lazy";
    i.className = cls || "coi-tropa-arte"; i.dataset.tropaArte = id;
    i.onerror = function () { fallback(i, id); };
    return i;
  }
  var style = document.createElement("style");
  style.textContent =
    ".coi-tropa-arte{object-fit:cover;border-radius:8px;display:block}" +
    "#coiTroopArtPreview{position:relative;display:block;width:150px;margin:6px auto}" +
    "#coiTroopArtPreview .coi-tropa-arte,#coiTroopArtPreview .coi-entity-art{width:150px;height:190px;object-fit:cover;border-radius:10px;margin:0 auto}" +
    ".coi-tropa-selo{position:absolute;top:6px;right:6px;background:#1c1408d9;color:#f2cf7e;border:1px solid #d9b66f;border-radius:999px;padding:2px 9px;font-weight:800;font-size:13px}" +
    ".coi-exercito{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px;margin-top:10px}" +
    ".coi-exercito-card{position:relative;text-align:center}" +
    ".coi-exercito-card .coi-tropa-arte{width:100%;height:104px}" +
    ".coi-exercito-card small{display:block;margin-top:4px}" +
    ".troop-row .coi-tropa-arte,.territoryTroop .coi-tropa-arte{width:46px;height:56px;float:left;margin-right:8px}" +
    ".coi-formacao-artes{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}" +
    ".coi-formacao-artes figure{margin:0;text-align:center}" +
    ".coi-formacao-artes .coi-tropa-arte{width:52px;height:62px}" +
    ".coi-formacao-artes figcaption{font-size:11px}" +
    ".coi-batalha-arte{width:40px;height:48px;float:left;margin-right:8px}";
  document.head.appendChild(style);

  function recrutamento() {
    var prev = document.getElementById("coiTroopArtPreview");
    var sel = document.getElementById("unitType");
    if (!prev || !sel || !NOMES[sel.value]) return;
    var atual = prev.querySelector("[data-tropa-arte]");
    if (!atual || atual.dataset.tropaArte !== sel.value) {
      if (atual) atual.remove();
      prev.querySelectorAll(".coi-entity-art").forEach(function (e) { e.remove(); });
      prev.prepend(arte(sel.value));
    }
    var tier = document.getElementById("unitTier");
    var selo = prev.querySelector(".coi-tropa-selo");
    if (!selo) { selo = document.createElement("span"); selo.className = "coi-tropa-selo"; prev.appendChild(selo); }
    var txt = "T" + (tier ? tier.value : "1"); if (selo.textContent !== txt) selo.textContent = txt;
  }
  function exercito() {
    var army = document.getElementById("army");
    if (!army) return;
    var tropas = (window.__coiKingdomTroops || []).filter(function (t) {
      return NOMES[t.unit_type] && Number(t.quantity) > 0;
    });
    var assinatura = tropas.map(function (t) { return t.unit_type + ":" + t.tier + ":" + t.quantity; }).join("|");
    var box = document.getElementById("coiExercitoArtes");
    if (!tropas.length) { if (box) box.remove(); return; }
    if (box && box.dataset.assinatura === assinatura) return;
    if (!box) {
      box = document.createElement("div"); box.id = "coiExercitoArtes";
      box.className = "coi-exercito"; army.after(box);
    }
    box.dataset.assinatura = assinatura; box.textContent = "";
    tropas.forEach(function (t) {
      var card = document.createElement("div"); card.className = "coi-exercito-card";
      var selo = document.createElement("span"); selo.className = "coi-tropa-selo";
      selo.textContent = "T" + (Number(t.tier) || 1);
      var rotulo = document.createElement("small");
      rotulo.textContent = NOMES[t.unit_type] + " · " + Number(t.quantity).toLocaleString("pt-BR");
      card.append(arte(t.unit_type), selo, rotulo); box.appendChild(card);
    });
  }
  function linhasMarcha() {
    document.querySelectorAll(".troop-row[data-unit-type]").forEach(function (row) {
      var id = row.dataset.unitType;
      if (!NOMES[id] || row.querySelector("[data-tropa-arte]")) return;
      row.prepend(arte(id));
    });
    document.querySelectorAll(".territoryTroop input[data-unit]").forEach(function (input) {
      var id = input.dataset.unit, label = input.closest(".territoryTroop");
      if (!NOMES[id] || !label || label.querySelector("[data-tropa-arte]")) return;
      label.prepend(arte(id));
    });
    // Formacao das marchas/caça: "Formação: Milícia × 10 · Arqueiro × 5"
    document.querySelectorAll(".march .muted").forEach(function (el) {
      if (el.dataset.tropaArteFeito || !/^Formação:/.test(el.textContent)) return;
      el.dataset.tropaArteFeito = "1";
      var strip = document.createElement("div"); strip.className = "coi-formacao-artes";
      el.textContent.replace(/^Formação:\s*/, "").split("·").forEach(function (parte) {
        var m = parte.trim().match(/^(.+?)\s*×\s*([\d.,]+)$/);
        if (!m || !POR_NOME[m[1]]) return;
        var fig = document.createElement("figure");
        var cap = document.createElement("figcaption");
        cap.textContent = m[1] + " × " + m[2];
        fig.append(arte(POR_NOME[m[1]]), cap); strip.appendChild(fig);
      });
      if (strip.children.length) el.after(strip);
    });
  }
  function batalha() {
    var view = document.getElementById("battleReplayView");
    if (!view) return;
    view.querySelectorAll(".event").forEach(function (el) {
      if (el.dataset.tropaArteFeito) return;
      var m = el.textContent.match(/(militia|swordsman|spearman|archer|crossbowman|cavalry|knight|mage|catapult|ram|trebuchet)\s*→/);
      if (!m) return;
      el.dataset.tropaArteFeito = "1";
      el.prepend(arte(m[1], "coi-tropa-arte coi-batalha-arte"));
    });
  }
  function aplicar() { recrutamento(); exercito(); linhasMarcha(); batalha(); }
  aplicar();
  new MutationObserver(function () { aplicar(); })
    .observe(document.body, { childList: true, subtree: true });
  document.addEventListener("change", function (e) {
    if (["unitType", "unitTier"].includes(e.target && e.target.id)) aplicar();
  });
  window.addEventListener("coi:kingdom-render", aplicar);
})();
