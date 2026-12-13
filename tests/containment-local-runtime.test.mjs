import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Miniflare } from "miniflare";

// The locked Wrangler dependency supplies Miniflare/workerd. The runtime
// is local, has no D1 binding, no Cloudflare account, no production network.
test("isolated workerd SQLite DO: authority survives separate requests and rejects stale generation", {timeout:60000}, async()=>{
 const core=await readFile(new URL("../containment-authority.js",import.meta.url),"utf8");
 const fixture=await readFile(new URL("./fixtures/containment-local-worker.mjs",import.meta.url),"utf8");
 const mf=new Miniflare({modules:[
   {type:"ESModule",path:"local-worker.mjs",contents:fixture},
   {type:"ESModule",path:"containment-authority.js",contents:core}
 ],compatibilityDate:"2026-11-12",durableObjects:{CONTROL:{className:"LocalAuthority",useSQLite:true}}});
 try{
  const ns=await mf.getDurableObjectNamespace("CONTROL");
  const name="isolated-canonical-control";
  let now=1000;
  const invoke=async(op,args={})=>{
    // Re-create stub for each call; the persisted DO state is authoritative.
    const res=await ns.get(ns.idFromName(name)).fetch("https://fixture.invalid/test",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,now,args})
    });
    assert.equal(res.status,200);
    return await res.json();
  };
  assert.equal((await invoke("admission")).admitted,false);
  assert.equal((await invoke("provision",{epoch:1,rooms:["original","shard0"],incidentId:"initial"})).status,"PROVISIONED");
  assert.equal((await invoke("register",{epoch:1,session:"s1"})).reason,"SESSION_REGISTERED");
  for(let i=1;i<=3;i++){
    if(i>1)now+=10000;
    const cycle="cycle"+i;
    assert.equal((await invoke("issueCycle",{epoch:1,session:"s1",cycle})).status,"CYCLE");
    const proof={status:"PASS",health:true,integrity:true,supervision:true,validUntil:now+15000};
    assert.equal((await invoke("observe",{epoch:1,session:"s1",cycle,counter:i,proof})).streak,i);
  }
  assert.equal((await invoke("admission")).admitted,false);
  const verified={epoch:1,incidentId:"initial",approvalId:"qa",status:"PASS",provenanceVerified:true,integrityVerified:true,quiescenceVerified:true,humanApprovalVerified:true,sealedSha256:"a".repeat(64),rooms:["original","shard0"]};
  assert.equal((await invoke("authorizeOpen",{epoch:1,incidentId:"initial",approvalId:"qa",verified:{...verified,rooms:["original"]}})).status,"CLOSED");
  assert.equal((await invoke("authorizeOpen",{epoch:1,incidentId:"initial",approvalId:"qa",verified})).status,"OPEN");
  assert.equal((await invoke("admission")).admitted,true);
  now+=15000;
  const expired=await invoke("admission");
  assert.equal(expired.admitted,false);assert.equal(expired.epoch,2);
  assert.equal((await invoke("commandAllowed",{epoch:1,incidentId:"initial",room:"original",causalId:"stale",validUntil:now+1000})).reason,"COMMAND_FENCED");
  assert.equal((await invoke("admission")).admitted,false);
 }finally{await mf.dispose();}
});
