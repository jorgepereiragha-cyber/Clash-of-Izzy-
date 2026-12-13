import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const root=fileURLToPath(new URL("../",import.meta.url));
async function freePort(){
 const server=createServer();
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));return port;
}

// The locked Wrangler dependency supplies Miniflare/workerd. The runtime
// is local, has no D1 binding, no Cloudflare account, no production network.
test("isolated workerd SQLite DO: authority survives separate requests and rejects stale generation", {timeout:60000}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),"izzy-control-local-"));
 let child, output="";
 try{
  const config=join(dir,"wrangler.json");
  await writeFile(config,JSON.stringify({name:"izzy-control-local-fixture",main:fileURLToPath(new URL("./fixtures/containment-local-worker.mjs",import.meta.url)),workers_dev:false,compatibility_date:"2026-11-12",durable_objects:{bindings:[{name:"CONTROL",class_name:"LocalAuthority"}]},migrations:[{tag:"v1",new_sqlite_classes:["LocalAuthority"]}]}));
  const port=await freePort();let inspector=await freePort();while(inspector===port)inspector=await freePort();
  const base="http://127.0.0.1:"+port;
  child=spawn(process.execPath,[join(root,"node_modules","wrangler","bin","wrangler.js"),"--config",config,"dev","--local","--ip","127.0.0.1","--port",String(port),"--inspector-port",String(inspector),"--persist-to",dir,"--log-level","error"],{cwd:root,env:{...process.env,CI:"1",WRANGLER_SEND_METRICS:"false",NO_COLOR:"1"},stdio:["ignore","pipe","pipe"]});
  child.on("error",e=>{output+=String(e);});
  for(const stream of [child.stdout,child.stderr])stream.on("data",chunk=>{output=(output+chunk).slice(-10000);});
  let ready=false;const deadline=Date.now()+25000;
  while(Date.now()<deadline&&child.exitCode===null){
   try{const r=await fetch(base+"/health",{signal:AbortSignal.timeout(1000)});if(r.ok&&(await r.json()).localFixture===true){ready=true;break;}}catch{}
   await delay(250);
  }
  assert.ok(ready,"isolated local runtime did not start: "+output);
  let now=1000;
  const invoke=async(op,args={})=>{
    // Each request uses the canonical local DO; no production bindings exist.
    const res=await fetch(base+"/test",{
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({op,now,args}),signal:AbortSignal.timeout(5000)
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
 }finally{
  if(child&&child.exitCode===null&&child.signalCode===null){
   child.kill("SIGTERM");
   await Promise.race([new Promise(resolve=>child.once("close",resolve)),delay(3000)]);
   if(child.exitCode===null&&child.signalCode===null)child.kill("SIGKILL");
  }
  await rm(dir,{recursive:true,force:true});
 }
});
