import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

test("commercial activation defaults closed in production and preview", async () => {
  const config=JSON.parse(await readFile(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
  for(const vars of [config.vars,config.previews.vars]){
    assert.equal(vars.COMMERCIAL_SALES_ENABLED,"false");
    assert.equal(vars.MP_PAYMENTS_ENABLED,"false");
  }
});

test("new financial routes are gated before checkout dispatch and old webhooks remain independent", async () => {
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  const start=worker.indexOf('if(env.COMMERCIAL_SALES_ENABLED!=="true"){');
  const end=worker.indexOf("const mpRouteResponse=await handleMercadoPagoRoute",start);
  assert.ok(start>=0&&end>start);
  const guard=worker.slice(start,end);
  for(const route of ["/api/store/purchase-request","/api/store/checkout","/api/store/pix-instructions","/api/support/checkout"]){
    assert.ok(guard.includes('"'+route+'"'),route);
  }
  assert.ok(guard.includes('mercadoPago:false,nubankPix:false'));
  assert.ok(guard.includes('COMMERCIAL_SALES_DISABLED'));
  assert.ok(guard.includes('env.MP_PAYMENTS_ENABLED!=="true"'));
  assert.ok(!guard.includes("/api/webhook/mp"));
});

test("full production deploy blocks unapproved VIP migration 0061 before remote writes", async () => {
  const workflow=await readFile(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
  const start=workflow.indexOf("Bloquear migrations comerciais pendentes no deploy completo");
  const end=workflow.indexOf("Capture D1 pre-deployment restore point",start);
  assert.ok(start>=0&&end>start,"commercial gate must precede the remote deployment phase");
  const gate=workflow.slice(start,end);
  const list=gate.match(/commercial=\{([\s\S]*?)\}/);
  assert.ok(list,"explicit protected migration set required");
  const protectedNames=new Set([...list[1].matchAll(/"([^"]+\.sql)"/g)].map(m=>m[1]));
  for(const migration of ["0040_support_packages.sql","0042_level_packs_p1_p8.sql","0043_fix_vip_catalog.sql","0044_reconcile_level_packs.sql","0061_vip_promotion_50.sql"]){
    assert.ok(protectedNames.has(migration),migration);
  }
  assert.match(gate,/pending=commercial-applied\s+if pending:[\s\S]*?raise SystemExit\(1\)/);
});

test("production history preflight rejects unknown, duplicate, empty and failed D1 ledger results",async()=>{
  const {spawnSync}=await import("node:child_process");
  const {fileURLToPath}=await import("node:url");
  const script=`import sys,tempfile
from pathlib import Path
sys.path.insert(0,sys.argv[1])
from d1_deploy_history_gate import validate_history
with tempfile.TemporaryDirectory() as root:
    for name in ["0001_base.sql","0002_next.sql","0003_extra.sql"]:
        Path(root,name).touch()
    def payload(names):
        return {"success":True,"result":[{"success":True,"results":[{"name":n} for n in names]}]}
    expected={"0001_base.sql","0002_next.sql"}
    assert validate_history(payload(["0001_base.sql"]),root,expected)==({"0001_base.sql"},["0002_next.sql"])
    assert validate_history(payload(["0002_next.sql","0001_base.sql"]),root,expected)==({"0001_base.sql","0002_next.sql"},[])
    try:
        validate_history(payload(["0001_base.sql"]),root,expected | {"0004_missing.sql"})
    except ValueError as error:
        assert "Expected migration sources absent from checkout" in str(error), str(error)
    else:
        raise AssertionError("Missing expected SQL source accepted")
    invalid=[payload([]),payload(["0003_unknown.sql"]),payload(["0001_base.sql","0001_base.sql"]),payload([None]),{"success":False}, {"success":True,"result":[{"success":False,"results":[]} ]},payload(["0001_base.sql","0003_extra.sql"])]
    for value in invalid:
        try:
            validate_history(value,root,expected)
        except ValueError:
            continue
        raise AssertionError("Invalid history accepted")
production_dir=sys.argv[2]
production={"0054_civilizations.sql","0055_mailbox_hunt_loot.sql"}
production.update({p.name for p in Path(production_dir).glob("*.sql") if int(p.name[:4])<=53 and int(p.name[:4]) not in (42,43,44)})
assert len(production)==55, sorted(production)
assert Path(production_dir,"0061_vip_promotion_50.sql").is_file()
assert validate_history(payload(sorted(production)),production_dir,production)==(production,[])
try:
    validate_history(payload(sorted(production)+["0061_vip_promotion_50.sql"]),production_dir,production)
except ValueError:
    pass
else:
    raise AssertionError("Preview-only migration accepted in production profile")
print("12 history validation cases passed")
`;
  const result=spawnSync(process.env.PYTHON || (process.platform==="win32"?"python":"python3"),["-c",script,fileURLToPath(new URL("../.github/scripts/",import.meta.url)),fileURLToPath(new URL("../migrations/",import.meta.url))],{encoding:"utf8"});
  assert.equal(result.status,0,result.error?.message||result.stderr);
  assert.match(result.stdout,/12 history validation cases passed/);
  const workflow=await readFile(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
  const guard=workflow.indexOf('validate_history(payload, "migrations", expected)');
  assert.ok(guard>=0&&guard<workflow.indexOf("Capture D1 pre-deployment restore point"));
  assert.match(workflow,/except ValueError as error:\s+raise SystemExit\(/);
  const gate=workflow.slice(workflow.indexOf("Bloquear migrations comerciais pendentes no deploy completo"),workflow.indexOf("Capture D1 pre-deployment restore point"));
  assert.match(gate,/expected=\{p\.name for p in Path\("migrations"\)\.glob\("\*\.sql"\)/);
  assert.ok(gate.includes('"0054_civilizations.sql"')&&gate.includes('"0055_mailbox_hunt_loot.sql"'));
  assert.ok(!gate.includes('validate_history(payload, "migrations")'));
});
