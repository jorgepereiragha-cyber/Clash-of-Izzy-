import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

const html=readFileSync(new URL("../arena.html",import.meta.url),"utf8");
const purchase=html.slice(html.indexOf("let paymentMethodStatus="),html.indexOf("async function loadCatalog"));
const methods=html.slice(html.indexOf("function loadPaymentMethods()"),html.indexOf("void loadPaymentMethods();\ndocument"));
const ok=data=>({ok:true,json:async()=>data});
const pending={request:{id:42,status:"pending",payment_method:"mercadopago_link"}};
const checkoutUrl="https://www.mercadopago.com.br/checkout/v1/redirect";
function harness(fetch){
 let serial=0,token="session-one";
 const node=extra=>({hidden:true,disabled:false,removeAttribute(key){delete this[key]},...extra});
 const els={purchaseNotice:node(),checkoutContinue:node(),purchaseMethod:node({value:"mercadopago_link"}),retryPaymentMethods:node()};
 const mp=node(),pix=node();
 const context=vm.createContext({
  document:{getElementById:id=>els[id],querySelector:s=>s.includes('value="pix"')?pix:mp},
  crypto:{randomUUID:()=>`key-${++serial}`},chatToken:()=>token,URL,AbortController,
  setTimeout:(_,ms)=>setTimeout(_,Math.min(ms,30)),clearTimeout,fetch,API_BASE:"/api",
  window:{open:()=>null},
 });
 vm.runInContext(purchase+methods,context);
 return {context,els,mp,pix,token(v){token=v},button:node(),get run(){return context.requestOfficialPurchase},methods:()=>context.loadPaymentMethods()};
}
test("an unreachable checkout is bounded; a retry uses the same order key and provides a manual provider link",async()=>{
 const keys=[],routes=[];
 let checkoutAttempts=0;
 const h=harness(async(url,opt)=>{
  routes.push(url);
  if(url.endsWith("payment-methods"))return ok({mercadoPago:true,nubankPix:false});
  if(url.endsWith("purchase-request")){keys.push(JSON.parse(opt.body).requestKey);return ok(pending)}
  assert.equal(JSON.parse(opt.body).requestId,42);
  if(++checkoutAttempts===1)return new Promise((_,reject)=>opt.signal.addEventListener("abort",()=>reject(Error("aborted"))));
  return ok({checkoutUrl});
 });
 await h.methods();
 const first=h.run({id:1},"vip_package",h.button);
 assert.equal(h.els.purchaseMethod.disabled,true);
 await h.run({id:2},"vip_package",{});
 await first;
 assert.equal(h.button.disabled,false);
 assert.equal(h.els.purchaseMethod.disabled,false);
 assert.match(h.els.purchaseNotice.textContent,/conectar/);
 assert.equal(h.els.checkoutContinue.hidden,true);
 await h.run({id:1},"vip_package",h.button);
 assert.deepEqual(keys,["key-1","key-1"]);
 assert.equal(routes.filter(r=>r.endsWith("purchase-request")).length,2);
 assert.equal(h.els.checkoutContinue.href,checkoutUrl);
 assert.equal(h.els.checkoutContinue.hidden,false);
});
test("recover payment methods after a connection failure without parallel calls or exposing a hostile checkout",async()=>{
 let methodCalls=0,postCalls=0;
 const h=harness(async url=>{
  if(url.endsWith("payment-methods")){
   if(++methodCalls===1)throw Error("offline");
   return ok({mercadoPago:true,nubankPix:false});
  }
  postCalls++;
  return ok(url.endsWith("purchase-request")?pending:{checkoutUrl:"https://mercadopago.com.br.example.test/"});
 });
 await h.methods();
 assert.equal(h.els.retryPaymentMethods.hidden,false);
 assert.equal(h.els.purchaseMethod.disabled,true);
 await Promise.all([h.methods(),h.methods()]);
 assert.equal(methodCalls,2);
 assert.equal(h.els.retryPaymentMethods.hidden,true);
 assert.equal(h.mp.disabled,false);
 assert.equal(h.pix.disabled,true);
 await h.run({id:1},"vip_package",h.button);
 assert.equal(postCalls,2);
 assert.equal(h.els.checkoutContinue.hidden,true);
 assert.match(h.els.purchaseNotice.textContent,/endereço oficial/);
});
test("confirming an existing paid order never opens another checkout",async()=>{
 const routes=[];
 const h=harness(async url=>{
  routes.push(url);
  return ok(url.endsWith("payment-methods")?{mercadoPago:true,nubankPix:false}:{request:{...pending.request,status:"approved"}});
 });
 await h.methods();
 await h.run({id:1},"vip_package",h.button);
 assert.equal(h.els.checkoutContinue.hidden,true);
 assert.match(h.els.purchaseNotice.textContent,/já confirmado/);
 assert.equal(routes.filter(r=>r.endsWith("checkout")).length,0);
});

test("Reino Market offers a direct packages link and Arena suspends 3D updates while the checkout is open",()=>{
 const market=readFileSync(new URL("../market.html",import.meta.url),"utf8");
 assert.match(market,/<a href="\/arena\.html\?loja=1">Ver pacotes oficiais/);
 assert.match(html,/if\(openPackagesDirectly\)toggleShop\(true\);else loadCatalog\(\)/);
 assert.match(html,/if\(document\.hidden\|\|shopVisible\)\{last=now;return\}/);
 assert.match(html,/location\.assign\('\/market\.html#official-shop'\)/);
});

test("the checkout starts disabled and sends no purchase when both payment providers are off",async()=>{
 assert.match(html,/<select id="purchaseMethod"[^>]* disabled>/);
 let posts=0;
 const h=harness(async url=>{
  if(url.endsWith("payment-methods"))return ok({mercadoPago:false,nubankPix:false});
  posts++;
  throw Error("unexpected purchase");
 });
 await h.methods();
 assert.equal(h.els.purchaseMethod.disabled,true);
 assert.equal(h.mp.disabled,true);
 assert.equal(h.pix.disabled,true);
 await h.run({id:1},"vip_package",h.button);
 assert.equal(posts,0);
 assert.equal(h.els.checkoutContinue.hidden,true);
});
