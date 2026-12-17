// pvp-marchas.js: painel PvP/marchas (escudo, heroi na muralha, reparo,
// bonus bruto x efetivo, teletransporte). Le o estado do servidor; nao inventa valores.
(function () {
  if (window.__pvpMarchas) return; window.__pvpMarchas = true;
  const token = () => { try { return localStorage.getItem("coi_game_token") || sessionStorage.getItem("coi_game_token") || ""; } catch { return ""; } };
  const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
  const pct = (n) => (Number(n) || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%";
  async function api(path, options = {}) {
    const r = await fetch("/api" + path, { ...options, headers: { "Content-Type": "application/json", ...(token() ? { Authorization: "Bearer " + token() } : {}), ...(options.headers || {}) } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Operação não concluída.");
    return data;
  }
  const el = (tag, text, style) => { const n = document.createElement(tag); if (text) n.textContent = text; if (style) n.style.cssText = style; return n; };
  const cardStyle = "background:rgba(20,16,10,.92);border:1px solid #8a6d3b;border-radius:14px;padding:14px;margin:14px auto;max-width:920px;color:#f3e9d2;font-family:inherit";
  const btnStyle = "background:#8a6d3b;color:#fff;border:0;border-radius:10px;padding:9px 14px;font-weight:700;cursor:pointer;margin:4px 6px 4px 0";
  const isWorld = location.pathname.includes("world");
  async function load() {
    if (!token()) return;
    let state;
    try { state = (await api("/game/state")).state; } catch { return; }
    if (!state) return;
    document.getElementById("pvpMarchasPanel")?.remove();
    const panel = el("section", "", cardStyle); panel.id = "pvpMarchasPanel";
    const status = el("p", "", "min-height:1.2em;color:#ffd98a");
    const act = async (payload, okMsg) => {
      try { await api("/game/action", { method: "POST", body: JSON.stringify(payload) }); status.textContent = okMsg; setTimeout(load, 600); }
      catch (e) { status.textContent = e.message; }
    };
    if (isWorld) {
      panel.append(el("h2", "🌀 Teletransporte do castelo"));
      const tp = state.teleport || {};
      const items = [...(state.inventoryItems || []), ...(state.shop?.inventory || [])]
        .filter((r) => (r.item_key || r.item_id) === "teleport_scroll")
        .reduce((a, r) => a + Number(r.quantity || 0), 0);
      const cd = tp.cooldownUntil && tp.cooldownUntil * 1000 > Date.now()
        ? "Cooldown até " + new Date(tp.cooldownUntil * 1000).toLocaleString("pt-BR") : "Sem cooldown: pode teleportar.";
      panel.append(el("p", "Posição atual: X " + fmt(state.kingdom?.map_x) + " · Z " + fmt(state.kingdom?.map_z) +
        " · Skin equipada: " + (state.activeCastleSkin?.name || "nenhuma (a skin acompanha o castelo)") +
        " · Pergaminhos: " + fmt(items) + " · " + cd));
      const x = el("input", "", "width:110px;padding:8px;border-radius:8px;margin-right:6px"); x.type = "number"; x.placeholder = "Destino X"; x.setAttribute("aria-label", "Destino X");
      const z = el("input", "", "width:110px;padding:8px;border-radius:8px;margin-right:6px"); z.type = "number"; z.placeholder = "Destino Z"; z.setAttribute("aria-label", "Destino Z");
      const go = el("button", "Teleportar (usa 1 pergaminho)", btnStyle);
      go.addEventListener("click", async () => {
        try {
          const r = await api("/game/teleport", { method: "POST", body: JSON.stringify({ x: Number(x.value), z: Number(z.value) }) });
          status.textContent = "Castelo teleportado para X " + r.x + " · Z " + r.z + " com a skin. Cooldown de 24h iniciado.";
          setTimeout(() => location.reload(), 1200);
        } catch (e) { status.textContent = e.message; }
      });
      panel.append(x, z, go, el("p", "Sem pergaminho? Compre no Mercado por 200 diamantes. Destino precisa estar livre (longe de outros castelos e do Trono)."));
    } else {
      panel.append(el("h2", "🛡️ Defesa, escudo e bônus"));
      const shield = state.castleShield || {};
      panel.append(el("p", shield.active
        ? "Escudo ATIVO até " + new Date(shield.until).toLocaleString("pt-BR") + ". Ataques ao seu castelo são bloqueados. Atacar outro castelo quebra o seu escudo."
        : "Sem escudo ativo: seu castelo pode ser atacado no mapa. Ative um escudo para bloquear ataques."));
      for (const [id, label] of [["shield_8h", "Escudo 8 horas"], ["shield_3d", "Escudo 3 dias"]]) {
        const count = (state.shop?.inventory || []).find((r) => r.item_id === id)?.quantity || 0;
        if (count > 0 && !shield.active) {
          const b = el("button", "Ativar " + label + " (" + count + " na mochila)", btnStyle);
          b.addEventListener("click", () => act({ type: "castle_shield_activate", itemId: id, requestId: crypto.randomUUID() }, "Escudo ativado."));
          panel.append(b);
        }
      }
      const wall = (state.buildings || []).find((b) => b.building_type === "wall");
      panel.append(el("p", "Muralha nível " + fmt(wall?.level || 1) + " · Vida " + fmt(state.kingdom?.wall_hp) + "/" + fmt(state.kingdom?.wall_max_hp) +
        " · Poder de defesa " + fmt(state.kingdom?.defense_power) + (state.wallHero ? " · Herói na muralha: " + state.wallHero.name : " · Sem herói na muralha (escolha abaixo para somar a defesa dele).")));
      const select = el("select", "", "padding:8px;border-radius:8px;max-width:100%");
      select.setAttribute("aria-label", "Herói defensor da muralha");
      const none = el("option", "Sem herói na muralha"); none.value = ""; select.append(none);
      for (const h of state.heroes || []) {
        const o = el("option", h.hero_name + " (Nv. " + h.level + ")"); o.value = h.hero_key;
        if (state.wallHero?.heroKey === h.hero_key) o.selected = true;
        select.append(o);
      }
      const save = el("button", "Salvar herói da muralha", btnStyle);
      save.addEventListener("click", () => act({ type: "wall_hero_assign", heroKey: select.value || null }, "Herói da muralha atualizado."));
      panel.append(select, save);
      if (Number(state.kingdom?.wall_hp) < Number(state.kingdom?.wall_max_hp)) {
        const cost = Math.ceil((state.kingdom.wall_max_hp - state.kingdom.wall_hp) / 10);
        const repair = el("button", "Reparar muralha (" + fmt(cost) + " pedra)", btnStyle);
        repair.addEventListener("click", () => act({ type: "wall_repair" }, "Muralha reparada."));
        panel.append(repair);
      }
      const bb = state.bonusBreakdown;
      if (bb) {
        panel.append(el("h3", "Bônus bruto × efetivo (com teto)"), el("p", bb.capNote));
        const table = el("table", "", "width:100%;border-collapse:collapse;font-size:14px");
        const head = el("tr"); for (const t of ["Fonte", "Bônus", "Bruto", "Efetivo", "Teto"]) head.append(el("th", t, "text-align:left;padding:4px;border-bottom:1px solid #8a6d3b"));
        table.append(head);
        const addRow = (source, r) => {
          const tr = el("tr");
          for (const t of [source, r.label, pct(r.rawPercent), pct(r.effectivePercent) + (r.capped ? " (cortado)" : ""), r.capPercent == null ? "—" : pct(r.capPercent)])
            tr.append(el("td", t, "padding:4px;border-bottom:1px solid rgba(138,109,59,.35)"));
          table.append(tr);
          if (r.note) { const tr2 = el("tr"); const td = el("td", r.note, "padding:4px;color:#ffd98a"); td.colSpan = 5; tr2.append(td); table.append(tr2); }
        };
        for (const s of bb.sources || []) for (const r of s.rows || []) addRow(s.source, r);
        addRow("TOTAL", bb.totalAttack); addRow("TOTAL", bb.totalDefense);
        panel.append(table);
      }
      const tp = state.teleport || {};
      panel.append(el("p", "Teletransporte: " + (tp.cooldownUntil && tp.cooldownUntil * 1000 > Date.now()
        ? "cooldown até " + new Date(tp.cooldownUntil * 1000).toLocaleString("pt-BR")
        : "disponível no mapa mundial com 1 Pergaminho de Teletransporte (a skin acompanha).")));
    }
    panel.append(status);
    (document.querySelector("main") || document.body).append(panel);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(load, 800));
  else setTimeout(load, 800);
})();
