import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const dir = new URL('../migrations/', import.meta.url);
const before0071 = readdirSync(dir).filter(name => /^\d{4}_.*\.sql$/.test(name) && name.slice(0, 4) < '0071').sort();
const read = name => readFileSync(new URL(name, dir), 'utf8');
const target = read('0071_store_reversals_age_gate.sql');
const linked = {
  mercadopago_orders: "INSERT INTO mercadopago_orders(order_id,request_id,external_reference,amount_cents,currency,status) VALUES('qa-order',98765,'qa-external',5000,'BRL','approved')",
  master_bonus_claims: 'INSERT INTO master_bonus_claims(request_id,kingdom_id) VALUES(98765,98765)',
  level_pack_claims: 'INSERT INTO level_pack_claims(request_id,kingdom_id,pack_level) VALUES(98765,98765,10)',
};
const all = Object.keys(linked);

for (const group of [[], ...all.map(table => [table]), all]) {
  test(`0071 preserves linked purchases (${group.join(', ') || 'no links'})`, () => {
    assert.ok(before0071.length > 0);
    const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
    try {
      for (const name of before0071) db.exec(read(name));
      db.exec(`PRAGMA foreign_keys=ON;
        INSERT INTO players(id,player_id) VALUES(98765,'qa-linked-orders');
        INSERT INTO kingdoms(id,player_id) VALUES(98765,98765);
        INSERT INTO purchase_requests(id,player_id,kingdom_id,product_kind,product_id,product_name,price_brl,request_key)
        VALUES(98765,98765,98765,'skin',1,'QA',50,'qa-linked-orders');`);
      for (const table of group) db.exec(linked[table]);

      const check = () => db.prepare('PRAGMA foreign_key_check').all();
      const cols = table => db.prepare(`PRAGMA table_info("${table}")`).all()
        .map(row => '"' + row.name + '"').join(', ');
      const priorCols = Object.fromEntries(all.map(table => [table, cols(table)]));
      const state = () => all.map(table => ({
        rows: db.prepare(`SELECT ${priorCols[table]} FROM "${table}" ORDER BY request_id`).all(),
        indexes: db.prepare(`PRAGMA index_list("${table}")`).all(),
        fks: db.prepare(`PRAGMA foreign_key_list("${table}")`).all(),
      }));
      const columns = db.prepare('PRAGMA table_info(purchase_requests)').all().map(row => '"' + row.name + '"').join(', ');
      const purchases = () => db.prepare(`SELECT ${columns} FROM purchase_requests ORDER BY id`).all();
      assert.deepEqual(check(), []);
      const before = state();
      const oldPurchases = purchases();
      db.exec('BEGIN;\n' + target + '\nCOMMIT;');
      assert.deepEqual(state(), before);
      const refundFields = db.prepare('SELECT refund_status, refunded_at FROM mercadopago_orders').all();
      assert.equal(refundFields.length, group.includes('mercadopago_orders') ? 1 : 0);
      assert.ok(refundFields.every(row => row.refund_status === null && row.refunded_at === null));
      assert.deepEqual(purchases(), oldPurchases);
      assert.deepEqual(check(), []);
      assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name GLOB '_migration_0071_*'").get().n, 0);
    } finally {
      db.close();
    }
  });
}
