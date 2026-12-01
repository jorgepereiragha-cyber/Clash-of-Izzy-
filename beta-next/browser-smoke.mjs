import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const origin=process.env.TEST_ORIGIN||"http://127.0.0.1:8789";
const remote=origin.startsWith("https://");
let recovery="";
await mkdir("mobile-evidence",{recursive:true});
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
const page=await context.newPage();const errors=[];page.on("pageerror",e=>errors.push(e.message));
try{
 await page.goto(origin+"/",{waitUntil:"networkidle"});
 await page.locator("#register input[name=name]").fill("QA Mobile");
 await page.locator("#register button").click();
 await page.locator("#saved").waitFor({state:"visible"});recovery=await page.locator("#code").inputValue();await page.locator("#saved").click();
 await page.locator("#game").waitFor({state:"visible"});await page.locator("#packs button").first().waitFor();
 await page.locator("#packs button").first().click();
 await page.waitForFunction(()=>document.querySelector("#packs button").textContent.includes("Resgatado"));
 await page.locator("#castle").click();await page.waitForFunction(()=>document.querySelector("#kingdom").textContent.includes("Castelo 2"));
 await page.locator("#dragonLevel").click();await page.waitForFunction(()=>document.querySelector("#dragonStats").textContent.includes("Nível 2"));await page.locator("#dragonPortrait").scrollIntoViewIfNeeded();await page.waitForFunction(()=>{const i=document.querySelector("#dragonPortrait");return i.complete&&i.naturalWidth>0;});await page.screenshot({path:"mobile-evidence/dragon.png"});
 await page.locator("#nodes").selectOption("forest");await page.locator("#zoomin").click();assert.equal(await page.locator("#mapzoom").textContent(),"125%");
 assert.match(await page.locator("#destination").textContent(),/10\.000/);
 await page.locator("#gather button").click();await page.waitForFunction(()=>document.querySelector("#march").textContent.includes("Carga 10000"));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),true,"mobile layout overflow");
 assert.deepEqual(errors,[]);await page.locator("#map").scrollIntoViewIfNeeded();await page.screenshot({path:"mobile-evidence/map.png"});await page.locator("#city").scrollIntoViewIfNeeded();await page.screenshot({path:"mobile-evidence/city.png"});
 console.log("Mobile Chromium PASS: registration, free pack, castle, dragon, map zoom, collection and no JS errors");
}finally{
 try{if(remote&&recovery){const login=await context.request.post(origin+"/api/login",{headers:{Origin:origin},data:{code:recovery}});assert.equal(login.status(),200);const deleted=await context.request.post(origin+"/api/delete-account",{headers:{Origin:origin},data:{confirm:"EXCLUIR MEU REINO"}});assert.equal(deleted.status(),200);console.log("Remote synthetic mobile account removed");}}
 finally{await browser.close();}
}
