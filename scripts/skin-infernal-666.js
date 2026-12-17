/* Clash of Izzy — skin premium "Apocalipse" (R$ 666,00).
   Arte pintada enviada por Jorge, exibida inteira (object-fit: contain,
   sem corte e sem deformar) na cidade e no mapa quando equipada.
   Somente apresentação: posse, equipagem e bônus são do servidor.
   A skin acompanha o teletransporte porque equipped_skin_id não muda
   com as coordenadas (servidor); aqui o pin é redesenhado na nova posição. */
(function () {
  "use strict";
  var SKINS = {
    "Apocalipse": { arte: "/assets/art/pintado/castelos/apocalipse.webp", aspecto: "3/4", altura: "min(72%,460px)", largura: "auto", pin: "58px" },
    "Hidra das Sete Coroas": { arte: "/assets/art/pintado/castelos/hidra-sete-coroas.webp", aspecto: "16/9", altura: "auto", largura: "min(94%,760px)", pin: "76px" }
  };
  var NOME = "Apocalipse";
  var ARTE = SKINS[NOME].arte;
  if (typeof document === "undefined") return;
  if (window.__COI_SKIN_INFERNAL__) return;
  window.__COI_SKIN_INFERNAL__ = true;

  var style = document.createElement("style");
  style.textContent =
    ".coi-infernal-cidade{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);z-index:2;" +
    "height:min(72%,460px);aspect-ratio:3/4;pointer-events:none;margin:0}" +
    ".coi-infernal-cidade img{width:100%;height:100%;object-fit:contain;display:block;" +
    "filter:drop-shadow(0 18px 34px rgba(0,0,0,.75)) drop-shadow(0 0 22px rgba(255,84,20,.35))}" +
    ".coi-infernal-cidade figcaption{position:absolute;left:50%;bottom:2%;transform:translateX(-50%);" +
    "white-space:nowrap;background:rgba(24,6,4,.88);border:1px solid #ff7a2f;color:#ffd9a8;" +
    "border-radius:999px;padding:3px 12px;font-size:12px;font-weight:900}" +
    ".coi-infernal-pin{display:block;width:58px;aspect-ratio:3/4;object-fit:contain;pointer-events:none;" +
    "filter:drop-shadow(0 6px 10px rgba(0,0,0,.7)) drop-shadow(0 0 10px rgba(255,84,20,.45))}" +
    "#city .building.castle img.coi-infernal-btn{width:92px;height:96px;object-fit:contain;display:block}" +
    "@media(max-width:640px){.coi-infernal-cidade{height:min(66%,380px)}" +
    "#city .building.castle img.coi-infernal-btn{width:74px;height:78px}}";
  document.head.appendChild(style);

  var ids = {};        // nome -> id no catálogo (resolvido por nome)
  var skinId = 0;      // id da skin premium equipada (0 = nenhuma)
  var equipada = false; // o reino atual está com uma premium equipada

  function token() {
    try { return localStorage.getItem("coi_game_token") || sessionStorage.getItem("coi_game_token") || ""; }
    catch (e) { return ""; }
  }

  function aplicarCidade() {
    var city = document.getElementById("city");
    if (!city) return;
    var existente = city.querySelector(":scope > .coi-infernal-cidade");
    if (!equipada) {
      if (existente) existente.remove();
      delete city.dataset.skinInfernal;
      return;
    }
    city.dataset.skinInfernal = NOME;
    if (existente && existente.dataset.nome !== NOME) { existente.remove(); existente = null; }
    if (!existente) {
      var fig = document.createElement("figure");
      fig.className = "coi-infernal-cidade";
      fig.dataset.nome = NOME;
      fig.style.aspectRatio = SKINS[NOME].aspecto;
      fig.style.height = SKINS[NOME].altura;
      fig.style.width = SKINS[NOME].largura;
      fig.setAttribute("aria-label", NOME);
      var img = document.createElement("img");
      img.src = ARTE; img.alt = NOME;
      var cap = document.createElement("figcaption");
      cap.textContent = "🔥 " + NOME;
      fig.append(img, cap);
      city.appendChild(fig);
    }
    // Botão do castelo na grade: pintura no lugar do vetor.
    var btn = city.querySelector(".building.castle");
    var btnImg = btn && btn.querySelector("img.coi-infernal-btn");
    if (btnImg && btnImg.dataset.nome !== NOME) { btnImg.src = ARTE; btnImg.alt = NOME; btnImg.dataset.nome = NOME; }
    if (btn && !btnImg) {
      var atual = btn.querySelector(".building-art");
      if (atual) {
        var nova = document.createElement("img");
        nova.src = ARTE; nova.alt = NOME;
        nova.className = "building-art coi-infernal-btn";
        nova.dataset.nome = NOME;
        atual.replaceWith(nova);
      }
    }
  }

  function aplicarMapa() {
    var visual = window.__coiWorldMapState || {};
    var territorios = {};
    (visual.territories || []).forEach(function (t) { territorios[Number(t.id)] = t; });
    document.querySelectorAll(".territory-pin.castle").forEach(function (pin) {
      var t = territorios[Number(pin.dataset.territoryId)] || {};
      var nomePin = Object.keys(ids).find(function (n) { return ids[n] > 0 && Number(t.castle_skin_id || 0) === ids[n]; });
      var comSkin = Boolean(nomePin);
      var antiga = pin.querySelector(".coi-infernal-pin");
      var original = pin.querySelector(".territory-castle-art");
      if (!comSkin) {
        if (antiga) antiga.remove();
        if (original && pin.dataset.skinInfernal) original.style.display = "";
        delete pin.dataset.skinInfernal;
        return;
      }
      pin.dataset.skinInfernal = nomePin;
      if (original) original.style.display = "none";
      if (antiga && antiga.dataset.nome !== nomePin) { antiga.remove(); antiga = null; }
      if (!antiga) {
        var img = document.createElement("img");
        img.className = "coi-infernal-pin";
        img.dataset.nome = nomePin;
        img.style.width = SKINS[nomePin].pin;
        img.style.aspectRatio = SKINS[nomePin].aspecto;
        img.src = SKINS[nomePin].arte; img.alt = nomePin;
        pin.insertBefore(img, pin.firstChild);
      }
    });
    // Marcador da própria casa.
    var home = document.querySelector(".map-center");
    if (home) {
      var imgHome = home.querySelector(".coi-infernal-pin");
      if (equipada && !imgHome) {
        var svg = home.querySelector("svg");
        if (svg) svg.style.display = "none";
        var nova = document.createElement("img");
        nova.className = "coi-infernal-pin";
        nova.style.width = "46px";
        nova.src = ARTE; nova.alt = NOME;
        home.insertBefore(nova, home.firstChild);
        home.dataset.skinInfernal = NOME;
      } else if (!equipada && imgHome) {
        imgHome.remove();
        var svg2 = home.querySelector("svg");
        if (svg2) svg2.style.display = "";
        delete home.dataset.skinInfernal;
      }
    }
  }

  function aplicar() { aplicarCidade(); aplicarMapa(); }

  // Fixture declarada p/ prova: aplica um estado sem tocar o servidor.
  window.COI_SKIN_INFERNAL = {
    nome: NOME, arte: ARTE,
    aplicarCom: function (estado) {
      if (estado.nome && SKINS[estado.nome]) { NOME = estado.nome; ARTE = SKINS[NOME].arte; }
      if (estado.skinId) { skinId = Number(estado.skinId); ids[NOME] = skinId; }
      equipada = Boolean(estado.equipada);
      aplicar();
      return { skinId: skinId, equipada: equipada, nome: NOME };
    },
    estadoAtual: function () { return { skinId: skinId, equipada: equipada, nome: NOME, ids: ids }; }
  };

  function sincronizarCatalogo() {
    fetch("/api/store/catalog", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cat) {
        ((cat && cat.skins) || []).forEach(function (s) {
          if (SKINS[s.name]) ids[s.name] = Number(s.id) || 0;
        });
        aplicar();
      })
      .catch(function () { /* mantém o visual atual */ });
  }
  function sincronizarEstado() {
    if (!token()) return;
    fetch("/api/game/state", { cache: "no-store", headers: { Authorization: "Bearer " + token() } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var st = d && d.state;
        if (!st) return;
        var ativa = st.activeCastleSkin || {};
        if (SKINS[ativa.name]) {
          NOME = ativa.name; ARTE = SKINS[NOME].arte;
          if (ativa.id) { skinId = Number(ativa.id); ids[NOME] = skinId; }
          equipada = true;
        } else {
          equipada = false;
        }
        aplicar();
      })
      .catch(function () { /* mantém o visual atual */ });
  }
  // Reage na hora a equipar/desequipar na tela do reino.
  window.addEventListener("coi:kingdom-render", function (event) {
    var d = event.detail || {};
    var nomeEq = Object.keys(ids).find(function (n) { return ids[n] > 0 && Number(d.castleSkinId || 0) === ids[n]; });
    if (nomeEq) {
      NOME = nomeEq; ARTE = SKINS[NOME].arte; skinId = ids[NOME];
      equipada = true;
      aplicar();
    } else if (Object.keys(ids).length) {
      equipada = false;
      aplicar();
    } else {
      sincronizarEstado();
    }
  });
  sincronizarCatalogo();
  sincronizarEstado();
  setInterval(sincronizarEstado, 60000);
  // Pins/cidade são redesenhados pelas telas; reaplica de forma idempotente.
  setInterval(aplicar, 1500);
})();
