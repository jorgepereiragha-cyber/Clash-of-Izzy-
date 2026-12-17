// Artes pintadas enviadas por Jorge: edificios da cidade e equipamentos.
// Troca o vetor/emoji pela pintura, sem mudar regra, preco ou bonus.
(function () {
  var ED = "/assets/art/pintado/edificios/";
  var EQ = "/assets/art/pintado/equipamentos/";
  var edificios = ["lumber_mill","iron_mine","market","academy","wall","barracks",
    "archery_range","stable","siege_workshop","summon_altar","dragon_nest",
    "farm","quarry","warehouse","hospital","embassy","watchtower"];
  // Mapeamento por nome do catalogo (slot+raridade); Coroa aceita nome antigo e novo.
  var porNome = {
    "Elmo do Recruta": "helmet-comum", "Elmo dos Corvos": "helmet-raro",
    "Elmo Rúnico de Asgard": "helmet-epico",
    "Gibão de Couro": "armor-comum", "Couraça do Guardião": "armor-raro",
    "Manto Real": "armor-epico", "Égide de Asgard": "armor-lendario",
    "Botas do Batedor": "boots-comum", "Botas do Lobo Cinzento": "boots-raro",
    "Botas da Tempestade": "boots-epico", "Grevas da Valquíria": "boots-lendario",
    "Anel de Cobre": "accessory-comum", "Anel do Inverno": "accessory-raro",
    "Amuleto da Lua Prateada": "accessory-epico",
    "Talismã das Valquírias": "anel-do-poder", "Anel do Poder": "anel-do-poder"
  };
  function arteEdificio(tipo) {
    return tipo === "watchtower" ? "/assets/art/folha-final/torre-de-vigia.webp" : ED + tipo + ".webp";
  }
  function arteEquipamento(nome) {
    var limpo = String(nome || "").replace(/^[^\p{L}]+/u, "").replace(/\s*\+\d+\s*$/, "").trim();
    if (porNome[limpo]) return porNome[limpo];
    if (/^Coroa de /.test(limpo)) return "helmet-lendario";
    return null;
  }
  var style = document.createElement("style");
  style.textContent =
    ".coi-arte-pintada{object-fit:cover;border-radius:10px;display:block}" +
    ".city .building img.building-art{width:92px;height:64px;max-width:100%}" +
    "@media(max-width:640px){.city .building img.building-art{width:74px;height:52px}}" +
    ".coi-site-crest img{width:64px;height:46px}" +
    ".coi-military-sites button img{width:44px;height:32px;vertical-align:middle;margin-right:6px}" +
    ".building-row .coi-arte-pintada{width:56px;height:40px;float:left;margin-right:10px}" +
    ".equipment-tier-card .coi-arte-pintada,.forge-card .coi-arte-pintada{width:100%;height:110px;margin:6px 0}" +
    ".coi-equip-arte-destaque{width:min(220px,70vw);height:150px;margin:8px auto}";
  document.head.appendChild(style);

  function img(src, cls, alt) {
    var i = document.createElement("img");
    i.src = src; i.className = cls; i.alt = alt || ""; i.loading = "lazy";
    return i;
  }
  function aplicar() {
    // Cidade: edificios pintados no lugar do vetor
    document.querySelectorAll("#city .building[data-building]").forEach(function (btn) {
      var tipo = btn.dataset.building;
      if (edificios.indexOf(tipo) < 0 || btn.dataset.artePintada) return;
      var antigo = btn.querySelector(".building-art");
      if (!antigo) return;
      var novo = img(arteEdificio(tipo), "building-art coi-arte-pintada", "Torre de Vigia");
      antigo.replaceWith(novo);
      btn.dataset.artePintada = "1";
    });
    // Altar e Ninho nos cartoes de recrutamento
    [["coiSummonAltar", "summon_altar"], ["coiDragonNest", "dragon_nest"]].forEach(function (par) {
      var el = document.getElementById(par[0]);
      if (!el || el.dataset.artePintada) return;
      var crest = el.querySelector(".coi-site-crest");
      if (!crest) return;
      crest.textContent = "";
      crest.appendChild(img(ED + par[1] + ".webp", "coi-arte-pintada", ""));
      el.dataset.artePintada = "1";
    });
    // Botoes de locais de treinamento
    document.querySelectorAll("[data-training-site]").forEach(function (btn) {
      var tipo = btn.dataset.trainingSite;
      if (edificios.indexOf(tipo) < 0 || btn.dataset.artePintada) return;
      var svg = btn.querySelector("svg");
      if (svg) svg.replaceWith(img(arteEdificio(tipo), "coi-arte-pintada", ""));
      btn.dataset.artePintada = "1";
    });
    // Lista de construcao/evolucao
    document.querySelectorAll(".building-row").forEach(function (row) {
      if (row.dataset.artePintada) return;
      var btn = row.querySelector("[data-upgrade]");
      var tipo = btn && btn.dataset.upgrade;
      if (!tipo || edificios.indexOf(tipo) < 0) return;
      row.insertBefore(img(arteEdificio(tipo), "coi-arte-pintada", ""), row.firstChild);
      row.dataset.artePintada = "1";
    });
    // Mochila: Bau VIP e Pacote de Gemas (quando o item estiver na mochila)
    document.querySelectorAll("#kingdomBackpack .event").forEach(function (card) {
      if (card.dataset.folhaFinal) return;
      var texto = card.textContent || "";
      var arte = /Ba\u00fa VIP|bau[_ ]vip/i.test(texto) ? "bau-vip"
        : /Pacote de Gemas|item[_ ]gemas|\bGemas\b|\bDiamantes\b/i.test(texto) ? "pacote-de-gemas" : null;
      if (!arte) return;
      var atual = card.querySelector("img");
      var nova = img("/assets/art/folha-final/" + arte + ".webp", "coi-arte-pintada", texto.trim().slice(0, 40));
      nova.style.cssText = "width:56px;height:64px;object-fit:cover;border-radius:10px;float:left;margin-right:10px";
      if (atual) atual.replaceWith(nova); else card.insertBefore(nova, card.firstChild);
      card.dataset.folhaFinal = arte;
    });
    // Equipamentos: hierarquia e forja
    document.querySelectorAll(".equipment-tier-card,.forge-card").forEach(function (card) {
      if (card.dataset.artePintada) return;
      var titulo = card.querySelector("strong,h3");
      if (!titulo) return;
      var arte = arteEquipamento(titulo.textContent);
      if (!arte) return;
      titulo.after(img(EQ + arte + ".webp", "coi-arte-pintada", titulo.textContent.trim()));
      card.dataset.artePintada = "1";
    });
    // Equipamento selecionado (soberano/heroi)
    var nome = document.getElementById("item-name");
    if (nome) {
      var arteSel = arteEquipamento(nome.textContent);
      var atual = document.getElementById("coi-equip-arte");
      if (arteSel && (!atual || atual.dataset.arte !== arteSel)) {
        if (atual) atual.remove();
        var destaque = img(EQ + arteSel + ".webp", "coi-arte-pintada coi-equip-arte-destaque", nome.textContent.trim());
        destaque.id = "coi-equip-arte"; destaque.dataset.arte = arteSel;
        nome.after(destaque);
      } else if (!arteSel && atual) atual.remove();
    }
  }
  aplicar();
  new MutationObserver(function () { aplicar(); })
    .observe(document.body, { childList: true, subtree: true });
})();
