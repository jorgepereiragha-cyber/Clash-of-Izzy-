import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { PORTAL_ASSET_PATHS } from "../portal-worker.js";
import { checkPublicPortalAssets } from "../scripts/check-public-portal-assets.mjs";

test("o inventário do portal contém a arte Clash of Izzy mas não telas de jogo ou pagamentos",async()=>{
 const {files}=await checkPublicPortalAssets();
 assert.equal(files,PORTAL_ASSET_PATHS.length);
 for(const key of ["king","worldmap","city","hero"])
  assert.ok(PORTAL_ASSET_PATHS.includes("/assets/brand/goat23-"+key+".webp"));
 for(const path of ["/market.html","/world.html","/kingdom.html","/beta-access.html","/api/game/state","/sw.js"])
  assert.ok(!PORTAL_ASSET_PATHS.includes(path));
});
test("a auditoria bloqueia inclusão de jogo, links, sumiço de arte e HTML divergente",async(t)=>{
 const tmp=await mkdtemp(join(tmpdir(),"goat23-portal-check-"));
 t.after(()=>rm(tmp,{recursive:true,force:true}));
 const directory=join(tmp,"public"),rootPortal=join(tmp,"portal.html"),args={directory,rootPortal};
 await mkdir(directory);
 for(const path of PORTAL_ASSET_PATHS){
  const target=join(directory,path.slice(1));
  await mkdir(dirname(target),{recursive:true});
  await writeFile(target,"conteúdo inicial");
 }
 await writeFile(rootPortal,"conteúdo inicial");
 await checkPublicPortalAssets(args);
 for(const path of ["kingdom.html","market.html",".env"]){
  const extra=join(directory,path);
  await writeFile(extra,"conteúdo sintético");
  await assert.rejects(checkPublicPortalAssets(args),/fora do inventário/);
  await rm(extra);
 }
 const link=join(directory,"unexpected.webp");
 await symlink(rootPortal,link);
 await assert.rejects(checkPublicPortalAssets(args),/Arquivo especial ou link/);
 await rm(link);
 await writeFile(rootPortal,"outro HTML");
 await assert.rejects(checkPublicPortalAssets(args),/não corresponde/);
 await rm(join(directory,"assets/brand/goat23-worldmap.webp"));
 await assert.rejects(checkPublicPortalAssets(args),/goat23-worldmap/);
});
