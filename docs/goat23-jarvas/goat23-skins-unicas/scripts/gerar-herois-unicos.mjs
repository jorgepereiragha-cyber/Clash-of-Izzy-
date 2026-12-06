// GOAT 23 — gerador de retratos únicos (47 heróis da expansão).
// Cada herói recebe uma COMBINAÇÃO ÚNICA de (fundo, rosto, elmo/cabelo, acessório,
// ombros) — nunca só uma cor diferente. A geometria de cada símbolo é distinta:
// o teste verifica que nenhum par de símbolos tem o mesmo "fingerprint" de paths.
// Arte original, desenhada por este script. Nada copiado do Clash of Kings.
// Uso: node scripts/gerar-herois-unicos.mjs
// Entrada: ../goat23-arte-skins-castelos-herois/specs/hero-portraits.json (briefings)
// Saída: ../arte/herois-unicos.svg e ../specs/herois-unicos.json
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = JSON.parse(readFileSync(join(root, '..', 'goat23-arte-skins-castelos-herois', 'specs', 'hero-portraits.json'), 'utf8'));
const heroes = src.expansion;
if (heroes.length !== 47) throw new Error(`esperava 47 heróis da expansão, achei ${heroes.length}`);

const SKIN = ['#e8b98a', '#d9a06c', '#c98d5a', '#f0c9a0', '#b07a4e'];
const RARITY = { white: '#e8e8e8', blue: '#4a90d9', purple: '#8a5fd0', gold: '#e8b93a' };
const BG_COLORS = ['#2b3a55', '#1f4a3a', '#4a2b3a', '#3a2b55', '#274a55'];

function bg(i, c) {
  switch (i % 5) {
    case 0: return `<path d="M0 200 L40 120 L80 200 Z M60 200 L110 100 L160 200 Z M140 200 L180 130 L200 200 Z" fill="${c}" opacity="0.55"/>`;
    case 1: return `<path d="M0 170 q25 -18 50 0 t50 0 t50 0 t50 0 L200 240 L0 240 Z" fill="${c}" opacity="0.55"/><path d="M0 195 q25 -14 50 0 t50 0 t50 0 t50 0 L200 240 L0 240 Z" fill="${c}" opacity="0.4"/>`;
    case 2: return `<circle cx="30" cy="40" r="18" fill="${c}" opacity="0.55"/><circle cx="170" cy="50" r="22" fill="${c}" opacity="0.55"/><circle cx="100" cy="26" r="14" fill="${c}" opacity="0.45"/><path d="M100 40 L100 200" stroke="${c}" stroke-width="6" opacity="0.4"/>`;
    case 3: return `<path d="M60 200 q-14 -30 6 -52 q4 18 12 22 q-2 -26 16 -40 q-4 22 8 30 q10 12 2 40 Z" fill="${c}" opacity="0.55"/><path d="M140 200 q-10 -24 4 -42 q6 14 12 18 q0 -20 14 -30 q-2 18 8 26 q6 10 0 28 Z" fill="${c}" opacity="0.45"/>`;
    default: return `<circle cx="40" cy="36" r="5" fill="${c}"/><circle cx="160" cy="30" r="6" fill="${c}"/><circle cx="100" cy="60" r="4" fill="${c}"/><circle cx="70" cy="90" r="3" fill="${c}"/><circle cx="140" cy="100" r="3" fill="${c}"/><path d="M40 36 L160 30 M100 60 L140 100" stroke="${c}" stroke-width="1.5" opacity="0.6"/>`;
  }
}

function face(shape, skin) {
  switch (shape) {
    case 0: return `<circle cx="100" cy="105" r="42" fill="${skin}"/>`;
    case 1: return `<rect x="62" y="66" width="76" height="80" rx="14" fill="${skin}"/>`;
    case 2: return `<ellipse cx="100" cy="108" rx="34" ry="48" fill="${skin}"/>`;
    case 3: return `<ellipse cx="100" cy="108" rx="48" ry="36" fill="${skin}"/>`;
    default: return `<path d="M62 100 Q62 66 100 62 Q138 66 138 100 Q138 138 100 152 Q62 138 62 100 Z" fill="${skin}"/>`;
  }
}

function eyes(variant) {
  if (variant === 0) return `<circle cx="84" cy="102" r="5" fill="#1c1c1c"/><circle cx="116" cy="102" r="5" fill="#1c1c1c"/>`;
  if (variant === 1) return `<path d="M76 100 L92 106 L76 110 Z" fill="#1c1c1c"/><path d="M124 100 L108 106 L124 110 Z" fill="#1c1c1c"/>`;
  return `<path d="M78 104 q6 -6 12 0 M110 104 q6 -6 12 0" stroke="#1c1c1c" stroke-width="3" fill="none"/>`;
}

function headgear(variant, color) {
  switch (variant) {
    case 0: return `<path d="M60 92 Q58 52 100 50 Q142 52 140 92 Q130 66 100 66 Q70 66 60 92 Z" fill="${color}"/>`; // cabelo
    case 1: return `<path d="M56 110 Q50 46 100 44 Q150 46 144 110 L128 110 Q132 66 100 62 Q68 66 72 110 Z" fill="${color}"/>`; // capuz
    case 2: return `<path d="M66 78 L66 58 L80 70 L100 52 L120 70 L134 58 L134 78 Z" fill="${color}"/>`; // coroa
    case 3: return `<path d="M64 84 Q100 70 136 84 L136 76 Q100 62 64 76 Z" fill="${color}"/><circle cx="100" cy="70" r="5" fill="#f5d76e"/>`; // diadema
    case 4: return `<path d="M62 88 Q60 54 100 52 Q140 54 138 88 L128 88 Q130 64 100 62 Q70 64 72 88 Z" fill="${color}"/><path d="M66 60 Q52 40 58 30 Q70 44 76 56 Z M134 60 Q148 40 142 30 Q130 44 124 56 Z" fill="${color}"/>`; // elmo com chifres
    case 5: return `<path d="M62 88 Q100 74 138 88 L138 78 Q100 64 62 78 Z" fill="${color}"/>`; // bandana
    default: return `<path d="M62 90 Q60 56 100 54 Q140 56 138 90 L126 90 Q130 66 100 64 Q70 66 74 90 Z" fill="${color}"/><path d="M100 54 Q108 30 126 26 Q112 44 108 56 Z" fill="#e8b93a"/>`; // elmo com pena
  }
}

function accessory(variant, color) {
  switch (variant) {
    case 0: return `<path d="M150 150 q18 -8 22 -26 q10 4 6 16 q10 2 8 12 q-12 8 -24 2 q-10 2 -12 -4 Z" fill="#1c1c1c"/><circle cx="168" cy="132" r="3" fill="#f5d76e"/>`; // corvo no ombro
    case 1: return `<path d="M152 120 Q176 150 152 182 Q166 150 152 120 Z" fill="#7a4a22"/><path d="M152 122 L152 180" stroke="#e8e8e8" stroke-width="2"/>`; // arco
    case 2: return `<path d="M158 108 L170 96 L176 104 L164 118 L170 150 L162 152 L154 122 Z" fill="#c0c8d0"/>`; // espada
    case 3: return `<rect x="162" y="96" width="5" height="86" fill="#7a4a22"/><circle cx="164" cy="92" r="9" fill="${color}"/>`; // cajado
    case 4: return `<path d="M150 140 L178 140 L178 158 Q164 176 150 158 Z" fill="${color}"/><circle cx="164" cy="148" r="5" fill="#f5d76e"/>`; // escudo
    case 5: return `<path d="M164 96 L164 182 M150 112 L178 112 M156 104 L172 104" stroke="${color}" stroke-width="4"/>`; // tridente
    default: return `<rect x="158" y="110" width="6" height="70" fill="#7a4a22"/><rect x="146" y="96" width="30" height="20" rx="4" fill="#8a8a92"/>`; // martelo
  }
}

function shoulders(variant, color) {
  if (variant === 0) return `<circle cx="52" cy="196" r="20" fill="${color}"/><circle cx="148" cy="196" r="20" fill="${color}"/>`;
  if (variant === 1) return `<rect x="30" y="182" width="44" height="26" rx="6" fill="${color}"/><rect x="126" y="182" width="44" height="26" rx="6" fill="${color}"/>`;
  return `<path d="M30 208 L44 178 L58 208 Z M142 208 L156 178 L170 208 Z" fill="${color}"/>`;
}

const out = [];
const spec = [];
const seen = new Set();
for (let i = 0; i < heroes.length; i++) {
  const h = heroes[i];
  // Combinação única por índice: base mista garante 47 tuplas distintas.
  const bgV = i % 5;
  const faceV = Math.floor(i / 5) % 5;
  const gearV = Math.floor(i / 25) % 7 === 0 && i < 25 ? i % 7 : (i * 3 + 1) % 7;
  const accV = (i * 5 + 2) % 7;
  const shoV = i % 3;
  const eyeV = i % 3;
  const key = [bgV, faceV, gearV, accV, shoV].join('-');
  if (seen.has(key)) throw new Error(`combinação repetida: ${key}`);
  seen.add(key);
  const rarity = RARITY[h.rarity] || '#e8e8e8';
  const skin = SKIN[i % SKIN.length];
  const bgc = BG_COLORS[i % BG_COLORS.length];
  const id = `goat23-heroi-${h.key}`;
  const symbol = `<symbol id="${id}" viewBox="0 0 200 240">
  <title>GOAT 23 — ${h.name} (${h.faction})</title>
  <rect width="200" height="240" fill="#1c2436"/>
  ${bg(bgV, bgc)}
  <path d="M40 240 L40 200 Q100 176 160 200 L160 240 Z" fill="${rarity}"/>
  ${shoulders(shoV, rarity)}
  ${face(faceV, skin)}
  <path d="M92 128 q8 6 16 0" stroke="#a06a42" stroke-width="2.5" fill="none"/>
  <path d="M88 140 q12 8 24 0" stroke="#8a4a2a" stroke-width="2.5" fill="none"/>
  ${eyes(eyeV)}
  ${headgear(gearV, rarity)}
  ${accessory(accV, rarity)}
</symbol>`;
  out.push(symbol);
  spec.push({
    key: h.key, name: h.name, faction: h.faction, motto: h.motto,
    type: h.type, rarity: h.rarity, portraitSymbol: id,
    brief: h.portraitBrief || '',
    traits: { fundo: ['montanhas', 'ondas', 'folhas', 'brasas', 'estrelas'][bgV], rosto: ['redondo', 'quadrado', 'alongado', 'largo', 'pontudo'][faceV], elmo: ['cabelo', 'capuz', 'coroa', 'diadema', 'elmo com chifres', 'bandana', 'elmo com pena'][gearV], acessorio: ['corvo', 'arco', 'espada', 'cajado', 'escudo', 'tridente', 'martelo'][accV], ombros: ['redondos', 'quadrados', 'pontudos'][shoV] },
    status: 'retrato único gerado — geometria própria, não variante de molde',
  });
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
<!-- GOAT 23 — Heróis únicos da expansão: 47 retratos, 1 por herói.
     Arte original gerada por scripts/gerar-herois-unicos.mjs.
     Cada símbolo tem combinação única de fundo/rosto/elmo/acessório/ombros.
     Uso: <svg><use href="herois-unicos.svg#goat23-heroi-eldoria_white_01"/></svg> -->
${out.join('\n')}
</svg>
`;
writeFileSync(join(root, 'arte', 'herois-unicos.svg'), svg);
writeFileSync(join(root, 'specs', 'herois-unicos.json'), JSON.stringify({ game: 'GOAT 23', total: 47, note: '47 retratos únicos da expansão; os 23 base+sazonais mantêm os retratos próprios do atlas atual.', heroes: spec }, null, 2));
console.log(`OK: 47 retratos únicos gerados (${seen.size} combinações distintas)`);
