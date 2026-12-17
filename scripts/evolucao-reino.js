/* Clash of Izzy — Evolução do Reino (padrão Clash of Kings, regras próprias).
   O castelo é o portão principal: cada nível destrava edifícios, defesas,
   dragões, marchas e, no 30, o Prestige P1–P7. Painel somente leitura do
   estado do servidor + acelerador de fila (queue_speedup já existente). */
(() => {
  "use strict";
  if (window.__COI_EVOLUCAO__) return;
  window.__COI_EVOLUCAO__ = true;
  if (!/kingdom/.test(location.pathname)) return;

  const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const RES = {food:"comida", wood:"madeira", stone:"pedra", iron:"ferro", gold:"ouro"};

  // Desbloqueios reais do servidor por nível de castelo.
  const SPECIAL = {
    3: ["Armadilhas da cidade"],
    5: ["Torres de vigia", "Dragões azuis (Garra da Névoa e Aurora Glacial)", "+1 fila de marcha (2 no total)"],
    7: ["Portão fortificado"],
    10: ["Nova aparência do castelo"],
    12: ["Dragões roxos (Fúria Rúnica, Guardião Esmeralda e Asa do Abismo)"],
    15: ["+1 fila de marcha (3 pelo castelo; até 5 com pesquisa militar)"],
    20: ["Nova aparência do castelo"],
    30: ["Aparência final do castelo", "Prestige P1–P7", "Ciências imperiais da Academia"],
  };
  const unlocksFor = (level) => {
    const list = [];
    if (level >= 2) list.push("Todos os edifícios até o nível " + (level - 1));
    if (level >= 2) list.push("Tropas até T" + Math.min(19, level - 1) + " (edifício de treino no nível do tier)");
    list.push("Poder do castelo +" + Math.min(30, level) + "%");
    list.push("Capacidade de marcha " + fmt(400 + level * 2000) + " (+ Academia e herói)");
    (SPECIAL[level] || []).forEach((s) => list.push(s));
    return list;
  };
  const castleTime = (level) => {
    const raw = 60 * Math.pow(level, 1.25) * (level <= 2 ? 1 : 1 + Math.pow(level - 2, 1.7) / 10);
    const reduced = raw * (1 - Math.min(0.35, (level - 1) * 0.015));
    const m = Math.round(reduced / 60 * 10) / 10;
    return m < 60 ? m.toLocaleString("pt-BR") + " min" : (Math.round(m / 6) / 10).toLocaleString("pt-BR") + " h";
  };
  const costText = (cost) => Object.entries(cost || {}).filter(([, v]) => v > 0)
    .map(([k, v]) => fmt(v) + " " + (RES[k] || k)).join(" · ") || "sem custo de recursos";

  const style = document.createElement("style");
  style.textContent = `
  .coi-evo{margin:14px 0;padding:16px;border-radius:14px;border:1px solid #8a6a2f;
    background:linear-gradient(180deg,rgba(24,32,48,.96),rgba(12,18,30,.96));color:#f5edda}
  .coi-evo h2{margin:0 0 4px;font-size:20px}
  .coi-evo .sub{color:#cbbd97;font-size:13px;margin:0 0 12px}
  .coi-evo-head{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px}
  .coi-evo-stat{flex:1 1 100px;background:rgba(255,255,255,.06);border:1px solid rgba(231,189,104,.35);
    border-radius:10px;padding:10px;text-align:center}
  .coi-evo-stat small{display:block;color:#cbbd97;font-size:11px;text-transform:uppercase;letter-spacing:.06em}
  .coi-evo-stat b{font-size:18px;color:#f1c46a}
  .coi-evo-next{background:rgba(231,189,104,.1);border:1px solid rgba(231,189,104,.5);
    border-radius:10px;padding:12px;margin-bottom:12px}
  .coi-evo-next h3{margin:0 0 6px;font-size:16px;color:#f1c46a}
  .coi-evo ul{margin:6px 0 0;padding-left:18px;font-size:14px;line-height:1.55}
  .coi-evo details{margin-top:10px}
  .coi-evo summary{cursor:pointer;color:#f1c46a;font-weight:700;padding:6px 0}
  .coi-evo-road{display:grid;gap:6px;margin-top:8px}
  .coi-evo-row{display:flex;gap:10px;padding:8px 10px;border-radius:8px;background:rgba(255,255,255,.04);
    font-size:13px;line-height:1.45}
  .coi-evo-row.done{opacity:.55}
  .coi-evo-row.next{outline:1px solid #e7bd68}
  .coi-evo-lv{flex:0 0 64px;font-weight:800;color:#f1c46a}
  .coi-evo-queue{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;
    background:rgba(255,255,255,.05);border-radius:8px;padding:8px 10px;margin-top:6px;font-size:13px}
  .coi-evo button{background:linear-gradient(180deg,#e7bd68,#b8862f);border:0;border-radius:8px;
    padding:8px 12px;font-weight:800;color:#241a05;cursor:pointer}
  .coi-evo button:disabled{opacity:.5;cursor:default}
  .coi-evo .muted{color:#cbbd97;font-size:13px}`;
  document.head.append(style);

  const panel = document.createElement("section");
  panel.className = "coi-evo";
  panel.id = "coiEvolucaoReino";
  panel.setAttribute("aria-label", "Evolução do reino");
  panel.innerHTML = "<h2>👑 Evolução do Reino</h2><p class=\"sub\">Carregando o caminho do castelo…</p>";

  const mount = () => {
    const anchor = document.querySelector(".coi-castle-vip") || document.getElementById("queues");
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(panel, anchor);
    else document.body.append(panel);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  const token = () => { try { return localStorage.getItem("coi_game_token") || sessionStorage.getItem("coi_game_token") || ""; } catch { return ""; } };
  const api = async (path, options = {}) => {
    const r = await fetch("/api" + path, {cache: "no-store", ...options,
      headers: {"Content-Type": "application/json", ...(token() ? {Authorization: "Bearer " + token()} : {})}});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Falha ao sincronizar a evolução.");
    return d;
  };

  let busy = false;
  async function render() {
    if (!token()) { panel.querySelector(".sub").textContent = "Entre no reino para ver a evolução do castelo."; return; }
    let state;
    try { state = (await api("/game/state")).state; }
    catch (e) { panel.querySelector(".sub").textContent = e.message; return; }
    const k = state.kingdom || {};
    const castle = Math.max(1, Math.min(30, Number(k.castle_level) || 1));
    const prestige = Number(state.castleVip?.level ?? k.prestige ?? 0);
    const opt = state.buildingUpgradeOptions?.castle;
    const queues = (state.queues || []).filter((q) => q.status === "running");
    const accs = (state.shop?.inventory || []).filter((i) => Number(i.quantity) > 0);

    let nextHtml;
    if (castle >= 30) {
      const next = state.castleVip?.next;
      nextHtml = `<div class="coi-evo-next"><h3>Castelo nível 30 — Prestige ${prestige > 0 ? "P" + prestige : "a liberar"}</h3>` +
        (next ? `<p class="muted">Próximo: Prestige P${next.level} · ${fmt(next.gemCost)} diamantes · produção +${next.bonuses.productionPercent}% · ataque +${Number(next.bonuses.attackPercent).toFixed(1)}% · defesa +${Number(next.bonuses.defensePercent).toFixed(1)}%</p>`
              : `<p class="muted">Prestige máximo alcançado.</p>`) + `</div>`;
    } else {
      const materials = opt ? Object.entries(opt.materials || {})
        .map(([item, amount]) => fmt(amount) + "× " + esc(state.castleMaterials?.[item]?.name || item)).join(" · ") : "";
      nextHtml = `<div class="coi-evo-next"><h3>Próximo nível: Castelo ${castle + 1}</h3>
        <p class="muted">Custo: ${esc(opt ? costText(opt.cost) : "—")}${materials ? " · Materiais: " + materials : ""} · Tempo de fila ≈ ${castleTime(castle)} (2 filas de construção)</p>
        <strong>O que destrava:</strong><ul>${unlocksFor(castle + 1).map((u) => "<li>" + esc(u) + "</li>").join("")}</ul></div>`;
    }

    const road = [];
    for (let lv = 2; lv <= 30; lv++) {
      const cls = lv <= castle ? "done" : lv === castle + 1 ? "next" : "";
      const cf = (lv - 1) <= 3 ? 1 : 1 + Math.pow(lv - 4, 1.6) / 12;
      const cost = {wood: Math.ceil(300 * (lv - 1) * cf), stone: Math.ceil(200 * (lv - 1) * cf)};
      road.push(`<div class="coi-evo-row ${cls}"><span class="coi-evo-lv">Castelo ${lv}</span>
        <span>${esc(unlocksFor(lv).join(" · "))}<br><span class="muted">Custo ${esc(costText(cost))} · ≈ ${castleTime(lv - 1)}${lv >= 6 ? " · + materiais do castelo" : ""}</span></span></div>`);
    }

    const queueHtml = queues.length ? queues.map((q) => {
      const mins = Math.max(0, Math.round((new Date(q.completes_at) - Date.now()) / 60000));
      const label = {construction: "Construção", training: "Treino", research: "Pesquisa"}[q.queue_type] || q.queue_type;
      const btn = accs.length
        ? `<button type="button" data-evo-speedup="${q.id}" ${busy ? "disabled" : ""}>⚡ Acelerar</button>` : "";
      return `<div class="coi-evo-queue"><span>${esc(label)} · ${esc(q.target_key)}${q.to_level ? " → nível " + q.to_level : ""} · faltam ≈ ${mins} min</span>${btn}</div>`;
    }).join("") : `<p class="muted">Nenhuma fila em andamento. Evolua o castelo ou um edifício para começar.</p>`;

    panel.innerHTML = `
      <h2>👑 Evolução do Reino</h2>
      <p class="sub">O castelo comanda o reino: cada nível destrava edifícios, defesas, dragões e marchas. No nível 30 abre o Prestige P1–P7.</p>
      <div class="coi-evo-head">
        <div class="coi-evo-stat"><small>Castelo</small><b>${castle}/30</b></div>
        <div class="coi-evo-stat"><small>Poder do reino</small><b>${fmt(k.power)}</b></div>
        <div class="coi-evo-stat"><small>Prestige</small><b>${prestige > 0 ? "P" + prestige : "—"}</b></div>
        <div class="coi-evo-stat"><small>Filas de marcha</small><b>${fmt(state.marchSlots?.max || 1)}/5</b></div>
      </div>
      ${nextHtml}
      <h3 style="margin:0 0 4px;font-size:15px">Filas em andamento</h3>
      ${queueHtml}
      <details><summary>Caminho completo do castelo 1 → 30 + Prestige</summary>
        <div class="coi-evo-road">${road.join("")}
        <div class="coi-evo-row"><span class="coi-evo-lv">Prestige</span><span>P1–P7 no castelo 30: 1.000 a 80.000 diamantes · produção até +70% · ataque até +3,5% · defesa até +7% · ciências imperiais até o nível 30 no P7</span></div>
        </div></details>
      <p class="muted" style="margin-top:10px">Filas: 2 de construção · 2 de treino · 1 de pesquisa. Aceleradores da mochila encurtam a fila na hora.</p>`;

    panel.querySelectorAll("[data-evo-speedup]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (busy || !accs.length) return;
        busy = true; render();
        try {
          await api("/game/action", {method: "POST", body: JSON.stringify({
            type: "queue_speedup", queueId: Number(btn.dataset.evoSpeedup),
            itemKey: accs[0].item_key || accs[0].key || accs[0].id, quantity: 1})});
        } catch (e) { panel.insertAdjacentHTML("beforeend", `<p class="muted">${esc(e.message)}</p>`); }
        busy = false; render();
      });
    });
  }
  render();
  setInterval(render, 60000);
})();
