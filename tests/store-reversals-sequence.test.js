import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const migration = readFileSync(new URL("../migrations/0071_store_reversals_age_gate.sql", import.meta.url), "utf8");
const tables = ["purchase_requests", "support_orders"];

// Use the checked-in migration history rather than stubs missing columns or FKs.
const migrationsDir = new URL("../migrations/", import.meta.url);
const prior = readdirSync(migrationsDir)
  .filter(name => /^\d{4}_.*\.sql$/.test(name) && name.slice(0, 4) < "0071")
  .sort();
assert.ok(prior.includes("0070_march_hero_snapshot.sql"));

function fixture() {
  const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false });
  try {
    for (const name of prior) db.exec(readFileSync(new URL(name, migrationsDir), "utf8"));
    db.exec(`PRAGMA foreign_keys=ON;
      INSERT INTO players(id,player_id) VALUES(1,'qa-0071-historical-ids');
      INSERT INTO kingdoms(id,player_id) VALUES(1,1);`);
    assert.equal(db.prepare("PRAGMA foreign_keys").get().foreign_keys, 1);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function insert(db, table, n) {
  const key = `synthetic-${String(n).padStart(5, "0")}`;
  if (table === "purchase_requests") {
    return Number(db.prepare(`INSERT INTO purchase_requests(player_id,kingdom_id,product_kind,product_id,product_name,price_brl,currency,gems_amount,payment_method,request_key,status,created_at,price_snapshot)
      VALUES(1,1,'skin',?,'QA',50,'BRL',0,'mercadopago_link',?,'approved','2026-01-01','{}')`).run(n,key).lastInsertRowid);
  }
  return Number(db.prepare(`INSERT INTO support_orders(player_id,tier,amount_cents,request_key,external_reference,idempotency_key,status,created_at)
    VALUES(1,'escudeiro',1000,?,?,?,'approved','2026-01-01')`).run(key,key,key).lastInsertRowid);
}

function seq(db, table) {
  return Number(db.prepare("SELECT seq FROM sqlite_sequence WHERE name=?").get(table)?.seq ?? 0);
}

for (const purchaseEmpty of [false,true]) for (const supportEmpty of [false,true]) {
  test(`0071 preserves historical IDs: purchase empty=${purchaseEmpty}, support empty=${supportEmpty}`, () => {
    const db=fixture();
    try {
      const before = new Map();
      for (const [i,table] of tables.entries()) {
        for (let n=1;n<=3;n++) assert.equal(insert(db,table,n),n);
        db.exec(`DELETE FROM ${table} WHERE ${[purchaseEmpty,supportEmpty][i]?"1=1":"id=3"}`);
        const cols=db.prepare(`PRAGMA table_info(${table})`).all().map(r=>r.name).join(",");
        before.set(table,{cols,rows:db.prepare(`SELECT ${cols} FROM ${table} ORDER BY id`).all(),seq:seq(db,table)});
        assert.equal(seq(db,table),3);
      }
      db.exec("BEGIN;\n"+migration+"\nCOMMIT;");
      for (const table of tables) {
        const old=before.get(table);
        assert.deepEqual(db.prepare(`SELECT ${old.cols} FROM ${table} ORDER BY id`).all(),old.rows);
        assert.equal(seq(db,table),old.seq);
        assert.equal(insert(db,table,4),4);
        assert.equal(seq(db,table),4);
      }
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
      assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_sequence WHERE name IN ('purchase_requests_new','support_orders_new')").get().n,0);
    } finally { db.close(); }
  });
}

test("0071 supports never-used order tables", () => {
  const db=fixture();
  try {
    db.exec("BEGIN;\n"+migration+"\nCOMMIT;");
    for (const table of tables) assert.equal(insert(db,table,1),1);
  } finally { db.close(); }
});
