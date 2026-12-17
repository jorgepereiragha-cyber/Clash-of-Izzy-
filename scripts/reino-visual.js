// Reino pintado: mostra a cena enquanto sincroniza e adiciona o minimapa.
(function () {
  // Cidade: nunca deixar a tela "Preparando" sozinha. A cena pintada e os
  // menus aparecem de imediato; os dados preenchem quando o servidor responde.
  var loading = document.getElementById("loading");
  var game = document.getElementById("game");
  if (loading && game) {
    var showShell = function () {
      if (!loading.hidden && game.hidden) game.hidden = false;
    };
    setTimeout(showShell, 900);
    new MutationObserver(showShell).observe(game, { attributes: true, attributeFilter: ["hidden"] });
  }

  // Mapa: minimapa com castelos, monstros e Trono; toque volta à visão geral.
  var map = document.getElementById("worldMap");
  var content = document.getElementById("mapContent");
  if (!map || !content) return;
  var mini = document.createElement("button");
  mini.type = "button";
  mini.className = "coi-minimap";
  mini.setAttribute("aria-label", "Minimapa do reino. Toque para ver o mapa inteiro.");
  mini.innerHTML = "<span>REINO</span><b></b>";
  map.appendChild(mini);
  mini.addEventListener("click", function (event) {
    event.stopPropagation();
    var reset = document.getElementById("mapReset");
    if (reset) reset.click();
  });

  function pct(value, fallback) {
    var n = parseFloat(value);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : fallback;
  }
  function renderMini() {
    mini.querySelectorAll("i").forEach(function (dot) { dot.remove(); });
    var pins = content.querySelectorAll(".territory-pin,.world-monster-pin");
    pins.forEach(function (pin) {
      if (pin.hidden || pin.hasAttribute("data-outside-sector")) return;
      var dot = document.createElement("i");
      if (pin.classList.contains("throne")) dot.className = "throne";
      else if (pin.classList.contains("world-monster-pin")) dot.className = "monster";
      else if (pin.classList.contains("owned")) dot.className = "owned";
      else if (pin.classList.contains("enemy")) dot.className = "enemy";
      dot.style.left = pct(pin.style.left, 50) + "%";
      dot.style.top = pct(pin.style.top, 50) + "%";
      mini.appendChild(dot);
    });
    // Retângulo da área visível a partir do zoom/pan atual.
    var frame = mini.querySelector("b");
    var transform = content.style.transform || "";
    var scale = /scale\(([\d.]+)\)/.exec(transform);
    var zoom = scale ? Math.max(1, parseFloat(scale[1])) : 1;
    var w = 100 / zoom, h = 100 / zoom;
    frame.style.width = w + "%";
    frame.style.height = h + "%";
    frame.style.left = (50 - w / 2) + "%";
    frame.style.top = (50 - h / 2) + "%";
    frame.style.display = zoom > 1.01 ? "block" : "none";
  }
  new MutationObserver(renderMini).observe(content, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ["style", "class", "hidden"]
  });
  setInterval(renderMini, 2500);
  renderMini();
})();
