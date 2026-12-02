import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const html=readFileSync(new URL("../public-portal/portal.html",import.meta.url),"utf8");
const script=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
const root="https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases/download/";
async function render(commercial=null,fetchRelease){
 const nodes=new Map(), events=new Map();
 function node(id){
  if(!nodes.has(id)){
   const attrs=new Map([["aria-disabled","true"]]);
   nodes.set(id,{hidden:true,textContent:"",addEventListener(event,handler){events.set(id+":"+event,handler)},setAttribute(k,v){attrs.set(k,v)},removeAttribute(k){attrs.delete(k);if(k==="href")delete this.href},getAttribute:k=>attrs.get(k)});
  }
  return nodes.get(id);
 }
 runInNewContext(script,{document:{getElementById:node},navigator:{},window:{addEventListener(event,handler){events.set(event,handler)}},URL,AbortController,setTimeout,clearTimeout,
  fetch:async url=>{assert.ok(url.endsWith("/latest"),"somente release oficial");return fetchRelease?fetchRelease():commercial===null?{ok:false,status:404}:{ok:true,json:async()=>commercial}}});
 await new Promise(resolve=>setImmediate(resolve));
 return {official:node("download-apk"),officialHash:node("checksum-link"),status:node("download-status"),retry:node("retry-download"),events,ids:[...nodes.keys()]};
}
const commercialName="clash-of-izzy-android.apk";
function commercialRelease(){
 const tag="v2.0.0";
 return {draft:false,prerelease:false,tag_name:tag,assets:[commercialName,commercialName+".sha256"].map(name=>({name,state:"uploaded",size:100,digest:"sha256:"+"a".repeat(64),browser_download_url:root+tag+"/"+name}))};
}
test("portal runtime: official APK and checksum must be an exact unique pair",async()=>{
 const valid=commercialRelease();
 const r=await render(valid);
 assert.equal(r.official.href,root+"v2.0.0/"+commercialName);
 assert.equal(r.officialHash.href,r.official.href+".sha256");
 assert.equal(r.officialHash.hidden,false);
 assert.equal(r.official.getAttribute("aria-disabled"),undefined);
});
test("portal runtime: commercial download fails closed on invalid release metadata or assets",async()=>{
 const cases=[];
 for(const change of [
  x=>{x.draft=true},x=>{x.prerelease=true},x=>{delete x.draft},x=>{x.assets.pop()},
  x=>{x.assets.push({...x.assets[0]})},x=>{x.assets[0].size=0},x=>{x.assets[0].size=1.5},
  x=>{x.assets[0].state="new"},x=>{x.assets[0].browser_download_url+="?redirect=1"},
  x=>{delete x.assets[0].digest},x=>{x.assets[1].digest="sha256:missing"},x=>{x.tag_name=["v2.0.0"]},
  x=>{x.assets[0].browser_download_url+="/extra"},x=>{x.assets[0].browser_download_url=x.assets[0].browser_download_url.replace("github.com","evil.example")},
  x=>{x.assets[1].browser_download_url=x.assets[1].browser_download_url.replace("v2.0.0","v9.9.9")}
 ]){const x=commercialRelease();change(x);cases.push(x)}
 for(const x of cases){
  const r=await render(x);
  assert.equal(r.official.href,undefined);
  assert.equal(r.official.getAttribute("aria-disabled"),"true");
  assert.equal(r.officialHash.hidden,true);
 }
});

test("portal rejeita versões antigas e não consulta instalador por convite",async()=>{
 const old=commercialRelease(); old.tag_name="v1.9.9";
 for(const asset of old.assets)asset.browser_download_url=asset.browser_download_url.replace("v2.0.0","v1.9.9");
 for(const payload of [null,old]){const r=await render(payload);assert.equal(r.official.href,undefined);assert.equal(r.officialHash.hidden,true);assert.deepEqual(r.ids.sort(),["checksum-link","download-apk","download-status","retry-download"]);assert.equal(r.retry.hidden,true);}
});
test("portal bloqueia APK ou checksum homônimo mesmo quando só um arquivo é válido",async()=>{
 for(const index of [0,1])for(const changes of [{state:"new"},{size:0},{browser_download_url:"https://example.invalid/file"}]){
 const official=commercialRelease();official.assets.push({...official.assets[index],...changes});
 const r=await render(official);assert.equal(r.official.href,undefined);assert.equal(r.officialHash.hidden,true);
 }
});

 test("portal uses canonical release generation policy",async()=>{
  for(const [tag,accepted] of [["v02.0.0",false],["v2.00.0",false],["v2.0.01",false],["v1.9.9",false],["v2.0.0-beta",false],["v2.0.0",true],["v2.1.3",true],["v10.0.0",true]]){
   const x=commercialRelease();x.tag_name=tag;
   for(const asset of x.assets)asset.browser_download_url=asset.browser_download_url.replace("v2.0.0",tag);
   const r=await render(x);assert.equal(Boolean(r.official.href),accepted,tag);assert.equal(r.officialHash.hidden,!accepted,tag);
  }
 });

test("network or GitHub throttling never unlocks download and allows one concurrent retry",async()=>{
 for (const first of [()=>{throw new TypeError("offline");},()=>({ok:false,status:429}),()=>({ok:false,status:503})]){
  let calls=0, complete;
  const pending=new Promise(resolve=>{complete=resolve;});
  const r=await render(null,()=>++calls===1?first():pending);
  assert.equal(r.retry.hidden,false);
  assert.equal(r.official.href,undefined);
  assert.match(r.status.textContent,/Não foi possível verificar/);
  r.events.get("retry-download:click")();
  r.events.get("retry-download:click")();
  r.events.get("online")();
  assert.equal(calls,2);
  assert.equal(r.retry.disabled,true);
  complete({ok:true,json:async()=>commercialRelease()});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(r.retry.hidden,true);
  assert.equal(r.official.href,root+"v2.0.0/"+commercialName);
  assert.equal(r.officialHash.href,r.official.href+".sha256");
 }
});

test("returning online rechecks a failed verification without enabling a mismatched pair",async()=>{
 let calls=0;
 const malformed=commercialRelease();
 malformed.assets.pop();
 const r=await render(null,()=>++calls===1?{ok:false,status:503}:{ok:true,json:async()=>malformed});
 r.events.get("online")();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,2);
 assert.equal(r.official.href,undefined);
 assert.equal(r.officialHash.hidden,true);
 assert.equal(r.retry.hidden,true);
});
