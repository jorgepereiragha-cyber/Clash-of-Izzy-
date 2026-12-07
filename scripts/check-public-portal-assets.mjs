import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PORTAL_ASSET_PATHS } from "../portal-worker.js";

async function filesUnder(directory, prefix = "") {
  const files = [];
  for (const entry of await readdir(directory, {withFileTypes:true})) {
    const filename = prefix + entry.name;
    if (entry.isDirectory()) files.push(...await filesUnder(join(directory, entry.name), filename + "/"));
    else if (entry.isFile()) files.push("/" + filename);
    else throw new Error("Arquivo especial ou link no portal: " + filename);
  }
  return files;
}

export async function checkPublicPortalAssets({
  directory = fileURLToPath(new URL("../public-portal/", import.meta.url)),
  rootPortal = fileURLToPath(new URL("../portal.html", import.meta.url))
} = {}) {
  const expected = new Set(PORTAL_ASSET_PATHS);
  const found = new Set(await filesUnder(directory));
  const extra = [...found].filter(path => !expected.has(path)).sort();
  const missing = [...expected].filter(path => !found.has(path)).sort();
  if (extra.length || missing.length)
    throw new Error("Arquivos fora do inventário: " + JSON.stringify({extra,missing}));
  const [source, copy] = await Promise.all([readFile(rootPortal),readFile(join(directory,"portal.html"))]);
  if (!source.equals(copy)) throw new Error("O HTML promocional não corresponde à cópia pública.");
  return { files: found.size };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await checkPublicPortalAssets();
  console.log("Portal isolado: " + result.files + " arquivos promocionais aprovados.");
}
