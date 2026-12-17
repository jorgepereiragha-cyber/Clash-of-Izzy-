// Dentro do castelo (entrada) e mapa jogavel em tela cheia.
// Reaproveita os paineis e regras existentes: move o painel real para a
// janela do edificio e devolve ao fechar. Nao muda preco, bonus nem progresso.
(function () {
  "use strict";
  var path = location.pathname;
  var isKingdom = /kingdom/.test(path);
  var isWorld = /world/.test(path);
  if (!isKingdom && !isWorld) return;

  var ED = "/assets/art/pintado/edificios/";
  function arte(tipo) {
    if (tipo === "watchtower") return "/assets/art/folha-final/torre-de-vigia.webp";
    if (tipo === "castle") return "/assets/art/pintado/castelo-cidade.webp";
    return ED + tipo + ".webp";
  }
  var NOMES = { castle: "Castelo", barracks: "Quartel", archery_range: "Campo de arqueiros",
    stable: "Estábulo", siege_workshop: "Oficina de cerco", academy: "Academia",
    watchtower: "Torre de Vigia", wall: "Muralha", hospital: "Hospital",
    summon_altar: "Altar de Convocação", dragon_nest: "Ninho de Dragões",
    market: "Mercado", embassy: "Embaixada da Aliança", warehouse: "Armazém",
    farm: "Fazenda", lumber_mill: "Serraria", quarry: "Pedreira", iron_mine: "Mina de Ferro" };
  var PAPEIS = { barracks: "Treinar infantaria: milícia, espadachim e lanceiro.",
    archery_range: "Treinar arqueiros e besteiros.", stable: "Treinar cavalaria e cavaleiros.",
    siege_workshop: "Treinar catapulta, aríete e trabuquete.",
    academy: "Pesquisar tecnologias e treinar magos.",
    watchtower: "Marchas, ataques chegando e defesa do reino.",
    wall: "Defesa, escudo e herói na muralha.", hospital: "Curar tropas feridas.",
    summon_altar: "Convocar heróis.", dragon_nest: "Dragões, ovos e bônus do equipado.",
    market: "Mercador, trocas e loja.", embassy: "Aliança, membros e guerra.",
    warehouse: "Capacidade de armazenamento.", farm: "Produção de comida.",
    lumber_mill: "Produção de madeira.", quarry: "Produção de pedra.",
    iron_mine: "Produção de ferro.", castle: "Centro do reino e Prestige." };

  // Tira emoji de titulos e botoes (arte do jogo no lugar).
  var EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B00}-\u{2BFF}]/gu;
  function limparEmoji(raiz) {
    (raiz || document).querySelectorAll("h1,h2,h3,button,a,summary").forEach(function (el) {
      if (el.children.length && el.querySelector("img,svg,select,input")) return;
      var t = el.textContent;
      if (t && EMOJI.test(t)) el.textContent = t.replace(EMOJI, "").replace(/\s+/g, " ").trim();
      EMOJI.lastIndex = 0;
    });
  }

  // ---------- Janela sobre a cidade/mapa ----------
  var fundo = null, janela = null, movidos = [];
  function fecharJanela() {
    movidos.forEach(function (m) {
      if (m.placeholder.parentNode) m.placeholder.parentNode.insertBefore(m.node, m.placeholder);
      m.placeholder.remove();
      if (m.eraOculto) m.node.hidden = true;
    });
    movidos = [];
    if (fundo) fundo.remove();
    if (janela) janela.remove();
    fundo = janela = null;
  }
  function moverParaJanela(node, corpo) {
    if (!node) return false;
    var ph = document.createComment("coi-janela");
    node.parentNode.insertBefore(ph, node);
    movidos.push({ node: node, placeholder: ph, eraOculto: node.hidden });
    node.hidden = false;
    corpo.appendChild(node);
    return true;
  }
  function abrirJanela(tipo, titulo, subtitulo) {
    fecharJanela();
    fundo = document.createElement("div");
    fundo.className = "coi-janela-fundo";
    fundo.addEventListener("click", fecharJanela);
    janela = document.createElement("section");
    janela.className = "coi-janela";
    janela.setAttribute("role", "dialog");
    janela.setAttribute("aria-label", titulo);
    var cabeca = document.createElement("div");
    cabeca.className = "coi-janela-cabeca";
    var img = document.createElement("img");
    img.src = arte(tipo); img.alt = "";
    var textos = document.createElement("div");
    var h = document.createElement("h2"); h.textContent = titulo;
    var s = document.createElement("small"); s.textContent = subtitulo || "";
    textos.append(h, s);
    var fechar = document.createElement("button");
    fechar.type = "button"; fechar.className = "coi-janela-fechar secondary";
    fechar.textContent = "×"; fechar.setAttribute("aria-label", "Fechar e voltar");
    fechar.addEventListener("click", fecharJanela);
    cabeca.append(img, textos, fechar);
    var corpo = document.createElement("div");
    corpo.className = "coi-janela-corpo";
    janela.append(cabeca, corpo);
    document.body.append(fundo, janela);
    return corpo;
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") fecharJanela(); });

  function painelDe(id) {
    var el = document.getElementById(id);
    return el ? (el.closest("section.panel,section,details") || el) : null;
  }
  function linhaMelhoria(tipo, corpo) {
    var original = document.querySelector('#buildings [data-upgrade="' + tipo + '"]');
    if (!original) return;
    var linha = original.closest(".building-row");
    if (!linha) return;
    var clone = linha.cloneNode(true);
    clone.querySelectorAll("img").forEach(function (i) { i.remove(); });
    var btn = clone.querySelector("[data-upgrade]");
    if (btn) btn.addEventListener("click", function () { original.click(); setTimeout(fecharJanela, 400); });
    var caixa = document.createElement("div");
    caixa.className = "panel";
    var h = document.createElement("h2"); h.textContent = "Melhorar edifício";
    caixa.append(h, clone);
    corpo.appendChild(caixa);
  }
  function acaoLink(corpo, href, texto) {
    var a = document.createElement("a");
    a.className = "coi-janela-acao"; a.href = href; a.textContent = texto;
    corpo.appendChild(a);
  }
  function textoPainel(corpo, titulo, texto) {
    var caixa = document.createElement("div");
    caixa.className = "panel";
    var h = document.createElement("h2"); h.textContent = titulo;
    var p = document.createElement("p"); p.className = "muted"; p.textContent = texto;
    caixa.append(h, p); corpo.appendChild(caixa);
  }

  // ---------- Cidade: dentro do castelo ----------
  if (isKingdom) {
    document.body.classList.add("coi-dentro");
    var sair = document.createElement("a");
    sair.className = "coi-sair-mapa"; sair.href = "/world.html";
    sair.innerHTML = '<img src="/assets/art/pintado/mapa-mundial-goat23.webp" alt="">Sair para o mapa';
    document.body.appendChild(sair);
    var poder = document.createElement("div");
    poder.className = "coi-poder-topo"; poder.textContent = "Poder —";
    document.body.appendChild(poder);
    var filas = document.createElement("button");
    filas.type = "button"; filas.className = "coi-filas-topo secondary";
    filas.textContent = "Filas do reino";
    filas.addEventListener("click", function () {
      var corpo = abrirJanela("castle", "Filas do reino", "Construção, treino e pesquisa em andamento");
      moverParaJanela(painelDe("queues"), corpo);
    });
    document.body.appendChild(filas);

    function atualizarTopo() {
      var p = document.getElementById("coiHudPower");
      var c = document.getElementById("coiHudCastle");
      var a = document.getElementById("coiHudArmy");
      if (p && p.textContent.trim() !== "—") {
        poder.textContent = "Castelo " + (c ? c.textContent : "") + " · Poder " + p.textContent +
          (a ? " · Exército " + a.textContent : "");
      }
      var q = document.getElementById("queues");
      if (q) {
        var rodando = q.querySelectorAll(".queue-card").length;
        filas.textContent = rodando ? rodando + " fila(s) em andamento" : "Filas do reino";
      }
    }
    setInterval(atualizarTopo, 1500); atualizarTopo();

    // Menu curto nas bordas com arte, sem emoji.
    var dock = document.querySelector(".coi-mobile-dock");
    if (dock) {
      var itens = [["castle", "Cidade", "#city"], ["barracks", "Tropas", null],
        ["watchtower", "Mapa", "/world.html"], ["embassy", "Chat", null],
        ["castle", "Ranking", null], ["market", "Loja", "/apoie.html"]];
      dock.innerHTML = "";
      itens.forEach(function (item) {
        var a = document.createElement("a");
        a.href = item[2] || "#";
        a.innerHTML = '<img src="' + arte(item[0]) + '" alt=""><span>' + item[1] + "</span>";
        if (!item[2]) a.addEventListener("click", function (e) { e.preventDefault();
          if (item[1] === "Chat") abrirChatMundial();
          else if (item[1] === "Ranking") abrirRanking();
          else abrirEdificio("barracks"); });
        if (item[1] === "Cidade") a.addEventListener("click", function (e) { e.preventDefault(); fecharJanela(); });
        dock.appendChild(a);
      });
    }


    // Chat mundial e ranking global de poder, em janela sobre o castelo.
    function tokenJogo() {
      try { return localStorage.getItem("coi_game_token") || sessionStorage.getItem("coi_game_token") || ""; }
      catch (e) { return ""; }
    }
    function apiJogo(path, options) {
      options = options || {};
      options.headers = Object.assign({ "Content-Type": "application/json",
        "Authorization": "Bearer " + tokenJogo() }, options.headers || {});
      return fetch("/api" + path, options).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error(d.error || "Falha ao falar com o servidor.");
          return d;
        });
      });
    }
    function abrirChatMundial() {
      var corpo = abrirJanela("embassy", "Chat mundial", "Todos os reinos · últimas 50 mensagens");
      var caixa = document.createElement("div"); caixa.className = "panel";
      var lista = document.createElement("div");
      lista.style.cssText = "display:grid;gap:6px;max-height:46vh;overflow:auto;margin-bottom:10px";
      lista.textContent = "Carregando…";
      var linha = document.createElement("div");
      linha.style.cssText = "display:flex;gap:8px";
      var input = document.createElement("input");
      input.type = "text"; input.maxLength = 300; input.placeholder = "Mensagem para todos os reinos";
      input.style.flex = "1"; input.setAttribute("aria-label", "Mensagem do chat mundial");
      var enviar = document.createElement("button");
      enviar.type = "button"; enviar.className = "coi-janela-acao"; enviar.textContent = "Enviar";
      linha.append(input, enviar);
      caixa.append(lista, linha);
      corpo.appendChild(caixa);
      function desenhar(msgs) {
        lista.innerHTML = "";
        if (!msgs.length) { lista.textContent = "Nenhuma mensagem ainda. Seja o primeiro a falar."; return; }
        msgs.forEach(function (m) {
          var p = document.createElement("p"); p.style.margin = "0";
          var quem = document.createElement("strong");
          quem.textContent = (m.alliance_tag ? "[" + m.alliance_tag + "] " : "") +
            m.kingdom_name + " (Castelo " + m.castle_level + "): ";
          p.append(quem, document.createTextNode(m.message));
          lista.appendChild(p);
        });
        lista.scrollTop = lista.scrollHeight;
      }
      function carregar() {
        apiJogo("/game/chat/world").then(function (d) { desenhar(d.messages || []); })
          .catch(function (e) { lista.textContent = e.message; });
      }
      function mandar() {
        var texto = input.value.trim();
        if (!texto) return;
        enviar.disabled = true;
        apiJogo("/game/chat/world", { method: "POST", body: JSON.stringify({ message: texto }) })
          .then(function (d) { input.value = ""; desenhar(d.messages || []); })
          .catch(function (e) { lista.textContent = e.message; })
          .finally(function () { enviar.disabled = false; });
      }
      enviar.addEventListener("click", mandar);
      input.addEventListener("keydown", function (e) { if (e.key === "Enter") mandar(); });
      carregar();
    }
    function abrirRanking() {
      var corpo = abrirJanela("castle", "Ranking de poder", "Reinos mais poderosos do mundo");
      var caixa = document.createElement("div"); caixa.className = "panel";
      caixa.textContent = "Carregando…";
      corpo.appendChild(caixa);
      apiJogo("/game/ranking/power").then(function (d) {
        caixa.innerHTML = "";
        var meu = document.createElement("p");
        meu.innerHTML = "";
        meu.textContent = "Seu reino: " + d.myRank + "º de " + d.totalKingdoms +
          " · Poder " + Number(d.myPower).toLocaleString("pt-BR");
        caixa.appendChild(meu);
        (d.ranking || []).forEach(function (r) {
          var p = document.createElement("p"); p.style.margin = "4px 0";
          p.textContent = r.rank + "º " + (r.alliance_tag ? "[" + r.alliance_tag + "] " : "") +
            r.kingdom_name + " · Castelo " + r.castle_level +
            (Number(r.prestige) > 0 ? " P" + r.prestige : "") +
            " · Poder " + Number(r.power).toLocaleString("pt-BR");
          caixa.appendChild(p);
        });
      }).catch(function (e) { caixa.textContent = e.message; });
    }

    // Altar e Ninho dentro da cena, como edificios.
    function pinEspecial(tipo, left, top) {
      var cidade = document.getElementById("city");
      if (!cidade || cidade.querySelector('[data-coi-especial="' + tipo + '"]')) return;
      var b = document.createElement("button");
      b.type = "button"; b.className = "building"; b.dataset.coiEspecial = tipo;
      b.style.left = left; b.style.top = top;
      b.innerHTML = '<img class="building-art coi-arte-pintada" src="' + arte(tipo) + '" alt="">' +
        "<strong>" + NOMES[tipo] + "</strong><small>Entrar</small>";
      b.addEventListener("click", function () { abrirEdificio(tipo); });
      cidade.appendChild(b);
    }
    pinEspecial("summon_altar", "30%", "38%");
    pinEspecial("dragon_nest", "70%", "38%");

    function abrirEdificio(tipo) {
      var btn = document.querySelector('#city .building[data-building="' + tipo + '"]');
      var nivel = btn ? (btn.querySelector("small") || {}).textContent : "";
      var corpo = abrirJanela(tipo, NOMES[tipo] || tipo, (nivel ? nivel + " · " : "") + (PAPEIS[tipo] || ""));
      linhaMelhoria(tipo, corpo);
      var treino = ["barracks", "archery_range", "stable", "siege_workshop"];
      if (treino.indexOf(tipo) >= 0 || tipo === "academy") {
        if (tipo === "academy") moverParaJanela(painelDe("researchForm"), corpo);
        moverParaJanela(painelDe("trainingForm"), corpo);
        var site = document.getElementById("trainingSite");
        if (site) { site.value = tipo; site.dispatchEvent(new Event("change", { bubbles: true })); }
        moverParaJanela(painelDe("queues"), corpo);
      } else if (tipo === "hospital") {
        if (!moverParaJanela(document.getElementById("coiHospitalPanel"), corpo))
          textoPainel(corpo, "Hospital", "Nenhum ferido aguardando cura.");
      } else if (tipo === "wall" || tipo === "watchtower") {
        var defesa = document.getElementById("pvpMarchasPanel");
        if (defesa) moverParaJanela(defesa, corpo);
        else textoPainel(corpo, "Defesa do reino", "Sincronizando muralha, escudo e herói defensor…");
        moverParaJanela(painelDe("queues"), corpo);
        moverParaJanela(painelDe("battleReplayList"), corpo);
      } else if (tipo === "dragon_nest") {
        moverParaJanela(document.getElementById("coiDragonPanel"), corpo);
      } else if (tipo === "summon_altar") {
        textoPainel(corpo, "Convocar heróis", "Heróis das civilizações, lendas da história e Valhalla, com retrato pintado.");
        acaoLink(corpo, "/equipment-ui.html#hero-summon-title", "Entrar no Altar e convocar");
      } else if (tipo === "market") {
        acaoLink(corpo, "/market.html#merchant", "Visitar o mercador");
        acaoLink(corpo, "/apoie.html", "Loja do reino (Pix e WhatsApp)");
        moverParaJanela(document.getElementById("coiBackpackPanel"), corpo);
      } else if (tipo === "embassy") {
        acaoLink(corpo, "/alliance.html", "Entrar na aliança");
      } else if (tipo === "castle") {
        moverParaJanela(painelDe("castleVipProgress"), corpo);
        moverParaJanela(document.getElementById("coiMailboxPanel"), corpo);
        moverParaJanela(document.getElementById("coiBackpackPanel"), corpo);
      } else {
        moverParaJanela(painelDe("queues"), corpo);
      }
      limparEmoji(corpo);
    }
    window.__coiAbrirEdificio = abrirEdificio;

    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#city .building[data-building]");
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      abrirEdificio(b.dataset.building);
    }, true);
  }

  // ---------- Mapa mundial jogavel ----------
  if (isWorld) {
    document.body.classList.add("coi-mapa");
    var voltar = document.createElement("a");
    voltar.className = "coi-voltar-castelo"; voltar.href = "/kingdom.html";
    voltar.innerHTML = '<img src="/assets/art/pintado/castelo-cidade.webp" alt="">Voltar ao castelo';
    document.body.appendChild(voltar);
    var botoes = document.createElement("div");
    botoes.className = "coi-mapa-botoes";
    [["Marchas", "marches"], ["Coleta e rallies", "rally-ui-panel"], ["Depósito", "expedition-overflow-panel"]]
      .forEach(function (item) {
        var b = document.createElement("button");
        b.type = "button"; b.textContent = item[0];
        b.addEventListener("click", function () {
          var corpo = abrirJanela("watchtower", item[0], "Sem sair do mapa");
          if (!moverParaJanela(document.getElementById(item[1]), corpo))
            textoPainel(corpo, item[0], "Sincronizando…");
          limparEmoji(corpo);
        });
        botoes.appendChild(b);
      });
    document.body.appendChild(botoes);

    // Contra-escala: marcador do mesmo tamanho em qualquer zoom.
    var conteudo = document.getElementById("mapContent");
    function contraEscala() {
      if (!conteudo) return;
      var m = /scale\(([\d.]+)\)/.exec(conteudo.style.transform || "");
      var zoom = m ? Math.max(1, parseFloat(m[1])) : 1;
      conteudo.style.setProperty("--coi-pin-scale", String(1 / zoom));
    }
    if (conteudo) new MutationObserver(contraEscala).observe(conteudo, { attributes: true, attributeFilter: ["style"] });
    contraEscala();

    // Densidade: nada empilhado. Prioridade Trono, seu castelo, monstro,
    // selecionado; o resto aparece conforme aproxima.
    function densidade() {
      var mapa = document.getElementById("worldMap");
      if (!mapa) return;
      var caixa = mapa.getBoundingClientRect();
      var pins = Array.prototype.slice.call(
        mapa.querySelectorAll(".territory-pin,.resource-node-pin,.world-monster-pin"));
      function prioridade(p) {
        if (p.classList.contains("selected")) return 0;
        if (p.classList.contains("throne")) return 1;
        if (p.classList.contains("owned")) return 2;
        if (p.classList.contains("world-monster-pin")) return 3;
        if (p.classList.contains("castle")) return 4;
        return 5;
      }
      pins.sort(function (a, b) { return prioridade(a) - prioridade(b); });
      var ocupados = [];
      pins.forEach(function (p) {
        if (p.hidden || p.hasAttribute("data-outside-sector")) return;
        p.removeAttribute("data-coi-densidade");
        var r = p.getBoundingClientRect();
        if (!r.width) return;
        var cx = r.left + r.width / 2 - caixa.left;
        var cy = r.top + r.height / 2 - caixa.top;
        var raio = p.classList.contains("castle") || p.classList.contains("world-monster-pin") ? 34 : 24;
        var colide = ocupados.some(function (o) {
          return Math.abs(o.x - cx) < (o.raio + raio) && Math.abs(o.y - cy) < (o.raio + raio) * 0.8;
        });
        if (colide && prioridade(p) > 2) p.setAttribute("data-coi-densidade", "oculto");
        else ocupados.push({ x: cx, y: cy, raio: raio });
      });
    }
    setInterval(densidade, 1200);
    document.addEventListener("click", function (e) {
      var pin = e.target.closest && e.target.closest(".territory-pin,.resource-node-pin,.world-monster-pin");
      if (pin) setTimeout(function () {
        var no = pin.classList.contains("resource-node-pin");
        var corpo = abrirJanela(no ? "farm" : "watchtower",
          no ? "Nó de recursos" : "Destino da expedição",
          no ? "Coleta, ocupação e regeneração sem sair do mapa"
             : "Marcha, coleta, caça e ataque sem sair do mapa");
        moverParaJanela(document.getElementById(no ? "rally-ui-panel" : "worldTargetPanel"), corpo);
        limparEmoji(corpo);
      }, 350);
      setTimeout(densidade, 500);
    });
  }

  limparEmoji(document);
  setInterval(function () { limparEmoji(document); }, 3000);
})();
