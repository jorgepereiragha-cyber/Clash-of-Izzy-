import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const ORIGIN = "https://clash-of-izzy.example";
const SHELL_CACHE = source.match(/const CACHE_NAME="([^"]+)"/)?.[1];
assert.ok(SHELL_CACHE, "Service Worker shell cache identifier missing");
const RUNTIME_CACHE = source.match(/const RUNTIME_CACHE_NAME = "([^"]+)"/)?.[1]
  ?? SHELL_CACHE.replace("clash-of-izzy-shell-", "clash-of-izzy-runtime-");
assert.ok(RUNTIME_CACHE, "Service Worker runtime cache identifier missing");

function makeResponse({ status = 200, headers = {}, type = "basic", url = "" } = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    type, url,
    headers: new Headers(headers),
    clone() { return makeResponse({ status, headers, type, url }); },
    async json() { return { format: 1, threeVersion: "0.187.0", assets: ["/vendor/three/build/three.module.js"] }; },
  };
}

function makeHarness(responder = () => makeResponse(), { failCacheWrites = false } = {}) {
  const listeners = {};
  const stores = new Map();
  const networkCalls = [];
  let shouldRejectNetwork = false;

  function getStore(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name);
  }

  const caches = {
    async open(name) {
      const store = getStore(name);
      return {
        async addAll(paths) {
          for (const path of paths) store.set(path, makeResponse());
        },
        async match(key) { return store.get(key); },
        async put(key, response) { if (failCacheWrites) throw new Error("QuotaExceeded"); store.set(key, response); },
        async keys() { return [...store.keys()]; },
        async delete(key) { return store.delete(key); },
      };
    },
    async match(key, options = {}) {
      if (options.cacheName) return stores.get(options.cacheName)?.get(key);
      for (const store of stores.values()) {
        if (store.has(key)) return store.get(key);
      }
      return undefined;
    },
    async keys() { return [...stores.keys()]; },
    async delete(key) { return stores.delete(key); },
  };

  const self = {
    location: { origin: ORIGIN },
    clients: { claim() { return Promise.resolve(); } },
    skipWaiting() { return Promise.resolve(); },
    addEventListener(name, listener) { listeners[name] = listener; },
  };

  vm.runInNewContext(source, {
    self, caches, URL, Headers, Response, console: { warn() {} },
    fetch: async request => {
      networkCalls.push(typeof request === "string" ? request : request.url);
      if (shouldRejectNetwork) throw new Error("offline");
      return responder(request);
    },
  }, { filename: "sw.js" });

  async function dispatch(path, { mode = "cors", method = "GET", headers = {} } = {}) {
    const request = {
      url: new URL(path, ORIGIN).href,
      mode,
      method,
      headers: new Headers(headers),
    };
    let handled = false;
    let response;
    listeners.fetch({
      request,
      respondWith(promise) {
        handled = true;
        response = Promise.resolve(promise);
      },
    });
    return { handled, result: handled ? await response : undefined };
  }

  async function lifecycle(name) {
    let promise;
    listeners[name]({ waitUntil(task) { promise = Promise.resolve(task); } });
    await promise;
  }

  return {
    dispatch, lifecycle, caches, stores, networkCalls,
    offline(value = true) { shouldRejectNetwork = value; },
  };
}

test("PWA never intercepts APIs, authenticated requests, non-GET methods, or other origins", async () => {
  const h = makeHarness();
  for (const [url, options] of [
    ["/api/game/state", {}],
    ["/world.html", { headers: { Authorization: "Bearer private" } }],
    ["/world.html", { method: "POST" }],
    ["https://untrusted.example/assets/3d/house.glb", {}],
  ]) {
    assert.equal((await h.dispatch(url, options)).handled, false, url);
  }
  assert.equal(h.stores.size, 0);
  assert.equal(h.networkCalls.length, 0);
});

test("PWA fetches query-bearing navigation but never stores its parameters or response", async () => {
  const h = makeHarness();
  const first = await h.dispatch("/world.html?search=private-player", { mode: "navigate" });
  assert.equal(first.handled, true);
  assert.equal(first.result.status, 200);
  assert.equal(h.stores.size, 0);
  assert.equal(h.networkCalls.length, 1);

  await (await h.caches.open(SHELL_CACHE))
    .put("/world.html", makeResponse());
  h.offline();
  const offline = await h.dispatch("/world.html?search=private-player", { mode: "navigate" });
  assert.equal(offline.result.status, 200);
  assert.ok(![...h.stores.values()].some(store => [...store.keys()].some(key => key.includes("?"))));
});

test("PWA serves Cloudflare clean-URL pages offline using the canonical .html shell key", async () => {
  const h = makeHarness();
  await h.lifecycle("install");
  assert.equal(h.stores.get(SHELL_CACHE).has("/kingdom.html"), true);
  assert.equal(h.stores.get(SHELL_CACHE).has("/kingdom"), false);
  h.offline();
  for (const path of ["/kingdom", "/kingdom/", "/kingdom?ref=private-code", "/portal", "/account"]) {
    const response = await h.dispatch(path, { mode: "navigate" });
    assert.equal(response.handled, true);
    assert.equal(response.result.status, 200, path + " should resolve cached public shell");
  }
  const scriptResponse = await h.dispatch("/kingdom", { mode: "cors" });
  assert.equal(scriptResponse.result.status, 200, "clean-URL GET also resolves the shell");
  assert.ok(![...h.stores.values()].some(store => [...store.keys()].some(key => key.includes("?"))),
    "query-bearing routes must never be stored");
  const unknown = await h.dispatch("/account/private", { mode: "navigate" });
  assert.equal(unknown.result.status, 200, "unknown URL receives only the cached offline fallback");
});

test("PWA navigation never saves live HTML and falls back to anonymous shell snapshots", async () => {
  const h = makeHarness();
  const first = await h.dispatch("/kingdom.html", { mode: "navigate" });
  assert.equal(first.handled, true);
  assert.equal(first.result.status, 200);
  assert.equal(h.stores.size, 0, "online HTML navigation must not be cached");
  await h.lifecycle("install");
  assert.ok(h.stores.get(SHELL_CACHE).has("/kingdom.html"));
  h.offline();
  const kingdom = await h.dispatch("/kingdom", { mode: "navigate" });
  assert.equal(kingdom.result.status, 200, "offline canonical route uses anonymous snapshot");
  const offline = await h.dispatch("/unknown-route?token=sensitive", { mode: "navigate" });
  assert.equal(offline.result.status, 200, "unknown route shows only offline fallback");
});

test("PWA never stores potentially personalized HTML even if headers hide Set-Cookie", async () => {
  const h = makeHarness(() => makeResponse());
  for (const [path,options] of [
    ["/kingdom", { mode:"navigate" }],
    ["/account.html", { mode:"navigate" }],
    ["/kingdom", { mode:"cors" }],
    ["/portal", { mode:"cors" }],
  ]) {
    const response = await h.dispatch(path, options);
    assert.equal(response.result.status, 200, path);
  }
  assert.equal(h.stores.size, 0, "only the anonymous install step is allowed to save HTML");
});

test("PWA only adds approved static assets without query strings", async () => {
  const h = makeHarness();
  assert.equal((await h.dispatch("/assets/3d/model.glb")).handled, true);
  assert.equal(h.stores.get(RUNTIME_CACHE).has("/assets/3d/model.glb"), true);
  assert.equal((await h.dispatch("/assets/3d/model.glb?token=secret")).handled, false);
  assert.equal((await h.dispatch("/vendor/three/examples/jsm/loaders/GLTFLoader.js")).handled, true);
  assert.equal(h.stores.get(RUNTIME_CACHE).has("/vendor/three/examples/jsm/loaders/GLTFLoader.js"), true);
  assert.equal((await h.dispatch("/vendor/three/examples/jsm/loaders/GLTFLoader.js?key=secret")).handled, false);
  assert.equal((await h.dispatch("/vendor/unsafe/private-data.js")).handled, false);
  assert.equal((await h.dispatch("/account/status")).handled, false);
  assert.equal((await h.dispatch("/assets/private-data.json")).handled, false);
  assert.equal((await h.dispatch("/uploads/private-avatar.png")).handled, false);
});

test("PWA never stores private, no-store, error, cookie-bearing or opaque responses", async () => {
  const variants = [
    makeResponse({ headers: { "cache-control": "private, max-age=60" } }),
    makeResponse({ headers: { "cache-control": "no-store" } }),
    makeResponse({ headers: { "cache-control": "no-cache" } }),
    makeResponse({ headers: { "set-cookie": "session=x" } }),
    makeResponse({ status: 404 }),
    makeResponse({ type: "opaque" }),
  ];
  for (const variant of variants) {
    const h = makeHarness(() => variant);
    const result = await h.dispatch("/assets/3d/house.glb");
    assert.equal(result.handled, true);
    assert.equal(h.stores.get(RUNTIME_CACHE)?.size ?? 0, 0);
  }
});

test("PWA bounds its runtime asset cache and retires older named caches", async () => {
  const h = makeHarness();
  for (let i = 0; i < 70; i += 1) {
    await h.dispatch("/assets/3d/model-" + i + ".glb");
  }
  assert.equal(h.stores.get(RUNTIME_CACHE).size, 64);
  assert.equal(h.stores.get(RUNTIME_CACHE).has("/assets/3d/model-0.glb"), false);
  assert.equal(h.stores.get(RUNTIME_CACHE).has("/assets/3d/model-69.glb"), true);
  await h.caches.open("clash-of-izzy-shell-v26");
  await h.caches.open("clash-of-izzy-runtime-v0");
  await h.lifecycle("activate");
  assert.equal(h.stores.has("clash-of-izzy-shell-v26"), false);
  assert.equal(h.stores.has("clash-of-izzy-runtime-v0"), false);
  assert.equal(h.stores.has(RUNTIME_CACHE), true);
});

test("network success is returned even when cache storage rejects writes", async () => {
  const h = makeHarness(() => makeResponse(), { failCacheWrites: true });
  const navigation = await h.dispatch("/world.html", { mode: "navigate" });
  assert.equal(navigation.result.status, 200);
  const asset = await h.dispatch("/assets/3d/house.glb");
  assert.equal(asset.result.status, 200);
});

test("PWA permits same-origin clean URL redirects and rejects external essential responses", async () => {
  const expected = makeHarness(path => makeResponse({ url: ORIGIN + (path === "/index.html" ? "/index" : path) }));
  await expected.lifecycle("install");
  assert.equal(expected.stores.get(SHELL_CACHE).has("/index.html"), true);
  const external = makeHarness(path => path === "/kingdom.html"
    ? makeResponse({ url: "https://unexpected.example/kingdom" })
    : makeResponse({ url: ORIGIN + path }));
  await assert.rejects(external.lifecycle("install"), /Shell essencial nao armazenavel/);
  assert.equal(external.stores.get(SHELL_CACHE)?.has("/kingdom.html") ?? false, false);
});

test("PWA install refuses to cache private or cookie-bearing essential HTML", async () => {
  for (const header of [
    { "cache-control": "private, max-age=60" },
    { "cache-control": "no-store" },
    { "cache-control": "no-cache" },
    { "set-cookie": "session=opaque" }
  ]) {
    const h = makeHarness(request => request === "/kingdom.html"
      ? makeResponse({ headers: header })
      : makeResponse());
    await assert.rejects(h.lifecycle("install"), /Shell essencial nao armazenavel/);
    assert.equal(h.stores.get(SHELL_CACHE)?.has("/kingdom.html") ?? false, false);
    assert.equal(h.stores.get(SHELL_CACHE)?.has("/offline.html") ?? false, false);
  }
});

test("PWA install fetches core shell anonymously, without credentials or cache reuse", async () => {
  const seen = [];
  const h = makeHarness(request => {
    if (request === "/index.html" || request === "/kingdom.html" || request === "/offline.html") seen.push(request);
    return makeResponse();
  });
  await h.lifecycle("install");
  assert.deepEqual(seen, ["/index.html", "/kingdom.html", "/offline.html"]);
});

test("shell v53 instala mesmo que uma textura opcional falhe", async () => {
  const h = makeHarness(request => {
    if (request === "/assets/brand/hero-emblem.svg") throw new Error("asset temporarily missing");
    return makeResponse();
  });
  await h.lifecycle("install");
  const store = h.stores.get(SHELL_CACHE);
  assert.equal(store.has("/index.html"), true);
  assert.equal(store.has("/kingdom.html"), true);
  assert.equal(store.has("/offline.html"), true);
  assert.equal(store.has("/assets/brand/hero-emblem.svg"), false);
  assert.equal(store.has("/vendor/three/build/three.module.js"), true);
});

test("shell v53 mantém fallback se o manifesto 3D estiver indisponível", async () => {
  const h = makeHarness(request => {
    if (request === "/vendor/three/asset-manifest.json") throw new Error("offline manifest");
    return makeResponse();
  });
  await h.lifecycle("install");
  assert.equal(h.stores.get(SHELL_CACHE).has("/kingdom.html"), true);
  assert.equal(h.stores.get(SHELL_CACHE).has("/offline.html"), true);
});

test("Clash of Izzy visual revision replaces old shell and runtime assets together", async () => {
 const h=makeHarness();
 await (await h.caches.open("clash-of-izzy-shell-v88")).put("/world-map-3d.js",makeResponse({status:418}));
 await (await h.caches.open("clash-of-izzy-runtime-v1")).put("/assets/art/skins/castle-previews.svg",makeResponse({status:418}));
 await h.lifecycle("install");
 await h.lifecycle("activate");
 assert.equal(h.stores.has("clash-of-izzy-shell-v88"),false);
 assert.equal(h.stores.has("clash-of-izzy-runtime-v1"),false);
 for(const path of ["/styles/goat23-game-art.css","/scripts/kingdom-entity-art-boot.js","/scripts/world-map-terrain.js","/styles/skin-art.css","/scripts/skin-art.js","/assets/art/skins/castle-previews.svg"]){
   assert.ok(h.stores.get(SHELL_CACHE).has(path),path);
   assert.equal((await h.dispatch(path)).result.status,200,path);
 }
});

test("seasonal art loads on demand without adding downloads to shell install", async () => {
  const h = makeHarness();
  await h.lifecycle("install");
  const paths = ["festa-luzes-inverno", "senhor-da-nevasca", "castelo-das-luzes"].map(
    name => "/assets/art/events/" + name + ".webp",
  );
  for (const path of [...paths, "/assets/art/izzy-revelacao-dourada.webp"]) {
    assert.equal(h.networkCalls.includes(path), false, path);
    assert.equal(h.stores.get(SHELL_CACHE).has(path), false, path);
  }
  for (const path of paths) {
    assert.equal((await h.dispatch(path)).result.status, 200, path);
    assert.equal(h.stores.get(RUNTIME_CACHE).has(path), true, path);
  }
  h.offline();
  for (const path of paths) assert.equal((await h.dispatch(path)).result.status, 200, path);
});

test("PWA transition precaches the active realtime client instead of the retired module path", async () => {
  const newPath = "/scripts/realtime-client.js";
  const oldPath = "/scripts/eldoria-realtime-client.js";
  const priorCache = "clash-of-izzy-shell-v105";
  const h = makeHarness(path => {
    if (path === oldPath) throw new Error("retired filename");
    return makeResponse();
  });
  await (await h.caches.open(priorCache)).put(oldPath, makeResponse());
  await h.lifecycle("install");
  await h.lifecycle("activate");
  assert.ok(h.networkCalls.includes(newPath), "fetch the module linked by the kingdom and map");
  assert.ok(!h.networkCalls.includes(oldPath), "do not request a removed asset");
  assert.ok(!h.stores.has(priorCache), "retire the old shell and its stale imports");
  assert.ok(h.stores.get(SHELL_CACHE).has(newPath), "warm the renamed module for offline use");
  assert.ok((await readFile(new URL(".." + newPath, import.meta.url), "utf8")).includes("coi-eldoria"));
});


test("PWA resolves offline Three.js modules only from the current precache", async () => {
  const h = makeHarness();
  const loader = "/vendor/three/build/three.module.js";
  const stale = makeResponse({ status: 418 });
  await (await h.caches.open("unrelated-cache")).put(loader, stale);
  await h.lifecycle("install");
  await h.lifecycle("activate");
  h.offline();
  const asset = await h.dispatch(loader);
  assert.equal(asset.result.status, 200);
  assert.equal(asset.result, h.stores.get(SHELL_CACHE).get(loader));
  assert.equal(h.stores.get("unrelated-cache").get(loader), stale);
});

test("realtime client prefers fresh network bytes and never masks a server refusal", async () => {
  const path = "/scripts/realtime-client.js";
  const fresh = makeResponse({headers:{"X-Fixture-Version":"fresh"}});
  const stale = makeResponse({headers:{"X-Fixture-Version":"cached"}});
  let live = fresh;
  const h = makeHarness(() => live);
  await (await h.caches.open(SHELL_CACHE)).put(path,stale);
  assert.equal((await h.dispatch(path)).result,fresh);
  assert.ok(h.networkCalls.includes(ORIGIN+path));
  live=makeResponse({status:503});
  assert.equal((await h.dispatch(path)).result.status,503);
  live=makeResponse({status:403});
  assert.equal((await h.dispatch(path)).result.status,403);
  h.offline();
  assert.equal((await h.dispatch(path)).result,stale);
});

test("offline realtime module never falls back to a previous release cache", async () => {
  const path = "/scripts/realtime-client.js";
  const h = makeHarness();
  await (await h.caches.open("clash-of-izzy-shell-v202")).put(path,makeResponse());
  h.offline();
  assert.equal((await h.dispatch(path)).result.status,503);
});
