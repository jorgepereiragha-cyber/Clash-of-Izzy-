import {test,expect} from "@playwright/test";

test("loja de pacotes: caminho do Mercado ao Pix ou cartão, com retomada após queda",async({page})=>{
 await page.addInitScript(()=>{
  localStorage.setItem("coi_game_token","fixture-game-token");
  window.open=()=>null;
 });
 let checkoutAttempts=0;
 const keys=[];
 await page.route("**/api/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/store/catalog")return route.fulfill({json:{packages:[{id:17,name:"Pacote Diário de Teste",gems:100,price_brl:9.99}],skins:[]}});
  if(path==="/api/store/payment-methods")return route.fulfill({json:{mercadoPago:true,nubankPix:false}});
  if(path==="/api/store/purchase-request"){
   const body=route.request().postDataJSON();
   expect(body).toMatchObject({kind:"vip_package",itemId:17,paymentMethod:"mercadopago_link"});
   keys.push(body.requestKey);
   return route.fulfill({json:{request:{id:42,status:"pending",payment_method:"mercadopago_link"}}});
  }
  if(path==="/api/store/checkout"){
   expect(route.request().postDataJSON()).toEqual({requestId:42});
   if(++checkoutAttempts===1)return route.abort("internetdisconnected");
   return route.fulfill({json:{checkoutUrl:"https://www.mercadopago.com.br/checkout/synthetic"}});
  }
  return route.fulfill({json:{state:{kingdom:{kingdom_name:"Reino de teste"},player:{name:"Teste"}}}});
 });
 await page.goto("/market.html");
 await page.getByRole("link",{name:"Ver pacotes oficiais e formas de pagamento"}).click();
 // Workers Assets canonicalizes .html URLs to extensionless paths.
 await expect(page).toHaveURL(/\/arena(?:\.html)?\?loja=1$/);
 await expect(page.getByRole("heading",{name:"Loja de Eldoria"})).toBeVisible();
 const pack=page.getByRole("button",{name:/Pacote Diário de Teste/});
 await expect(page.locator("#purchaseMethod")).toBeEnabled();
 await pack.click();
 await expect(page.locator("#purchaseNotice")).toContainText("tente novamente");
 await expect(pack).toBeEnabled();
 await pack.click();
 await expect(page.getByRole("link",{name:"Continuar no Mercado Pago"})).toHaveAttribute("href","https://www.mercadopago.com.br/checkout/synthetic");
 await expect(page.locator("#purchaseNotice")).toContainText("Pix ou cartão");
 expect(keys).toHaveLength(2);
 expect(keys[0]).toBe(keys[1]);
 await page.getByRole("button",{name:"Voltar ao Mercado"}).click();
 await expect(page).toHaveURL(/\/market(?:\.html)?#official-shop$/);
});
