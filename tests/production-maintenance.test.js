import test from "node:test";
import assert from "node:assert/strict";
import { productionMaintenanceEnabled, productionMaintenanceResponse } from "../production-maintenance.js";
import worker from "../worker.js";
import { EldoriaRoom } from "../eldoria-room.js";

const env = ENVIRONMENT => ({ ENVIRONMENT, PRODUCTION_MAINTENANCE_MODE: "true" });
const req = (path, method = "GET", headers = {}) => new Request("https://example.test" + path, { method, headers });

test("maintenance is opt-in and isolated from beta", () => {
  for (const name of ["production", "preview"]) {
    assert.equal(productionMaintenanceEnabled(env(name)), true);
    for (const value of [undefined, "false", "TRUE", true, "1"]) {
      assert.equal(productionMaintenanceEnabled({ ENVIRONMENT: name, PRODUCTION_MAINTENANCE_MODE: value }), false);
    }
  }
  assert.equal(productionMaintenanceEnabled(env("beta")), false);
  assert.equal(productionMaintenanceEnabled(undefined), false);
});

test("only exact GET health is allowed through production gate", async () => {
  for (const name of ["production", "preview"]) {
    assert.equal(productionMaintenanceResponse(req("/api/health"), env(name)), null);
    for (const request of [
      req("/api/health", "POST"), req("/api/health", "HEAD"), req("/api/health", "OPTIONS"),
      req("/api/health", "GET", { Upgrade: "websocket" }), req("/api/health/"),
      req("/api/email/verify?token=test"), req("/api/realtime/eldoria/ticket", "POST"),
      req("/api/realtime/eldoria"), req("/api/public/stats"), req("/kingdom.html")
    ]) {
      const response = productionMaintenanceResponse(request, env(name));
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.equal(response.headers.get("Retry-After"), "60");
      assert.equal((await response.json()).code, "PRODUCTION_MAINTENANCE");
    }
  }
});

test("Worker blocks HTTP and scheduled tasks before accessing bindings", async () => {
  for (const name of ["production", "preview"]) {
    const guarded = new Proxy(env(name), {
      get(target, key) {
        if (!(key in target)) throw new Error("Unexpected binding access: " + String(key));
        return target[key];
      }
    });
    assert.equal((await worker.fetch(req("/api/public/stats"), guarded)).status, 503);
    assert.equal((await worker.fetch(req("/api/realtime/eldoria/ticket", "POST"), guarded)).status, 503);
    await worker.scheduled({}, guarded);
  }
});

test("Durable Object blocks new tickets and messages in maintenance", async () => {
  const room = new EldoriaRoom({}, env("production"));
  assert.equal((await room.fetch(req("/ticket", "POST"))).status, 503);
  assert.equal((await room.fetch(req("/"))).status, 503);
  let closed;
  await room.webSocketMessage({ close: (...args) => { closed = args; } }, '{"type":"ping"}');
  assert.equal(closed[0], 1012);
});
