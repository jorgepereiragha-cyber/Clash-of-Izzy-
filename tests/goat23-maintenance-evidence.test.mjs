import test from "node:test";
import assert from "node:assert/strict";
import { snapshotGameTables } from "../.github/scripts/goat23-maintenance-evidence.mjs";
function mock(rows,extra=[]){
 return async sql=>sql.startsWith("SELECT name,sql")?[{name:"kingdoms",sql:"CREATE TABLE kingdoms"}, {name:"qa_maintenance_ticks",sql:"QA"},...extra]:sql.includes('"kingdoms"')?rows:assert.fail("Unexpected query: "+sql);
}
test("snapshot compares contents, not only row count, and ignores ordering and QA markers",async()=>{
 const before=await snapshotGameTables(mock([{id:1,food:10},{id:2,food:20}]));
 const reordered=await snapshotGameTables(mock([{food:20,id:2},{food:10,id:1}]));
 assert.deepEqual(before,reordered);
 assert.notDeepEqual(before,await snapshotGameTables(mock([{id:1,food:11},{id:2,food:20}])));
 assert.equal(before.length,1);
});
test("snapshot rejects oversized tables rather than hiding unobserved rows",async()=>{
 await assert.rejects(snapshotGameTables(mock(Array.from({length:1001},(_,id)=>({id})))),/limit exceeded/);
});
test("unknown table names fail closed",async()=>{
 await assert.rejects(snapshotGameTables(mock([],[{name:'bad"name',sql:"invalid"}])),/Unrecognized table name/);
});
