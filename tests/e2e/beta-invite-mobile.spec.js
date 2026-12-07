import { test, expect } from "@playwright/test";

const code = "IZZY-" + "A234".repeat(5);

async function openInvite(page, redeem) {
  await page.route("**/api/health", route => route.fulfill({
    json: {ok:true,status:"ready",androidApiContract:"eldoria-android-v1",
      checks:{database:true,session:true,schema:true,expeditionSchema:true},missingTables:[],missingTriggers:[]}
  }));
  await page.route("**/api/beta/access/status", route => route.fulfill({status:403}));
  await page.route("**/api/beta/invite/redeem", redeem);
  await page.goto("/beta-access.html");
  await expect(page.locator("#server-status")).toContainText("disponível");
}

test("formato incompleto não consome tentativa no celular de 320 px", async ({page}) => {
  let requests=0;
  await page.setViewportSize({width:320,height:740});
  await openInvite(page, route => {requests++;return route.fulfill({status:403});});
  await page.getByLabel("Código de convite").fill(code.slice(0,-2));
  await page.getByRole("button",{name:"Entrar no reino"}).click();
  await expect(page.locator("#status")).toContainText("Cole os 25 caracteres");
  expect(requests).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(320);
});

test("colar com acentos graves preserva o código inteiro e abre o reino", async ({page}) => {
  const requests=[];
  await page.route("**/kingdom.html", route=>route.fulfill({body:"Reino de teste",contentType:"text/plain"}));
  await openInvite(page, route => {requests.push(route.request().postDataJSON()); return route.fulfill({status:200});});
  await page.getByLabel("Código de convite").fill(String.fromCharCode(96)+code.toLowerCase()+String.fromCharCode(96));
  await page.getByRole("button",{name:"Entrar no reino"}).click();
  await expect(page).toHaveURL(/\/kingdom\.html$/);
  expect(requests).toEqual([{code}]);
});

test("prazo de espera informado pelo servidor bloqueia novo envio", async ({page}) => {
  let requests=0;
  await openInvite(page, route => {
    requests++;return route.fulfill({status:429,headers:{"Retry-After":"2"}});
  });
  await page.getByLabel("Código de convite").fill(code);
  const button=page.getByRole("button",{name:"Entrar no reino"});
  await button.click();
  await expect(page.locator("#status")).toContainText("Aguarde 2 s");
  await expect(button).toBeDisabled();
  await page.locator("#form").dispatchEvent("submit");
  expect(requests).toBe(1);
  await expect(button).toBeEnabled();
});
