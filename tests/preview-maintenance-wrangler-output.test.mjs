import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const source = readFileSync(new URL("../.github/scripts/goat23-preview-maintenance-runner.mjs", import.meta.url), "utf8");
const start = source.indexOf("function cli(...args){");
const end = source.indexOf("async function cleanup(", start);
assert.ok(start >= 0 && end > start, "Identify the exact runner helper");

test("maintenance proof tolerates verbose Wrangler output and still rejects a nonzero exit", () => {
  const cwd = mkdtempSync(join(tmpdir(), "izzy-maintenance-cli-"));
  try {
    mkdirSync(join(cwd, "node_modules", "wrangler", "bin"), { recursive:true });
    writeFileSync(join(cwd, "node_modules", "wrangler", "bin", "wrangler.js"), `
      const fs = require("node:fs");
      fs.writeSync(1, Buffer.alloc(4 * 1024 * 1024, "x"));
      fs.writeSync(2, Buffer.alloc(4 * 1024 * 1024, "y"));
      process.exit(process.argv.includes("fail") ? 7 : 0);
    `);
    const script = source.slice(start, end);
    execFileSync(process.execPath, ["--input-type=module", "-e", `
      import { execFileSync } from "node:child_process";
      import assert from "node:assert/strict";
      const account = "offline-test", token = "offline-test";
      ${script}
      assert.doesNotThrow(() => cli("d1", "migrations", "apply"));
      assert.throws(() => cli("d1", "migrations", "apply", "fail"), /Wrangler migrations failed \\(7\\)/);
    `], { cwd, timeout:15000, stdio:"pipe" });
  } finally {
    rmSync(cwd, { recursive:true, force:true });
  }
});
