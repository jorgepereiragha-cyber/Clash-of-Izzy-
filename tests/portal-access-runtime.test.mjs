import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
function loadScript(path) {
 const html=readFileSync(new URL("../"+path,import.meta.url),"utf8");
 return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
}
const script=loadScript("public-portal/portal.html");
const root="https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases/download/";
async function render(commercial=null,httpStatus=commercial===null?404:200,pageScript=script){
 const nodes=new Map();
 function node(id){
  if(!nodes.has(id)){
   const attrs=new Map([["aria-disabled","true"]]);
   nodes.set(id,{hidden:true,textContent:"",addEventListener(){},setAttribute(k,v){attrs.set(k,v)},removeAttribute(k){attrs.delete(k);if(k==="href")delete this.href},getAttribute:k=>attrs.get(k)});
  }
  return nodes.get(id);
 }
 runInNewContext(pageScript,{document:{getElementById:node},window:{addEventListener(){}},navigator:{},URL,AbortController,setTimeout,clearTimeout,
  fetch:async url=>{assert.ok(url.endsWith("/latest"),"somente release oficial");return {ok:httpStatus===200,status:httpStatus,json:async()=>commercial}}});
 await new Promise(resolve=>setImmediate(resolve));
 return {official:node("download-apk"),status:node("download-status"),ids:[...nodes.keys()]};
}
const commercialName="clash-of-izzy-android.apk";
function commercialRelease(tag="v2.0.1"){
 return {draft:false,prerelease:false,tag_name:tag,assets:[commercialName,commercialName+".sha256"].map(name=>({name,state:"uploaded",size:100,digest:"sha256:"+"a".repeat(64),browser_download_url:root+tag+"/"+name}))};
}
test("portal runtime: official APK must be an exact unique pair",async()=>{
 const valid=commercialRelease();
 const r=await render(valid);
 assert.equal(r.official.href,root+"v2.0.1/"+commercialName);
 assert.equal(r.official.getAttribute("aria-disabled"),undefined);
 assert.match(r.status.textContent,/Versão v2\.0\.1 disponível/);
});
test("portal runtime: commercial download fails closed on invalid release metadata or assets",async()=>{
 const cases=[];
 for(const change of [
  x=>{x.draft=true},x=>{x.prerelease=true},x=>{delete x.draft},x=>{x.assets.pop()},
  x=>{x.assets.push({...x.assets[0]})},x=>{x.assets[0].size=0},x=>{x.assets[0].size=1.5},
  x=>{x.assets[0].state="new"},x=>{x.assets[0].browser_download_url+="?redirect=1"},
  x=>{delete x.assets[0].digest},x=>{x.assets[1].digest="sha256:missing"},x=>{x.tag_name=["v2.0.1"]},
  x=>{x.assets[0].browser_download_url+="/extra"},x=>{x.assets[0].browser_download_url=x.assets[0].browser_download_url.replace("github.com","evil.example")},
  x=>{x.assets[1].browser_download_url=x.assets[1].browser_download_url.replace("v2.0.1","v9.9.9")}
 ]){const x=commercialRelease();change(x);cases.push(x)}
 for(const x of cases){
  const r=await render(x);
  assert.equal(r.official.href,undefined);
  assert.equal(r.official.getAttribute("aria-disabled"),"true");
  assert.match(r.status.textContent,/O APK oficial ainda não está disponível/);
 }
});

test("portal rejeita versões antigas e não consulta instalador por convite",async()=>{
 const old=commercialRelease(); old.tag_name="v1.9.9";
 for(const asset of old.assets)asset.browser_download_url=asset.browser_download_url.replace("v2.0.1","v1.9.9");
 for(const payload of [null,old]){const r=await render(payload);assert.equal(r.official.href,undefined);assert.deepEqual(r.ids.sort(),["download-apk","download-status"]);}
});
test("portal bloqueia APK ou checksum homônimo mesmo quando só um arquivo é válido",async()=>{
 for(const index of [0,1])for(const changes of [{state:"new"},{size:0},{browser_download_url:"https://example.invalid/file"}]){
 const official=commercialRelease();official.assets.push({...official.assets[index],...changes});
 const r=await render(official);assert.equal(r.official.href,undefined);
 }
});

 test("portal uses canonical release generation policy",async()=>{
  for(const [tag,accepted] of [["v02.0.0",false],["v2.00.0",false],["v2.0.01",false],["v1.9.9",false],["v2.0.0-beta",false],["v2.0.0",false],["v2.0.1",true],["v2.1.3",true],["v10.0.0",true]]){
   const x=commercialRelease();x.tag_name=tag;
   for(const asset of x.assets)asset.browser_download_url=asset.browser_download_url.replace("v2.0.1",tag);
   const r=await render(x);assert.equal(Boolean(r.official.href),accepted,tag);
  }
 });


test("portal distingue indisponibilidade temporária de uma release inexistente",async()=>{
 for(const code of [403,429,503]){
  const r=await render(null,code);
  assert.match(r.status.textContent,/Não foi possível consultar a versão oficial/);
  assert.equal(r.official.href,undefined);
  assert.equal(r.official.getAttribute("aria-disabled"),"true");
 }
 const missing=await render(null,404);
 assert.match(missing.status.textContent,/O APK oficial ainda não está disponível/);
 const good=await render(commercialRelease());
 assert.match(good.status.textContent,/Versão v2\.0\.1 disponível/);
});

for (const path of ["index.html","portal.html","public-portal/portal.html"]) {
 test(path + " rejects legacy Eldoria 2.0.0 and accepts stable Izzy 2.0.1",async()=>{
  const pageScript=loadScript(path);
  const legacy={...commercialRelease("v2.0.0"),name:"Clash of Eldoria Android v2.0.0"};
  const blocked=await render(legacy,200,pageScript);
  assert.equal(blocked.official.href,undefined);
  assert.equal(blocked.official.getAttribute("aria-disabled"),"true");
  const accepted=await render(commercialRelease(),200,pageScript);
  assert.equal(accepted.official.href,root+"v2.0.1/"+commercialName);
 });
}

test("páginas de entrada não anunciam jogo ativo nem compras no lançamento gratuito", () => {
 const paths = ["index.html", "portal.html", "public-portal/portal.html"];
 const pages = paths.map(path => readFileSync(new URL("../"+path, import.meta.url), "utf8"));
 for(const html of pages){
  assert.doesNotMatch(html, /jogo (?:[ée] )?ativo apenas|compras diretas|compras%20diretas/i);
  assert.match(html, /WhatsApp — contato oficial/);
  assert.match(html, /id="download-apk" aria-disabled="true"/);
 }
 assert.equal(pages[1],pages[2]);
});
