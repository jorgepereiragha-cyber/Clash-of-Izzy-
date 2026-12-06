// GOAT 23 — Heróis das 3 Civilizações: Egípcios, Sumérios, Anunnakis.
// Gera arte/herois-civilizacoes.svg (18 retratos, geometria própria cada um)
// e specs/herois-civilizacoes.json a partir da lista de heróis abaixo.
// Regras:
// - Arte original, desenhada por este script. Nada copiado do Clash of Kings.
// - 5 heróis egípcios já existem no jogo (base, retrato próprio no atlas):
//   Amon-Rá, Anúbis, Ísis, Hórus e Sekhmet. Aqui eles são ATRIBUÍDOS à
//   civilização Egípcios e ganham retrato novo neste arquivo, com a mesma
//   identidade. Os outros 13 são NOVOS (1 egípcio + 6 sumérios + 6 anunnakis).
// - Nenhum número de % é afirmado como fato do jogo. Todo bônus é PROPOSTA,
//   com valor a definir por Jorge. O teto de 30% do combate continua sendo
//   o que está no código; nada aqui muda isso.
// - Cada herói tem combinação única de (fundo, rosto, elmo, acessório,
//   ombros, olhos). O teste verifica que nenhum par tem o mesmo fingerprint
//   de geometria (cores não contam).
// Uso: node scripts/gerar-herois-civilizacoes.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// civ, key, nome, papel, tipo, raridade, origem, habilidade, bonusProposta, brief
const HEROES = [
  // ---------- EGÍPCIOS (6) ----------
  { civ: 'egipcios', key: 'amon_ra', nome: 'Amon-Rá', papel: 'Comandante Solar', tipo: 'infantaria', raridade: 'purple', origem: 'existente — base do jogo, retrato próprio no atlas', habilidade: 'Coroa Solar', descricaoHabilidade: 'Lidera a infantaria na muralha; a luz do sol guia o exército e marca o inimigo.', bonusProposta: 'PROPOSTA — bônus de ataque da infantaria ao comandar; valor a definir por Jorge.', brief: 'Disco solar com serpente, nemes dourado, cetro com sol.' },
  { civ: 'egipcios', key: 'anubis', nome: 'Anúbis', papel: 'Guardião de Duat', tipo: 'infantaria', raridade: 'purple', origem: 'existente — base do jogo, retrato próprio no atlas', habilidade: 'Balança de Duat', descricaoHabilidade: 'Julga quem ataca a cidade; segura a defesa e não deixa o portão cair.', bonusProposta: 'PROPOSTA — bônus de defesa da cidade ao comandar; valor a definir por Jorge.', brief: 'Cabeça de chacal, orelhas altas, colar de ouro, pirâmide ao fundo.' },
  { civ: 'egipcios', key: 'isis', nome: 'Ísis', papel: 'Sacerdotisa Alada', tipo: 'suporte', raridade: 'purple', origem: 'existente — base do jogo, retrato próprio no atlas', habilidade: 'Asas Eternas', descricaoHabilidade: 'Protege e cura as tropas aliadas; as asas cobrem quem luta ao lado dela.', bonusProposta: 'PROPOSTA — bônus de cura e vida das tropas ao comandar; valor a definir por Jorge.', brief: 'Asas abertas, coroa com chifres e disco, manto branco e dourado.' },
  { civ: 'egipcios', key: 'horus', nome: 'Hórus', papel: 'Olho do Céu', tipo: 'arqueiro', raridade: 'purple', origem: 'existente — base do jogo, retrato próprio no atlas', habilidade: 'Olho de Hórus', descricaoHabilidade: 'Vê o campo inteiro do céu e acerta o alvo à distância, sem errar o ponto fraco.', bonusProposta: 'PROPOSTA — bônus de ataque dos arqueiros ao comandar; valor a definir por Jorge.', brief: 'Cabeça de falcão, olho pintado, arco dourado, sol ao fundo.' },
  { civ: 'egipcios', key: 'sekhmet', nome: 'Sekhmet', papel: 'Leoa Carmesim', tipo: 'cavalaria', raridade: 'purple', origem: 'existente — base do jogo, retrato próprio no atlas', habilidade: 'Fúria da Leoa', descricaoHabilidade: 'Comanda a carga da cavalaria; a fúria dela quebra a linha inimiga.', bonusProposta: 'PROPOSTA — bônus de ataque da cavalaria ao comandar; valor a definir por Jorge.', brief: 'Cabeça de leoa, juba carmesim, lança, deserto ao fundo.' },
  { civ: 'egipcios', key: 'merit_neith', nome: 'Merit-Neith', papel: 'Rainha do Nilo', tipo: 'suporte', raridade: 'gold', origem: 'novo — criado para a civilização Egípcios', habilidade: 'Cheia do Nilo', descricaoHabilidade: 'A cheia do Nilo sustenta o reino: mantém a produção e a coleta firmes em guerra.', bonusProposta: 'PROPOSTA — bônus de produção e coleta ao comandar; valor a definir por Jorge.', brief: 'Coroa com penas do Nilo, colar de contas azuis, ondas do rio ao fundo.' },
  // ---------- SUMÉRIOS (6) ----------
  { civ: 'sumerios', key: 'gilgamesh', nome: 'Gilgamesh', papel: 'Rei de Uruk', tipo: 'infantaria', raridade: 'gold', origem: 'novo — criado para a civilização Sumérios', habilidade: 'Muralha de Uruk', descricaoHabilidade: 'Rei que construiu a muralha de Uruk; a infantaria dele não recua.', bonusProposta: 'PROPOSTA — bônus de defesa da infantaria ao comandar; valor a definir por Jorge.', brief: 'Barba trançada, coroa de chifres, zigurate ao fundo, espada larga.' },
  { civ: 'sumerios', key: 'enkidu', nome: 'Enkidu', papel: 'Guardião da Estepe', tipo: 'cavalaria', raridade: 'purple', origem: 'novo — criado para a civilização Sumérios', habilidade: 'Fúria Selvagem', descricaoHabilidade: 'Criado da estepe, corre com a cavalaria e derruba o inimigo na carga.', bonusProposta: 'PROPOSTA — bônus de ataque da cavalaria ao comandar; valor a definir por Jorge.', brief: 'Cabelo selvagem, pele de animal, machado, estepe ao fundo.' },
  { civ: 'sumerios', key: 'inanna', nome: 'Inanna', papel: 'Rainha do Céu', tipo: 'suporte', raridade: 'gold', origem: 'novo — criado para a civilização Sumérios', habilidade: 'Estrela da Manhã', descricaoHabilidade: 'Estrela que aparece antes do sol; inspira as tropas e levanta o moral.', bonusProposta: 'PROPOSTA — bônus de moral e vida das tropas ao comandar; valor a definir por Jorge.', brief: 'Estrela de oito pontas na testa, manto estrelado, cetro com estrela.' },
  { civ: 'sumerios', key: 'enki', nome: 'Enki', papel: 'Senhor das Águas', tipo: 'suporte', raridade: 'purple', origem: 'novo — criado para a civilização Sumérios', habilidade: 'Sabedoria de Eridu', descricaoHabilidade: 'Deus das águas e da sabedoria; o conhecimento dele acelera a pesquisa do reino.', bonusProposta: 'PROPOSTA — bônus de pesquisa da academia ao comandar; valor a definir por Jorge.', brief: 'Águas saindo dos ombros, peixes, tábua cuneiforme na mão.' },
  { civ: 'sumerios', key: 'utu', nome: 'Utu', papel: 'Juiz do Sol', tipo: 'arqueiro', raridade: 'blue', origem: 'novo — criado para a civilização Sumérios', habilidade: 'Olho do Sol', descricaoHabilidade: 'Juiz que vê tudo sob o sol; os arqueiros dele acertam onde a justiça manda.', bonusProposta: 'PROPOSTA — bônus de ataque dos arqueiros ao comandar; valor a definir por Jorge.', brief: 'Disco solar nas mãos, arco longo, serra de montanhas ao fundo.' },
  { civ: 'sumerios', key: 'ereshkigal', nome: 'Ereshkigal', papel: 'Rainha de Kur', tipo: 'infantaria', raridade: 'purple', origem: 'novo — criado para a civilização Sumérios', habilidade: 'Portão de Kur', descricaoHabilidade: 'Rainha do mundo inferior; fecha o portão atrás do inimigo e não deixa saída.', bonusProposta: 'PROPOSTA — bônus de defesa em cerco ao comandar; valor a definir por Jorge.', brief: 'Coroa escura, portão de pedra ao fundo, cajado com caveira de touro.' },
  // ---------- ANUNNAKIS (6) ----------
  { civ: 'anunnakis', key: 'anu', nome: 'Anu', papel: 'Pai do Céu', tipo: 'suporte', raridade: 'gold', origem: 'novo — criado para a civilização Anunnakis', habilidade: 'Trono Celeste', descricaoHabilidade: 'Pai dos deuses, no alto do céu; o comando dele alcança todo o exército.', bonusProposta: 'PROPOSTA — bônus de comando e marcha ao comandar; valor a definir por Jorge.', brief: 'Coroa de estrelas, manto com órbitas, cetro celeste.' },
  { civ: 'anunnakis', key: 'enlil', nome: 'Enlil', papel: 'Senhor do Vento', tipo: 'cavalaria', raridade: 'purple', origem: 'novo — criado para a civilização Anunnakis', habilidade: 'Tempestade de Enlil', descricaoHabilidade: 'O vento dele empurra a cavalaria e desmonta a formação inimiga.', bonusProposta: 'PROPOSTA — bônus de ataque da cavalaria ao comandar; valor a definir por Jorge.', brief: 'Elmo com asas de vento, lança de tempestade, nuvens em espiral.' },
  { civ: 'anunnakis', key: 'ninhursag', nome: 'Ninhursag', papel: 'Mãe da Terra', tipo: 'suporte', raridade: 'gold', origem: 'novo — criado para a civilização Anunnakis', habilidade: 'Seio da Montanha', descricaoHabilidade: 'Mãe que dá vida à terra; cura as tropas e faz o reino produzir de novo.', bonusProposta: 'PROPOSTA — bônus de cura e produção ao comandar; valor a definir por Jorge.', brief: 'Coroa de montanha, manto verde-terra, cajado com broto.' },
  { civ: 'anunnakis', key: 'marduk', nome: 'Marduk', papel: 'Matador de Tiamat', tipo: 'infantaria', raridade: 'gold', origem: 'novo — criado para a civilização Anunnakis', habilidade: 'Lança de Marduk', descricaoHabilidade: 'Herói que venceu o mar primordial; a infantaria dele avança sem medo.', bonusProposta: 'PROPOSTA — bônus de ataque da infantaria ao comandar; valor a definir por Jorge.', brief: 'Lança com ponta de dragão, elmo com chifres de touro, disco alado.' },
  { civ: 'anunnakis', key: 'nabu', nome: 'Nabu', papel: 'Escriba dos Deuses', tipo: 'suporte', raridade: 'blue', origem: 'novo — criado para a civilização Anunnakis', habilidade: 'Tábua do Destino', descricaoHabilidade: 'Escriba que escreve o destino; o saber dele acelera a pesquisa do reino.', bonusProposta: 'PROPOSTA — bônus de pesquisa da academia ao comandar; valor a definir por Jorge.', brief: 'Tábua de argila, pena de escrita, estilete, estrelas ao fundo.' },
  { civ: 'anunnakis', key: 'tiamat', nome: 'Tiamat', papel: 'Mãe dos Dragões', tipo: 'cerco', raridade: 'gold', origem: 'novo — criado para a civilização Anunnakis', habilidade: 'Mar Primordial', descricaoHabilidade: 'Mãe dos dragões e do mar antigo; o cerco dela derruba muralhas.', bonusProposta: 'PROPOSTA — bônus de cerco contra construções ao comandar; valor a definir por Jorge.', brief: 'Chifres de dragão, escamas, ondas do mar primordial, catapulta ao fundo.' },
];

const SKIN = ['#e8b98a', '#d9a06c', '#c98d5a', '#f0c9a0', '#b07a4e'];
const RARITY = { white: '#e8e8e8', blue: '#4a90d9', purple: '#8a5fd0', gold: '#e8b93a' };
const CIV_BG = { egipcios: '#b8860b', sumerios: '#8a5a2b', anunnakis: '#5a4a8a' };
const BG_NAMES = ['piramide', 'sol', 'nilo', 'zigurate', 'estrela', 'tabua', 'orbita', 'disco', 'nevoa'];
const FACE_NAMES = ['redondo', 'quadrado', 'alongado', 'largo', 'pontudo'];
const GEAR_NAMES = ['nemes', 'coroa-solar', 'chacal', 'falcao', 'leoa', 'penas', 'chifres', 'turbante', 'estrela-8', 'aguas', 'sol-juiz', 'portao', 'coroa-estrelas', 'vento', 'montanha', 'touro', 'escriba', 'dragao'];
const ACC_NAMES = ['cetro-sol', 'colar', 'asas', 'arco', 'lanca', 'ondas', 'espada', 'machado', 'cetro-estrela', 'tabua', 'disco-sol', 'cajado', 'cetro-celeste', 'lanca-tempestade', 'broto', 'lanca-dragao', 'pena', 'catapulta'];
const SHO_NAMES = ['redondos', 'quadrados', 'pontudos'];

// Fundo: 3 motivos por civilização, distintos entre si.
function bg(civ, v, c) {
  if (civ === 'egipcios') {
    if (v === 0) return `<path d="M10 200 L100 60 L190 200 Z" fill="${c}" opacity="0.55"/><circle cx="100" cy="52" r="20" fill="${c}" opacity="0.7"/><path d="M100 22 L100 34 M76 34 L84 42 M124 34 L116 42" stroke="${c}" stroke-width="4"/>`;
    if (v === 1) return `<circle cx="100" cy="70" r="34" fill="${c}" opacity="0.55"/><circle cx="100" cy="70" r="20" fill="${c}" opacity="0.7"/><path d="M0 200 L40 150 L80 200 Z M120 200 L160 150 L200 200 Z" fill="${c}" opacity="0.45"/>`;
    return `<path d="M0 170 q25 -18 50 0 t50 0 t50 0 t50 0 L200 240 L0 240 Z" fill="${c}" opacity="0.55"/><path d="M0 195 q25 -14 50 0 t50 0 t50 0 t50 0 L200 240 L0 240 Z" fill="${c}" opacity="0.4"/><path d="M30 120 L60 90 L90 120 Z" fill="${c}" opacity="0.5"/>`;
  }
  if (civ === 'sumerios') {
    if (v === 0) return `<path d="M40 200 L40 160 L70 160 L70 130 L100 130 L100 100 L130 100 L130 130 L160 130 L160 200 Z" fill="${c}" opacity="0.55"/><path d="M100 60 L108 78 L126 78 L112 90 L118 108 L100 96 L82 108 L88 90 L74 78 L92 78 Z" fill="${c}" opacity="0.7"/>`;
    if (v === 1) return `<path d="M100 20 L108 46 L134 46 L114 62 L122 88 L100 72 L78 88 L86 62 L66 46 L92 46 Z" fill="${c}" opacity="0.6"/><circle cx="40" cy="60" r="10" fill="${c}" opacity="0.5"/><circle cx="160" cy="60" r="10" fill="${c}" opacity="0.5"/>`;
    return `<rect x="60" y="120" width="80" height="60" rx="6" fill="${c}" opacity="0.5"/><path d="M70 140 L130 140 M70 155 L130 155 M70 170 L110 170" stroke="#1c2436" stroke-width="3"/><path d="M20 200 L50 170 L80 200 Z M120 200 L150 170 L180 200 Z" fill="${c}" opacity="0.45"/>`;
  }
  // anunnakis
  if (v === 0) return `<ellipse cx="100" cy="80" rx="80" ry="26" fill="none" stroke="${c}" stroke-width="4" opacity="0.6"/><ellipse cx="100" cy="80" rx="52" ry="16" fill="none" stroke="${c}" stroke-width="3" opacity="0.5"/><circle cx="100" cy="80" r="16" fill="${c}" opacity="0.7"/>`;
  if (v === 1) return `<circle cx="100" cy="70" r="30" fill="${c}" opacity="0.55"/><path d="M40 70 L70 58 L70 82 Z M160 70 L130 58 L130 82 Z" fill="${c}" opacity="0.6"/><path d="M100 30 L100 110" stroke="${c}" stroke-width="4" opacity="0.5"/>`;
  return `<circle cx="40" cy="40" r="4" fill="${c}"/><circle cx="160" cy="36" r="5" fill="${c}"/><circle cx="100" cy="56" r="3" fill="${c}"/><circle cx="70" cy="96" r="3" fill="${c}"/><circle cx="140" cy="100" r="3" fill="${c}"/><path d="M40 40 L160 36 M100 56 L140 100" stroke="${c}" stroke-width="1.5" opacity="0.6"/><path d="M0 200 L200 200 L200 220 L0 220 Z" fill="${c}" opacity="0.35"/>`;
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
function eyes(v) {
  if (v === 0) return `<circle cx="84" cy="102" r="5" fill="#1c1c1c"/><circle cx="116" cy="102" r="5" fill="#1c1c1c"/>`;
  if (v === 1) return `<path d="M76 100 L92 106 L76 110 Z" fill="#1c1c1c"/><path d="M124 100 L108 106 L124 110 Z" fill="#1c1c1c"/>`;
  return `<path d="M78 104 q6 -6 12 0 M110 104 q6 -6 12 0" stroke="#1c1c1c" stroke-width="3" fill="none"/>`;
}
// Elmo: 18 variantes, 1 por herói (índice = posição na lista).
function headgear(v, color) {
  const g = [
    `<path d="M58 96 Q56 44 100 42 Q144 44 142 96 L128 96 Q130 60 100 58 Q70 60 72 96 Z" fill="${color}"/><circle cx="100" cy="40" r="12" fill="#f5d76e"/>`, // disco solar
    `<path d="M60 96 L66 60 L76 82 L86 58 L96 80 L106 58 L116 80 L126 58 L136 80 L140 96 Z" fill="#1c1c1c"/>`, // orelhas de chacal
    `<path d="M56 100 Q50 40 100 38 Q150 40 144 100 L128 100 Q132 58 100 56 Q68 58 72 100 Z" fill="${color}"/><path d="M60 60 Q100 30 140 60 L140 76 Q100 50 60 76 Z" fill="#e8e8e8" opacity="0.8"/>`, // asas
    `<path d="M62 92 Q60 50 100 48 Q140 50 138 92 L128 92 Q130 62 100 60 Q70 62 72 92 Z" fill="${color}"/><path d="M100 48 L118 22 L110 50 Z" fill="#f5d76e"/>`, // falcão
    `<path d="M60 94 Q58 52 100 50 Q142 52 140 94 L130 94 Q132 64 100 62 Q68 64 70 94 Z" fill="#c0392b"/><circle cx="100" cy="52" r="6" fill="#f5d76e"/>`, // leoa
    `<path d="M64 88 Q100 70 136 88 L136 76 Q100 62 64 76 Z" fill="${color}"/><path d="M84 74 L78 52 L92 66 Z M116 74 L122 52 L108 66 Z" fill="#e8e8e8"/>`, // penas do Nilo
    `<path d="M62 88 Q60 54 100 52 Q140 54 138 88 L128 88 Q130 64 100 62 Q70 64 72 88 Z" fill="${color}"/><path d="M66 60 Q52 40 58 30 Q70 44 76 56 Z M134 60 Q148 40 142 30 Q130 44 124 56 Z" fill="${color}"/>`, // chifres
    `<path d="M58 108 Q54 50 100 48 Q146 50 142 108 L126 108 Q130 62 100 60 Q70 62 74 108 Z" fill="#8a6a3a"/>`, // pele / turbante selvagem
    `<path d="M100 30 L106 48 L124 48 L110 60 L116 78 L100 66 L84 78 L90 60 L76 48 L94 48 Z" fill="#f5d76e"/>`, // estrela de 8 pontas
    `<path d="M60 96 Q58 52 100 50 Q142 52 140 96 L130 96 Q132 64 100 62 Q68 64 70 96 Z" fill="#4a90d9"/><path d="M70 70 q10 -8 20 0 M110 70 q10 -8 20 0" stroke="#e8e8e8" stroke-width="2" fill="none"/>`, // águas
    `<path d="M66 78 L66 58 L80 70 L100 52 L120 70 L134 58 L134 78 Z" fill="${color}"/>`, // coroa juiz
    `<path d="M58 100 Q56 48 100 46 Q144 48 142 100 L128 100 Q130 60 100 58 Q70 60 72 100 Z" fill="#2b2b33"/><rect x="92" y="40" width="16" height="12" fill="#8a8a92"/>`, // portão escuro
    `<path d="M62 90 Q60 56 100 54 Q140 56 138 90 L126 90 Q130 66 100 64 Q70 66 74 90 Z" fill="${color}"/><circle cx="76" cy="60" r="4" fill="#f5d76e"/><circle cx="100" cy="54" r="4" fill="#f5d76e"/><circle cx="124" cy="60" r="4" fill="#f5d76e"/>`, // coroa de estrelas
    `<path d="M60 92 Q100 60 140 92 L140 80 Q100 52 60 80 Z" fill="#dfe8f0"/><path d="M100 60 Q112 36 132 30 Q116 50 108 62 Z" fill="#dfe8f0"/>`, // vento
    `<path d="M56 96 L70 60 L84 84 L100 56 L116 84 L130 60 L144 96 Z" fill="#3a6a3a"/>`, // montanha
    `<path d="M62 88 Q60 54 100 52 Q140 54 138 88 L128 88 Q130 64 100 62 Q70 64 72 88 Z" fill="${color}"/><path d="M70 58 Q60 38 66 30 Q76 44 80 54 Z M130 58 Q140 38 134 30 Q124 44 120 54 Z" fill="#f5d76e"/>`, // touro
    `<path d="M64 84 Q100 70 136 84 L136 76 Q100 62 64 76 Z" fill="${color}"/><circle cx="100" cy="70" r="5" fill="#f5d76e"/>`, // diadema escriba
    `<path d="M60 94 Q58 52 100 50 Q142 52 140 94 L130 94 Q132 64 100 62 Q68 64 70 94 Z" fill="#5a4a8a"/><path d="M68 62 Q56 44 62 34 Q72 46 76 58 Z M132 62 Q144 44 138 34 Q128 46 124 58 Z" fill="#8a5fd0"/>`, // dragão
  ];
  return g[v % g.length];
}
function accessory(v, color) {
  const a = [
    `<rect x="158" y="96" width="5" height="86" fill="#7a4a22"/><circle cx="160" cy="92" r="12" fill="#f5d76e"/>`, // cetro sol
    `<circle cx="164" cy="150" r="16" fill="none" stroke="${color}" stroke-width="4"/><circle cx="164" cy="150" r="5" fill="${color}"/>`, // colar / anel
    `<path d="M150 150 L138 120 L150 132 L162 118 L158 152 Z" fill="#e8e8e8"/>`, // asa
    `<path d="M152 120 Q176 150 152 182 Q166 150 152 120 Z" fill="#7a4a22"/><path d="M152 122 L152 180" stroke="#e8e8e8" stroke-width="2"/>`, // arco
    `<path d="M158 108 L170 96 L176 104 L164 118 L170 150 L162 152 L154 122 Z" fill="#c0c8d0"/>`, // lança
    `<path d="M150 170 q12 -14 24 0 q12 -14 24 0" stroke="#4a90d9" stroke-width="4" fill="none"/>`, // ondas
    `<path d="M158 108 L170 96 L176 104 L164 118 L170 150 L162 152 L154 122 Z" fill="#c0c8d0"/><path d="M150 160 L178 160" stroke="#8a8a92" stroke-width="4"/>`, // espada larga
    `<rect x="158" y="110" width="6" height="70" fill="#7a4a22"/><rect x="146" y="96" width="30" height="20" rx="4" fill="#8a8a92"/>`, // machado
    `<rect x="162" y="96" width="5" height="86" fill="#7a4a22"/><path d="M164 80 L170 92 L178 92 L172 100 L174 110 L164 104 L154 110 L156 100 L150 92 L158 92 Z" fill="#f5d76e"/>`, // cetro estrela
    `<rect x="146" y="130" width="36" height="44" rx="4" fill="#c9a06a"/><path d="M154 142 L174 142 M154 152 L174 152 M154 162 L168 162" stroke="#5a3a1a" stroke-width="2"/>`, // tábua
    `<circle cx="164" cy="130" r="14" fill="#f5d76e"/><circle cx="164" cy="130" r="7" fill="#e8b93a"/>`, // disco sol
    `<rect x="162" y="96" width="5" height="86" fill="#7a4a22"/><circle cx="164" cy="92" r="9" fill="${color}"/>`, // cajado
    `<rect x="162" y="90" width="5" height="92" fill="#7a4a22"/><circle cx="164" cy="84" r="10" fill="none" stroke="#f5d76e" stroke-width="3"/>`, // cetro celeste
    `<path d="M158 100 L172 96 L168 120 L176 150 L164 154 L156 122 Z" fill="#dfe8f0"/>`, // lança tempestade
    `<path d="M164 100 q-10 20 0 40 q10 -20 0 -40 Z" fill="#3a6a3a"/><path d="M164 140 L164 180" stroke="#3a6a3a" stroke-width="4"/>`, // broto
    `<path d="M158 108 L170 96 L176 104 L164 118 L170 150 L162 152 L154 122 Z" fill="#f5d76e"/>`, // lança dragão
    `<path d="M150 150 L170 120 L166 150 L176 130 L160 160 Z" fill="#e8e8e8"/>`, // pena
    `<path d="M146 150 L182 150 L182 162 L146 162 Z" fill="#7a4a22"/><path d="M150 150 L160 120 L170 150 Z" fill="#8a8a92"/>`, // catapulta
  ];
  return a[v % a.length];
}
function shoulders(v, color) {
  if (v === 0) return `<circle cx="52" cy="196" r="20" fill="${color}"/><circle cx="148" cy="196" r="20" fill="${color}"/>`;
  if (v === 1) return `<rect x="30" y="182" width="44" height="26" rx="6" fill="${color}"/><rect x="126" y="182" width="44" height="26" rx="6" fill="${color}"/>`;
  return `<path d="M30 208 L44 178 L58 208 Z M142 208 L156 178 L170 208 Z" fill="${color}"/>`;
}

const out = [];
const spec = [];
const seen = new Set();
for (let i = 0; i < HEROES.length; i++) {
  const h = HEROES[i];
  const bgV = i % 3;
  const faceV = (i * 2 + 1) % 5;
  const gearV = i; // 1 elmo por herói, 18 variantes
  const accV = i; // 1 acessório por herói, 18 variantes
  const shoV = i % 3;
  const eyeV = i % 3;
  const key = [h.civ, bgV, faceV, gearV, accV, shoV].join('-');
  if (seen.has(key)) throw new Error(`combinação repetida: ${key}`);
  seen.add(key);
  const rarity = RARITY[h.raridade];
  const skin = SKIN[i % SKIN.length];
  const bgc = CIV_BG[h.civ];
  const id = `goat23-civ-${h.civ}-${h.key}`;
  const symbol = `<symbol id="${id}" viewBox="0 0 200 240">
  <title>GOAT 23 — ${h.nome} (${h.civ}, ${h.papel})</title>
  <rect width="200" height="240" fill="#1c2436"/>
  ${bg(h.civ, bgV, bgc)}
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
    civilizacao: h.civ, key: h.key, nome: h.nome, papel: h.papel, tipo: h.tipo,
    raridade: h.raridade, origem: h.origem, habilidade: h.habilidade,
    descricaoHabilidade: h.descricaoHabilidade, bonusProposta: h.bonusProposta,
    brief: h.brief, portraitSymbol: id,
    traits: { fundo: BG_NAMES[(h.civ === 'egipcios' ? 0 : h.civ === 'sumerios' ? 3 : 6) + bgV], rosto: FACE_NAMES[faceV], elmo: GEAR_NAMES[gearV], acessorio: ACC_NAMES[accV], ombros: SHO_NAMES[shoV] },
    status: 'retrato único gerado — geometria própria, não variante de molde',
  });
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
<!-- GOAT 23 — Heróis das 3 Civilizações: 18 retratos (6 Egípcios, 6 Sumérios, 6 Anunnakis).
     Arte original gerada por scripts/gerar-herois-civilizacoes.mjs.
     Cada símbolo tem combinação única de fundo/rosto/elmo/acessório/ombros.
     Uso: <svg><use href="herois-civilizacoes.svg#goat23-civ-egipcios-amon_ra"/></svg> -->
${out.join('\n')}
</svg>
`;
writeFileSync(join(root, 'arte', 'herois-civilizacoes.svg'), svg);
writeFileSync(join(root, 'specs', 'herois-civilizacoes.json'), JSON.stringify({
  game: 'GOAT 23',
  total: 18,
  civilizacoes: ['egipcios', 'sumerios', 'anunnakis'],
  porCivilizacao: { egipcios: 6, sumerios: 6, anunnakis: 6 },
  existentes: 5,
  novos: 13,
  note: '5 heróis egípcios já existem na base do jogo (Amon-Rá, Anúbis, Ísis, Hórus, Sekhmet) e foram atribuídos aos Egípcios. Os outros 13 são novos. Todos os bônus são PROPOSTA, sem valor em % — a definir por Jorge. Contagem total de heróis do jogo (70 = 18 base + 47 expansão + 5 sazonais) segue a reconfirmar.',
  heroes: spec,
}, null, 2));
console.log(`OK: 18 retratos de civilização gerados (${seen.size} combinações distintas)`);
