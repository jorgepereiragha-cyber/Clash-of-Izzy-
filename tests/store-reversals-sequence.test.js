import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const migration = readFileSync(new URL("../migrations/0071_store_reversals_age_gate.sql", import.meta.url), "utf8");
const tables = ["purchase_requests", "support_orders"];

// Minimal pre-0071 fixture with real copied columns and AUTOINCREMENT.
// This tests the whole SQL migration, not the live D1 schema or inbound FKs.
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE players(id INTEGER PRIMARY KEY);
    CREATE TABLE kingdoms(id INTEGER PRIMARY KEY);
    INSERT INTO players VALUES(1); INSERT INTO kingdoms VALUES(1);
    CREATE TABLE purchase_requests(
      id INTEGER PRIMARY KEY AUTOINCREMENT, player_id INTEGER REFERENCES players(id),
      kingdom_id INTEGER REFERENCES kingdoms(id), product_kind TEXT, product_id INTEGER,
      product_name TEXT, price_brl REAL, currency TEXT, gems_amount INTEGER,
      payment_method TEXT, payment_reference TEXT, request_key TEXT, status TEXT,
      created_at TEXT, reviewed_at TEXT, reviewed_by TEXT, mp_external_reference TEXT,
      mp_idempotency_key TEXT, mp_order_id TEXT, mp_checkout_url TEXT, mp_payment_status TEXT,
      mp_checkout_lock TEXT, mp_checkout_lock_expires_at INTEGER, price_snapshot TEXT);
    CREATE TABLE support_orders(
      id INTEGER PRIMARY KEY AUTOINCREMENT, player_id INTEGER REFERENCES players(id),
      tier TEXT, amount_cents INTEGER, request_key TEXT, external_reference TEXT,
      idempotency_key TEXT, mp_order_id TEXT, mp_checkout_url TEXT, mp_payment_status TEXT,
      lock_token TEXT, lock_expires_at INTEGER, status TEXT, created_at TEXT, confirmed_at TEXT);
    CREATE TABLE mercadopago_orders(order_id TEXT PRIMARY KEY);`);
  return db;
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
