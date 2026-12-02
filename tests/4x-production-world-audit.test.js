import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";

test("production 4X audit covers full history and every 0040-0053 migration without writes",async()=>{
 const workflow=await readFile(new URL("../.github/workflows/4x-prod-readonly.yml",import.meta.url),"utf8");
 const names=(await readdir(new URL("../migrations/",import.meta.url))).filter(x=>/^00(4[0-9]|5[0-3])_.*\.sql$/.test(x));
 assert.equal(names.length,14);
 for(const name of names)assert.ok(workflow.includes(name),name);
 assert.ok(workflow.includes("SELECT name FROM d1_migrations ORDER BY id DESC"));
 assert.doesNotMatch(workflow,/ORDER BY id DESC LIMIT/);
 for(const name of ["world_monsters","monster_hunt_progress","monster_hunt_marches","resource_expeditions","idx_resource_expeditions_active_node","idx_resource_expeditions_due","idx_resource_expeditions_kingdom","idx_expedition_return_due","idx_expedition_overflow_kingdom","resource_expedition_overflow","resource_expedition_overflow_claims","city_special_buildings"])assert.ok(workflow.includes(name),name);
 assert.ok(workflow.includes('if not sql.startswith("SELECT ")'));
 assert.ok(workflow.includes('"writesPerformed":0,"playerDataRead":False'));
 assert.doesNotMatch(workflow,/wrangler .*deploy|wrangler .*migrations apply/);
});

test("remote schema inventory is manually authorized from main only",async()=>{
 const workflow=await readFile(new URL("../.github/workflows/4x-prod-readonly.yml",import.meta.url),"utf8");
 assert.match(workflow,/workflow_dispatch:\s+inputs:\s+confirm_readonly:/);
 assert.match(workflow,/default: false/);
 assert.ok(workflow.includes("github.ref == 'refs/heads/main' && inputs.confirm_readonly == true"));
 assert.doesNotMatch(workflow,/\n  (push|pull_request|workflow_run|schedule):/);
 assert.match(workflow,/permissions:\s+contents: read/);
});

test("read-only activation audit detects duplicates, gaps and out-of-order candidate history",async()=>{
 const workflow=await readFile(new URL("../.github/workflows/4x-prod-readonly.yml",import.meta.url),"utf8");
 assert.ok(workflow.includes("pending=[x for x in expected if x not in last]"));
 assert.ok(workflow.includes("duplicate_history=sorted({name for name in last if last.count(name)>1})"));
 assert.ok(workflow.includes("chronological=list(reversed(last))"));
 assert.ok(workflow.includes("and not pending and not duplicate_history"));
 assert.ok(workflow.includes("chronological[candidate_start:candidate_start+len(expected)]==expected"));
 assert.ok(workflow.includes('"candidateHistoryOrderedAndComplete":candidate_order_ok'));
 assert.ok(workflow.includes('"duplicateMigrationNames":duplicate_history'));
});

 test("schema inventory detects missing or altered expedition indexes and incomplete history",async()=>{
 const workflow=await readFile(new URL("../.github/workflows/4x-prod-readonly.yml",import.meta.url),"utf8");
 assert.ok(workflow.includes("normalize(index_defs[name])!=normalize(ddl)"));
 assert.ok(workflow.includes("candidate_order_ok and not missing_gameplay and not missing_indexes and not mismatched_indexes"));
 assert.ok(workflow.includes("CREATE UNIQUE INDEX idx_resource_expeditions_active_node"));
 assert.ok(workflow.includes("WHERE remaining>0"));
 });
