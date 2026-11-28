import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";

test("production 4X audit covers full history and every 0040-0051 migration without writes",async()=>{
 const workflow=await readFile(new URL("../.github/workflows/4x-prod-readonly.yml",import.meta.url),"utf8");
 const names=(await readdir(new URL("../migrations/",import.meta.url))).filter(x=>/^00(4[0-9]|5[01])_.*\.sql$/.test(x));
 assert.equal(names.length,12);
 for(const name of names)assert.ok(workflow.includes(name),name);
 assert.ok(workflow.includes("SELECT name FROM d1_migrations ORDER BY id DESC"));
 assert.doesNotMatch(workflow,/ORDER BY id DESC LIMIT/);
 for(const name of ["world_monsters","monster_hunt_progress","monster_hunt_marches","resource_expeditions","idx_resource_expeditions_active_node","idx_resource_expeditions_due","idx_resource_expeditions_kingdom"])assert.ok(workflow.includes(name),name);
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
