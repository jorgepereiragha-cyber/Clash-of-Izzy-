import test from "node:test";
import assert from "node:assert/strict";
import {canonicalBytes,evidenceSha256,sealContainmentEvidence} from "../scripts/containment-evidence-seal.mjs";

const receipt=n=>n.toString(16).padStart(64,"0");
const fixture=()=>{
  const m={schema:1,sha:"a".repeat(40),runId:"run-01",environment:"isolated-preview",namespace:"control-preview",epoch:7,deadlineMs:15000,
    rooms:["room-a","room-b"],cases:[
      {caseId:"positive",room:"room-a",causalId:"rpc-a",expected:"closed"},
      {caseId:"negative",room:"room-b",causalId:"rpc-b",expected:"timeout"}]};
  const event=(c,kind,t,n,remainingSockets=null)=>({caseId:c.caseId,room:c.room,causalId:c.causalId,kind,observedMs:t,receiptSha256:receipt(n),remainingSockets});
  const manifestBytes=canonicalBytes(m);
  return {m,event,input:{manifestBytes,expectedManifestSha256:evidenceSha256(manifestBytes),observation:{
    inventory:[...m.rooms],inventoryReceiptSha256:receipt(10),collectionReceiptSha256:receipt(11),collectedThroughMs:15000,collectionComplete:true,admissionsFrozen:true,events:[
      event(m.cases[0],"dispatch",1,1),event(m.cases[0],"rpc_entry",2,2),event(m.cases[0],"closed",3,3,0),
      event(m.cases[1],"dispatch",4,4),event(m.cases[1],"rpc_entry",5,5)]}}};
};
test("containment structural seal accepts causal positive and negative evidence, never authorizes release",()=>{
  const {input}=fixture();const r=sealContainmentEvidence(input);
  assert.equal(r.sealed.structuralStatus,"PASS");assert.equal(r.sealed.provenanceVerified,false);assert.equal(r.sealed.launchAuthorized,false);
  assert.deepEqual(r.sealed.cases.map(c=>c.actual),["closed","no_response"]);
  assert.equal(evidenceSha256(r.sealedBytes),r.sealedSha256);
});
test("late replies stay outside the sealed bytes and do not change the outcome",()=>{
  const {m,event,input}=fixture();const before=sealContainmentEvidence(input);
  input.observation.collectedThroughMs=16000;
  input.observation.events.push(event(m.cases[1],"closed",15001,6,0));
  const after=sealContainmentEvidence(input);
  assert.deepEqual(after.sealedBytes,before.sealedBytes);
  assert.equal(after.sealedSha256,before.sealedSha256);
  assert.equal(after.diagnostics.length,1);assert.equal(after.diagnostics[0].sealedSha256,before.sealedSha256);
});
test("negative timeout without independent RPC entry is not evidence of containment",()=>{
  const {input}=fixture();input.observation.events.pop();
  const r=sealContainmentEvidence(input);
  assert.equal(r.sealed.structuralStatus,"FAIL");assert.equal(r.sealed.cases[1].actual,"entry_unproven");
});
test("missing and unlisted rooms are distinguished and either fails coverage",()=>{
  const {input}=fixture();input.observation.inventory=["room-a","room-c"];
  const r=sealContainmentEvidence(input);
  assert.equal(r.sealed.structuralStatus,"FAIL");assert.deepEqual(r.sealed.missingRooms,["room-b"]);assert.deepEqual(r.sealed.unlistedRooms,["room-c"]);
});
test("unattempted case and incomplete collection are failures",()=>{
  const {input}=fixture();input.observation.events=input.observation.events.slice(0,3);input.observation.collectionComplete=false;
  const r=sealContainmentEvidence(input);assert.equal(r.sealed.structuralStatus,"FAIL");assert.equal(r.sealed.cases[1].actual,"not_attempted");
});
test("unexpected reply at exact cutoff is inside canonical result",()=>{
  const {m,event,input}=fixture();input.observation.events.push(event(m.cases[1],"closed",15000,6,0));
  const r=sealContainmentEvidence(input);
  assert.equal(r.sealed.structuralStatus,"FAIL");assert.equal(r.sealed.cases[1].actual,"closed");assert.equal(r.diagnostics.length,0);
});
test("rejects tampered anchors, premature sealing and noncanonical manifests",()=>{
  const {input}=fixture();
  assert.throws(()=>sealContainmentEvidence({...input,expectedManifestSha256:"0".repeat(64)}),/anchor mismatch/);
  assert.throws(()=>sealContainmentEvidence({...input,observation:{...input.observation,collectedThroughMs:14999}}),/deadline not reached/);
  const bytes=Buffer.concat([input.manifestBytes,Buffer.from(" ")]);
  assert.throws(()=>sealContainmentEvidence({...input,manifestBytes:bytes,expectedManifestSha256:evidenceSha256(bytes)}),/canonical JSON/);
});
test("mismatched causal IDs, nonzero sockets and unfrozen admissions fail closed",()=>{
  const {input}=fixture();input.observation.events[1].causalId="wrong";
  input.observation.events[2].remainingSockets=1;input.observation.admissionsFrozen=false;
  const r=sealContainmentEvidence(input);assert.equal(r.sealed.structuralStatus,"FAIL");assert.equal(r.sealed.invalidEventCount,1);
});
