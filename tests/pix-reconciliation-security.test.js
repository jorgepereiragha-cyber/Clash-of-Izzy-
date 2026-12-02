import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { normalizePixEndToEndId, preparePixApproval } from "../pix-reconciliation.js";

const id = "E12345678" + "A".repeat(23);
test("Pix requires a complete bank-statement EndToEndId, never a screenshot or random receipt", () => {
  assert.equal(id.length, 32);
  assert.equal(normalizePixEndToEndId(id), id);
  assert.equal(normalizePixEndToEndId(" "+id.toLowerCase()+" "), id);
  for (const invalid of ["",null,undefined,123456,"comprovante", "E123", "Eabcdefgh"+"A".repeat(23),
    "E12345678"+"A".repeat(24), "E12345678"+"A".repeat(22), "E12345678"+"A".repeat(22)+"!"]) {
    assert.equal(normalizePixEndToEndId(invalid), null, String(invalid));
  }
});

test("Pix approval updates the order and checks duplicate references in one atomic SQL statement", () => {
  let sql, args;
  const db={prepare(q){sql=q;return{bind(...values){args=values;return {sql,args};}}}};
  const approved=preparePixApproval(db, 123, "vip_package", id.toLowerCase(), 999);
  assert.equal(approved.sql,sql);
  assert.deepEqual(args,[id,123,"vip_package",999,id]);
  for(const expected of ["UPDATE purchase_requests", "payment_reference=?", "status='approved'",
    "status='pending'", "payment_method='pix'", "product_kind=?", "currency='BRL'",
    "price_brl>0", "NOT EXISTS", "previous.status='approved'",
    "UPPER(previous.payment_reference)=?"]) assert.ok(sql.includes(expected),expected);
  assert.ok(!sql.includes("bankStatementConfirmed")); // Must be checked in API.
  for(const kind of ["skin","vip_package"]) assert.ok(preparePixApproval(db, 2,kind,id,999));
  for(const [idValue,kind,ref] of [[-1,"vip_package",id],[1,"other",id],[1,"skin","invalid"]])
    assert.throws(()=>preparePixApproval(db,idValue,kind,ref,999));
});

test("only verified, uniquely reconciled Pix can trigger item grants", () => {
  const source=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
  const admin=readFileSync(new URL("../admin.html",import.meta.url),"utf8");
  assert.match(source,/body\.bankStatementConfirmed!==true/);
  assert.match(source,/normalizePixEndToEndId\(body\.bankStatementReference\)/);
  assert.match(source,/preparePixApproval\(env\.DB,id,pending\.product_kind,pixReference,pixReceivedCents\)/);
  assert.match(source,/approvalStatement,/);
  assert.match(source,/changes\(\)=1 AND EXISTS\(SELECT 1 FROM purchase_requests/);
  assert.match(source,/if\(!result\[0\]\?\.meta\?\.changes\)return json/);
  assert.match(admin,/EndToEndId Pix recebido no extrato/);
  assert.match(admin,/bankStatementReference\.value\.trim\(\)/);
  assert.match(admin,/bankStatementConfirmed,bankStatementReference/);
});

test("unconfigured Mercado Pago and Nubank can never create player payment orders", () => {
  const server=readFileSync(new URL("../worker.js",import.meta.url),"utf8");
  const arena=readFileSync(new URL("../arena.html",import.meta.url),"utf8");
  assert.match(server,/MP_NOT_CONFIGURED/);
  assert.match(server,/if\(requestedPaymentMethod==="mercadopago_link"&&\(env\.MP_PAYMENTS_ENABLED!=="true"\|\|!env\.MP_ACCESS_TOKEN\|\|!env\.MP_WEBHOOK_SECRET\)\)/);
  assert.match(server,/requestedPaymentMethod==="pix" && !nubankPixReady\(env\)/);
  assert.match(arena,/paymentMethodStatus=\{known:false,mercadoPago:false,nubankPix:false\}/);
  assert.match(arena,/methods\.mercadoPago===true/);
  assert.match(arena,/methods\.nubankPix===true/);
  assert.match(arena,/select\.disabled=true/);
});

 test("Pix exact amount and duplicate E2E are enforced in the actual SQL",()=>{
 const sql=new DatabaseSync(":memory:");try{
 sql.exec("CREATE TABLE purchase_requests(id INTEGER PRIMARY KEY,status TEXT,product_kind TEXT,payment_method TEXT,currency TEXT,price_brl REAL,payment_reference TEXT,reviewed_at TEXT,reviewed_by TEXT); INSERT INTO purchase_requests(id,status,product_kind,payment_method,currency,price_brl) VALUES(1,'pending','vip_package','pix','BRL',9.99),(2,'pending','vip_package','pix','BRL',9.99)");
 const db={prepare(q){return {bind(...args){return {run:()=>sql.prepare(q).run(...args)}}}}};
 for(const amount of [null,undefined,0,-1,9.99,"999",Infinity])assert.throws(()=>preparePixApproval(db,1,"vip_package",id,amount));
 for(const amount of [998,1000])assert.equal(preparePixApproval(db,1,"vip_package",id,amount).run().changes,0);
 assert.equal(preparePixApproval(db,1,"vip_package",id,999).run().changes,1);
 assert.equal(preparePixApproval(db,1,"vip_package",id,999).run().changes,0);
 assert.equal(preparePixApproval(db,2,"vip_package",id.toLowerCase(),999).run().changes,0);
 assert.equal(sql.prepare("SELECT status FROM purchase_requests WHERE id=2").get().status,"pending");
 }finally{sql.close()}
 });

test("Pix rejects Unicode characters that case-fold to ASCII", () => {
  for (const ref of ["E12345678"+"A".repeat(22)+"ſ", "E12345678"+"A".repeat(21)+"ß", "E12345678"+"A".repeat(22)+"ı"]) {
    assert.equal(normalizePixEndToEndId(ref), null);
  }
});

test("SQLite executes the Pix approval guard across products and repeated references", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("CREATE TABLE purchase_requests(id INTEGER PRIMARY KEY, product_kind TEXT, status TEXT, payment_method TEXT, currency TEXT, price_brl REAL, payment_reference TEXT, reviewed_at TEXT, reviewed_by TEXT)");
    const insert=db.prepare("INSERT INTO purchase_requests(id,product_kind,status,payment_method,currency,price_brl,payment_reference) VALUES(?,?,?,?,?,?,?)");
    insert.run(1,"vip_package","pending","pix","BRL",3.99,null);
    insert.run(2,"skin","pending","pix","BRL",50,null);
    insert.run(3,"skin","pending","pix","USD",50,null);
    insert.run(4,"skin","pending","pix","BRL",0,null);
    insert.run(5,"skin","pending","mercadopago_link","BRL",50,null);
    const adapter={prepare(sql){return {bind(...args){return {run(){return db.prepare(sql).run(...args);}};}};}};
    const approve=(request,kind,ref,cents=5000)=>Number(preparePixApproval(adapter,request,kind,ref,cents).run().changes);
    const other="E12345678"+"B".repeat(23);
    assert.equal(approve(1,"skin",id,399),0);
    assert.equal(approve(1,"vip_package",id,399),1);
    assert.equal(approve(1,"vip_package",id,399),0);
    assert.equal(approve(2,"skin",id.toLowerCase()),0);
    assert.equal(approve(3,"skin",other),0);
    assert.equal(approve(4,"skin",other),0);
    assert.equal(approve(5,"skin",other),0);
    assert.equal(approve(2,"skin",other),1);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM purchase_requests WHERE status='approved'").get().n,2);
  } finally { db.close(); }
});
