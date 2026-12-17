/* Clash of Izzy — inventário de artes: itens, mascotes, eventos, conjuntos
   e heróis sazonais que estavam guardados (GitHub/servidor) e sem ligação.
   Só apresentação: não muda preços, itens, estado nem regras. */
(function () {
  "use strict";
  var IT = "/assets/art/items/izzy-";
  var style = document.createElement("style");
  style.textContent =
    ".ia-arte{object-fit:cover;border-radius:10px;display:block}" +
    ".ia-item{width:56px;height:56px;float:left;margin-right:10px}" +
    ".ia-card{width:100%;height:110px;margin-bottom:8px}" +
    ".ia-banner{width:100%;max-height:240px;margin:8px 0}" +
    ".ia-faixa{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}" +
    ".ia-faixa figure{margin:0;text-align:center;width:104px}" +
    ".ia-faixa img{width:104px;height:104px}" +
    ".ia-faixa figcaption{font-size:12px;margin-top:4px;color:#e8dcc0}" +
    ".ia-pet{width:100%;height:136px}" +
    ".ia-icone{width:44px;height:44px;float:left;margin-right:10px}";
  document.head.appendChild(style);

  function img(src, alt, cls) {
    var el = document.createElement("img");
    el.src = src; el.alt = alt || ""; el.className = "ia-arte " + cls;
    el.loading = "lazy"; el.decoding = "async";
    return el;
  }
  function mark(el, key) {
    if (!el || el.dataset.iaArte === key) return false;
    el.dataset.iaArte = key; return true;
  }

  /* Arte de item por nome do cartão (mochila e loja do reino).
     Escudo/teletransporte/chave do baú já têm pintura da folha do Jorge:
     ficam fora daqui para não duplicar. */
  var REGRAS = [
    [/baú de diamantes|bau de diamantes/i, IT + "bau-diamantes.webp"],
    [/baú de ouro|bau de ouro/i, IT + "bau-ouro.webp"],
    [/projeto real/i, IT + "item-construtor.webp"],
    [/brasão imperial|brasao imperial/i, IT + "item-insignia-elite.webp"],
    [/brasão de prestígio|brasao de prestigio/i, IT + "alianca-brasao-guerra.webp"],
    [/cristal de poder/i, IT + "item-cristal-guerra.webp"],
    [/livro de exp|experiência do herói|experiencia do heroi/i, IT + "item-exp-heroi.webp"],
    [/pergaminho de evolução|pergaminho de evolucao/i, IT + "item-pergaminho-evolucao.webp"],
    [/acelerador de treino|treino.*acelerador/i, IT + "item-acel-treino.webp"],
    [/acelerador de pesquisa|pesquisa.*acelerador/i, IT + "item-acel-pesquisa.webp"],
    [/acelerador de cura|cura.*acelerador/i, IT + "item-acel-cura.webp"],
    [/acelerador.*12|12 horas/i, IT + "aceleracao-12h.webp"],
    [/acelerador.*3 dias|3 dias.*acelerador/i, IT + "aceleracao-3d.webp"],
    [/acelerador.*(24|1 dia)|1 dia.*acelerador/i, IT + "aceleracao-24h.webp"],
    [/acelerador.*8|8 horas.*acelerador/i, IT + "aceleracao-8h.webp"],
    [/velocidade de marcha|acelerador de marcha supremo/i, IT + "acelerador-marcha-supremo.webp"],
    [/marcha.*\b3\b/i, IT + "acelerador-marcha-3.webp"],
    [/marcha.*\b2\b/i, IT + "acelerador-marcha-2.webp"],
    [/marcha.*\b1\b/i, IT + "acelerador-marcha-1.webp"],
    [/bônus de ataque|bonus de ataque|ataque \+/i, IT + "item-ataque.webp"],
    [/bônus de defesa|bonus de defesa|defesa \+/i, IT + "item-defesa.webp"],
    [/reconhecimento|batedor/i, IT + "item-reconhecimento.webp"],
    [/expansão|expansao|corno de guerra/i, IT + "item-expansao.webp"],
    [/estandarte de promoção|estandarte de promocao|promoção de aliança/i, IT + "item-estandarte-promocao.webp"],
    [/escama/i, IT + "premio-monstro-escama.webp"],
    [/presa/i, IT + "premio-monstro-presa.webp"],
    [/troféu|trofeu/i, IT + "premio-monstro-trofeu.webp"],
    [/saque de caça|saque de caca/i, IT + "premio-monstro-bau.webp"],
    [/moedas de ouro/i, IT + "item-moedas-ouro.webp"],
    [/^comida|recursos/i, IT + "item-recursos.webp"],
    [/\bVIP\b/i, IT + "item-vip.webp"]
  ];
  function arteItem(texto) {
    if (/escudo|teletransporte|chave do baú|chave do bau|baú vip|bau vip|pacote de gemas/i.test(texto)) return null;
    for (var i = 0; i < REGRAS.length; i++) if (REGRAS[i][0].test(texto)) return REGRAS[i][1];
    return null;
  }

  function faixa(id, titulo, itens) {
    if (document.getElementById(id)) return null;
    var box = document.createElement("section");
    box.id = id; box.className = "panel";
    var h = document.createElement("h2"); h.textContent = titulo; box.appendChild(h);
    var row = document.createElement("div"); row.className = "ia-faixa";
    itens.forEach(function (par) {
      var fig = document.createElement("figure");
      fig.appendChild(img(par[0], par[1], ""));
      var cap = document.createElement("figcaption"); cap.textContent = par[1];
      fig.appendChild(cap); row.appendChild(fig);
    });
    box.appendChild(row);
    return box;
  }
  function inserirApos(el, box) {
    if (el && box && el.parentNode) el.parentNode.insertBefore(box, el.nextSibling);
  }

  function apply() {
    /* Mochila (kingdom): arte pintada nos cartões de item */
    document.querySelectorAll("#kingdomBackpack .event").forEach(function (card) {
      var src = arteItem(card.textContent || "");
      if (!src || !mark(card, src)) return;
      var atual = card.querySelector("img");
      if (atual) atual.src = src;
      else card.insertBefore(img(src, "", "ia-item"), card.firstChild);
    });
    /* Mascotes (kingdom): corvo e lobo pintados no lugar do vetor */
    document.querySelectorAll("#petsList .pet-card, #petsList > div").forEach(function (card) {
      var texto = card.textContent || "";
      var src = /corvo/i.test(texto) ? "/assets/art/pets/izzy-corvo-odin.webp"
        : /lobo|fenrir/i.test(texto) ? "/assets/art/pets/izzy-lobo-fenrir.webp" : null;
      if (!src || !mark(card, src)) return;
      var arte = card.querySelector(".pet-card-art");
      if (arte) { arte.textContent = ""; arte.appendChild(img(src, texto.trim().slice(0, 40), "ia-pet")); }
    });
    /* Loja do reino (market): arte nos cartões por nome */
    document.querySelectorAll(".market-card").forEach(function (card) {
      var h = card.querySelector("h3");
      var nome = h ? h.textContent || "" : "";
      var src = arteItem(nome);
      if (!src || !mark(card, src)) return;
      if (card.querySelector("img.ia-arte")) return;
      card.insertBefore(img(src, nome.trim(), "ia-card"), card.firstChild);
    });
    /* Aliança: brasão nas guerras, forte no depósito */
    document.querySelectorAll("h2").forEach(function (h) {
      var texto = h.textContent || "";
      if (/guerras/i.test(texto) && mark(h, "brasao")) {
        h.insertBefore(img(IT + "alianca-brasao-guerra.webp", "Brasão de Guerra da Aliança", "ia-icone"), h.firstChild);
      }
      if (/depósito|deposito/i.test(texto) && mark(h, "forte")) {
        h.insertBefore(img(IT + "alianca-forte.webp", "Forte da Aliança", "ia-icone"), h.firstChild);
      }
    });
    /* Eventos: Anjo da Morte, faixa de inverno e heróis sazonais */
    document.querySelectorAll("h2").forEach(function (h) {
      var texto = h.textContent || "";
      if (/ceifador|anjo da morte/i.test(texto) && mark(h, "anjo")) {
        h.parentNode.insertBefore(
          img("/assets/art/events/angel-of-death-cinematic.webp", "Anjo da Morte", "ia-banner"), h.nextSibling);
      }
    });
    var ancora = document.querySelector("h1, h2");
    if (ancora && location.pathname.indexOf("events") >= 0) {
      inserirApos(ancora, faixa("ia-inverno", "❄️ Festa das Luzes de Inverno", [
        ["/assets/art/events/castelo-das-luzes.webp", "Castelo das Luzes"],
        ["/assets/art/events/festa-luzes-inverno-card.webp", "Festa das Luzes"],
        ["/assets/art/events/senhor-da-nevasca.webp", "Senhor da Nevasca"],
        [IT + "natal-arvore-real.webp", "Árvore Real"],
        [IT + "natal-presente-real.webp", "Presente Real"],
        [IT + "natal-rena-guerra.webp", "Rena de Guerra"],
        [IT + "natal-castelo-nevado.webp", "Castelo Nevado"],
        ["/assets/art/events/izzy-fera-cacada-selvagem.webp", "Caçada Selvagem"],
        ["/assets/art/events/izzy-lobo-cinzas-evento.webp", "Lobo das Cinzas"]
      ]));
      var inverno = document.getElementById("ia-inverno");
      inserirApos(inverno, faixa("ia-sazonais", "🎭 Heróis sazonais", [
        ["/assets/art/pintado/herois-expansao/carnaval.webp", "Carnaval"],
        ["/assets/art/pintado/herois-expansao/halloween.webp", "Halloween"],
        ["/assets/art/pintado/herois-expansao/natal.webp", "Natal"],
        ["/assets/art/pintado/herois-expansao/pascoa.webp", "Páscoa"],
        ["/assets/art/pintado/herois-expansao/sao-joao.webp", "São João"]
      ]));
    }
    /* Equipamentos: conjuntos lendários guardados */
    if (location.pathname.indexOf("equipment") >= 0) {
      var alvo = document.querySelector("h1, h2");
      inserirApos(alvo, faixa("ia-conjuntos", "🛡️ Conjuntos lendários", [
        ["/assets/art/skins/izzy-conjunto-aurora-anunnaki.webp", "Aurora Anunnaki"],
        ["/assets/art/skins/izzy-conjunto-corte-solar.webp", "Corte Solar"],
        ["/assets/art/skins/izzy-conjunto-mare-abissal.webp", "Maré Abissal"],
        ["/assets/art/skins/izzy-conjunto-portoes-ishtar.webp", "Portões de Ishtar"]
      ]));
    }
    /* Apoio: selo VIP na vitrine de pacotes VIP */
    document.querySelectorAll("h2").forEach(function (h) {
      if (/pacotes de gemas e vip/i.test(h.textContent || "") && mark(h, "vip")) {
        h.insertBefore(img(IT + "item-vip.webp", "VIP", "ia-icone"), h.firstChild);
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
  else apply();
  var pending = false;
  new MutationObserver(function () {
    if (pending) return; pending = true;
    (window.requestAnimationFrame || function (fn) { return setTimeout(fn, 50); })(
      function () { pending = false; apply(); });
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
