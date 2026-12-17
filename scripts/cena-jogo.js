// Cena de jogo em canvas proprio (sem Phaser/PixiJS: zero peso extra).
// Cidade e mapa sao renderizados como jogo: camera, arrastar, pinca/zoom,
// entidades desenhadas na cena e toque por hit-test. As regras continuam
// nos sistemas existentes: o toque chama a selecao real do mapa e a janela
// real do edificio. Arte original do Clash of Izzy, sem copiar outro jogo.
(function () {
  "use strict";
  var isKingdom = /kingdom/.test(location.pathname);
  var isWorld = /world/.test(location.pathname);
  if (!isKingdom && !isWorld) return;
  document.body.classList.add("coi-cena");

  var ED = "/assets/art/pintado/edificios/";
  function arteEdificio(tipo) {
    return tipo === "watchtower" ? "/assets/art/folha-final/torre-de-vigia.webp" : ED + tipo + ".webp";
  }
  var NOMES = { castle: "Castelo", barracks: "Quartel", archery_range: "Campo de arqueiros",
    stable: "Estábulo", siege_workshop: "Oficina de cerco", academy: "Academia",
    watchtower: "Torre de Vigia", wall: "Muralha", hospital: "Hospital",
    summon_altar: "Altar de Convocação", dragon_nest: "Ninho de Dragões",
    market: "Mercado", embassy: "Embaixada", warehouse: "Armazém",
    farm: "Fazenda", lumber_mill: "Serraria", quarry: "Pedreira", iron_mine: "Mina de Ferro" };
  // Posicoes na cidade (mundo 1600x1250), castelo no centro.
  var POS_CIDADE = {
    castle: [800, 470], farm: [255, 255], embassy: [525, 195], warehouse: [1075, 195],
    lumber_mill: [1345, 255], quarry: [195, 530], summon_altar: [440, 445],
    dragon_nest: [1160, 445], iron_mine: [1405, 530], market: [255, 795],
    hospital: [525, 855], wall: [800, 905], watchtower: [1075, 855],
    academy: [1345, 795], barracks: [255, 1085], archery_range: [560, 1125],
    stable: [1040, 1125], siege_workshop: [1345, 1085]
  };
  var MUNDO = isKingdom ? { w: 1600, h: 1250 } : { w: 2400, h: 1800 };

  // ---------- imagens ----------
  var imagens = {};
  var redesenharPendente = false;
  function imagem(src) {
    if (!src) return null;
    if (!imagens[src]) {
      var img = new Image();
      img.decoding = "async";
      img.onload = function () { pedirDesenho(); };
      img.src = src;
      imagens[src] = img;
    }
    var i = imagens[src];
    return i.complete && i.naturalWidth ? i : null;
  }

  // ---------- canvas + camera ----------
  var canvas = document.createElement("canvas");
  canvas.className = "coi-cena-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", isKingdom
    ? "Cidade dentro do castelo. Arraste para mover, aproxime com dois dedos e toque em um edifício."
    : "Mapa mundial. Arraste para mover, aproxime com dois dedos e toque em castelo, monstro, nó ou Trono.");
  document.body.appendChild(canvas);
  var ctx = canvas.getContext("2d", { alpha: false });
  var canvasParticulas = document.createElement("canvas");
  canvasParticulas.className = "coi-cena-particulas";
  canvasParticulas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvasParticulas);
  var ctxParticulas = canvasParticulas.getContext("2d");
  var mini = null, miniCtx = null;
  if (isWorld) {
    mini = document.createElement("canvas");
    mini.className = "coi-cena-minimapa";
    mini.setAttribute("aria-label", "Minimapa. Toque para mover a câmera.");
    document.body.appendChild(mini);
    miniCtx = mini.getContext("2d");
  }
  var vista = { w: 0, h: 0, dpr: 1 };
  var camera = { x: MUNDO.w / 2, y: MUNDO.h / 2, escala: 0.5 };
  var cameraPronta = false;
  var entidades = [];       // {x,y,tamanho,tipo,nome,nivel,arte,acao,prioridade,selecionado,cor}
  var visiveis = [];        // entidades + aglomerados desenhados (hit-test)
  var marchas = [];
  var selecionadoCidade = null;

  function escalaMinima() { return Math.min(vista.w / MUNDO.w, vista.h / MUNDO.h) * 0.98; }
  function limitarCamera() {
    camera.escala = Math.max(escalaMinima(), Math.min(1.6, camera.escala));
    var meiaW = vista.w / (2 * camera.escala), meiaH = vista.h / (2 * camera.escala);
    camera.x = meiaW >= MUNDO.w / 2 ? MUNDO.w / 2
      : Math.max(meiaW - 120, Math.min(MUNDO.w - meiaW + 120, camera.x));
    camera.y = meiaH >= MUNDO.h / 2 ? MUNDO.h / 2
      : Math.max(meiaH - 120, Math.min(MUNDO.h - meiaH + 120, camera.y));
  }
  function paraTela(x, y) {
    return { x: (x - camera.x) * camera.escala + vista.w / 2,
             y: (y - camera.y) * camera.escala + vista.h / 2 };
  }
  function paraMundo(px, py) {
    return { x: (px - vista.w / 2) / camera.escala + camera.x,
             y: (py - vista.h / 2) / camera.escala + camera.y };
  }
  function ajustarCanvas() {
    var mem = Number(navigator.deviceMemory || 4);
    vista.dpr = Math.min(window.devicePixelRatio || 1, mem <= 3 ? 1.25 : 1.75);
    vista.w = window.innerWidth; vista.h = window.innerHeight;
    canvas.width = Math.round(vista.w * vista.dpr);
    canvas.height = Math.round(vista.h * vista.dpr);
    canvasParticulas.width = canvas.width;
    canvasParticulas.height = canvas.height;
    if (mini) {
      var r = mini.getBoundingClientRect();
      mini.width = Math.round(r.width * vista.dpr);
      mini.height = Math.round(r.height * vista.dpr);
    }
    if (!cameraPronta) {
      camera.escala = isKingdom
        ? Math.max(vista.w / 920, vista.h / 1450)
        : Math.max(vista.w / 1180, vista.h / 1550);
      camera.y = isKingdom ? 620 : MUNDO.h / 2;
      cameraPronta = true;
    }
    limitarCamera(); pedirDesenho();
  }
  window.addEventListener("resize", ajustarCanvas);
  window.addEventListener("orientationchange", function () { setTimeout(ajustarCanvas, 250); });

  // Controles de camera nas bordas.
  var controles = document.createElement("div");
  controles.className = "coi-cena-camera";
  [["+", "Aproximar", 1.3], ["−", "Afastar", 1 / 1.3], ["Geral", "Ver tudo", 0],
   ["Centro", isKingdom ? "Castelo" : "Meu castelo", -1]].forEach(function (item) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = item[0]; b.setAttribute("aria-label", item[1]);
    b.addEventListener("click", function () {
      if (item[2] > 0) zoomEm(vista.w / 2, vista.h / 2, item[2]);
      else if (item[2] === 0) { camera.escala = escalaMinima(); camera.x = MUNDO.w / 2; camera.y = MUNDO.h / 2; }
      else centrarPrincipal();
      limitarCamera(); pedirDesenho();
    });
    controles.appendChild(b);
  });
  document.body.appendChild(controles);

  // Objetivo real (sem objetivo fixo do prototipo): derivado do estado.
  var objetivo = document.createElement("div");
  objetivo.className = "coi-cena-objetivo";
  objetivo.textContent = isKingdom ? "Objetivo: fortaleça o reino" : "Objetivo: explore o mapa";
  document.body.appendChild(objetivo);
  function atualizarObjetivo() {
    var texto;
    if (isKingdom) {
      var nivel = Number((document.getElementById("coiHudCastle") || {}).textContent) || 0;
      var filas = document.querySelectorAll("#queues .queue-card").length;
      texto = filas ? "Objetivo: fila em andamento (" + filas + ") · prepare tropas e saia para o mapa"
        : nivel && nivel < 3 ? "Objetivo: evolua o Castelo ao nível 3"
        : "Objetivo: treine tropas, evolua edifícios e dispute o Trono";
    } else {
      var marchasAtivas = marchas.length;
      texto = marchasAtivas ? "Objetivo: " + marchasAtivas + " marcha(s) em andamento"
        : "Objetivo: cace monstros, colete nós e dispute o Trono";
    }
    if (objetivo.textContent !== texto) objetivo.textContent = texto;
  }

  // Toast curto, sem emoji.
  var toast = document.createElement("div");
  toast.className = "coi-cena-toast"; toast.hidden = true;
  toast.setAttribute("role", "status");
  document.body.appendChild(toast);
  var toastTimer = null;
  function mostrarToast(texto) {
    toast.textContent = String(texto || "").replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").trim();
    if (!toast.textContent) return;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 2600);
  }

  // Som procedural opcional (desligado por padrao, sem autoplay).
  var somLigado = false;
  try { somLigado = localStorage.getItem("coi_cena_som") === "1"; } catch (e) {}
  var audioCtx = null;
  function tocarSom(freq) {
    if (!somLigado) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var osc = audioCtx.createOscillator(), ganho = audioCtx.createGain();
      osc.type = "triangle"; osc.frequency.value = freq || 520;
      ganho.gain.setValueAtTime(0.06, audioCtx.currentTime);
      ganho.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.16);
      osc.connect(ganho); ganho.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.17);
    } catch (e) {}
  }
  var botaoSom = document.createElement("button");
  botaoSom.type = "button";
  botaoSom.textContent = somLigado ? "Som ligado" : "Som";
  botaoSom.setAttribute("aria-label", "Alternar som da cena");
  botaoSom.addEventListener("click", function () {
    somLigado = !somLigado;
    try { localStorage.setItem("coi_cena_som", somLigado ? "1" : "0"); } catch (e) {}
    botaoSom.textContent = somLigado ? "Som ligado" : "Som";
    tocarSom(660);
    mostrarToast(somLigado ? "Som da cena ligado" : "Som da cena desligado");
  });
  controles.appendChild(botaoSom);

  // Cartao de selecao do mapa: tocar seleciona, botao abre a acao real.
  var cartao = document.createElement("section");
  cartao.className = "coi-cena-cartao"; cartao.hidden = true;
  cartao.innerHTML = '<img alt=""><div><strong></strong><small></small></div>' +
    '<button type="button" class="coi-cena-cartao-acao">Abrir</button>' +
    '<button type="button" class="coi-cena-cartao-fechar" aria-label="Fechar seleção">×</button>';
  document.body.appendChild(cartao);
  var cartaoEntidade = null;
  function esconderCartao() { cartao.hidden = true; cartaoEntidade = null; }
  cartao.querySelector(".coi-cena-cartao-fechar").addEventListener("click", esconderCartao);
  cartao.querySelector(".coi-cena-cartao-acao").addEventListener("click", function () {
    var e = cartaoEntidade;
    esconderCartao();
    tocarSom(620);
    if (e && e.pin) e.pin.click();
  });
  function mostrarCartao(e) {
    cartaoEntidade = e;
    var img = cartao.querySelector("img");
    if (e.arte) { img.src = e.arte; img.hidden = false; } else img.hidden = true;
    cartao.querySelector("strong").textContent = e.nome;
    var detalhes = { casa: "Seu castelo", castelo: "Castelo de jogador", trono: "Trono Imperial",
      monstro: "Criatura para caçar", no: "Nó de recursos para coletar" };
    cartao.querySelector("small").textContent =
      (detalhes[e.tipo] || "Destino") + (e.nivel ? " · Nível " + e.nivel : "");
    cartao.querySelector(".coi-cena-cartao-acao").textContent =
      e.tipo === "monstro" ? "Caçar" : e.tipo === "no" ? "Coletar" :
      e.tipo === "trono" ? "Ver Trono" : e.tipo === "casa" ? "Meu reino" : "Abrir";
    cartao.hidden = false;
  }

  // Modal de batalha/expedicao a partir do aviso real do servidor.
  var ultimoAviso = "";
  function vigiarAvisos() {
    var aviso = document.getElementById("marchNotice");
    if (!aviso || aviso.dataset.coiVigiado) return;
    aviso.dataset.coiVigiado = "1";
    new MutationObserver(function () {
      var texto = aviso.textContent.trim();
      if (!texto || texto === ultimoAviso) return;
      ultimoAviso = texto;
      if (/enviada|registrada|vitorioso|vitória|derrota|cerco|retorno/i.test(texto)) {
        mostrarToast(texto);
        tocarSom(440);
      }
    }).observe(aviso, { childList: true, characterData: true, subtree: true });
  }

  function centrarPrincipal() {
    if (isKingdom) { camera.x = 800; camera.y = 620; camera.escala = Math.max(vista.w / 920, vista.h / 1450); return; }
    var casa = entidades.filter(function (e) { return e.tipo === "casa"; })[0];
    if (casa) { camera.x = casa.x; camera.y = casa.y; }
    camera.escala = Math.max(vista.w / 1180, vista.h / 1550);
  }
  function zoomEm(px, py, fator) {
    var antes = paraMundo(px, py);
    camera.escala = Math.max(escalaMinima(), Math.min(1.6, camera.escala * fator));
    var depois = paraMundo(px, py);
    camera.x += antes.x - depois.x; camera.y += antes.y - depois.y;
    limitarCamera();
  }

  // ---------- desenho ----------
  function pedirDesenho() {
    if (redesenharPendente) return;
    redesenharPendente = true;
    requestAnimationFrame(function () { redesenharPendente = false; desenhar(); });
  }
  function retanguloArredondado(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function placa(texto, x, y, destaque) {
    ctx.font = "800 11px system-ui, sans-serif";
    var w = ctx.measureText(texto).width + 14;
    retanguloArredondado(ctx, x - w / 2, y, w, 18, 9);
    ctx.fillStyle = destaque ? "rgba(140,92,43,.94)" : "rgba(9,20,34,.86)";
    ctx.fill();
    ctx.strokeStyle = "rgba(231,189,104,.8)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#fff3da"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(texto, x, y + 9.5);
  }
  function desenharSprite(e, p, tamanhoPx) {
    var img = imagem(e.arte);
    var w = tamanhoPx, h = tamanhoPx * (e.aspecto || 0.78);
    var x = p.x - w / 2, y = p.y - h;
    // Plataforma e sombra: o objeto pertence ao terreno.
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 3, w * 0.46, Math.max(5, w * 0.13), 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(20,32,20,.38)"; ctx.fill();
    if (e.selecionado || e.tipo === "casa") {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 3, w * 0.52, Math.max(6, w * 0.16), 0, 0, Math.PI * 2);
      ctx.strokeStyle = e.tipo === "casa" ? "#8ee0a6" : "#ffe09a";
      ctx.lineWidth = 3; ctx.stroke();
    }
    if (img) {
      ctx.save();
      // Mascara em arco: tira o retangulo da pintura e integra na cena.
      ctx.beginPath();
      ctx.moveTo(x + 3, y + h);
      ctx.lineTo(x + 3, y + h * 0.34);
      ctx.quadraticCurveTo(x + 3, y + 2, p.x, y + 2);
      ctx.quadraticCurveTo(x + w - 3, y + 2, x + w - 3, y + h * 0.34);
      ctx.lineTo(x + w - 3, y + h);
      ctx.quadraticCurveTo(p.x, y + h + w * 0.1, x + 3, y + h);
      ctx.closePath(); ctx.clip();
      var escalaImg = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      var iw = img.naturalWidth * escalaImg, ih = img.naturalHeight * escalaImg;
      ctx.drawImage(img, p.x - iw / 2, y + h - ih, iw, ih);
      ctx.restore();
    } else if (!e.semSprite) {
      retanguloArredondado(ctx, x + w * 0.18, y + h * 0.3, w * 0.64, h * 0.7, 8);
      ctx.fillStyle = e.cor || "#5b6b52"; ctx.fill();
      ctx.strokeStyle = "rgba(231,189,104,.85)"; ctx.stroke();
    }
    if (e.nivel) {
      ctx.beginPath(); ctx.arc(x + w - 4, y + h - 4, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#101a2b"; ctx.fill();
      ctx.strokeStyle = "#e7bd68"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = "#ffe2a0"; ctx.font = "900 10px system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(String(e.nivel), x + w - 4, y + h - 3.5);
    }
    return { x: x, y: y, w: w, h: h };
  }

  function hash(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }
  function desenharTerrenoMapa() {
    var grad = ctx.createLinearGradient(0, 0, 0, vista.h);
    grad.addColorStop(0, "#6f9455"); grad.addColorStop(0.55, "#557c46"); grad.addColorStop(1, "#3d633f");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, vista.w, vista.h);
    var canto = paraMundo(0, 0), canto2 = paraMundo(vista.w, vista.h);
    var passo = 150;
    var x0 = Math.floor(canto.x / passo) * passo, y0 = Math.floor(canto.y / passo) * passo;
    // Manchas de grama, campos, florestas e pedras deterministicas por celula.
    for (var gx = x0; gx < canto2.x + passo; gx += passo) {
      for (var gy = y0; gy < canto2.y + passo; gy += passo) {
        var semente = gx * 0.37 + gy * 1.13;
        var p = paraTela(gx + passo / 2, gy + passo / 2);
        var raio = passo * camera.escala * (0.55 + hash(semente) * 0.5);
        ctx.beginPath(); ctx.ellipse(p.x, p.y, raio, raio * 0.55, hash(semente + 9), 0, Math.PI * 2);
        ctx.fillStyle = hash(semente + 3) > 0.72 ? "rgba(196,170,96,.20)"
          : hash(semente + 3) > 0.4 ? "rgba(255,255,220,.055)" : "rgba(24,58,30,.14)";
        ctx.fill();
        var tipo = hash(semente + 21);
        if (tipo > 0.62) { // bosque
          for (var i = 0; i < 7; i++) {
            var tx = p.x + (hash(semente + i) - 0.5) * passo * camera.escala * 0.9;
            var ty = p.y + (hash(semente + i + 40) - 0.5) * passo * camera.escala * 0.55;
            var th = Math.max(7, 30 * camera.escala * (0.7 + hash(semente + i + 80) * 0.7));
            ctx.beginPath();
            ctx.moveTo(tx, ty - th); ctx.lineTo(tx - th * 0.34, ty); ctx.lineTo(tx + th * 0.34, ty);
            ctx.closePath(); ctx.fillStyle = "rgba(28,74,38,.88)"; ctx.fill();
            ctx.fillStyle = "rgba(90,62,34,.9)";
            ctx.fillRect(tx - 1.5, ty, 3, th * 0.22);
          }
        } else if (tipo < 0.16) { // rochas/montanha baixa
          ctx.beginPath();
          var mh = Math.max(10, 54 * camera.escala);
          ctx.moveTo(p.x - mh, p.y); ctx.lineTo(p.x - mh * 0.3, p.y - mh);
          ctx.lineTo(p.x + mh * 0.25, p.y - mh * 0.55); ctx.lineTo(p.x + mh, p.y);
          ctx.closePath(); ctx.fillStyle = "rgba(112,116,112,.82)"; ctx.fill();
          ctx.beginPath();
          ctx.moveTo(p.x - mh * 0.48, p.y - mh * 0.72); ctx.lineTo(p.x - mh * 0.3, p.y - mh);
          ctx.lineTo(p.x - mh * 0.1, p.y - mh * 0.7); ctx.closePath();
          ctx.fillStyle = "rgba(240,244,240,.9)"; ctx.fill();
        }
      }
    }
    // Rio continuo e estradas de terra.
    function curva(pontos, largura, cor) {
      ctx.beginPath();
      pontos.forEach(function (pt, i) {
        var p = paraTela(pt[0], pt[1]);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else {
          var ant = paraTela(pontos[i - 1][0], pontos[i - 1][1]);
          ctx.quadraticCurveTo(ant.x, ant.y, (ant.x + p.x) / 2, (ant.y + p.y) / 2);
        }
      });
      ctx.strokeStyle = cor; ctx.lineWidth = Math.max(2, largura * camera.escala);
      ctx.lineCap = "round"; ctx.stroke();
    }
    curva([[180, -80], [520, 330], [430, 760], [760, 1120], [650, 1500], [980, 1900]], 54, "rgba(62,126,166,.88)");
    curva([[180, -80], [520, 330], [430, 760], [760, 1120], [650, 1500], [980, 1900]], 34, "rgba(96,164,198,.9)");
    curva([[-80, 520], [560, 620], [1200, 540], [1820, 700], [2500, 620]], 20, "rgba(196,164,106,.55)");
    curva([[1200, -80], [1120, 520], [1280, 1080], [1180, 1900]], 20, "rgba(196,164,106,.5)");
    curva([[-80, 1320], [700, 1220], [1450, 1360], [2500, 1260]], 18, "rgba(196,164,106,.45)");
  }
  function desenharTerrenoCidade() {
    ctx.fillStyle = "#33482f"; ctx.fillRect(0, 0, vista.w, vista.h);
    var img = imagem("/assets/art/pintado/castelo-cidade.webp");
    var a = paraTela(0, 0), b = paraTela(MUNDO.w, MUNDO.h);
    if (img) ctx.drawImage(img, a.x, a.y, b.x - a.x, b.y - a.y);
    // Praca e caminhos ligando os edificios ao castelo.
    var centro = paraTela(800, 610);
    Object.keys(POS_CIDADE).forEach(function (tipo) {
      if (tipo === "castle") return;
      var p = paraTela(POS_CIDADE[tipo][0], POS_CIDADE[tipo][1] + 8);
      ctx.beginPath(); ctx.moveTo(centro.x, centro.y);
      ctx.quadraticCurveTo((centro.x + p.x) / 2, Math.max(centro.y, p.y) + 24 * camera.escala, p.x, p.y);
      ctx.strokeStyle = "rgba(222,196,140,.34)";
      ctx.lineWidth = Math.max(3, 20 * camera.escala); ctx.lineCap = "round"; ctx.stroke();
    });
    var vinheta = ctx.createRadialGradient(vista.w / 2, vista.h * 0.44, vista.h * 0.28,
      vista.w / 2, vista.h * 0.5, vista.h * 0.86);
    vinheta.addColorStop(0, "rgba(0,0,0,0)"); vinheta.addColorStop(1, "rgba(5,12,20,.42)");
    ctx.fillStyle = vinheta; ctx.fillRect(0, 0, vista.w, vista.h);
  }

  function agrupar(lista) {
    // Longe: agrupa castelos/nos proximos. Perto: cada um no seu lugar.
    var celula = camera.escala < 0.3 ? 64 : camera.escala < 0.45 ? 52 : 0;
    if (!celula) return lista.map(function (e) { return { entidade: e, membros: [e] }; });
    var grupos = {}, ordem = [];
    lista.forEach(function (e) {
      var p = paraTela(e.x, e.y);
      var agrupavel = e.prioridade >= 4 && !e.selecionado;
      var chave = agrupavel ? Math.floor(p.x / celula) + ":" + Math.floor(p.y / celula) : "u" + ordem.length;
      if (!grupos[chave]) { grupos[chave] = []; ordem.push(chave); }
      grupos[chave].push(e);
    });
    return ordem.map(function (chave) {
      var membros = grupos[chave];
      membros.sort(function (a, b) { return a.prioridade - b.prioridade; });
      return { entidade: membros[0], membros: membros };
    });
  }

  function desenhar() {
    if (!vista.w) return;
    ctx.setTransform(vista.dpr, 0, 0, vista.dpr, 0, 0);
    if (isKingdom) desenharTerrenoCidade(); else desenharTerrenoMapa();
    // Marchas: rota e bandeira em movimento.
    marchas.forEach(function (m) {
      var a = paraTela(m.x1, m.y1), b = paraTela(m.x2, m.y2);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = "rgba(255,224,154,.75)"; ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]); ctx.stroke(); ctx.setLineDash([]);
      var px = a.x + (b.x - a.x) * m.progresso, py = a.y + (b.y - a.y) * m.progresso;
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fillStyle = "#8c5c2b"; ctx.fill();
      ctx.strokeStyle = "#ffe09a"; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 3, py + 5); ctx.lineTo(px - 3, py - 6);
      ctx.lineTo(px + 5, py - 3); ctx.lineTo(px - 3, py); ctx.closePath();
      ctx.fillStyle = "#fff3da"; ctx.fill();
    });
    var ordenadas = entidades.slice().sort(function (a, b) { return a.y - b.y; });
    visiveis = [];
    agrupar(ordenadas).forEach(function (grupo) {
      var e = grupo.entidade;
      var p = paraTela(e.x, e.y);
      var tamanho = Math.max(26, e.tamanho * camera.escala);
      if (p.x < -tamanho || p.x > vista.w + tamanho || p.y < -tamanho || p.y > vista.h + tamanho + 30) return;
      var caixa = desenharSprite(e, p, tamanho);
      var rotulo = null;
      if (isKingdom) {
        if (camera.escala >= 0.3 || selecionadoCidade === e.tipo) rotulo = e.nome;
      } else if (e.tipo === "casa" || e.tipo === "trono" || e.selecionado ||
                 (e.tipo === "castelo" && camera.escala >= 0.52) ||
                 (e.tipo === "monstro" && camera.escala >= 0.42)) {
        rotulo = e.nome;
      }
      if (rotulo) placa(rotulo, p.x, caixa.y + caixa.h + 5, e.selecionado || e.tipo === "casa");
      if (grupo.membros.length > 1) {
        ctx.beginPath(); ctx.arc(caixa.x + caixa.w - 2, caixa.y + 8, 13, 0, Math.PI * 2);
        ctx.fillStyle = "#7a5326"; ctx.fill();
        ctx.strokeStyle = "#ffe09a"; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = "#fff3da"; ctx.font = "900 11px system-ui, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(String(grupo.membros.length), caixa.x + caixa.w - 2, caixa.y + 8.5);
      }
      visiveis.push({ entidade: e, membros: grupo.membros, x: p.x, y: p.y - caixa.h / 2,
        raio: Math.max(26, tamanho / 2) });
    });
    desenharMinimapa();
  }
  var movimentoReduzido = window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function desenharParticulas() {
    if (movimentoReduzido || !vista.w) return;
    var c = ctxParticulas;
    c.setTransform(vista.dpr, 0, 0, vista.dpr, 0, 0);
    c.clearRect(0, 0, vista.w, vista.h);
    var agora = Date.now() / 1000;
    for (var i = 0; i < 26; i++) {
      var px = ((hash(i * 3.7) * vista.w) + agora * (6 + hash(i) * 10)) % (vista.w + 20) - 10;
      var py = ((hash(i * 9.1) * vista.h) + Math.sin(agora * 0.7 + i) * 14 + agora * 4) % (vista.h + 20) - 10;
      c.beginPath();
      c.arc(px, py, 1.4 + hash(i * 5) * 1.8, 0, Math.PI * 2);
      c.fillStyle = isKingdom ? "rgba(255,226,160,.5)" : "rgba(240,255,220,.42)";
      c.fill();
    }
  }
  function desenharMinimapa() {
    if (!mini || !miniCtx) return;
    var r = mini.getBoundingClientRect();
    miniCtx.setTransform(vista.dpr, 0, 0, vista.dpr, 0, 0);
    var grad = miniCtx.createLinearGradient(0, 0, 0, r.height);
    grad.addColorStop(0, "#6f9455"); grad.addColorStop(1, "#3d633f");
    miniCtx.fillStyle = grad; miniCtx.fillRect(0, 0, r.width, r.height);
    miniCtx.strokeStyle = "rgba(96,164,198,.9)"; miniCtx.lineWidth = 5;
    miniCtx.beginPath(); miniCtx.moveTo(r.width * 0.18, 0);
    miniCtx.quadraticCurveTo(r.width * 0.3, r.height * 0.5, r.width * 0.4, r.height); miniCtx.stroke();
    var desenhados = 0;
    entidades.forEach(function (e) {
      if (e.prioridade > 3 && desenhados > 36) return;
      desenhados++;
      miniCtx.beginPath();
      miniCtx.arc(e.x / MUNDO.w * r.width, e.y / MUNDO.h * r.height,
        e.tipo === "trono" ? 5 : e.tipo === "casa" ? 4.5 : 2.6, 0, Math.PI * 2);
      miniCtx.fillStyle = e.tipo === "casa" ? "#8ee0a6" : e.tipo === "trono" ? "#ffe09a"
        : e.tipo === "monstro" ? "#e07a4f" : "rgba(255,243,218,.75)";
      miniCtx.fill();
    });
    var a = paraMundo(0, 0), b = paraMundo(vista.w, vista.h);
    miniCtx.strokeStyle = "#fff2b5"; miniCtx.lineWidth = 1.6;
    miniCtx.strokeRect(Math.max(1, a.x / MUNDO.w * r.width), Math.max(1, a.y / MUNDO.h * r.height),
      Math.min(r.width - 2, (b.x - a.x) / MUNDO.w * r.width),
      Math.min(r.height - 2, (b.y - a.y) / MUNDO.h * r.height));
    miniCtx.fillStyle = "#fff2cf"; miniCtx.font = "900 9px system-ui, sans-serif";
    miniCtx.textAlign = "left"; miniCtx.textBaseline = "top";
    miniCtx.fillText("REINO", 6, 5);
  }
  if (mini) mini.addEventListener("pointerdown", function (e) {
    e.preventDefault(); e.stopPropagation();
    var r = mini.getBoundingClientRect();
    camera.x = (e.clientX - r.left) / r.width * MUNDO.w;
    camera.y = (e.clientY - r.top) / r.height * MUNDO.h;
    limitarCamera(); pedirDesenho();
  });

  // ---------- toque, arrastar e pinca ----------
  var ponteiros = new Map(), inicioToque = null, pinca = null, velocidade = null;
  canvas.addEventListener("pointerdown", function (e) {
    canvas.setPointerCapture(e.pointerId);
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    velocidade = null;
    if (ponteiros.size === 1) inicioToque = { x: e.clientX, y: e.clientY, t: Date.now(), camX: camera.x, camY: camera.y };
    if (ponteiros.size === 2) {
      var pts = Array.from(ponteiros.values());
      pinca = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        escala: camera.escala, centro: paraMundo((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2) };
      inicioToque = null;
    }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!ponteiros.has(e.pointerId)) return;
    var anterior = ponteiros.get(e.pointerId);
    ponteiros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ponteiros.size === 2 && pinca) {
      var pts = Array.from(ponteiros.values());
      var dist = Math.max(24, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      camera.escala = Math.max(escalaMinima(), Math.min(1.6, pinca.escala * dist / pinca.dist));
      var meio = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      camera.x = pinca.centro.x - (meio.x - vista.w / 2) / camera.escala;
      camera.y = pinca.centro.y - (meio.y - vista.h / 2) / camera.escala;
      limitarCamera(); pedirDesenho();
    } else if (ponteiros.size === 1 && inicioToque) {
      var dx = e.clientX - inicioToque.x, dy = e.clientY - inicioToque.y;
      if (Math.hypot(dx, dy) > 5) {
        camera.x = inicioToque.camX - dx / camera.escala;
        camera.y = inicioToque.camY - dy / camera.escala;
        velocidade = { x: (e.clientX - anterior.x) / camera.escala,
                       y: (e.clientY - anterior.y) / camera.escala };
        limitarCamera(); pedirDesenho();
      }
    }
  });
  function fimPonteiro(e) {
    var eraToque = inicioToque && ponteiros.size === 1 &&
      Math.hypot(e.clientX - inicioToque.x, e.clientY - inicioToque.y) < 9 &&
      Date.now() - inicioToque.t < 450;
    ponteiros.delete(e.pointerId);
    if (ponteiros.size < 2) pinca = null;
    if (eraToque) tocar(e.clientX, e.clientY);
    else if (velocidade && Math.hypot(velocidade.x, velocidade.y) > 2) inercia();
    if (!ponteiros.size) inicioToque = null;
  }
  canvas.addEventListener("pointerup", fimPonteiro);
  canvas.addEventListener("pointercancel", function (e) {
    ponteiros.delete(e.pointerId); pinca = null; inicioToque = null;
  });
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    zoomEm(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    pedirDesenho();
  }, { passive: false });
  function inercia() {
    var v = velocidade; velocidade = null;
    (function passo() {
      if (!v || Math.hypot(v.x, v.y) < 0.4) return;
      camera.x -= v.x; camera.y -= v.y;
      v.x *= 0.92; v.y *= 0.92;
      limitarCamera(); desenhar();
      requestAnimationFrame(passo);
    })();
  }
  function tocar(px, py) {
    var melhor = null, melhorDist = 1e9;
    visiveis.forEach(function (v) {
      var d = Math.hypot(px - v.x, py - v.y);
      if (d <= v.raio + 8 && d < melhorDist) { melhor = v; melhorDist = d; }
    });
    if (!melhor) return;
    if (melhor.membros.length > 1 && camera.escala < 0.62) {
      camera.x = melhor.entidade.x; camera.y = melhor.entidade.y;
      zoomEm(vista.w / 2, vista.h / 2, 1.65);
      pedirDesenho();
      return;
    }
    if (melhor.membros.length > 1) { abrirAglomerado(melhor.membros); return; }
    var e = melhor.entidade;
    if (isKingdom) {
      selecionadoCidade = e.tipo;
      tocarSom(560);
      mostrarToast(e.nome + (e.nivel ? " · Nível " + e.nivel : ""));
      pedirDesenho();
      if (window.__coiAbrirEdificio) window.__coiAbrirEdificio(e.tipo);
    } else if (e.pin) {
      tocarSom(540);
      mostrarCartao(e); // botao do cartao chama a selecao real do mapa
    }
  }
  function abrirAglomerado(membros) {
    var fundo = document.createElement("div"); fundo.className = "coi-janela-fundo";
    var janela = document.createElement("section"); janela.className = "coi-janela";
    var cabeca = document.createElement("div"); cabeca.className = "coi-janela-cabeca";
    var titulo = document.createElement("h2"); titulo.textContent = "Neste ponto do mapa";
    var fechar = document.createElement("button");
    fechar.type = "button"; fechar.className = "coi-janela-fechar secondary"; fechar.textContent = "×";
    function fecharTudo() { fundo.remove(); janela.remove(); }
    fechar.addEventListener("click", fecharTudo);
    fundo.addEventListener("click", fecharTudo);
    cabeca.append(titulo, fechar);
    var corpo = document.createElement("div"); corpo.className = "coi-janela-corpo";
    membros.forEach(function (e) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "coi-janela-acao";
      b.textContent = e.nome + (e.nivel ? " · Nível " + e.nivel : "");
      b.addEventListener("click", function () { fecharTudo(); if (e.pin) e.pin.click(); });
      corpo.appendChild(b);
    });
    janela.append(cabeca, corpo);
    document.body.append(fundo, janela);
  }

  // ---------- dados da cidade ----------
  function coletarCidade() {
    var niveis = {};
    document.querySelectorAll("#city .building[data-building]").forEach(function (btn) {
      var m = /(\d+)/.exec((btn.querySelector("small") || {}).textContent || "");
      niveis[btn.dataset.building] = m ? Number(m[1]) : null;
    });
    var cidade = document.getElementById("city");
    var skin = cidade && cidade.dataset.skinInfernal;
    var arteSkin = skin === "Apocalipse" ? "/assets/art/pintado/castelos/apocalipse.webp"
      : skin === "Hidra das Sete Coroas" ? "/assets/art/pintado/castelos/hidra-sete-coroas.webp" : null;
    entidades = Object.keys(POS_CIDADE).map(function (tipo) {
      var castelo = tipo === "castle";
      return { tipo: tipo, nome: castelo && skin ? skin : NOMES[tipo],
        x: POS_CIDADE[tipo][0], y: POS_CIDADE[tipo][1],
        tamanho: castelo ? 430 : 205, aspecto: castelo ? 0.92 : 0.72,
        nivel: niveis[tipo] || null, prioridade: castelo ? 1 : 4,
        selecionado: selecionadoCidade === tipo,
        arte: castelo ? arteSkin : arteEdificio(tipo),
        cor: "#6b7a5e" };
    });
    // Castelo sem skin: a pintura da cidade ja e o castelo; so placa/anel.
    if (!arteSkin) { entidades[0].arte = null; entidades[0].semSprite = true; }
    pedirDesenho();
  }

  // ---------- dados do mapa ----------
  function posicaoPin(pin) {
    var conteudo = document.getElementById("mapContent");
    if (!conteudo || !conteudo.clientWidth) return null;
    var nx = pin.offsetLeft / conteudo.clientWidth;
    var ny = pin.offsetTop / conteudo.clientHeight;
    if (!isFinite(nx) || !isFinite(ny)) return null;
    return { x: Math.max(30, Math.min(MUNDO.w - 30, nx * MUNDO.w)),
             y: Math.max(30, Math.min(MUNDO.h - 30, ny * MUNDO.h)) };
  }
  function arteRecurso(texto) {
    texto = String(texto || "").toLowerCase();
    if (/madeira|lenha|floresta/.test(texto)) return arteEdificio("lumber_mill");
    if (/pedra|rocha/.test(texto)) return arteEdificio("quarry");
    if (/ferro|mina/.test(texto)) return arteEdificio("iron_mine");
    return arteEdificio("farm");
  }
  function nomePin(pin) {
    var pequeno = pin.querySelector("small:not(.resource-node-level)");
    var nome = pequeno && pequeno.textContent.trim();
    if (nome) return nome.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").trim();
    return String(pin.title || pin.getAttribute("aria-label") || "Destino")
      .split("·")[0].split(",")[0].trim();
  }
  function coletarMapa() {
    var conteudo = document.getElementById("mapContent");
    if (!conteudo) return;
    var lista = [], casa = null;
    var pinCasa = conteudo.querySelector(".map-center");
    var pinProprio = conteudo.querySelector(".territory-pin.castle.owned");
    if (pinCasa || pinProprio) {
      // .map-center pode estar display:none no modo 3D: usa o pin proprio.
      var pc = (pinCasa && pinCasa.offsetParent) ? posicaoPin(pinCasa)
        : (pinProprio ? posicaoPin(pinProprio) : null);
      var imgCasa = (pinCasa && pinCasa.querySelector("img.coi-infernal-pin")) ||
        (pinProprio && pinProprio.querySelector("img.coi-infernal-pin"));
      if (pc) {
        casa = { tipo: "casa", nome: nomePin(pinProprio || pinCasa) || "Seu castelo", x: pc.x, y: pc.y,
          tamanho: 150, aspecto: 0.92, prioridade: 1, selecionado: false,
          arte: imgCasa ? imgCasa.src : "/assets/art/pintado/castelos/castelo-1-classico.webp",
          pin: pinProprio || null };
        lista.push(casa);
      }
    }
    conteudo.querySelectorAll(".territory-pin,.resource-node-pin,.world-monster-pin").forEach(function (pin) {
      if (pin.hidden || pin.hasAttribute("data-outside-sector")) return;
      if (casa && pin === pinProprio) return; // seu castelo desenhado uma vez
      var p = posicaoPin(pin);
      if (!p) return;
      var selecionado = pin.classList.contains("selected");
      if (pin.classList.contains("throne")) {
        lista.push({ tipo: "trono", nome: "Trono Imperial", x: p.x, y: p.y, tamanho: 190,
          aspecto: 0.95, prioridade: 1, selecionado: selecionado,
          arte: "/assets/art/pintado/trono-eventos/trono-monumental.webp", pin: pin });
      } else if (pin.classList.contains("castle")) {
        var imgSkin = pin.querySelector("img.coi-infernal-pin");
        var nivelEl = pin.querySelector(".territory-castle-level");
        lista.push({ tipo: "castelo", nome: nomePin(pin), x: p.x, y: p.y, tamanho: 132,
          aspecto: 0.92, prioridade: pin.classList.contains("owned") ? 2 : 4,
          nivel: nivelEl ? nivelEl.textContent.trim() : null, selecionado: selecionado,
          arte: imgSkin ? imgSkin.src : "/assets/art/pintado/castelos/castelo-1-classico.webp",
          pin: pin });
      } else if (pin.classList.contains("world-monster-pin")) {
        var imgMonstro = pin.querySelector("img.monster-portrait");
        var nivelMonstro = pin.querySelector("small");
        lista.push({ tipo: "monstro", nome: nomePin(pin), x: p.x, y: p.y, tamanho: 118,
          aspecto: 1.05, prioridade: 3, selecionado: selecionado,
          nivel: nivelMonstro ? (/\d+/.exec(nivelMonstro.textContent) || [null])[0] : null,
          arte: imgMonstro ? imgMonstro.src : null, cor: "#6e3b2e", pin: pin });
      } else {
        var nivelNo = pin.querySelector(".resource-node-level");
        lista.push({ tipo: "no", nome: nomePin(pin), x: p.x, y: p.y, tamanho: 72,
          aspecto: 0.72, prioridade: 5, selecionado: selecionado,
          nivel: nivelNo ? nivelNo.textContent.trim() : null,
          arte: arteRecurso(pin.title || pin.getAttribute("aria-label")), pin: pin });
      }
    });
    entidades = lista;
    // Marchas a partir da casa.
    marchas = [];
    if (casa) conteudo.querySelectorAll(".tactical-march").forEach(function (m) {
      if (m.hasAttribute("data-outside-sector") || !m.offsetParent) return;
      var p = posicaoPin(m);
      if (!p) return;
      var inicio = Number(m.dataset.start), fim = Number(m.dataset.end);
      var progresso = fim > inicio ? Math.max(0, Math.min(1, (Date.now() - inicio) / (fim - inicio))) : 0.5;
      marchas.push({ x1: casa.x, y1: casa.y, x2: p.x, y2: p.y, progresso: progresso });
    });
    if (!cameraPronta || (!coletarMapa.centrou && casa)) {
      coletarMapa.centrou = true;
      camera.x = casa ? casa.x : MUNDO.w / 2;
      camera.y = casa ? casa.y : MUNDO.h / 2;
      limitarCamera();
    }
    pedirDesenho();
  }

  function coletar() { if (isKingdom) coletarCidade(); else coletarMapa(); }
  ajustarCanvas();
  coletar();
  window.addEventListener("coi:kingdom-render", coletar);
  var alvoObs = document.getElementById(isKingdom ? "city" : "mapContent");
  if (alvoObs) {
    var agendado = false;
    new MutationObserver(function () {
      if (agendado) return;
      agendado = true;
      setTimeout(function () { agendado = false; coletar(); }, 250);
    }).observe(alvoObs, { childList: true, subtree: true, attributes: true,
      attributeFilter: ["style", "class", "hidden", "data-skin-infernal"] });
  }
  setInterval(function () { coletar(); atualizarObjetivo(); vigiarAvisos(); }, 1600);
  atualizarObjetivo(); vigiarAvisos();
  if (!movimentoReduzido) setInterval(function () {
    if (!document.hidden && !document.querySelector(".coi-janela")) desenharParticulas();
  }, 90);
  // Marcha andando sem redesenhar a pagina inteira.
  setInterval(function () { if (marchas.length && !document.hidden) coletarMapa(); }, 1000);
  window.__coiCena = { camera: camera, entidades: function () { return entidades; },
    redesenhar: pedirDesenho, centrar: centrarPrincipal };
})();
