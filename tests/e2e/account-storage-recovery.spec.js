import { test, expect } from "@playwright/test";

test("account blocks new realm creation when neither browser storage can save the token", async ({ page }) => {
  let created = 0;
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
    Storage.prototype.getItem = function(key) {
      if (key === "coi_game_token" || key === "coi_account_storage_probe")
        throw new DOMException("Storage denied", "SecurityError");
      return get.call(this, key);
    };
    Storage.prototype.setItem = function(key, value) {
      if (key === "coi_game_token" || key === "coi_account_storage_probe")
        throw new DOMException("Storage denied", "SecurityError");
      return set.call(this, key, value);
    };
  });
  await page.route("**/api/game/start", route => { created++; return route.abort(); });
  await page.route("**/api/account/google/config", route => route.fulfill({
    status: 200, contentType: "application/json", body: '{"enabled":false,"clientId":null}'
  }));
  await page.goto("/account.html");
  await expect(page.locator("#accountStatus")).toContainText("Nenhum reino está conectado");
  await page.locator("#registerUsername").fill("StorageQA");
  await page.locator("#registerPassword").fill("Teste-Forte-2026!");
  await page.locator("#registerPasswordConfirm").fill("Teste-Forte-2026!");
  await page.locator("#registerButton").click();
  await expect(page.locator("#accountStatus")).toContainText("bloqueou o armazenamento");
  expect(created).toBe(0);
});

test("account recovers a session in sessionStorage after localStorage refuses token reads", async ({ page }) => {
  const tokens = [];
  await page.addInitScript(() => {
    sessionStorage.setItem("coi_game_token", "protected-session-only");
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function(key) {
      if (key === "coi_game_token" && this === localStorage)
        throw new DOMException("Storage denied", "SecurityError");
      return get.call(this, key);
    };
  });
  await page.route("**/api/account/status", route => {
    tokens.push(route.request().headers().authorization);
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        hasAccount: true, googleLinked: false,
        account: { username: "StorageQA", emailMasked: null }
      })
    });
  });
  await page.route("**/api/account/google/config", route => route.fulfill({
    status: 200, contentType: "application/json", body: '{"enabled":false,"clientId":null}'
  }));
  await page.goto("/account.html");
  await expect(page.locator("#accountStatus")).toContainText("Conta vinculada: StorageQA");
  expect(tokens).toEqual(["Bearer protected-session-only"]);
});

test("account logout reports unconfirmed revocation even when local token removal fails", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("coi_game_token", "protected-session-only");
    const remove = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function(key) {
      if (key === "coi_game_token" && this === localStorage)
        throw new DOMException("Storage denied", "SecurityError");
      return remove.call(this, key);
    };
  });
  await page.route("**/api/account/status", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: '{"hasAccount":true,"googleLinked":false,"account":{"username":"StorageQA","emailMasked":null}}'
  }));
  await page.route("**/api/account/logout", route => route.fulfill({
    status: 503, contentType: "application/json", body: '{"error":"Banco indisponível"}'
  }));
  await page.route("**/api/account/google/config", route => route.fulfill({
    status: 200, contentType: "application/json", body: '{"enabled":false,"clientId":null}'
  }));
  await page.goto("/account.html");
  await expect(page.locator("#logoutButton")).toBeVisible();
  await page.locator("#logoutButton").click();
  await expect(page.locator("#accountStatus")).toContainText("não foi possível confirmar a revogação");
  await expect(page.locator("#accountStatus")).toContainText("um armazenamento local não pôde ser limpo");
  expect(await page.evaluate(() => sessionStorage.getItem("coi_game_token"))).toBe(null);
});

test("password change requires confirmation, removes local sessions and leaves a login prompt",async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("coi_game_token","test-account");
    sessionStorage.setItem("coi_game_token","test-account");
  });
  const attempts=[];
  await page.route("**/api/account/google/config",route=>route.fulfill({json:{enabled:false}}));
  await page.route("**/api/account/status",route=>route.fulfill({json:{hasAccount:true,account:{username:"QA"},googleLinked:false}}));
  await page.route("**/api/account/change-password",route=>{
    attempts.push(route.request().headers().authorization);
    return route.fulfill({json:{success:true}});
  });
  await page.goto("/account.html");
  await expect(page.locator("#registerForm")).toBeHidden();
  await page.locator("#currentPassword").fill("previous-test-pass");
  await page.locator("#newPassword").fill("new-test-password");
  await page.locator("#confirmNewPassword").fill("different-test-pass");
  await page.locator("#changePasswordButton").click();
  await expect(page.locator("#changePasswordMessage")).toContainText("não coincidem");
  expect(attempts).toEqual([]);
  await page.locator("#confirmNewPassword").fill("new-test-password");
  await page.locator("#changePasswordButton").click();
  await expect(page.locator("#accountStatus")).toContainText("Senha alterada");
  await expect(page.locator("#changePasswordForm")).toBeHidden();
  await expect(page.locator("#loginIdentifier")).toHaveValue("QA");
  expect(attempts).toEqual(["Bearer test-account"]);
  expect(await page.evaluate(()=>[localStorage,sessionStorage].map(s=>s.getItem("coi_game_token")))).toEqual([null,null]);
});

test("a recovery link is stripped from the address, requires confirmation and never starts a kingdom",async({page})=>{
  const actions=[];
  await page.route("**/api/**",route=>{
    const path=new URL(route.request().url()).pathname;
    if(route.request().method()==="POST")actions.push([path,route.request().postDataJSON().resetToken]);
    return route.fulfill({json:{success:true,enabled:false}});
  });
  await page.goto("/account.html#redefinir=local-test-grant");
  await expect(page.locator("#resetPanel")).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  await expect(page.locator("#registerForm")).toBeHidden();
  await page.locator("#resetPassword").fill("test-only-secret");
  await page.locator("#resetConfirm").fill("test-only-secret");
  expect(actions).toEqual([]);
  await page.locator("#resetForm button").click();
  await expect(page.locator("#resetStatus")).toContainText("Senha redefinida");
  expect(actions).toEqual([["/api/account/recovery/complete","local-test-grant"]]);
});

test("a lost new-realm response cannot silently create another realm during sign-up",async({page})=>{
  let attempts=0;
  await page.route("**/api/game/start",route=>{attempts++;return route.abort()});
  await page.goto("/account.html");
  await page.locator("#registerUsername").fill("FirstTest");
  await page.locator("#registerPassword").fill("new-fixture-pass");
  await page.locator("#registerPasswordConfirm").fill("new-fixture-pass");
  await page.locator("#registerButton").click();
  await expect(page.locator("#accountStatus")).toContainText("não foi confirmada");
  await expect(page.locator("#registerButton")).toBeDisabled();
  await page.locator("#registerForm").evaluate(form=>form.requestSubmit());
  expect(attempts).toBe(1);
});
