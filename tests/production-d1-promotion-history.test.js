import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, readdirSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const workflow=readFileSync(new URL("../.github/workflows/eldoria-4x-code-only-promotion.yml",import.meta.url),"utf8");
const gate=workflow.match(/^          expected=\{p\.name[\s\S]+?^          assert len\(history\).+$/m)?.[0];
const baseline=readdirSync(new URL("../migrations/",import.meta.url)).filter(n=>/^\d{4}.*\.sql$/.test(n)&&Number(n.slice(0,4))<=53&&![42,43,44].includes(Number(n.slice(0,4))));
const civilization="0054_civilizations.sql", mailbox="0055_mailbox_hunt_loot.sql";
const live=[...baseline,civilization,mailbox];
function run(names) {
  assert.ok(gate,"production workflow history gate is missing");
  const source="import json,pathlib,sys\ndef query(sql): return [{'name': n} for n in json.loads(sys.argv[1])]\n"+gate.replace(/^ {10}/gm,"");
  const p=spawnSync("python3",["-c",source,JSON.stringify(names)],{cwd:root,encoding:"utf8"});
  assert.ifError(p.error);
  return p;
}
test("production promotion verifies the exact 55 audited migration names",()=>{
  assert.equal(live.length,55);
  const ok=run(live);
  assert.equal(ok.status,0,ok.stderr);
  const invalid=[baseline,[...live,mailbox],[...baseline,"0054_hero_summon_pity.sql",mailbox],[...live,"0057_hero_equipment_slots.sql"],[...baseline,civilization,"0055_unknown.sql"],[...live,"0061_vip_promotion_50.sql"]];
  for(const history of invalid){
    const p=run(history);
    assert.equal(p.status,1);
    assert.match(p.stderr,/Historico divergente/);
  }
});
test("production promotion requires configured civilizations without changing payments",()=>{
  assert.match(workflow,/assert c\["vars"\]\["CIVILIZATION_ENABLED"\]=="true"/);
  const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url)));
  assert.equal(config.vars.CIVILIZATION_ENABLED,"true");
  assert.equal(config.vars.COMMERCIAL_SALES_ENABLED,"false");
  assert.equal(config.vars.MP_PAYMENTS_ENABLED,"false");
  assert.equal(config.vars.NUBANK_PIX_ENABLED,"false");
});
