import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
const html=await readFile(new URL("../public-portal/portal.html",import.meta.url),"utf8");
const script=html.match(/<script id="purchase-contact-script">([\s\S]*?)<\/script>/)?.[1];
assert.ok(script);
const fixture="5511900000000";
async function render(payload,status=200){
 const section={hidden:true},link={},label={};
 const nodes={"purchase-support":section,"purchase-support-link":link,"purchase-support-number":label};
 const fetches=[];
 await runInNewContext(script,{document:{getElementById:id=>nodes[id]},fetch:async(url,opts)=>{
  fetches.push([url,opts.credentials,opts.referrerPolicy]);
  return {ok:status===200,json:async()=>payload};
 }});
 return {section,link,label,fetches};
}
test("WhatsApp abre com modelo vazio, sem transmitir dados do jogador ao portal",async()=>{
 const {section,link,label,fetches}=await render({number:fixture});
 assert.deepEqual(fetches,[["/contato-compras.json","omit","no-referrer"]]);
 assert.equal(section.hidden,false);
 assert.equal(label.textContent,"+55 11 90000-0000");
 const href=new URL(link.href);
 assert.equal(href.origin,"https://wa.me");
 assert.equal(href.pathname,"/"+fixture);
 assert.match(href.searchParams.get("text"),/ID do jogador: \nNúmero ou nome do pacote: $/);
 assert.match(html,/O site não recebe pagamentos[\s\S]*Nunca envie senha/);
 assert.match(html,/id="purchase-support-link" rel="noopener noreferrer" referrerpolicy="no-referrer"/);
});
test("sem contato configurado ou com valor injetado, o botão permanece oculto",async()=>{
 for(const [payload,status] of [[null,404],[{number:"https://example.com"},200],[{number:{}},200]]){
  const {section,link}=await render(payload,status);
  assert.equal(section.hidden,true);
  assert.equal(link.href,undefined);
 }
});
