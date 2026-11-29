import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
const read = name => readFile(new URL('../migrations/'+name,import.meta.url),'utf8');
const foundation = await read('0051_resource_expeditions.sql');
const index = await read('0052_resource_expedition_return_due_index.sql');
const sql = "SELECT id,cargo_amount FROM resource_expeditions WHERE kingdom_id=? AND phase='returning' AND phase_due_at<=? ORDER BY phase_due_at,id LIMIT ?";
test('return index preserves bounded results, tie order, isolation and phase transitions',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE kingdoms(id INTEGER PRIMARY KEY); CREATE TABLE resource_nodes(id TEXT PRIMARY KEY); INSERT INTO kingdoms VALUES(1),(2); INSERT INTO resource_nodes VALUES('n');");
  db.exec(foundation);
  const add=db.prepare("INSERT INTO resource_expeditions(id,kingdom_id,node_id,request_id,units_json,origin_x,origin_z,target_x,target_z,phase,phase_started_at,phase_due_at) VALUES(?,?,'n',?,'{}',0,0,1,1,'returning',0,?)");
  db.exec('BEGIN');
  for(let i=0;i<3000;i++) add.run('e'+String(i).padStart(4,'0'),i%2+1,'r'+i,1+i%20);
  db.exec('COMMIT');
  const cases=[[1,20,5],[2,20,5],[1,0,5],[1,5,10]];
  const rows=()=>cases.map(args=>db.prepare(sql).all(...args));
  const before=rows();
  db.exec(index);db.exec(index);
  assert.deepEqual(rows(),before);
  const plan=db.prepare('EXPLAIN QUERY PLAN '+sql).all(1,20,5).map(r=>r.detail).join('\n');
  assert.match(plan,/SEARCH.*idx_expedition_return_due/);
  assert.doesNotMatch(plan,/TEMP B-TREE/i);
  const first=before[0][0].id;
  db.prepare("UPDATE resource_expeditions SET phase='completed',phase_due_at=NULL WHERE id=?").run(first);
  assert.ok(!db.prepare(sql).all(1,20,5).some(r=>r.id===first));
  assert.deepEqual(db.prepare(sql).all(2,20,5),before[1]);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{db.close()}
});
