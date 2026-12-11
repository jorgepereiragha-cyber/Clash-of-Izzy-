import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { Script } from "node:vm";

test("the classic inline kingdom scripts compile, including the pet renderer", () => {
  const html = readFileSync(new URL("../kingdom.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script\s*>([\s\S]*?)<\/script\s*>/gi)];
  assert.ok(scripts.some(([, source]) => source.includes("data-pet-unlock")),
    "exercise the classic kingdom script containing the pet renderer");
  for (const [match, source] of scripts) {
    const lineOffset = html.slice(0, html.indexOf(match)).split("\n").length - 1;
    new Script(source, { filename: "kingdom.html", lineOffset });
  }
});
