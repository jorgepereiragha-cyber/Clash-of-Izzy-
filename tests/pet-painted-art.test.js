import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const read = path => readFile(new URL("../"+path,import.meta.url),"utf8");

test("mascote dragão usa arte pintada oficial em destaque, sem SVG chapado",async()=>{
  const html=await read("kingdom.html");
  assert.ok(html.includes('pet_dragon:"/assets/art/dragons/izzy-dragao-da-coroa.webp"'));
  assert.ok(html.includes('class="pet-painted-art"'));
  assert.ok(html.includes("object-fit:cover"));
  assert.ok(html.includes("height:220px"));
  const art=await stat(new URL("../assets/art/dragons/izzy-dragao-da-coroa.webp",import.meta.url));
  assert.ok(art.size>50000,"arte pintada oficial presente");
});

test("card de mascote: moldura por raridade, % dourado, custo e saldo, título sem emoji",async()=>{
  const html=await read("kingdom.html");
  assert.ok(html.includes("<h2>Companhia de mascotes</h2>"));
  assert.ok(!html.includes("🐾 Companhia"));
  assert.ok(html.includes(".pet-card-art.pet-rarity-legendary{box-shadow:inset 0 0 0 2px #e7be67"));
  assert.ok(html.includes('class="pet-bonus"'));
  assert.ok(html.includes(".pet-bonus{"));
  assert.ok(html.includes("Saldo: "));
  assert.ok(html.includes("pet-unlock-cost"));
});

test("arte pintada é carregada sob demanda, sem pesar no shell offline",async()=>{
  const sw=await read("sw.js");
  assert.ok(Number(sw.match(/clash-of-izzy-shell-v(\d+)/)?.[1])>=124);
  assert.ok(!sw.includes('"/assets/art/dragons/izzy-dragao-da-coroa.webp"'),
    "a imagem não pertence ao precache de inicialização");
});
