import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const shell = source.match(/const CACHE_NAME\s*=\s*"([^"]+)"/)[1];
const runtime = shell.replace("clash-of-izzy-shell-", "clash-of-izzy-runtime-");
const base = "https://game.example";
const portrait = "/assets/art/monsters/portrait.webp";
const old = { version: "old" };
const fresh = {
  version: "new", status: 200, type: "basic",
  headers: new Headers(), clone() { return this; },
};

function fixture() {
  const callbacks = {};
  const entries = new Map([
    ["clash-of-izzy-shell-v65", new Map([["/offline.html", old]])],
    ["clash-of-izzy-runtime-v3", new Map([[portrait, old]])],
    ["unrelated-cache", new Map([[portrait, old]])],
    [shell, new Map([["/offline.html", fresh]])],
  ]);
  let claimed = false;
  let online = true;
  let fetches = 0;
  const caches = {
    keys: async () => [...entries.keys()],
    delete: async key => entries.delete(key),
    async match(key, options = {}) {
      if (options.cacheName) return entries.get(options.cacheName)?.get(key);
      for (const cache of entries.values()) if (cache.has(key)) return cache.get(key);
    },
    async open(key) {
      if (!entries.has(key)) entries.set(key, new Map());
      const cache = entries.get(key);
      return { put: async (url, value) => cache.set(url, value), keys: async () => [...cache.keys()] };
    },
  };
  vm.runInNewContext(source, {
    URL, Headers, Response, caches,
    fetch: async () => {
      fetches++;
      if (!online) throw new Error("offline");
      return fresh;
    },
    self: {
      location: { origin: base },
      clients: { claim: async () => { claimed = true; } },
      addEventListener(type, callback) { callbacks[type] = callback; },
    },
  });
  return {
    entries,
    get claimed() { return claimed; },
    get fetches() { return fetches; },
    offline() { online = false; },
    activate() {
      let task;
      callbacks.activate({ waitUntil: value => { task = value; } });
      return task;
    },
    request(path, mode, headers = new Headers()) {
      let result;
      callbacks.fetch({
        request: { url: base + path, method: "GET", mode, headers },
        respondWith: value => { result = value; },
      });
      return result;
    },
  };
}

test("ativação elimina caches antigos do jogo sem tocar caches alheios", async () => {
  const f = fixture();
  await f.activate();
  assert.deepEqual([...f.entries.keys()].sort(), [shell, "unrelated-cache"].sort());
  assert.equal(f.claimed, true);
});

test("retratos novos nunca vêm do cache de outra versão", async () => {
  const f = fixture();
  assert.equal(await f.request(portrait, "cors"), fresh);
  assert.equal(f.entries.get(runtime).get(portrait), fresh);
  f.offline();
  assert.equal(await f.request(portrait, "cors"), fresh);
  assert.equal(f.fetches, 1);
});

test("navegação offline usa só a página offline da versão ativa", async () => {
  const f = fixture();
  f.offline();
  assert.equal(await f.request("/kingdom", "navigate"), fresh);
});

test("API e requisições com autorização ficam fora do cache do jogo", () => {
  const f = fixture();
  assert.equal(f.request("/api/health", "cors"), undefined);
  assert.equal(f.request(portrait, "cors", new Headers({ Authorization: "test-fixture" })), undefined);
});
