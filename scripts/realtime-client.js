// Cliente de presença: não altera estado de jogo e não expõe o token Bearer ao WebSocket.
const TICKET_PATTERN = /^[a-f0-9-]{72}$/i;
const MAX_RETRIES = 5;
const PONG_TIMEOUT_MS = 10000;
const RECOVERY_COOLDOWN_MS = 60000;

// Equal jitter spreads reconnects while preserving a nonzero delay.
export function realtimeRetryDelay(attempt, random = Math.random) {
  const n = Number.isSafeInteger(attempt) ? Math.max(1, Math.min(6, attempt)) : 1;
  const cap = Math.min(30000, 1000 * (2 ** (n - 1)));
  const sample = random();
  const fraction = Number.isFinite(sample) ? Math.max(0, Math.min(1, sample)) : 0.5;
  return Math.floor(cap / 2 + fraction * cap / 2);
}

// Spread periodic heartbeats across clients after synchronized login/reconnect.
export function realtimeHeartbeatDelay(random = Math.random) {
  const sample = random();
  const fraction = Number.isFinite(sample) ? Math.max(0, Math.min(1, sample)) : 0.5;
  return Math.floor(27000 + fraction * 6000);
}

export function readGameToken(storageA, storageB) {
  for (const storage of [storageA, storageB]) {
    try {
      const token = storage?.getItem("coi_game_token");
      if (typeof token === "string" && token.trim()) return token;
    } catch {}
  }
  return "";
}

export function readRealtimePacket(raw) {
  if (typeof raw !== "string" || raw.length > 512) return null;
  try {
    const packet = JSON.parse(raw);
    if (packet?.type === "presence" && packet.room === "eldoria" &&
        Number.isSafeInteger(packet.online) && packet.online >= 0 && packet.online <= 200) {
      return { type: "presence", online: packet.online };
    }
    if (packet?.type === "connected") return { type: "connected" };
    if (packet?.type === "pong") return { type: "pong", nonce: Number.isSafeInteger(packet.nonce) && packet.nonce > 0 ? packet.nonce : null };
    if (packet?.type === "world_changed") return { type: "world_changed" };
  } catch {}
  return null;
}

// The Worker sends delta-seconds on 429. Also accept HTTP-date for 503.
export function realtimeRetryAfterMs(value, now = Date.now()) {
  if (typeof value !== "string" || !value.trim()) return 0;
  const raw = value.trim();
  const delay = /^\d+$/.test(raw) ? Number(raw) * 1000 :
    /^[A-Za-z]{3}, /.test(raw) ? Date.parse(raw) - now : NaN;
  return Number.isFinite(delay) && delay > 0 ? Math.min(delay, 86400000) : 0;
}

function ticketError(message, response) {
  const error = new Error(message);
  if (response && (response.status === 429 || response.status >= 500)) {
    error.retryAfter = response.headers.get("Retry-After");
  }
  return error;
}

export async function requestRealtimeTicket({ token, fetchImpl = fetch, signal } = {}) {
  if (typeof token !== "string" || !token.trim()) throw new Error("missing-session");
  const response = await fetchImpl("/api/realtime/eldoria/ticket", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    credentials: "same-origin",
    headers: {
      "Authorization": "Bearer " + token,
      "Accept": "application/json",
      "X-COI-Shard-Support": "1"
    },
    signal
  });
  const jsonType = /^application\/json(?:\s*;|$)/i.test(response.headers.get("Content-Type") || "");
  if (response.status === 401) throw ticketError("session-rejected");
  if (response.status === 403) {
    let code;
    if (jsonType) {
      try { code = (await response.json())?.code; } catch {}
    }
    throw ticketError(code === "CLIENT_INCOMPATIBLE" ? "client-incompatible" : "access-denied");
  }
  if (response.status === 429 || (response.status >= 500 && response.status <= 599)) {
    throw ticketError("ticket-unavailable", response);
  }
  if (response.status !== 201 || !jsonType || response.redirected) throw ticketError("protocol-rejected");
  let data;
  try { data = await response.json(); } catch { throw ticketError("protocol-rejected"); }
  if (!data || typeof data !== "object") throw ticketError("protocol-rejected");
  if (!TICKET_PATTERN.test(String(data.ticket || ""))) throw new Error("invalid-ticket");
  const room = data.room === undefined ? null : data.room;
  if (room !== null && (!Number.isSafeInteger(room) || room < 0 || room >= 8)) {
    throw new Error("invalid-room");
  }
  return { ticket: data.ticket, room };
}

export function startRealtimePresence({
  documentRef = document,
  windowRef = window,
  fetchImpl = fetch,
  WebSocketImpl = WebSocket,
  onWorldChanged = () => {},
  timers = globalThis,
  now = Date.now,
} = {}) {
  const status = documentRef.getElementById("eldoriaPresence");
  if (!status) return () => {};
  let active = true;
  let socket = null;
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let attempts = 0;
  let pendingTicketController = null;
  let deadlineTimer = null;
  let pongTimer = null;
  let retryNotBefore = 0;
  let terminal = null;
  const terminalMessages = {
    "session-rejected": "Sessão não autorizada para o tempo real; entre na conta novamente.",
    "client-incompatible": "Atualize o aplicativo para usar o tempo real.",
    "access-denied": "Acesso ao tempo real negado.",
    "protocol-rejected": "Tempo real indisponível: resposta incompatível.",
    "normal-close": "Tempo real encerrado."
  };
  const update = message => { status.textContent = message; };

  function clearTimers() {
    if (reconnectTimer !== null) timers.clearTimeout(reconnectTimer);
    if (heartbeatTimer !== null) timers.clearInterval(heartbeatTimer);
    clearDeadline();
    clearPongDeadline();
    reconnectTimer = null;
    heartbeatTimer = null;
  }

  function clearDeadline() {
    if (deadlineTimer !== null) timers.clearTimeout(deadlineTimer);
    deadlineTimer = null;
  }

  function clearPongDeadline() {
    if (pongTimer !== null) timers.clearTimeout(pongTimer);
    pongTimer = null;
  }

  function connectionFailed(message) {
    disconnect();
    update(message);
    retry();
  }

  function disconnect() {
    clearTimers();
    // Invalidate any pending ticket, even when a mocked fetch ignores abort.
    const pending = pendingTicketController;
    pendingTicketController = null;
    if (pending) pending.abort();
    if (socket) {
      const previous = socket;
      socket = null;
      try { previous.close(1000, "Cliente em pausa"); } catch {}
    }
  }

  function stopUntilAuthorized(kind, token) {
    terminal = { kind, token: kind === "session-rejected" ? token : null };
    disconnect();
    update(terminalMessages[kind]);
  }

  function retry() {
    if (terminal || !active || documentRef.hidden || !windowRef.navigator.onLine) return;
    if (reconnectTimer !== null) return;
    // A prolonged outage must not require a page reload; stagger recovery across clients.
    if (attempts >= MAX_RETRIES) {
      update("Tempo real indisponível; nova tentativa automática em breve.");
      const cooldown = Math.max(RECOVERY_COOLDOWN_MS + realtimeRetryDelay(6), retryNotBefore - now());
      reconnectTimer = timers.setTimeout(() => {
        reconnectTimer = null;
        attempts = 0;
        connect();
      }, cooldown);
      return;
    }
    attempts++;
    const delay = Math.max(realtimeRetryDelay(attempts), retryNotBefore - now());
    reconnectTimer = timers.setTimeout(() => { reconnectTimer = null; connect(); }, delay);
  }

  async function connect() {
    if (!active || documentRef.hidden || !windowRef.navigator.onLine || socket || pendingTicketController || reconnectTimer !== null) return;
    if (retryNotBefore > now()) {
      // Resume/online events must not bypass server-directed backpressure.
      reconnectTimer = timers.setTimeout(() => { reconnectTimer = null; connect(); }, retryNotBefore - now());
      return;
    }
    if (windowRef.location.protocol !== "https:") {
      update("Tempo real requer HTTPS.");
      return;
    }
    // Storage properties themselves can throw SecurityError in restricted WebViews.
    // Read lazily so an unavailable localStorage never blocks sessionStorage.
    let token = "";
    for (const key of ["localStorage", "sessionStorage"]) {
      try {
        token = readGameToken(windowRef[key], null);
        if (token) break;
      } catch {}
    }
    if (terminal) {
      // Resuming the WebView or changing network does not revoke a terminal denial.
      // A rejected session may recover only after a real change of credential.
      if (terminal.kind !== "session-rejected" || !token || token === terminal.token) {
        update(terminalMessages[terminal.kind]);
        return;
      }
      terminal = null;
      attempts = 0;
    }
    if (!token) {
      update("Entre na conta para usar o tempo real.");
      return;
    }
    update("Conectando ao tempo real…");
    const controller = new AbortController();
    pendingTicketController = controller;
    deadlineTimer = timers.setTimeout(() => {
      if (pendingTicketController === controller) connectionFailed("Tempo real: solicitação expirou; reconectando.");
    }, 15000);
    try {
      const { ticket, room } = await requestRealtimeTicket({ token, fetchImpl, signal: controller.signal });
      if (pendingTicketController !== controller || !active || documentRef.hidden || !windowRef.navigator.onLine) return;
      clearDeadline();
      const address = "wss://" + windowRef.location.host + "/api/realtime/eldoria" +
        (room === null ? "" : "?room=" + room);
      const client = new WebSocketImpl(address, ["coi-eldoria", "coi-ticket." + ticket]);
      socket = client;
      // Per-connection sequence: only a matching application-handler reply proves liveness.
      let heartbeatSequence = 0;
      let expectedPong = null;
      let awaitingClose = false;
      deadlineTimer = timers.setTimeout(() => {
        if (socket === client) connectionFailed("Tempo real: conexão expirou; reconectando.");
      }, 15000);
      client.addEventListener("open", () => {
        if (!active || socket !== client || awaitingClose) return;
        clearDeadline();
        clearPongDeadline();
        update("Tempo real conectado; aguardando presença.");
        heartbeatTimer = timers.setInterval(() => {
          if (socket !== client) return;
          if (pongTimer !== null || client.readyState !== WebSocketImpl.OPEN) {
            connectionFailed("Tempo real sem resposta; reconectando.");
            return;
          }
          // The socket can still report OPEN after the underlying network
          // disappears. Detect it without waiting for the next heartbeat.
          pongTimer = timers.setTimeout(() => {
            if (socket === client) connectionFailed("Tempo real sem resposta; reconectando.");
          }, PONG_TIMEOUT_MS);
          expectedPong = ++heartbeatSequence;
          // A nonce-bearing ping cannot match the exact hibernation auto-response.
          try { client.send(JSON.stringify({ type: "ping", nonce: expectedPong })); }
          catch { connectionFailed("Falha no sinal de atividade; reconectando."); }
        }, realtimeHeartbeatDelay());
        // Invalidations may have been missed during the disconnect.
        onWorldChanged();
      });
      client.addEventListener("message", event => {
        if (socket !== client || awaitingClose) return;
        const packet = readRealtimePacket(event.data);
        if (packet?.type === "pong") {
          if (pongTimer !== null && expectedPong !== null && packet.nonce === expectedPong) {
            expectedPong = null;
            clearPongDeadline(); attempts = 0;
          }
          return;
        }
        if (packet?.type === "world_changed") { onWorldChanged(); return; }
        if (packet?.type === "presence") {
          update("Presença na sala: " + packet.online + " conexões");
        }
      });
      client.addEventListener("close", event => {
        if (socket !== client) return;
        socket = null;
        clearTimers();
        switch (event?.code) {
          case 1008:
          case 4003: stopUntilAuthorized("access-denied", token); return;
          case 4001: stopUntilAuthorized("session-rejected", token); return;
          case 4002: stopUntilAuthorized("client-incompatible", token); return;
          case 1000: stopUntilAuthorized("normal-close", token); return;
          case 1012:
            retryNotBefore = Math.max(retryNotBefore, now() + RECOVERY_COOLDOWN_MS + realtimeRetryDelay(1));
            update("Tempo real em manutenção; aguarde.");
            retry(); return;
          case 1006:
          case 1011:
          case 1013:
            update("Tempo real desconectado.");
            retry(); return;
          default: stopUntilAuthorized("protocol-rejected", token); return;
        }
      });
      client.addEventListener("error", () => {
        if (!active || socket !== client || awaitingClose) return;
        // Browsers may emit error before close. Preserve the terminal close code.
        awaitingClose = true;
        clearTimers();
        update("Falha na conexão em tempo real; aguardando encerramento.");
        deadlineTimer = timers.setTimeout(() => {
          if (socket === client) connectionFailed("Falha na conexão em tempo real; tentando reconectar.");
        }, 1000);
      });
    } catch (error) {
      if (pendingTicketController === controller && active && !controller.signal.aborted) {
        if (Object.prototype.hasOwnProperty.call(terminalMessages, error?.message)) {
          stopUntilAuthorized(error.message, token);
        } else {
          const retryAfter = realtimeRetryAfterMs(error?.retryAfter, now());
          if (retryAfter > 0) {
            // Add a small jitter so clients receiving the same deadline do not retry together.
            retryNotBefore = Math.max(retryNotBefore, now() + retryAfter + realtimeRetryDelay(1));
          }
          update("Tempo real temporariamente indisponível.");
          retry();
        }
      }
    } finally {
      if (pendingTicketController === controller) {
        pendingTicketController = null;
        if (!socket) clearDeadline();
      }
    }
  }

  const visibility = () => {
    if (documentRef.hidden) disconnect();
    else { attempts = 0; connect(); }
  };
  const online = () => { attempts = 0; connect(); };
  const offline = () => { attempts = 0; disconnect(); update(terminal ? terminalMessages[terminal.kind] : "Tempo real offline."); };
  const pagehide = () => { active = false; disconnect(); };
  const pageshow = event => {
    // A bfcache restores the same JS realm after pagehide: resume explicitly.
    if (event.persisted) { active = true; attempts = 0; connect(); }
  };
  documentRef.addEventListener("visibilitychange", visibility);
  windowRef.addEventListener("online", online);
  windowRef.addEventListener("offline", offline);
  windowRef.addEventListener("pagehide", pagehide);
  windowRef.addEventListener("pageshow", pageshow);
  connect();
  return () => {
    active = false;
    disconnect();
    documentRef.removeEventListener("visibilitychange", visibility);
    windowRef.removeEventListener("online", online);
    windowRef.removeEventListener("offline", offline);
    windowRef.removeEventListener("pagehide", pagehide);
    windowRef.removeEventListener("pageshow", pageshow);
  };
}
