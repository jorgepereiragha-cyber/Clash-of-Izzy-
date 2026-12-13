import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {ContainmentAuthority} from "../containment-authority.js";

// Real SQLite, local transaction shim; not a Cloudflare DO runtime.
function setup({provision=true}={}){
 const db=new DatabaseSync(":memory:");let now=1000,broken=false;
 const ctx={storage:{sql:{exec(sql,...args){
  if(broken)throw Error("fixture storage failure");
  if(/^SELECT/i.test(sql))return db.prepare(sql).all(...args);
  db.prepare(sql).run(...args);return [];
 }},transactionSync(fn){
  if(broken)throw Error("fixture storage failure");
  db.exec("BEGIN IMMEDIATE");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}
 }}};
 const a=new ContainmentAuthority(ctx,{now:()=>now});
 if(provision)ContainmentAuthority.provisionIsolated(ctx,{epoch:1,rooms:["r0","r1"],incidentId:"initial",now});
 const verified={epoch:1,incidentId:"initial",approvalId:"approval",status:"PASS",provenanceVerified:true,integrityVerified:true,quiescenceVerified:true,humanApprovalVerified:true,sealedSha256:"a".repeat(64),rooms:["r0","r1"]};
 const observe=(n,status="PASS")=>{
  const cycle="c"+n;assert.equal(a.issueCycle({epoch:1,session:"s1",cycle}).status,"CYCLE");
  return a.observe({epoch:1,session:"s1",cycle,counter:n,proof:{status,health:true,integrity:true,supervision:true,validUntil:now+15000}});
 };
 const ready=()=>{a.register({epoch:1,session:"s1"});observe(1);now+=10000;observe(2);now+=10000;observe(3);};
 const open=()=>a.authorizeOpen({epoch:1,incidentId:"initial",approvalId:"approval",verified});
 return {db,ctx,a,verified,observe,ready,open,advance:n=>{now+=n},setTime:n=>{now=n},clock:()=>now,breakStorage:()=>{broken=true}};
}
test("unprovisioned or unavailable SQLite denies admission",()=>{
 const x=setup({provision:false});assert.equal(x.a.admission().status,"UNKNOWN");x.db.close();
 const y=setup();y.breakStorage();assert.equal(y.a.admission().admitted,false);assert.equal(y.a.admission().status,"UNKNOWN");y.db.close();
});
test("initial state is closed and positive evidence cannot bypass three checks",()=>{
 const x=setup();assert.equal(x.a.admission().status,"CLOSED");assert.equal(x.open().status,"CLOSED");x.db.close();
});
test("three checks alone do not open; explicit verified approval does",()=>{
 const x=setup();x.ready();assert.equal(x.a.admission().admitted,false);
 assert.equal(x.open().status,"OPEN");assert.equal(x.a.admission().admitted,true);x.db.close();
});
test("unknown, incomplete room coverage and missing provenance cannot open",()=>{
 for(const patch of [{status:"UNKNOWN"},{rooms:["r0"]},{provenanceVerified:false},{humanApprovalVerified:false},{integrityVerified:false},{quiescenceVerified:false}]){
  const x=setup();x.ready();assert.equal(x.a.authorizeOpen({epoch:1,incidentId:"initial",approvalId:"approval",verified:{...x.verified,...patch}}).status,"CLOSED");
  assert.equal(x.a.admission().admitted,false);x.db.close();
 }
});
test("exact expiration and late renewal cannot reopen",()=>{
 const x=setup();x.ready();x.open();x.advance(15000);
 assert.equal(x.a.observe({epoch:1,session:"s1",cycle:"c3",counter:4,proof:{status:"PASS"}}).reason,"LEASE_EXPIRED");
 assert.equal(x.a.admission().admitted,false);x.db.close();
});
test("duplicate cycle does not refresh deadline or increase streak",()=>{
 const x=setup();x.a.register({epoch:1,session:"s1"});x.observe(1);x.advance(5000);
 const first=x.a.issueCycle({epoch:1,session:"s1",cycle:"next"});x.advance(1000);
 const duplicate=x.a.issueCycle({epoch:1,session:"s1",cycle:"other"});
 assert.deepEqual(duplicate,first);
 assert.equal(x.a.observe({epoch:1,session:"s1",cycle:"next",counter:1,proof:{}}).reason,"STALE_OR_REPLAY");
 assert.equal(x.a.admission().admitted,false);x.db.close();
});
test("health failure revokes existing lease and resets recovery",()=>{
 const x=setup();x.ready();x.open();x.advance(5000);
 assert.equal(x.observe(4,"UNKNOWN").reason,"HEALTH_NOT_VERIFIED");assert.equal(x.a.admission().admitted,false);
 assert.equal(x.open().reason,"APPROVAL_FENCED");x.db.close();
});
test("new session and new epoch invalidate old commands",()=>{
 const x=setup();x.ready();x.open();
 assert.equal(x.a.contain({epoch:1,incidentId:"incident2"}).epoch,2);
 assert.equal(x.a.register({epoch:1,session:"stale"}).reason,"EPOCH_MISMATCH");
 const args={epoch:2,incidentId:"incident2",room:"r0",causalId:"rpc1",validUntil:x.clock()+1000};
 assert.equal(x.a.commandAllowed(args).status,"COMMAND_ELIGIBLE");
 assert.equal(x.a.commandAllowed({...args,epoch:1}).reason,"COMMAND_FENCED");
 assert.equal(x.a.commandAllowed({...args,room:"outside"}).reason,"COMMAND_FENCED");
 x.advance(1000);assert.equal(x.a.commandAllowed(args).reason,"COMMAND_FENCED");x.db.close();
});
test("persisted state is read on new instance and regressed clock revokes lease",()=>{
 const x=setup();x.ready();x.open();
 const next=new ContainmentAuthority(x.ctx,{now:x.clock});assert.equal(next.admission().admitted,true);
 x.setTime(1);assert.equal(next.admission().reason,"CLOCK_REGRESSED");assert.equal(next.admission().admitted,false);x.db.close();
});
test("cycle deadline is exclusive and session replacement cannot inherit authorization",()=>{
 const x=setup();x.ready();x.open();
 assert.equal(x.a.register({epoch:1,session:"s2"}).reason,"SESSION_REGISTERED");
 assert.equal(x.a.admission().admitted,false);
 const c=x.a.issueCycle({epoch:2,session:"s2",cycle:"new"});x.setTime(c.expiresAt);
 assert.equal(x.a.observe({epoch:2,session:"s2",cycle:"new",counter:1,proof:{}}).reason,"STALE_OR_REPLAY");x.db.close();
});

test("recovery confirmations separated by expired evidence cannot form a streak",()=>{
 const x=setup();x.a.register({epoch:1,session:"s1"});assert.equal(x.observe(1).streak,1);x.advance(16000);
 assert.equal(x.observe(2).streak,1);x.advance(10000);assert.equal(x.observe(3).streak,2);
 assert.equal(x.open().reason,"RECOVERY_UNVERIFIED");x.db.close();
});
test("expiration fences prior approval and requires a newly bound approval",()=>{
 const x=setup();x.ready();x.open();x.advance(15000);
 assert.equal(x.a.admission().epoch,2);
 assert.equal(x.a.register({epoch:2,session:"s2"}).reason,"SESSION_REGISTERED");
 for(let i=1;i<=3;i++){
  if(i>1)x.advance(10000);
  const cycle="new"+i;
  x.a.issueCycle({epoch:2,session:"s2",cycle});
  x.a.observe({epoch:2,session:"s2",cycle,counter:i,proof:{status:"PASS",health:true,integrity:true,supervision:true,validUntil:x.clock()+15000}});
 }
 assert.equal(x.a.authorizeOpen({epoch:2,incidentId:"initial",approvalId:"approval",verified:{...x.verified,epoch:2}}).reason,"APPROVAL_FENCED");
 assert.equal(x.a.authorizeOpen({epoch:2,incidentId:"initial",approvalId:"new-approval",verified:{...x.verified,approvalId:"new-approval"}}).reason,"EVIDENCE_UNVERIFIED");
 assert.equal(x.a.authorizeOpen({epoch:2,incidentId:"initial",approvalId:"new-approval",verified:{...x.verified,epoch:2,approvalId:"new-approval"}}).status,"OPEN");
 x.db.close();
});
