import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Cloudflare documents .assetsignore as using .gitignore syntax.
// This tests matching semantics, not the actual Wrangler upload manifest.
const privatePaths = [
  "google-identity.js", "scripts/private.py", "worker.js",
  "migrations/fixture.sql", ".env.fixture", "android-sideload/fixture.txt",
  ...["apk", "aab", "zip", "7z", "rar", "tar", "tar.gz", "tgz", "bak",
    "dump", "sql", "csv", "jks", "keystore", "p12", "pfx", "pem", "key"]
    .flatMap(ext => ["private-fixture." + ext, "nested/deep/private-fixture." + ext])
];
const publicPaths = [
  "kingdom.html", "scripts/kingdom-3d.js", "assets/brand/royal-king.webp",
  "assets/3d/manifest.json", "assets/models/fixture.glb"
];

for (const mask of [".assetsignore", ".assetsignore.beta"]) {
  test(mask + " excludes synthetic private paths and preserves gameplay assets", () => {
    const dir = mkdtempSync(join(tmpdir(), "eldoria-assets-"));
    try {
      const git = (...args) => {
        const result = spawnSync("git", args, { cwd: dir, encoding: "utf8",
          env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" } });
        assert.ifError(result.error);
        assert.equal(result.signal, null, result.stderr);
        return result;
      };
      assert.equal(git("init", "--quiet").status, 0);
      const emptyExcludes = join(dir, ".git", "empty-excludes");
      writeFileSync(emptyExcludes, "");
      writeFileSync(join(dir, ".gitignore"), readFileSync(new URL("../" + mask, import.meta.url)));
      for (const file of [...privatePaths, ...publicPaths]) {
        const target = join(dir, file);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, "synthetic fixture; no real credentials or data");
      }
      function ignored(file) {
        const result = git("-c", "core.excludesFile=" + emptyExcludes,
          "check-ignore", "--no-index", "-q", "--", file);
        assert.ok(result.status === 0 || result.status === 1, result.stderr);
        return result.status === 0;
      }
      for (const file of privatePaths)
        assert.equal(ignored(file), true, mask + " must exclude " + file);
      for (const file of publicPaths)
        assert.equal(ignored(file), false, mask + " must preserve " + file);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
