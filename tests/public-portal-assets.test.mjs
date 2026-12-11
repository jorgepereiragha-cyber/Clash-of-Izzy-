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
 for(const key of ["king","worldmap","city","hero","download-capa"]) {
  assert.ok(!PORTAL_ASSET_PATHS.includes("/assets/brand/izzy-"+key+".webp"));
 }
 assert.ok(!PORTAL_ASSET_PATHS.includes("/assets/brand/hero-emblem.svg"));
 for (const path of ["/assets/art/izzy-banner-site-oficial.webp", "/assets/art/izzy-banner-site-oficial-leve.webp", "/assets/art/izzy-banner-site-por-do-sol.webp", "/assets/art/izzy-banner-site-por-do-sol-leve.webp", "/assets/art/heroes/izzy-arthelion-aurendal.webp", "/assets/art/heroes/izzy-meridran-astrolume.webp", "/assets/art/heroes/izzy-kharzun-ventobravo.webp"]) assert.ok(PORTAL_ASSET_PATHS.includes(path));
 for(const path of ["/market.html","/world.html","/kingdom.html","/beta-access.html","/api/game/state","/sw.js"])
  assert.ok(!PORTAL_ASSET_PATHS.includes(path));
});
test("a auditoria bloqueia inclusão de jogo, links, sumiço de arte e HTML divergente",async(t)=>{
 const tmp=await mkdtemp(join(tmpdir(),"izzy-portal-check-"));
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
 for(const path of ["kingdom.html","market.html",".env","assets/brand/izzy-download-capa.webp"]){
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
 await rm(join(directory,"assets/art/izzy-banner-site-oficial.webp"));
 await assert.rejects(checkPublicPortalAssets(args),/izzy-banner-site-oficial/);
});
