/* Clash of Izzy — Eventos diários (pontos, ranking, loja), Trono 60 dias
   e Aliança (placar, loja, guerras). Servidor autoritativo. */
(function () {
  "use strict";
  var ART = "/assets/art/pintado/trono-eventos/";
  function token() {
    try { return localStorage.getItem("coi_game_token") || sessionStorage.getItem("coi_game_token") || ""; }
    catch (e) { return ""; }
  }
  function api(path, body) {
    return fetch(path, {
      method: body ? "POST" : "GET",
      headers: Object.assign({ "Content-Type": "application/json" },
        token() ? { Authorization: "Bearer " + token() } : {}),
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); });
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtDate(iso) {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  }
  function throneLine(t) {
    if (!t) return "";
    var king = t.reigningKingdom
      ? '<img src="' + ART + 'coroa-rei.webp" alt="" style="width:34px;height:34px;object-fit:cover;vertical-align:middle;border-radius:8px;border:1px solid rgba(212,175,55,.7)"> Rei do Trono: <b>' +
        esc(t.reigningKingdom) + "</b>" + (t.reigningAllianceTag ? " [" + esc(t.reigningAllianceTag) + "]" : "")
      : "Sem rei coroado ainda.";
    return '<div style="margin-top:8px"><img src="' + ART + 'trono-monumental.webp" alt="" style="width:64px;height:64px;object-fit:cover;vertical-align:middle;border-radius:12px;border:2px solid rgba(212,175,55,.8)"> ' +
      "<b>Trono Imperial</b> — " + (t.shielded
        ? "escudo inicial de 60 dias até " + fmtDate(t.shieldUntil) + " (Brasília). Primeira disputa: " + fmtDate(t.contestStartsAt) + "."
        : "fase " + esc(t.phase) + ", disputa até " + fmtDate(t.contestEndsAt) + " (Brasília); segurar " + t.holdRequiredMinutes + " min coroa o rei. Ciclo semanal.") +
      "<br>" + king + "</div>";
  }
  var style = document.createElement("style");
  style.textContent =
    ".eta-panel{margin:14px auto;max-width:980px;padding:16px;border:1px solid rgba(212,175,55,.55);border-radius:14px;background:rgba(20,14,8,.88);color:#f3e5c3;font-family:inherit}" +
    ".eta-panel h2{margin:0 0 6px;font-size:20px}.eta-panel h3{margin:14px 0 6px;font-size:16px}" +
    ".eta-row{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid rgba(212,175,55,.18)}" +
    ".eta-btn{background:#7a5b12;color:#fff8e1;border:1px solid #d4af37;border-radius:8px;padding:6px 12px;cursor:pointer}" +
    ".eta-btn:disabled{opacity:.45;cursor:default}.eta-art{width:30px;height:30px;object-fit:cover;vertical-align:middle;border-radius:8px;border:1px solid rgba(212,175,55,.7)}" +
    ".eta-banner{display:flex;gap:14px;align-items:center;margin-bottom:8px}.eta-banner img{width:96px;height:96px;object-fit:cover;border-radius:14px;border:2px solid rgba(212,175,55,.8);box-shadow:0 4px 18px rgba(0,0,0,.55)}";
  document.head.appendChild(style);
  function panel() {
    var el = document.createElement("section");
    el.className = "eta-panel";
    el.innerHTML = "Carregando…";
    var main = document.querySelector("main") || document.body;
    main.insertBefore(el, main.firstChild);
    return el;
  }
  function shopRows(shop, balance, action) {
    return shop.map(function (i) {
      return '<div class="eta-row"><span>' + esc(i.name) + "</span><span>" + i.cost +
        ' pts <button class="eta-btn" data-eta-buy="' + action + ":" + esc(i.key) + '"' +
        (balance >= i.cost ? "" : " disabled") + ">Trocar</button></span></div>";
    }).join("");
  }
  function bindBuys(el, reload) {
    el.querySelectorAll("[data-eta-buy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var parts = btn.getAttribute("data-eta-buy").split(":");
        var path = parts[0] === "event" ? "/api/game/daily-event/redeem" : "/api/game/alliance/shop/buy";
        btn.disabled = true;
        api(path, { itemKey: parts[1], requestId: crypto.randomUUID() }).then(function (r) {
          alert(r.body && (r.body.item ? "Resgatado: " + r.body.item + ". Saldo: " + r.body.balance + " pts." : r.body.error) || "Falha no resgate.");
          reload();
        });
      });
    });
  }
  function renderEvents(el) {
    api("/api/game/daily-event").then(function (r) {
      if (r.status !== 200) { el.innerHTML = "<h2>Evento do dia</h2><p>Entre no reino para ver pontos, ranking e loja do evento.</p>"; return; }
      var d = r.body, c = d.current;
      var ranking = d.ranking.length ? d.ranking.map(function (row, i) {
        return '<div class="eta-row"><span>' + (i + 1) + "º " +
          (i === 0 ? '<img class="eta-art" src="' + ART + 'medalha-evento.webp" alt="Medalha"> ' : "") +
          (row.is_king ? '<img class="eta-art" src="' + ART + 'coroa-rei.webp" alt="Rei"> ' : "") +
          esc(row.kingdom_name) + (row.alliance_tag ? " [" + esc(row.alliance_tag) + "]" : "") +
          "</span><b>" + row.points + " pts</b></div>";
      }).join("") : "<p>Ninguém pontuou ainda hoje. Seja o primeiro!</p>";
      el.innerHTML =
        '<div class="eta-banner"><img src="' + ART + 'medalha-evento.webp" alt="Medalha de Evento"><h2>' + esc(c.name) + "</h2></div>" +
        "<p>" + esc(c.objectiveLabel) + ". Bônus de ataque do dia: <b>+" + c.attackBonusPercent + "%</b> (caça e PvP). " +
        "Ciclo diário pelo servidor: começa às <b>21:00 de Brasília</b> (00:00 UTC) e termina às " + fmtDate(c.endsAt) + " (Brasília).</p>" +
        "<p>Seus pontos: <b>" + d.points + "</b> · gastos: " + d.spent + " · saldo: <b>" + d.balance + "</b>" +
        (d.rank ? " · posição: <b>" + d.rank + "º</b>" : "") + "</p>" +
        "<h3>Classificação do evento</h3>" + ranking +
        "<h3>Loja do evento (troque pontos por itens)</h3>" + shopRows(d.shop, d.balance, "event") +
        "<h3>Próximos eventos (21:00 Brasília)</h3>" + d.upcoming.map(function (e) {
          return '<div class="eta-row"><span>' + esc(e.name) + " — " + esc(e.objectiveLabel) + "</span><span>" + fmtDate(e.startsAt) + "</span></div>";
        }).join("") + throneLine(d.throne);
      bindBuys(el, function () { renderEvents(el); });
    }).catch(function () { el.innerHTML = "<h2>Evento do dia</h2><p>Servidor indisponível no momento.</p>"; });
  }
  function renderAlliance(el) {
    api("/api/game/alliance/board").then(function (r) {
      if (r.status !== 200) { el.innerHTML = "<h2>Placar de alianças</h2><p>Entre no reino para ver o placar.</p>"; return; }
      var d = r.body;
      var board = d.board.length ? d.board.map(function (a, i) {
        return '<div class="eta-row"><span>' + (i + 1) + "º [" + esc(a.tag) + "] " + esc(a.name) +
          " · Nv. " + a.level + " · " + a.members + " membros · guerras vencidas: " + a.wars_won +
          "</span><b>poder " + Number(a.power).toLocaleString("pt-BR") + " · evento " + a.event_points + " pts</b></div>";
      }).join("") : "<p>Nenhuma aliança fundada ainda.</p>";
      var wars = d.wars.length ? d.wars.map(function (w) {
        var winnerTag = w.winner_alliance_id === w.alliance_a_id ? w.a_tag : w.b_tag;
        var result = w.status === "finished"
          ? (w.winner_alliance_id ? "vencedora: [" + esc(winnerTag) + "] · " + w.score_a + " × " + w.score_b + " — recompensa entregue aos membros da vencedora"
            : "empate " + w.score_a + " × " + w.score_b)
          : "em andamento até " + fmtDate(w.ends_at) + " (Brasília) · placar " + w.score_a + " × " + w.score_b;
        return '<div class="eta-row"><span>⚔️ [' + esc(w.a_tag) + "] " + esc(w.a_name) + " × [" + esc(w.b_tag) + "] " + esc(w.b_name) +
          "</span><span>" + result + "</span></div>";
      }).join("") : "<p>Sem guerras. Líderes podem declarar guerra acima (24h, vitória em PvP vale 100 pts; vencedor ganha 50 gemas por membro).</p>";
      el.innerHTML =
        '<div class="eta-banner"><img src="' + ART + 'bandeira-alianca.webp" alt="Bandeira de Aliança"><h2>Placar de alianças</h2></div>' + board +
        "<h3>Guerras da sua aliança</h3>" + wars +
        "<h3>Loja de aliança</h3><p>Pontos de contribuição: <b>" + d.shopBalance + "</b> (doe recursos à aliança: 1 ponto a cada 100 doados).</p>" +
        shopRows(d.shop, d.shopBalance, "alliance") + throneLine(d.throne);
      bindBuys(el, function () { renderAlliance(el); });
    }).catch(function () { el.innerHTML = "<h2>Placar de alianças</h2><p>Servidor indisponível no momento.</p>"; });
  }
  var path = location.pathname;
  if (/events\.html$/.test(path)) renderEvents(panel());
  else if (/alliance\.html$/.test(path)) renderAlliance(panel());
})();
