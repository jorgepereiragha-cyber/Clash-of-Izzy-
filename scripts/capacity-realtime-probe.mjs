// Diagnostic transport for synthetic capacity tests. No game mutation.
import {performance} from "node:perf_hooks";

export function capacitySocketAddress(baseUrl, room) {
  if (!Number.isSafeInteger(room) || room < 0 || room >= 8) throw Error("Invalid realtime room");
  const url = new URL("/api/realtime/eldoria", baseUrl);
  if (url.protocol === "https:") url.protocol = "wss:";
  else if (url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) url.protocol = "ws:";
  else throw Error("Realtime requires HTTPS outside loopback");
  if (url.username || url.password) throw Error("Credentials in socket URL forbidden");
  url.searchParams.set("room", String(room));
  return url.href;
}

// The server-issued ephemeral ticket is a subprotocol, never a URL parameter.
export async function openCapacitySocket({baseUrl, room, ticket, WebSocketImpl = globalThis.WebSocket, timeoutMs = 15000, onUnexpectedDrop = () => {}}) {
  if (typeof ticket !== "string" || !/^[a-f0-9-]{72}$/i.test(ticket)) throw Error("Invalid realtime ticket");
  if (typeof WebSocketImpl !== "function") throw Error("WebSocket implementation unavailable");
  const address = capacitySocketAddress(baseUrl, room);
  const ws = new WebSocketImpl(address, ["coi-eldoria", "coi-ticket." + ticket]);
  let intentional = false, opened = false, dropReported = false, pending = false;
  const markDrop = () => {
    if (opened && !intentional && !dropReported) {
      dropReported = true;
      onUnexpectedDrop();
    }
  };
  ws.addEventListener("close", markDrop);
  ws.addEventListener("error", markDrop);
  function close() {
    intentional = true;
    try { ws.close(1000, "capacity diagnostic complete"); } catch {}
  }
  try {
    await new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => finish(Error("Realtime handshake timeout")), timeoutMs);
      function finish(error) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        ws.removeEventListener("open", onOpen);
        ws.removeEventListener("close", onFailure);
        ws.removeEventListener("error", onFailure);
        if (error) reject(error); else resolve();
      }
      function onOpen() {
        if (ws.protocol !== "coi-eldoria") return finish(Error("Unexpected realtime protocol"));
        opened = true;
        finish();
      }
      function onFailure() { finish(Error("Realtime handshake failed")); }
      ws.addEventListener("open", onOpen);
      ws.addEventListener("close", onFailure);
      ws.addEventListener("error", onFailure);
    });
  } catch (error) {
    close();
    throw error;
  }
  async function ping() {
    if (pending || ws.readyState !== 1 || intentional || dropReported) throw Error("Realtime socket not ready");
    pending = true;
    const started = performance.now();
    try {
      return await new Promise((resolve, reject) => {
        let done = false;
        const timer = setTimeout(() => finish(Error("Realtime pong timeout")), timeoutMs);
        function finish(error) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          ws.removeEventListener("message", onMessage);
          ws.removeEventListener("close", onFailure);
          ws.removeEventListener("error", onFailure);
          if (error) reject(error); else resolve(performance.now() - started);
        }
        function onMessage(event) {
          try { if (JSON.parse(event.data)?.type === "pong") finish(); } catch {}
        }
        function onFailure() { finish(Error("Realtime connection lost")); }
        ws.addEventListener("message", onMessage);
        ws.addEventListener("close", onFailure);
        ws.addEventListener("error", onFailure);
        try { ws.send('{"type":"ping"}'); } catch (error) { finish(error); }
      });
    } catch (error) {
      markDrop();
      close();
      throw error;
    } finally { pending = false; }
  }
  // Wait for the old transport to close before asking the server for a fresh ticket.
  async function disconnect() {
    if (ws.readyState === 3) { close(); return; }
    await new Promise((resolve, reject) => {
      let done = false;
      const timer = setTimeout(() => finish(Error("Realtime disconnect timeout")), timeoutMs);
      function finish(error) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        ws.removeEventListener("close", onClose);
        if (error) reject(error); else resolve();
      }
      function onClose() { finish(); }
      ws.addEventListener("close", onClose);
      close();
      if (ws.readyState === 3) finish();
    });
  }
  return {ping, close, disconnect, isOpen: () => ws.readyState === 1 && !intentional && !dropReported};
}
