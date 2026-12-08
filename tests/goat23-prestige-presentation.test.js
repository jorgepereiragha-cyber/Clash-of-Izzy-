import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {runInNewContext} from "node:vm";
import {getCastleVipState} from "../castle-vip.js";

test("o painel distingue Prestígio P1–P7 de VIP comercial sem alterar a compra com diamantes",async()=>{
 const page=await readFile(new URL("../kingdom.html",import.meta.url),"utf8");
 assert.match(page,/Usa diamantes do jogo, preserva os edifícios e não é um pacote VIP da loja/);
 const start=page.indexOf("function renderCastleVip()"),end=page.indexOf("async function upgradeCastleVip",start);
 assert.ok(start>=0&&end>start);
 const make=tag=>({
  tag,attrs:{},children:[],append(...children){this.children.push(...children);},
  replaceChildren(){this.children=[];},setAttribute(key,value){this.attrs[key]=value;},
  addEventListener(key,handler){this[key]=handler;}
 });
 const panel=make("div"),requested=[];
 const context={
  document:{getElementById:()=>panel,createElement:make},
  state:{player:{gems:100000}},busy:false,fmt:String,
  upgradeCastleVip:level=>requested.push(level)
 };
 runInNewContext(page.slice(start,end),context);
 const render=(castle_level,prestige,gems=100000)=>{
  context.state.castleVip=getCastleVipState({castle_level,prestige});context.state.player.gems=gems;
  context.renderCastleVip();
 };
 render(29,0);
 assert.equal(panel.children[0].textContent,"Prestígio não iniciado");
 assert.equal(panel.children.at(-1).disabled,true);
 assert.equal(panel.children[1].children.filter(node=>node.attrs["aria-current"]).length,0);
 render(30,3,1);
 assert.equal(panel.children[0].textContent,"Prestígio P3");
 assert.deepEqual(panel.children[1].children.map(node=>node.textContent),["P1","P2","P3","P4","P5","P6","P7"]);
 assert.equal(panel.children[1].children[2].attrs["aria-current"],"step");
 assert.equal(panel.children.at(-1).textContent,"Diamantes insuficientes");
 assert.equal(panel.children.at(-1).disabled,true);
 render(30,3);
 assert.equal(panel.children.at(-1).textContent,"Evoluir para P4");
 assert.equal(panel.children.at(-1).disabled,false);
 panel.children.at(-1).click();
 assert.deepEqual(requested,[3]);
 render(30,7);
 assert.equal(panel.children.at(-1).tag,"p");
 assert.equal(panel.children[1].children.at(-1).attrs["aria-current"],"step");
});
