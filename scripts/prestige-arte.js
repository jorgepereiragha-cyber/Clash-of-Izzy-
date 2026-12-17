/* Clash of Izzy — arte do Castelo 30 + Prestige P1-P7 (folha do Jorge).
   Regra de prioridade (documentada):
   - Sem skin equipada: a arte do Castelo 30 / Prestige P1-P7 é o castelo
     central da cidade e o pin do castelo no mapa.
   - Com skin equipada: a skin continua mandando onde já mandava (cidade e
     mapa); o Prestige aparece como selo/moldura (miniatura + "P<n>"), sem
     esconder a skin.
   - Abaixo do castelo 30: nada muda (comportamento atual preservado).
   Somente leitura do estado do servidor; nenhuma regra, preço ou bônus muda. */
(function () {
  "use strict";
  var BASE = "/assets/art/pintado/prestige/";
  // Custos/bônus reais do servidor (castleVip.next confere: P1 = 1.000,
  // +10% produção / +0,5% ataque / +1% defesa por nível, cumulativo).
  var CUSTOS = [1000, 2500, 5000, 10000, 20000, 40000, 80000];

  function artePara(castleLevel, prestige) {
    var p = Math.max(0, Math.min(7, Math.floor(Number(prestige) || 0)));
    var lv = Math.floor(Number(castleLevel) || 0);
    if (p >= 1) return { nome: "prestige-p" + p, rotulo: "Prestige P" + p, prestige: p, castleLevel: Math.max(lv, 30) };
    if (lv >= 30) return { nome: "castelo-30", rotulo: "Castelo nível 30", prestige: 0, castleLevel: 30 };
    return null;
  }
  function bonusDe(p) {
    return { producao: p * 10, ataque: p * 0.5, defesa: p * 1 };
  }
  // Escada completa 30 + P1-P7 com custo, bônus e estado do jogador.
  function escada(castleLevel, prestige) {
    var lv = Math.floor(Number(castleLevel) || 0);
    var p = Math.max(0, Math.min(7, Math.floor(Number(prestige) || 0)));
    var itens = [{
      nome: "castelo-30", rotulo: "Castelo nível 30", prestige: 0, custo: null,
      bonus: bonusDe(0),
      estado: p > 0 ? "concluido" : lv >= 30 ? "atual" : lv === 29 ? "proximo" : "bloqueado",
      detalhe: lv >= 30 ? "Base do Prestige" : "Faltam " + (30 - lv) + " níveis de castelo"
    }];
    for (var n = 1; n <= 7; n++) {
      itens.push({
        nome: "prestige-p" + n, rotulo: "Prestige P" + n, prestige: n,
        custo: CUSTOS[n - 1], bonus: bonusDe(n),
        estado: n < p ? "concluido" : n === p ? "atual"
          : (lv >= 30 && n === p + 1) ? "proximo" : "bloqueado",
        detalhe: lv < 30 ? "Libera no castelo 30" : ""
      });
    }
    return itens;
  }

  var api = { artePara: artePara, escada: escada, bonusDe: bonusDe, CUSTOS: CUSTOS, BASE: BASE };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;
  if (window.__COI_PRESTIGE_ARTE__) return;
  window.__COI_PRESTIGE_ARTE__ = true;
  window.COI_PRESTIGE_ARTE = api;

  var fmt = function (n) { return Number(n || 0).toLocaleString("pt-BR"); };
  var style = document.createElement("style");
  style.textContent =
    ".coi-prestige-cidade{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);z-index:1;" +
    "height:min(60%,400px);aspect-ratio:283/372;pointer-events:none;margin:0}" +
    ".coi-prestige-cidade img{width:100%;height:100%;object-fit:cover;display:block;border-radius:16px;" +
    "border:2px solid #e7bd68;box-shadow:0 0 0 3px rgba(10,23,33,.65),0 18px 40px rgba(0,0,0,.65)}" +
    ".coi-prestige-cidade figcaption{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);" +
    "white-space:nowrap;background:rgba(9,20,34,.88);border:1px solid #e7bd68;color:#ffe2a0;" +
    "border-radius:999px;padding:3px 12px;font-size:12px;font-weight:850}" +
    /* Com skin: selo no canto, skin continua sendo o castelo. */
    ".coi-prestige-cidade.com-skin{left:auto;right:10px;top:10px;transform:none;height:118px;z-index:4}" +
    ".coi-prestige-cidade.com-skin figcaption{font-size:10px;padding:2px 8px;bottom:5px}" +
    ".coi-prestige-escada{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin-top:12px;width:100%}" +
    ".coi-prestige-card{background:#0e1a2a;border:1px solid #40556b;border-radius:10px;padding:8px;text-align:center}" +
    ".coi-prestige-card img{width:100%;aspect-ratio:283/372;object-fit:cover;border-radius:8px;display:block}" +
    ".coi-prestige-card strong{display:block;margin-top:6px;color:#f5edda;font-size:12px}" +
    ".coi-prestige-card small{display:block;color:#b9c5d4;font-size:11px;line-height:1.45;margin-top:2px}" +
    ".coi-prestige-card .coi-prestige-estado{display:inline-block;margin-top:5px;border-radius:999px;" +
    "padding:2px 9px;font-size:10px;font-weight:850;border:1px solid #71839a;color:#dbe3ec}" +
    ".coi-prestige-card.atual{border-color:#ffe09a;box-shadow:0 0 0 2px rgba(231,189,104,.55),0 8px 22px rgba(0,0,0,.5)}" +
    ".coi-prestige-card.atual .coi-prestige-estado{background:#62491d;border-color:#e6bd69;color:#fff2d2}" +
    ".coi-prestige-card.proximo{border-color:#e7bd68;border-style:dashed}" +
    ".coi-prestige-card.proximo .coi-prestige-estado{border-color:#e7bd68;color:#ffe2a0}" +
    ".coi-prestige-card.concluido{opacity:.78}.coi-prestige-card.bloqueado{opacity:.55}" +
    ".coi-prestige-card.bloqueado img{filter:grayscale(.65)}" +
    ".coi-prestige-pin-arte{display:block;width:62px;aspect-ratio:283/372;object-fit:cover;" +
    "border-radius:9px;border:2px solid #e7bd68;pointer-events:none}" +
    ".coi-prestige-selo{position:absolute;top:-7px;right:-7px;z-index:2;background:#62491d;color:#fff2d2;" +
    "border:1px solid #ffe09a;border-radius:999px;padding:1px 7px;font-size:10px;font-weight:900;pointer-events:none}" +
    "@media(max-width:640px){.coi-prestige-cidade{height:min(56%,340px)}" +
    ".coi-prestige-cidade.com-skin{height:96px}.coi-prestige-escada{grid-template-columns:repeat(2,1fr)}}";
  document.head.appendChild(style);

  var atual = null; // {castleLevel, prestige, skinId, kingdomId}
  function token() {
    try { return localStorage.getItem("coi_game_token") || sessionStorage.getItem("coi_game_token") || ""; }
    catch (e) { return ""; }
  }
  function aplicarCidade() {
    var city = document.getElementById("city");
    if (!city || !atual) return;
    var arte = artePara(atual.castleLevel, atual.prestige);
    var chave = arte ? arte.nome + "|" + (atual.skinId ? "skin" : "sem-skin") : "";
    var existente = city.querySelector(":scope > .coi-prestige-cidade");
    if (!arte) {
      if (existente) existente.remove();
      delete city.dataset.prestigeArte;
      return;
    }
    city.dataset.prestigeArte = arte.nome;
    city.dataset.prestigePrioridade = atual.skinId ? "skin-com-selo-prestige" : "prestige-central";
    if (existente && existente.dataset.chave === chave) return;
    if (existente) existente.remove();
    var fig = document.createElement("figure");
    fig.className = "coi-prestige-cidade" + (atual.skinId ? " com-skin" : "");
    fig.dataset.chave = chave;
    fig.setAttribute("aria-label", arte.rotulo);
    var img = document.createElement("img");
    img.src = BASE + arte.nome + ".webp";
    img.alt = arte.rotulo;
    var cap = document.createElement("figcaption");
    cap.textContent = (atual.skinId && arte.prestige ? "👑 " : "") + arte.rotulo;
    fig.append(img, cap);
    city.appendChild(fig);
  }
  function aplicarEscada() {
    var root = document.getElementById("castleVipProgress");
    if (!root || !atual) return;
    var chave = atual.castleLevel + "|" + atual.prestige;
    var existente = root.querySelector(":scope > .coi-prestige-escada");
    if (existente && existente.dataset.chave === chave) return;
    if (existente) existente.remove();
    var grade = document.createElement("div");
    grade.className = "coi-prestige-escada";
    grade.dataset.chave = chave;
    grade.setAttribute("aria-label", "Escada do Castelo 30 e Prestige P1 a P7");
    var rotulos = { atual: "● Atual", proximo: "Próximo", concluido: "✓ Concluído", bloqueado: "🔒 Bloqueado" };
    escada(atual.castleLevel, atual.prestige).forEach(function (item) {
      var card = document.createElement("article");
      card.className = "coi-prestige-card " + item.estado;
      card.dataset.prestigeCard = item.nome;
      card.dataset.estado = item.estado;
      var img = document.createElement("img");
      img.src = BASE + item.nome + ".webp";
      img.alt = item.rotulo;
      img.loading = "lazy";
      var titulo = document.createElement("strong");
      titulo.textContent = item.rotulo;
      var info = document.createElement("small");
      info.textContent = item.prestige === 0
        ? item.detalhe
        : fmt(item.custo) + " diamantes · produção +" + item.bonus.producao +
          "% · ataque +" + item.bonus.ataque.toLocaleString("pt-BR") +
          "% · defesa +" + item.bonus.defesa + "%" +
          (item.detalhe ? " · " + item.detalhe : "");
      var estado = document.createElement("span");
      estado.className = "coi-prestige-estado";
      estado.textContent = rotulos[item.estado];
      card.append(img, titulo, info, estado);
      grade.appendChild(card);
    });
    root.appendChild(grade);
  }
  function aplicarMapa() {
    if (!atual) return;
    var visual = window.__coiWorldMapState || {};
    var territorios = {};
    (visual.territories || []).forEach(function (t) { territorios[Number(t.id)] = t; });
    document.querySelectorAll(".territory-pin.castle").forEach(function (pin) {
      var t = territorios[Number(pin.dataset.territoryId)] || {};
      var proprio = pin.classList.contains("owned") ||
        (atual.kingdomId && Number(t.owner_kingdom_id) === Number(atual.kingdomId));
      // Outros jogadores: o servidor expõe nível e skin do castelo; o
      // Prestige alheio ainda não vem no território (castle_prestige é
      // lido se passar a vir). Sem isso, castelo 30 alheio usa castelo-30.
      var nivel = proprio ? atual.castleLevel : Number(t.castle_level != null ? t.castle_level : t.level);
      var prestige = proprio ? atual.prestige
        : Number(t.castle_prestige != null ? t.castle_prestige : (t.prestige || 0));
      var skin = proprio ? atual.skinId : Number(t.castle_skin_id || 0);
      var arte = artePara(nivel, prestige);
      var chave = arte ? arte.nome + "|" + (skin ? "skin" : "sem-skin") : "";
      if (pin.dataset.prestigeChave === chave && chave) return;
      pin.dataset.prestigeChave = chave;
      var antiga = pin.querySelector(".coi-prestige-pin-arte");
      if (antiga) antiga.remove();
      var seloAntigo = pin.querySelector(".coi-prestige-selo");
      if (seloAntigo) seloAntigo.remove();
      var original = pin.querySelector(".territory-castle-art");
      if (!arte) { if (original) original.style.display = ""; delete pin.dataset.prestigeArte; return; }
      pin.dataset.prestigeArte = arte.nome;
      if (skin) {
        // Skin manda no pin; Prestige entra como selo P<n>.
        if (original) original.style.display = "";
        if (arte.prestige) {
          var selo = document.createElement("span");
          selo.className = "coi-prestige-selo";
          selo.textContent = "P" + arte.prestige;
          pin.appendChild(selo);
        }
        return;
      }
      if (original) original.style.display = "none";
      var img = document.createElement("img");
      img.className = "coi-prestige-pin-arte";
      img.src = BASE + arte.nome + ".webp";
      img.alt = arte.rotulo;
      pin.insertBefore(img, pin.firstChild);
    });
    // Marcador da própria casa (fallback 2D do mapa).
    var home = document.querySelector(".map-center");
    if (home) {
      var arteHome = artePara(atual.castleLevel, atual.prestige);
      var chaveHome = arteHome ? arteHome.nome + "|" + (atual.skinId ? "skin" : "sem-skin") : "";
      if (home.dataset.prestigeChave !== chaveHome) {
        home.dataset.prestigeChave = chaveHome;
        var imgHome = home.querySelector(".coi-prestige-pin-arte");
        if (imgHome) imgHome.remove();
        var svgHome = home.querySelector("svg");
        if (arteHome && !atual.skinId) {
          if (svgHome) svgHome.style.display = "none";
          var nova = document.createElement("img");
          nova.className = "coi-prestige-pin-arte";
          nova.style.width = "46px";
          nova.src = BASE + arteHome.nome + ".webp";
          nova.alt = arteHome.rotulo;
          home.insertBefore(nova, home.firstChild);
          home.dataset.prestigeArte = arteHome.nome;
        } else {
          if (svgHome) svgHome.style.display = "";
          delete home.dataset.prestigeArte;
        }
      }
    }
  }
  function aplicar() { aplicarCidade(); aplicarEscada(); aplicarMapa(); }
  // Fixture declarada p/ prova: aplica um estado sem tocar o servidor.
  api.aplicarCom = function (estado) {
    atual = {
      castleLevel: Number(estado.castleLevel) || 1,
      prestige: Number(estado.prestige) || 0,
      skinId: Number(estado.skinId) || 0,
      kingdomId: estado.kingdomId || null
    };
    aplicar();
    return atual;
  };
  api.estadoAtual = function () { return atual; };

  function sincronizar() {
    if (!token()) return;
    fetch("/api/game/state", { cache: "no-store", headers: { Authorization: "Bearer " + token() } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var st = d && d.state;
        if (!st) return;
        var k = st.kingdom || {};
        atual = {
          castleLevel: Number(k.castle_level) || 1,
          prestige: Number(st.castleVip && st.castleVip.level != null ? st.castleVip.level : (k.prestige || 0)),
          skinId: Number(k.equipped_skin_id || 0),
          kingdomId: k.id || null
        };
        aplicar();
      })
      .catch(function () { /* mantém o visual atual */ });
  }
  // Reage na hora a equipar skin / evoluir Prestige na tela do reino.
  window.addEventListener("coi:kingdom-render", function (event) {
    var d = event.detail || {};
    var castelo = (d.buildings || []).find(function (b) { return b.building_type === "castle"; });
    atual = {
      castleLevel: castelo ? Number(castelo.level) || 1 : (atual ? atual.castleLevel : 1),
      prestige: Number(d.castleVipLevel || 0),
      skinId: Number(d.castleSkinId || 0),
      kingdomId: atual ? atual.kingdomId : null
    };
    aplicar();
  });
  sincronizar();
  setInterval(sincronizar, 60000);
  // Pins/escada são redesenhados pelas telas; reaplica de forma idempotente.
  setInterval(aplicar, 1500);
})();
