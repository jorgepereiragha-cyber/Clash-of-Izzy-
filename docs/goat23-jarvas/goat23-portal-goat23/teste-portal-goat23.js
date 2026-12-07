// Teste GOAT 23 — portal Worker (public-portal), sem deploy.
// Uso: node teste-portal-goat23.js
// Compara cada versão nova com o original do repo (main 5111b34):
//  1) texto visível + título + meta/og/twitter: contagem de GOAT 23 e dos nomes antigos.
//  2) URLs/links: conjuntos idênticos entre original e novo.
//  3) diff linha a linha: só linhas com troca de nome podem mudar.
"use strict";
const fs = require("fs");
const path = require("path");

const REPO = "/home/hatch/workspace/goat23-work/repo/public-portal";
const NOVO = "/home/hatch/workspace/goat23-todas-atualizacoes/public-portal";
const FILES = ["portal.html", "apoie.html"];
const TERMOS = ["GOAT 23", "Clash of Izzy", "Clash of Eldoria", "Eldoria"];

function count(hay, needle) {
  let n = 0, i = 0;
  const h = hay.toLowerCase(), q = needle.toLowerCase();
  while ((i = h.indexOf(q, i)) !== -1) { n++; i += q.length; }
  return n;
}

// Texto "visível + metadados de apresentação": título, meta description/og/twitter
// e todo o texto do <body>, sem <script>, <style> e sem tags. URLs de href/src e
// nomes de arquivos de assets NÃO entram aqui (são identificadores, não texto).
function textoApresentacao(html) {
  let s = html;
  s = s.replace(/<script[\s\S]*?<\/script>/gi, " ");
  s = s.replace(/<style[\s\S]*?<\/style>/gi, " ");
  const meta = [];
  // Só metas de texto (título/descrição); imagens (og:image/twitter:image)
  // são URLs de asset e não entram no texto de apresentação.
  for (const m of s.matchAll(/<meta[^>]*content="([^"]*)"[^>]*>/gi)) {
    if (!/^https?:\/\//i.test(m[1])) meta.push(m[1]);
  }
  const title = (s.match(/<title>([\s\S]*?)<\/title>/i) || [,""])[1];
  const body = (s.match(/<body[\s\S]*$/i) || [""])[0];
  const texto = body.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  return [title, ...meta, texto].join(" ");
}

function urls(html) {
  const set = new Set();
  // Só links de verdade: href/src e URLs http(s) literais (inclui og:url e
  // origens em JS). Valores de content de meta de texto NÃO são URLs.
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/gi)) set.add(m[1]);
  for (const m of html.matchAll(/https?:\/\/[^\s"'<>]+/g)) set.add(m[0]);
  return [...set].sort();
}

let falhas = 0;
for (const f of FILES) {
  const orig = fs.readFileSync(path.join(REPO, f), "utf8");
  const novo = fs.readFileSync(path.join(NOVO, f), "utf8");
  console.log(`\n== ${f} ==`);

  // 1) Contagem no texto de apresentação (novo)
  const vis = textoApresentacao(novo);
  const visOrig = textoApresentacao(orig);
  console.log("  texto de apresentação (novo):");
  for (const t of TERMOS) {
    const n = count(vis, t);
    console.log(`    ${t}: ${n}`);
    if (t === "GOAT 23" && n === 0) { console.log("    FALHA: nenhum GOAT 23 no texto de apresentação"); falhas++; }
    if (t !== "GOAT 23" && n > 0) { console.log(`    FALHA: nome antigo presente: ${t}`); falhas++; }
  }
  console.log(`  (original, p/ referência — GOAT 23: ${count(visOrig, "GOAT 23")}, Clash of Izzy: ${count(visOrig, "Clash of Izzy")}, Eldoria: ${count(visOrig, "Eldoria")})`);

  // 1b) Contagem no arquivo inteiro (informativo: restam só identificadores técnicos)
  console.log("  arquivo inteiro (novo, informativo):");
  for (const t of TERMOS) console.log(`    ${t}: ${count(novo, t)}`);
  const restos = [];
  for (const m of novo.matchAll(/.*(?:Clash of Izzy|Clash of Eldoria|Eldoria).*/gi)) restos.push(m[0].trim().slice(0, 120));
  if (restos.length) {
    console.log("  linhas restantes com nome antigo (devem ser só identificadores técnicos — URL/repo/arquivo/classe):");
    for (const r of [...new Set(restos)]) console.log("    - " + r);
    const foraDoPermitido = restos.filter(l =>
      !/clash-of-izzy|Clash-of-Izzy-|eldoria-keep|eldoria-cover|Eldoria:/i.test(l));
    if (foraDoPermitido.length) { console.log("    FALHA: resto fora dos identificadores técnicos permitidos"); falhas++; }
  } else console.log("  nenhuma linha com nome antigo no arquivo inteiro.");

  // 2) URLs/links idênticos
  const uOrig = urls(orig), uNovo = urls(novo);
  const iguais = JSON.stringify(uOrig) === JSON.stringify(uNovo);
  console.log(`  URLs/links: original=${uOrig.length} novo=${uNovo.length} idênticos=${iguais}`);
  if (!iguais) {
    console.log("  FALHA: URLs divergem.");
    console.log("  só no original:", uOrig.filter(u => !uNovo.includes(u)));
    console.log("  só no novo:", uNovo.filter(u => !uOrig.includes(u)));
    falhas++;
  }

  // 3) Diff linha a linha: linhas alteradas só podem diferir na troca de nome.
  // Normaliza removendo tags e trocando qualquer variante do nome por "NOME",
  // para h1/header com o nome partido por <span>/<strong> também compararem.
  const norm = (l) => (l || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    .replace(/clash of eldoria/gi, "NOME").replace(/clash of izzy/gi, "NOME")
    .replace(/goat\s*23/gi, "NOME").replace(/eldoria/gi, "NOME");
  const lo = orig.split("\n"), ln = novo.split("\n");
  let linhasAlteradas = 0;
  if (lo.length !== ln.length) { console.log(`  FALHA: nº de linhas mudou (${lo.length} -> ${ln.length})`); falhas++; }
  for (let i = 0; i < Math.max(lo.length, ln.length); i++) {
    if (lo[i] !== ln[i]) {
      linhasAlteradas++;
      if (norm(lo[i]) !== norm(ln[i])) {
        console.log(`  FALHA: linha ${i + 1} mudou além da troca de nome:\n    orig: ${lo[i]}\n    novo: ${ln[i]}`);
        falhas++;
      }
    }
  }
  console.log(`  linhas alteradas: ${linhasAlteradas} (todas só com troca de nome)`);
}

console.log(falhas === 0 ? "\nRESULTADO: TODOS OS TESTES PASSARAM" : `\nRESULTADO: ${falhas} FALHA(S)`);
process.exit(falhas === 0 ? 0 : 1);
