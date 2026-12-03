import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {
  assertCommercialStore,checkCommercialStore,COMMERCIAL_STORE_ORIGIN,REQUIRED_OFFERS,assertFreeRelease,checkFreeRelease
} from "../scripts/check-commercial-store.mjs";

import {assertCatalogReady} from "../scripts/check-catalog-readiness.mjs";

const goodCatalog=()=>({
  packages:REQUIRED_OFFERS.map(x=>({
    name:x.name,price_brl:x.priceCents/100,gems:x.gems,
    ...(x.daily?{dailyLimitHours:24}:{}),
    ...(x.master?{oneTime:true,bonus:{resources:true}}:{})
  })),
  skins:Array.from({length:6},(_,i)=>({id:i+1}))
});
const methods={mercadoPago:true,nubankPix:true};

test("publicação aprova oito pacotes diários com preço, gemas, cooldown e seis skins",()=>{
  const ready=assertCommercialStore(goodCatalog(),methods);
  assert.deepEqual(ready,{ready:true,packages:8,skins:6,mercadoPago:true,nubankPix:true});
});

test("não considera banco informado como checkout/conciliacao concluídos",()=>{
  for(const payment of [
    {mercadoPago:false,nubankPix:true},
    {mercadoPago:true,nubankPix:false},
    {mercadoPago:false,nubankPix:false},
    {}
  ]){
    assert.throws(()=>assertCommercialStore(goodCatalog(),payment),/Release comercial bloqueada/);
  }
});

test("bloqueia ausência, duplicação e preço ou bônus incorretos",()=>{
  const absent=goodCatalog();
  absent.packages.splice(0,1);
  assert.throws(()=>assertCommercialStore(absent,methods),/Pacote Inicial de Eldoria/);

  const duplicated=goodCatalog();
  duplicated.packages.push({...duplicated.packages[0]});
  assert.throws(()=>assertCommercialStore(duplicated,methods),/exatamente um produto/);

  const priced=goodCatalog();
  priced.packages[1].price_brl=0.99;
  assert.throws(()=>assertCommercialStore(priced,methods),/preço ou gemas/);

  const badGems=goodCatalog();
  badGems.packages[2].gems=601;
  assert.throws(()=>assertCommercialStore(badGems,methods),/preço ou gemas/);

  const noCooldown=goodCatalog();
  noCooldown.packages[0].dailyLimitHours=0;
  assert.throws(()=>assertCommercialStore(noCooldown,methods),/24 horas/);

  const legacy=goodCatalog();
  legacy.packages.push({name:"VIP Bronze",price_brl:50,gems:500});
  assert.throws(()=>assertCommercialStore(legacy,methods),/Pacote legado/);

  const noSkins=goodCatalog();
  noSkins.skins=[];
  assert.throws(()=>assertCommercialStore(noSkins,methods),/seis skins/);
});

test("consulta API pública exclusivamente por GET e falha fechado em rede ou JSON inválido",async()=>{
  const visits=[];
  const mock=async(url,opts)=>{
    visits.push({url,method:opts.method,redirect:opts.redirect});
    const value=url.endsWith("/api/store/catalog")?goodCatalog():methods;
    return new Response(JSON.stringify(value),{
      status:200,headers:{"Content-Type":"application/json"}
    });
  };
  const result=await checkCommercialStore(mock);
  assert.equal(result.ready,true);
  assert.deepEqual(visits.map(x=>x.url),[
    COMMERCIAL_STORE_ORIGIN+"/api/store/catalog",
    COMMERCIAL_STORE_ORIGIN+"/api/store/payment-methods"
  ]);
  assert.ok(visits.every(x=>x.method==="GET"&&x.redirect==="error"));
  await assert.rejects(checkCommercialStore(async()=>new Response("{}",{status:503})),/API pública indisponível/);
  await assert.rejects(checkCommercialStore(async()=>new Response("<html>",{status:200})),/Resposta JSON inválida/);
});

test("workflow de APK exige o gate comercial antes da assinatura e da publicação",async()=>{
  const flow=await readFile(new URL("../.github/workflows/publicar-apk-android.yml",import.meta.url),"utf8");
  const ignore=await readFile(new URL("../.assetsignore",import.meta.url),"utf8");
  const commands=flow.split("node scripts/check-commercial-store.mjs").length-1;
  assert.equal(commands,3,"gate deve ser validado antes da compilação, antes do draft e antes de expor o APK");
  const command="node scripts/check-commercial-store.mjs";
  const first=flow.indexOf(command);
  const signing=flow.indexOf("Validar assinatura privada de release");
  const second=flow.indexOf(command,first+command.length);
  const release=flow.indexOf('gh release create "$tag"');
  const checksum=flow.indexOf('sha256sum -c clash-of-izzy-android.apk.sha256',release);
  const third=flow.lastIndexOf(command);
  const publish=flow.indexOf('gh release edit "$tag"',release);
  assert.ok(first>0&&first<signing&&second>signing&&second<release&&checksum>release&&third>checksum&&publish>third);
  assert.ok(ignore.split(/\r?\n/).includes("scripts/check-commercial-store.mjs"));
  assert.doesNotMatch(flow,/MP_ACCESS_TOKEN:\s*\$\{\{/);
});


test("both release gates reject fractional cents and coercible catalog values",()=>{
  for(const mutate of [
    x=>{x.packages[0].price_brl=3.991},
    x=>{x.packages[0].price_brl="3.990"},
    x=>{x.packages[0].price_brl="399e-2"},
    x=>{x.packages[0].price_brl=[3.99]},
    x=>{x.packages[0].gems=[35]},
    x=>{x.packages[0].gems="3.5e1"},
    x=>{x.packages[0].gems="35.0"},
    x=>{x.packages[0].gems=null}
  ]){
    const catalog=goodCatalog();mutate(catalog);
    assert.throws(()=>assertCommercialStore(catalog,methods),/preço ou gemas/);
    assert.throws(()=>assertCatalogReady(catalog),/price\/gems mismatch/);
  }
  const catalog=goodCatalog();
  for(const item of catalog.packages){item.price_brl=String(item.price_brl);item.gems=String(item.gems);}
  assert.equal(assertCommercialStore(catalog,methods).ready,true);
  assert.equal(assertCatalogReady(catalog).paymentsVerified,false);
});


test("free release requires exact SHA and explicit disabled commercial flags and methods",async()=>{
  const sha="a".repeat(40);
  const health={releaseSha:sha,commercialReadiness:{salesDisabled:true,mercadoPagoDisabled:true,nubankPixDisabled:true}};
  const methods={mercadoPago:false,nubankPix:false};
  assert.deepEqual(assertFreeRelease(health,methods,sha),{ready:true,mode:"free"});
  for(const key of Object.keys(health.commercialReadiness)){
    for(const value of [undefined,false,"true",1]){
      assert.throws(()=>assertFreeRelease({...health,commercialReadiness:{...health.commercialReadiness,[key]:value}},methods,sha),/desativados/);
    }
  }
  for(const key of Object.keys(methods)){
    for(const value of [undefined,true,"false",0]){
      assert.throws(()=>assertFreeRelease(health,{...methods,[key]:value},sha),/desativados/);
    }
  }
  for(const value of [undefined,null,"a".repeat(7),"b".repeat(40)]){
    assert.throws(()=>assertFreeRelease({...health,releaseSha:value},methods,sha),/SHA/);
    assert.throws(()=>assertFreeRelease(health,methods,value),/SHA/);
  }
  assert.throws(()=>assertFreeRelease({releaseSha:sha},methods,sha),/desativados/);
  const visits=[];
  assert.equal((await checkFreeRelease(async(url,options)=>{
    visits.push({url,options});
    return Response.json(url.endsWith("/api/health")?health:methods);
  },sha)).mode,"free");
  assert.deepEqual(visits.map(x=>x.url),[COMMERCIAL_STORE_ORIGIN+"/api/health",COMMERCIAL_STORE_ORIGIN+"/api/store/payment-methods"]);
  assert.ok(visits.every(x=>x.options.method==="GET"&&x.options.redirect==="error"&&x.options.cache==="no-store"&&!x.options.body));
  await assert.rejects(checkFreeRelease(async()=>new Response("{}",{status:503}),sha),/indisponível/);
});

test("both distribution modes retain all three release gates and require explicit homologation",async()=>{
  const flow=await readFile(new URL("../.github/workflows/publicar-apk-android.yml",import.meta.url),"utf8");
  assert.match(flow,/free:PUBLICAR_APK_GRATUITO\|commercial:PUBLICAR_APK_OFICIAL/);
  assert.ok(flow.includes('[[ "$RELEASE_HOMOLOGATED" == "true" ]]'));
  assert.equal(flow.split('node scripts/check-commercial-store.mjs "$RELEASE_MODE"').length-1,3);
  assert.equal(flow.split("node scripts/check-android-release-server.mjs").length-1,3);
  const worker=await readFile(new URL("../worker.js",import.meta.url),"utf8");
  for(const [key,flag] of [["salesDisabled","COMMERCIAL_SALES_ENABLED"],["mercadoPagoDisabled","MP_PAYMENTS_ENABLED"],["nubankPixDisabled","NUBANK_PIX_ENABLED"]]){
    assert.ok(worker.includes(key+':env.'+flag+'==="false"'));
  }
});
