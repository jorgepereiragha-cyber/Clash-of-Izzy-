import { EXPANSION_HERO_TEMPLATES } from "./hero-expansion.js";
import { HERO_IDENTITIES } from "./hero-identities.js";
const HERO_TEMPLATES = Object.freeze({
  soldado_basico:{name:"Darian Ferrovale",title:"Sentinela do Primeiro Muro",rarity:"white",type:"infantaria",portrait:"guard",portrait_webp:"/assets/art/heroes/izzy-darian-ferrovale.webp",stats:{hp:500,attack:80,defense:60,speed:30},skill:"Golpe Rápido",skillDesc:"Ataque básico simples",skillPower:1.2},
  arqueiro_comum:{name:"Lyria Falcobruma",title:"Batedora de Folhavento",rarity:"white",type:"arqueiro",portrait:"archer",portrait_webp:"/assets/art/heroes/izzy-lyria-falcobruma.webp",stats:{hp:400,attack:100,defense:40,speed:45},skill:"Flecha Simples",skillDesc:"Disparo básico",skillPower:1.3},
  cavaleiro_iniciante:{name:"Torven Galopardo",title:"Escudeiro da Aurora",rarity:"white",type:"cavalaria",portrait:"knight",portrait_webp:"/assets/art/heroes/izzy-torven-galopardo.webp",stats:{hp:600,attack:90,defense:70,speed:50},skill:"Investida",skillDesc:"Carga básica",skillPower:1.4},
  curandeiro_aldeia:{name:"Elara Ervalume",title:"Curadora do Vale Azul",rarity:"white",type:"suporte",portrait:"healer",portrait_webp:"/assets/art/heroes/izzy-elara-ervalume.webp",stats:{hp:450,attack:50,defense:50,speed:35},skill:"Cura Menor",skillDesc:"Restaura pouca vida",skillPower:1.1},
  capitao_espada:{name:"Rovan Brasaferro",title:"Capitão do Bastião",rarity:"blue",type:"infantaria",portrait:"commander",portrait_webp:"/assets/art/heroes/izzy-rovan-brasaferro.webp",portrait_video:"/assets/art/heroes/izzy-rovan-brasaferro-animado.mp4",stats:{hp:1200,attack:180,defense:140,speed:40},skill:"Corte Devastador",skillDesc:"Ataque poderoso em área",skillPower:2},
  mestre_arco:{name:"Serin Longavento",title:"Olho do Carvalho",rarity:"blue",type:"arqueiro",portrait:"master-archer",portrait_webp:"/assets/art/heroes/izzy-serin-longavento.webp",stats:{hp:900,attack:220,defense:80,speed:60},skill:"Chuva de Flechas",skillDesc:"Múltiplos disparos",skillPower:2.2},
  cavaleiro_dragao:{name:"Veyron Escamaforte",title:"Guardião da Brasa Alta",rarity:"blue",type:"cavalaria",portrait:"dragon-knight",portrait_webp:"/assets/art/heroes/izzy-veyron-escamaforte.webp",stats:{hp:1400,attack:200,defense:160,speed:70},skill:"Sopro de Fogo",skillDesc:"Ataque flamejante",skillPower:2.5},
  sacerdotisa_luar:{name:"Maelis Pratalua",title:"Oráculo das Marés",rarity:"blue",type:"suporte",portrait:"moon-priestess",portrait_webp:"/assets/art/heroes/izzy-maelis-pratalua.webp",stats:{hp:1000,attack:120,defense:100,speed:50},skill:"Cura Lunar",skillDesc:"Cura poderosa em área",skillPower:1.8},
  rei_artur:{name:"Arthelion de Aurendal",title:"Soberano das Sete Lâminas",rarity:"purple",type:"infantaria",portrait:"arthur",portrait_webp:"/assets/art/heroes/izzy-arthelion-aurendal.webp",stats:{hp:3500,attack:500,defense:400,speed:55},skill:"Lâmina do Juramento",skillDesc:"Lâmina ancestral de Aurendal causa dano massivo",skillPower:4.5},
  merlin_arquimago:{name:"Meridran Astrolume",title:"Arquiteto dos Arcanos",rarity:"purple",type:"suporte",portrait:"mage",portrait_webp:"/assets/art/heroes/izzy-meridran-astrolume.webp",stats:{hp:2800,attack:650,defense:250,speed:65},skill:"Meteoro Ancestral",skillDesc:"Invoca destruição dos céus",skillPower:5},
  joana_darc:{name:"Serah Valen",title:"Sentinela da Chama Viva",rarity:"purple",type:"infantaria",portrait:"valkyrie",portrait_webp:"/assets/art/heroes/izzy-serah-valen.webp",stats:{hp:4000,attack:450,defense:550,speed:60},skill:"Fé Divina",skillDesc:"Proteção sagrada absoluta",skillPower:4},
  genghis_khan:{name:"Kharzun Ventobravo",title:"Senhor das Mil Selas",rarity:"purple",type:"cavalaria",portrait:"raider",portrait_webp:"/assets/art/heroes/izzy-kharzun-ventobravo.webp",stats:{hp:3200,attack:600,defense:300,speed:85},skill:"Horda Mongol",skillDesc:"Convoca exército de cavalaria",skillPower:4.8},
  kael_sunwarden:{name:"Kael",title:"Guardião do Sol",rarity:"blue",type:"infantaria",portrait:"kael",portrait_webp:"/assets/art/heroes/izzy-kael.webp",stats:{hp:1400,attack:250,defense:180,speed:64},skill:"Lâmina Solar",skillDesc:"Golpe de luz que fortalece a linha de frente",skillPower:2.1},
  amun_ra_solar:{name:"Amon-Rá",title:"Soberano do Disco Solar",rarity:"purple",type:"infantaria",portrait:"amun-ra",portrait_webp:"/assets/art/heroes/izzy-amon-ra.webp",theme:"egypt",aura:"solar",stats:{hp:4100,attack:640,defense:430,speed:62},skill:"Presença do Meio-Dia",skillDesc:"Passivo de comandante: amplia o poder ofensivo da formação",skillPower:4.7},
  anubis_duat:{name:"Anúbis",title:"Guardião das Balanças do Duat",rarity:"purple",type:"infantaria",portrait:"anubis",art:"/assets/art/heroes/izzy-anubis.webp",theme:"egypt",aura:"duat",stats:{hp:4700,attack:430,defense:650,speed:50},skill:"Vigília do Duat",skillDesc:"Passivo de comandante: reforça a resistência da linha de frente",skillPower:4.5},
  isis_eternal_wings:{name:"Ísis",title:"Senhora das Asas Eternas",rarity:"purple",type:"suporte",portrait:"isis",art:"/assets/art/heroes/izzy-isis.webp",theme:"egypt",aura:"wings",stats:{hp:4300,attack:520,defense:560,speed:60},skill:"Manto de Ísis",skillDesc:"Passivo de comandante: fortalece a proteção e a sobrevivência do exército",skillPower:4.6},
  horus_eternal_eye:{name:"Hórus",title:"Olho da Eternidade",rarity:"purple",type:"arqueiro",portrait:"horus",art:"/assets/art/heroes/izzy-horus.webp",theme:"egypt",aura:"falcon",stats:{hp:3900,attack:700,defense:420,speed:70},skill:"Olho Celeste",skillDesc:"Passivo de comandante: favorece o ataque preciso e os golpes críticos",skillPower:4.8},
  sekhmet_crimson_lioness:{name:"Sekhmet",title:"A Leoa Carmesim",rarity:"purple",type:"cavalaria",portrait:"sekhmet",portrait_webp:"/assets/art/heroes/izzy-sekhmet.webp",theme:"egypt",aura:"crimson",stats:{hp:4500,attack:690,defense:450,speed:76},skill:"Fúria da Leoa",skillDesc:"Passivo de comandante: intensifica o ataque de choque",skillPower:4.9},
  anu:{name:"Anu",title:"Pai do Céu",rarity:"gold",type:"suporte",pantheon:"sumerio" ,anunnaki:true ,portrait:"anu",art:"/assets/art/heroes/izzy-anu.webp",stats:{hp:3800,attack:480,defense:420,speed:50},skill:"Decreto Celeste",skillDesc:"O decreto do céu fortalece todos os aliados",skillPower:4.6,status:"design"},
  enlil:{name:"Enlil",title:"Senhor do Vento e da Tempestade",rarity:"gold",type:"dano",pantheon:"sumerio" ,anunnaki:true ,portrait:"enlil",art:"/assets/art/heroes/izzy-enlil.webp",stats:{hp:3400,attack:680,defense:320,speed:60},skill:"Tempestade de Enlil",skillDesc:"A tempestade arrasa a linha inimiga",skillPower:5.0,status:"design"},
  enki:{name:"Enki",title:"Senhor das Águas e da Sabedoria",rarity:"purple",type:"suporte",pantheon:"sumerio" ,anunnaki:true ,portrait:"enki",art:"/assets/art/heroes/izzy-enki.webp",stats:{hp:3000,attack:620,defense:280,speed:70},skill:"Corrente da Sabedoria",skillDesc:"As águas curam os aliados e revelam as fraquezas do inimigo",skillPower:4.7,status:"design"},
  inanna:{name:"Inanna",title:"Rainha do Céu e da Guerra",rarity:"gold",type:"dano",pantheon:"sumerio" ,anunnaki:true ,portrait:"inanna",art:"/assets/art/heroes/izzy-inanna.webp",stats:{hp:3200,attack:700,defense:300,speed:80},skill:"Fúria de Inanna",skillDesc:"A ira da rainha cai sobre o inimigo",skillPower:5.2,status:"design"},
  gilgamesh:{name:"Gilgamesh",title:"Rei de Uruk, Dois Terços Divino",rarity:"purple",type:"tanque",pantheon:"sumerio" ,anunnaki:false ,portrait:"gilgamesh",art:"/assets/art/heroes/izzy-gilgamesh.webp",stats:{hp:4200,attack:560,defense:480,speed:55},skill:"Muralha de Uruk",skillDesc:"O rei ergue a muralha de Uruk diante do exército",skillPower:4.4,status:"design"},
  ra:{name:"Rá",title:"Senhor do Sol",rarity:"gold",type:"dano",pantheon:"egipcio" ,portrait:"ra",art:"/assets/art/heroes/izzy-ra.webp",stats:{hp:3400,attack:720,defense:300,speed:60},skill:"Disco Solar",skillDesc:"O sol queima todos os inimigos",skillPower:5.3,status:"design"},
  bastet:{name:"Bastet",title:"Protetora do Lar",rarity:"blue",type:"suporte",pantheon:"egipcio" ,portrait:"bastet",art:"/assets/art/heroes/izzy-bastet.webp",stats:{hp:2600,attack:640,defense:240,speed:90},skill:"Garras da Deusa-Gata",skillDesc:"Golpe rápido e silencioso",skillPower:4.2,status:"design"},
  zeus:{name:"Zeus",title:"Pai dos Deuses",rarity:"gold",type:"dano",pantheon:"grego" ,portrait:"zeus",art:"/assets/art/heroes/izzy-zeus.webp",stats:{hp:3600,attack:740,defense:340,speed:62},skill:"Raio de Zeus",skillDesc:"O raio do Olimpo cai sobre o inimigo",skillPower:5.4,status:"design"},
  atena:{name:"Atena",title:"Deusa da Estratégia",rarity:"gold",type:"tanque",pantheon:"grego" ,portrait:"atena",art:"/assets/art/heroes/izzy-atena.webp",stats:{hp:3800,attack:580,defense:520,speed:58},skill:"Égide de Atena",skillDesc:"A égide protege todo o exército",skillPower:4.6,status:"design"},
  ares:{name:"Ares",title:"Deus da Guerra",rarity:"purple",type:"dano",pantheon:"grego" ,portrait:"ares",art:"/assets/art/heroes/izzy-ares.webp",stats:{hp:3600,attack:710,defense:360,speed:68},skill:"Fúria de Ares",skillDesc:"A guerra em sua forma mais pura",skillPower:5.0,status:"design"},
  apolo:{name:"Apolo",title:"Arqueiro do Sol",rarity:"purple",type:"dano",pantheon:"grego" ,portrait:"apolo",art:"/assets/art/heroes/izzy-apolo.webp",stats:{hp:2800,attack:700,defense:240,speed:78},skill:"Flecha Solar",skillDesc:"Uma flecha de luz atravessa o campo",skillPower:4.9,status:"design"},
  hades:{name:"Hades",title:"Senhor do Submundo",rarity:"gold",type:"cerco",pantheon:"grego" ,portrait:"hades",art:"/assets/art/heroes/izzy-hades.webp",stats:{hp:3900,attack:640,defense:440,speed:48},skill:"Portões do Submundo",skillDesc:"Os portões se abrem e o exército morto marcha",skillPower:5.0,status:"design"},
  ...EXPANSION_HERO_TEMPLATES
});

const HERO_RARITY = Object.freeze({
  white:{label:"Branco · Comum",fragments:5,maxLevel:30,maxStars:5},
  blue:{label:"Azul · Raro",fragments:15,maxLevel:50,maxStars:6},
  purple:{label:"Roxo · Épico",fragments:40,maxLevel:70,maxStars:7},
  gold:{label:"Dourado · Lendário",fragments:65,maxLevel:90,maxStars:8}
});
const HERO_STAR_COST = Object.freeze({2:10,3:20,4:40,5:80,6:150,7:300,8:600});
export const HERO_EVOLUTION = Object.freeze({
  soldado_basico:{growth:{hp:0.0262,attack:0.0211,defense:0.0199,speed:0.0112},star:{hp:0.0805,attack:0.0825,defense:0.0838,speed:0.0463},milestone:{stars:3,name:"Despertar: Golpe Rápido",effect:"A infantaria aliada ganha +2.1% de defesa enquanto Darian Ferrovale estiver em campo."}},
  arqueiro_comum:{growth:{hp:0.025,attack:0.0227,defense:0.0188,speed:0.0117},star:{hp:0.0736,attack:0.0783,defense:0.0762,speed:0.0601},milestone:{stars:3,name:"Despertar: Flecha Simples",effect:"Os arqueiros aliados ganham +3.2% de chance crítica sob o comando de Lyria Falcobruma."}},
  cavaleiro_iniciante:{growth:{hp:0.0263,attack:0.0209,defense:0.0199,speed:0.0115},star:{hp:0.0878,attack:0.0913,defense:0.0768,speed:0.054},milestone:{stars:3,name:"Despertar: Investida",effect:"A cavalaria aliada ganha +2.7% de ataque nas marchas lideradas por Torven Galopardo."}},
  curandeiro_aldeia:{growth:{hp:0.0273,attack:0.0199,defense:0.0198,speed:0.0117},star:{hp:0.0819,attack:0.0804,defense:0.087,speed:0.0658},milestone:{stars:3,name:"Despertar: Cura Menor",effect:"Elara Ervalume restaura 3.1% da vida máxima dos aliados no início de cada batalha."}},
  capitao_espada:{growth:{hp:0.0297,attack:0.023,defense:0.0219,speed:0.0117},star:{hp:0.0963,attack:0.0954,defense:0.0934,speed:0.077},milestone:{stars:3,name:"Despertar: Corte Devastador",effect:"A infantaria aliada ganha +5% de defesa enquanto Rovan Brasaferro estiver em campo."}},
  mestre_arco:{growth:{hp:0.0283,attack:0.0253,defense:0.0204,speed:0.0123},star:{hp:0.0948,attack:0.0931,defense:0.1059,speed:0.0867},milestone:{stars:3,name:"Despertar: Chuva de Flechas",effect:"Os arqueiros aliados ganham +6.4% de chance crítica sob o comando de Serin Longavento."}},
  cavaleiro_dragao:{growth:{hp:0.0295,attack:0.0231,defense:0.0219,speed:0.012},star:{hp:0.1165,attack:0.1048,defense:0.0898,speed:0.0664},milestone:{stars:3,name:"Despertar: Sopro de Fogo",effect:"A cavalaria aliada ganha +5.2% de ataque nas marchas lideradas por Veyron Escamaforte."}},
  sacerdotisa_luar:{growth:{hp:0.0305,attack:0.0224,defense:0.0217,speed:0.0123},star:{hp:0.1111,attack:0.1086,defense:0.1056,speed:0.0838},milestone:{stars:3,name:"Despertar: Cura Lunar",effect:"Maelis Pratalua restaura 4.9% da vida máxima dos aliados no início de cada batalha."}},
  rei_artur:{growth:{hp:0.0327,attack:0.0251,defense:0.024,speed:0.0127},star:{hp:0.1227,attack:0.1256,defense:0.136,speed:0.0827},milestone:{stars:4,name:"Despertar: Lâmina do Juramento",effect:"A infantaria aliada ganha +9.5% de defesa enquanto Arthelion de Aurendal estiver em campo."}},
  merlin_arquimago:{growth:{hp:0.0316,attack:0.0278,defense:0.0225,speed:0.0128},star:{hp:0.1255,attack:0.1111,defense:0.1306,speed:0.1047},milestone:{stars:4,name:"Despertar: Meteoro Ancestral",effect:"Meridran Astrolume restaura 14.7% da vida máxima dos aliados no início de cada batalha."}},
  joana_darc:{growth:{hp:0.0329,attack:0.024,defense:0.0249,speed:0.0126},star:{hp:0.1188,attack:0.112,defense:0.1283,speed:0.0848},milestone:{stars:4,name:"Despertar: Fé Divina",effect:"A infantaria aliada ganha +8.9% de defesa enquanto Serah Valen estiver em campo."}},
  genghis_khan:{growth:{hp:0.0322,attack:0.0268,defense:0.0229,speed:0.0126},star:{hp:0.1354,attack:0.1161,defense:0.1142,speed:0.0969},milestone:{stars:4,name:"Despertar: Horda Mongol",effect:"A cavalaria aliada ganha +12.8% de ataque nas marchas lideradas por Kharzun Ventobravo."}},
  kael_sunwarden:{growth:{hp:0.0289,attack:0.0238,defense:0.022,speed:0.0119},star:{hp:0.1107,attack:0.104,defense:0.0929,speed:0.0837},milestone:{stars:3,name:"Despertar: Lâmina Solar",effect:"A infantaria aliada ganha +6% de defesa enquanto Kael estiver em campo."}},
  amun_ra_solar:{growth:{hp:0.0325,attack:0.0256,defense:0.0238,speed:0.0126},star:{hp:0.1195,attack:0.1365,defense:0.1268,speed:0.0748},milestone:{stars:4,name:"Despertar: Presença do Meio-Dia",effect:"A infantaria aliada ganha +8% de defesa enquanto Amon-Rá estiver em campo."}},
  anubis_duat:{growth:{hp:0.0333,attack:0.0231,defense:0.0254,speed:0.0125},star:{hp:0.1094,attack:0.1362,defense:0.1247,speed:0.0733},milestone:{stars:4,name:"Despertar: Vigília do Duat",effect:"A infantaria aliada ganha +8.4% de defesa enquanto Anúbis estiver em campo."}},
  isis_eternal_wings:{growth:{hp:0.0329,attack:0.0243,defense:0.0249,speed:0.0126},star:{hp:0.1182,attack:0.1407,defense:0.1251,speed:0.0829},milestone:{stars:4,name:"Despertar: Manto de Ísis",effect:"Ísis restaura 9.9% da vida máxima dos aliados no início de cada batalha."}},
  horus_eternal_eye:{growth:{hp:0.032,attack:0.0263,defense:0.0238,speed:0.0124},star:{hp:0.1298,attack:0.1378,defense:0.1103,speed:0.0858},milestone:{stars:4,name:"Despertar: Olho Celeste",effect:"Os arqueiros aliados ganham +10.3% de chance crítica sob o comando de Hórus."}},
  sekhmet_crimson_lioness:{growth:{hp:0.0326,attack:0.0254,defense:0.0233,speed:0.0127},star:{hp:0.1093,attack:0.1103,defense:0.1308,speed:0.0715},milestone:{stars:4,name:"Despertar: Fúria da Leoa",effect:"A cavalaria aliada ganha +8.4% de ataque nas marchas lideradas por Sekhmet."}},
  anu:{growth:{hp:0.036,attack:0.0268,defense:0.0262,speed:0.0135},star:{hp:0.1486,attack:0.1565,defense:0.1386,speed:0.0983},milestone:{stars:5,name:"Despertar: Decreto Celeste",effect:"Anu restaura 10.6% da vida máxima dos aliados no início de cada batalha."}},
  enlil:{growth:{hp:0.0346,attack:0.0294,defense:0.0251,speed:0.0139},star:{hp:0.1616,attack:0.1555,defense:0.1586,speed:0.1027},milestone:{stars:5,name:"Despertar: Tempestade de Enlil",effect:"O dano da habilidade de Enlil aumenta em 11.8% nas batalhas de Tempestade de Enlil."}},
  enki:{growth:{hp:0.0319,attack:0.027,defense:0.0231,speed:0.0129},star:{hp:0.1184,attack:0.1325,defense:0.1416,speed:0.0993},milestone:{stars:4,name:"Despertar: Corrente da Sabedoria",effect:"Enki restaura 12.8% da vida máxima dos aliados no início de cada batalha."}},
  inanna:{growth:{hp:0.0344,attack:0.0299,defense:0.0247,speed:0.0139},star:{hp:0.1631,attack:0.1363,defense:0.1548,speed:0.1228},milestone:{stars:5,name:"Despertar: Fúria de Inanna",effect:"O dano da habilidade de Inanna aumenta em 15.1% nas batalhas de Fúria de Inanna."}},
  gilgamesh:{growth:{hp:0.033,attack:0.0247,defense:0.0239,speed:0.0124},star:{hp:0.107,attack:0.111,defense:0.1179,speed:0.086},milestone:{stars:4,name:"Despertar: Muralha de Uruk",effect:"A linha de frente ganha +10.3% de vida máxima com Gilgamesh em campo."}},
  ra:{growth:{hp:0.0343,attack:0.0297,defense:0.0245,speed:0.0136},star:{hp:0.1486,attack:0.1339,defense:0.142,speed:0.0824},milestone:{stars:5,name:"Despertar: Disco Solar",effect:"O dano da habilidade de Rá aumenta em 9% nas batalhas de Disco Solar."}},
  bastet:{growth:{hp:0.0286,attack:0.0258,defense:0.0207,speed:0.0118},star:{hp:0.1146,attack:0.0963,defense:0.1021,speed:0.0874},milestone:{stars:3,name:"Despertar: Garras da Deusa-Gata",effect:"Bastet restaura 12.2% da vida máxima dos aliados no início de cada batalha."}},
  zeus:{growth:{hp:0.0345,attack:0.0293,defense:0.0246,speed:0.0136},star:{hp:0.1419,attack:0.1214,defense:0.141,speed:0.1033},milestone:{stars:5,name:"Despertar: Raio de Zeus",effect:"O dano da habilidade de Zeus aumenta em 12.7% nas batalhas de Raio de Zeus."}},
  atena:{growth:{hp:0.0347,attack:0.0271,defense:0.0265,speed:0.0135},star:{hp:0.1238,attack:0.1243,defense:0.1375,speed:0.099},milestone:{stars:5,name:"Despertar: Égide de Atena",effect:"A linha de frente ganha +10.3% de vida máxima com Atena em campo."}},
  ares:{growth:{hp:0.0321,attack:0.0269,defense:0.0232,speed:0.0125},star:{hp:0.1256,attack:0.1216,defense:0.1102,speed:0.1025},milestone:{stars:4,name:"Despertar: Fúria de Ares",effect:"O dano da habilidade de Ares aumenta em 14.5% nas batalhas de Fúria de Ares."}},
  apolo:{growth:{hp:0.0311,attack:0.0282,defense:0.0224,speed:0.0129},star:{hp:0.1276,attack:0.1209,defense:0.1359,speed:0.0844},milestone:{stars:4,name:"Despertar: Flecha Solar",effect:"O dano da habilidade de Apolo aumenta em 11.2% nas batalhas de Flecha Solar."}},
  hades:{growth:{hp:0.0349,attack:0.0281,defense:0.0258,speed:0.0133},star:{hp:0.1542,attack:0.1472,defense:0.1285,speed:0.0909},milestone:{stars:5,name:"Despertar: Portões do Submundo",effect:"Hades causa +9.5% de dano contra muralhas e edifícios."}},
  eldoria_white_01:{growth:{hp:0.0254,attack:0.0208,defense:0.0219,speed:0.0111},star:{hp:0.0891,attack:0.0885,defense:0.0908,speed:0.0638},milestone:{stars:3,name:"Despertar: Guarda de Corvos",effect:"A infantaria aliada ganha +3.7% de defesa enquanto Brann Corvapedra estiver em campo."}},
  eldoria_white_02:{growth:{hp:0.0247,attack:0.0221,defense:0.0203,speed:0.0114},star:{hp:0.0758,attack:0.0877,defense:0.0917,speed:0.0485},milestone:{stars:3,name:"Despertar: Campos Rosados",effect:"A cavalaria aliada ganha +2.8% de ataque nas marchas lideradas por Ina Rosaforte."}},
  eldoria_white_03:{growth:{hp:0.0243,attack:0.0237,defense:0.0198,speed:0.0113},star:{hp:0.0863,attack:0.0882,defense:0.0922,speed:0.0678},milestone:{stars:3,name:"Despertar: Mata do Ouro",effect:"Os arqueiros aliados ganham +4.8% de chance crítica sob o comando de Taren Bosquedouro."}},
  eldoria_white_04:{growth:{hp:0.0264,attack:0.0207,defense:0.0204,speed:0.0109},star:{hp:0.078,attack:0.0835,defense:0.0732,speed:0.0576},milestone:{stars:3,name:"Despertar: Vale do Cedro",effect:"Milla Valtim restaura 4.1% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_white_05:{growth:{hp:0.0241,attack:0.022,defense:0.0214,speed:0.0111},star:{hp:0.0811,attack:0.0787,defense:0.0934,speed:0.0572},milestone:{stars:3,name:"Despertar: Círculo de Gelo",effect:"A infantaria aliada ganha +4.5% de defesa enquanto Orin Pedrafria estiver em campo."}},
  eldoria_white_06:{growth:{hp:0.0239,attack:0.0234,defense:0.02,speed:0.0112},star:{hp:0.0763,attack:0.0791,defense:0.0848,speed:0.0644},milestone:{stars:3,name:"Despertar: Planícies Claras",effect:"A cavalaria aliada ganha +3.4% de ataque nas marchas lideradas por Sela Campolume."}},
  eldoria_white_07:{growth:{hp:0.024,attack:0.0231,defense:0.0201,speed:0.011},star:{hp:0.0833,attack:0.0843,defense:0.0742,speed:0.0516},milestone:{stars:3,name:"Despertar: Torres do Poente",effect:"Os arqueiros aliados ganham +2.6% de chance crítica sob o comando de Fenric Arcoledo."}},
  eldoria_white_08:{growth:{hp:0.0266,attack:0.0199,defense:0.0208,speed:0.0111},star:{hp:0.0791,attack:0.0807,defense:0.0828,speed:0.0452},milestone:{stars:3,name:"Despertar: Círculo Âmbar",effect:"Nara Ambravia restaura 2.5% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_white_09:{growth:{hp:0.0262,attack:0.0205,defense:0.021,speed:0.0107},star:{hp:0.0809,attack:0.0738,defense:0.0733,speed:0.0602},milestone:{stars:3,name:"Despertar: Ponte da Aurora",effect:"A infantaria aliada ganha +3.9% de defesa enquanto Alden Ponteluz estiver em campo."}},
  eldoria_white_10:{growth:{hp:0.0238,attack:0.023,defense:0.0204,speed:0.0114},star:{hp:0.0881,attack:0.0771,defense:0.0842,speed:0.0543},milestone:{stars:3,name:"Despertar: Forte do Trigo",effect:"A cavalaria aliada ganha +3.8% de ataque nas marchas lideradas por Tessa Grangarda."}},
  eldoria_white_11:{growth:{hp:0.0243,attack:0.0214,defense:0.0222,speed:0.011},star:{hp:0.0935,attack:0.0786,defense:0.087,speed:0.059},milestone:{stars:3,name:"Despertar: Montes Vinhedos",effect:"A infantaria aliada ganha +4.5% de defesa enquanto Rurik Vinhamar estiver em campo."}},
  eldoria_white_12:{growth:{hp:0.0241,attack:0.0255,defense:0.0181,speed:0.0111},star:{hp:0.0953,attack:0.0815,defense:0.0789,speed:0.0621},milestone:{stars:3,name:"Despertar: Bosque dos Corvos",effect:"Os arqueiros aliados ganham +3.2% de chance crítica sob o comando de Elin Corvassol."}},
  eldoria_white_13:{growth:{hp:0.0251,attack:0.0216,defense:0.021,speed:0.0109},star:{hp:0.0699,attack:0.0899,defense:0.0903,speed:0.0558},milestone:{stars:3,name:"Despertar: Campos da Colheita",effect:"A infantaria aliada ganha +2.9% de defesa enquanto Ciro Palhaforte estiver em campo."}},
  eldoria_white_14:{growth:{hp:0.0265,attack:0.0191,defense:0.0216,speed:0.011},star:{hp:0.078,attack:0.0758,defense:0.082,speed:0.0479},milestone:{stars:3,name:"Despertar: Fontes do Cristal",effect:"Vina Cristalina restaura 2.5% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_blue_15:{growth:{hp:0.0284,attack:0.0225,defense:0.0236,speed:0.0115},star:{hp:0.0867,attack:0.0942,defense:0.0921,speed:0.0725},milestone:{stars:3,name:"Despertar: Muralha Boreal",effect:"A infantaria aliada ganha +6.4% de defesa enquanto Ivar Ferronévoa estiver em campo."}},
  eldoria_blue_16:{growth:{hp:0.0283,attack:0.0248,defense:0.0213,speed:0.0118},star:{hp:0.0967,attack:0.098,defense:0.0979,speed:0.0624},milestone:{stars:3,name:"Despertar: Torre do Vento",effect:"Os arqueiros aliados ganham +4.8% de chance crítica sob o comando de Lyss Tecevento."}},
  eldoria_blue_17:{growth:{hp:0.0286,attack:0.0239,defense:0.0219,speed:0.0117},star:{hp:0.1041,attack:0.0992,defense:0.0919,speed:0.0628},milestone:{stars:3,name:"Despertar: Faróis Altos",effect:"A cavalaria aliada ganha +5.7% de ataque nas marchas lideradas por Corvin Lumealto."}},
  eldoria_blue_18:{growth:{hp:0.0289,attack:0.0233,defense:0.023,speed:0.0116},star:{hp:0.119,attack:0.0961,defense:0.1,speed:0.0748},milestone:{stars:3,name:"Despertar: Forjas de Arven",effect:"A infantaria aliada ganha +5.7% de defesa enquanto Adria Talhapedra estiver em campo."}},
  eldoria_blue_19:{growth:{hp:0.0287,attack:0.024,defense:0.0222,speed:0.012},star:{hp:0.1162,attack:0.0964,defense:0.1156,speed:0.0748},milestone:{stars:3,name:"Despertar: Cordilheira Vhal",effect:"A cavalaria aliada ganha +6.1% de ataque nas marchas lideradas por Beren Escamaluz."}},
  eldoria_blue_20:{growth:{hp:0.0278,attack:0.0257,defense:0.0213,speed:0.012},star:{hp:0.1088,attack:0.1033,defense:0.1153,speed:0.075},milestone:{stars:3,name:"Despertar: Costa das Âncoras",effect:"Os arqueiros aliados ganham +6.2% de chance crítica sob o comando de Veyla Marebrava."}},
  eldoria_blue_21:{growth:{hp:0.0292,attack:0.0227,defense:0.023,speed:0.0117},star:{hp:0.104,attack:0.0906,defense:0.1018,speed:0.0784},milestone:{stars:3,name:"Despertar: Estradas Rubras",effect:"A infantaria aliada ganha +6.9% de defesa enquanto Garric Ventroura estiver em campo."}},
  eldoria_blue_22:{growth:{hp:0.0291,attack:0.0223,defense:0.0233,speed:0.0117},star:{hp:0.1001,attack:0.1099,defense:0.0982,speed:0.0662},milestone:{stars:3,name:"Despertar: Prado Estelar",effect:"Isen Roscaelo restaura 5.9% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_blue_23:{growth:{hp:0.0289,attack:0.0222,defense:0.0231,speed:0.0118},star:{hp:0.0913,attack:0.0923,defense:0.1022,speed:0.06},milestone:{stars:3,name:"Despertar: Jardins Cinzentos",effect:"Selene Cinderval restaura 4.9% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_blue_24:{growth:{hp:0.0293,attack:0.0236,defense:0.0214,speed:0.0118},star:{hp:0.0912,attack:0.0922,defense:0.0949,speed:0.076},milestone:{stars:3,name:"Despertar: Mar da Bruma",effect:"A cavalaria aliada ganha +5.4% de ataque nas marchas lideradas por Tork Brumamar."}},
  eldoria_blue_25:{growth:{hp:0.0276,attack:0.025,defense:0.0217,speed:0.012},star:{hp:0.0888,attack:0.1095,defense:0.117,speed:0.0594},milestone:{stars:3,name:"Despertar: Rio das Safiras",effect:"Os arqueiros aliados ganham +4% de chance crítica sob o comando de Naia Cristalflo."}},
  eldoria_blue_26:{growth:{hp:0.0277,attack:0.0251,defense:0.0219,speed:0.0118},star:{hp:0.1017,attack:0.1107,defense:0.0981,speed:0.0641},milestone:{stars:3,name:"Despertar: Mirante das Runas",effect:"Os arqueiros aliados ganham +4.6% de chance crítica sob o comando de Aeron Falcorruna."}},
  eldoria_blue_27:{growth:{hp:0.0283,attack:0.0231,defense:0.0231,speed:0.0119},star:{hp:0.0938,attack:0.0944,defense:0.1169,speed:0.0643},milestone:{stars:3,name:"Despertar: Santuário Vesper",effect:"Livra Vesper restaura 5% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_purple_28:{growth:{hp:0.0315,attack:0.0259,defense:0.0242,speed:0.0124},star:{hp:0.1054,attack:0.13,defense:0.1161,speed:0.0678},milestone:{stars:4,name:"Despertar: Fortaleza Alada",effect:"Os arqueiros aliados ganham +8% de chance crítica sob o comando de Eldrin Setearcos."}},
  eldoria_purple_29:{growth:{hp:0.0319,attack:0.0254,defense:0.0247,speed:0.0124},star:{hp:0.1383,attack:0.1267,defense:0.1112,speed:0.0773},milestone:{stars:4,name:"Despertar: Vale Celeste",effect:"Aelira Valnox restaura 9.9% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_purple_30:{growth:{hp:0.0315,attack:0.0254,defense:0.0248,speed:0.0126},star:{hp:0.1111,attack:0.1038,defense:0.1274,speed:0.089},milestone:{stars:4,name:"Despertar: Coração da Montanha",effect:"A infantaria aliada ganha +11.1% de defesa enquanto Vardek Solferro estiver em campo."}},
  eldoria_purple_31:{growth:{hp:0.0312,attack:0.026,defense:0.0248,speed:0.0125},star:{hp:0.1248,attack:0.134,defense:0.1172,speed:0.0741},milestone:{stars:4,name:"Despertar: Escarpas dos Dragões",effect:"A cavalaria aliada ganha +8.7% de ataque nas marchas lideradas por Sylena Dragonave."}},
  eldoria_purple_32:{growth:{hp:0.0316,attack:0.0256,defense:0.0246,speed:0.0126},star:{hp:0.1142,attack:0.1181,defense:0.1306,speed:0.0813},milestone:{stars:4,name:"Despertar: Trono do Estuário",effect:"A infantaria aliada ganha +9.5% de defesa enquanto Draven Corsal estiver em campo."}},
  eldoria_purple_33:{growth:{hp:0.0319,attack:0.0258,defense:0.0245,speed:0.0127},star:{hp:0.137,attack:0.1095,defense:0.133,speed:0.0988},milestone:{stars:4,name:"Despertar: Biblioteca da Aurora",effect:"Miren Aureliar restaura 13.1% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_purple_34:{growth:{hp:0.0314,attack:0.0266,defense:0.0239,speed:0.0126},star:{hp:0.1367,attack:0.1072,defense:0.1261,speed:0.0884},milestone:{stars:4,name:"Despertar: Patrulha Celeste",effect:"Os arqueiros aliados ganham +11.9% de chance crítica sob o comando de Keldra Pratocéu."}},
  eldoria_purple_35:{growth:{hp:0.0316,attack:0.0254,defense:0.0253,speed:0.0127},star:{hp:0.1269,attack:0.1338,defense:0.1397,speed:0.0931},milestone:{stars:4,name:"Despertar: Portões Rúnicos",effect:"A infantaria aliada ganha +13.1% de defesa enquanto Eryon Coraçãoruna estiver em campo."}},
  eldoria_purple_36:{growth:{hp:0.032,attack:0.0253,defense:0.0249,speed:0.0126},star:{hp:0.1162,attack:0.1376,defense:0.1291,speed:0.1008},milestone:{stars:4,name:"Despertar: Fonte da Montanha",effect:"Thalia Neromanto restaura 12.9% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_gold_37:{growth:{hp:0.0344,attack:0.0273,defense:0.0269,speed:0.0135},star:{hp:0.1271,attack:0.1588,defense:0.1462,speed:0.0815},milestone:{stars:5,name:"Despertar: Coroa Real",effect:"A infantaria aliada ganha +9.9% de defesa enquanto Aurelion Auriforte estiver em campo."}},
  eldoria_gold_38:{growth:{hp:0.0349,attack:0.0274,defense:0.0266,speed:0.0133},star:{hp:0.1327,attack:0.1276,defense:0.1342,speed:0.1215},milestone:{stars:5,name:"Despertar: Templo Radiante",effect:"Zerya Coroasolar restaura 18.1% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_gold_39:{growth:{hp:0.0343,attack:0.0275,defense:0.0265,speed:0.0135},star:{hp:0.1381,attack:0.123,defense:0.1462,speed:0.0791},milestone:{stars:5,name:"Despertar: Trono Astral",effect:"A infantaria aliada ganha +10.4% de defesa enquanto Vhaldrin Espadaestelar estiver em campo."}},
  eldoria_gold_40:{growth:{hp:0.0343,attack:0.0285,defense:0.026,speed:0.0135},star:{hp:0.1656,attack:0.125,defense:0.1357,speed:0.1036},milestone:{stars:5,name:"Despertar: Jardim Celeste",effect:"Os arqueiros aliados ganham +15.1% de chance crítica sob o comando de Iskaria Alvorada."}},
  eldoria_gold_41:{growth:{hp:0.0343,attack:0.0283,defense:0.0264,speed:0.0138},star:{hp:0.163,attack:0.1393,defense:0.165,speed:0.0984},milestone:{stars:5,name:"Despertar: Estepes Reais",effect:"A cavalaria aliada ganha +14.4% de ataque nas marchas lideradas por Tyren Valcar."}},
  eldoria_gold_42:{growth:{hp:0.0348,attack:0.0275,defense:0.0267,speed:0.0137},star:{hp:0.1477,attack:0.1317,defense:0.1588,speed:0.109},milestone:{stars:5,name:"Despertar: Ninho das Chamas",effect:"Maeritha Fênixmar restaura 15.1% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_gold_43:{growth:{hp:0.0347,attack:0.0276,defense:0.0267,speed:0.0134},star:{hp:0.1534,attack:0.1262,defense:0.1374,speed:0.1088},milestone:{stars:5,name:"Despertar: Salões Radiantes",effect:"A infantaria aliada ganha +15.6% de defesa enquanto Caldor Lendaurora estiver em campo."}},
  eldoria_gold_44:{growth:{hp:0.0346,attack:0.028,defense:0.0262,speed:0.0135},star:{hp:0.1343,attack:0.1444,defense:0.1423,speed:0.1043},milestone:{stars:5,name:"Despertar: Observatório Solar",effect:"Os arqueiros aliados ganham +14.3% de chance crítica sob o comando de Lysandra Coronalume."}},
  eldoria_gold_45:{growth:{hp:0.0342,attack:0.0281,defense:0.0265,speed:0.0135},star:{hp:0.1605,attack:0.1448,defense:0.1415,speed:0.0844},milestone:{stars:5,name:"Despertar: Céu das Torres",effect:"A cavalaria aliada ganha +11.4% de ataque nas marchas lideradas por Fenrion Tormenta."}},
  eldoria_gold_46:{growth:{hp:0.0343,attack:0.0276,defense:0.0265,speed:0.0135},star:{hp:0.1465,attack:0.1285,defense:0.1502,speed:0.0882},milestone:{stars:5,name:"Despertar: Palácio dos Ventos",effect:"Orarya Tronoalto restaura 12.1% da vida máxima dos aliados no início de cada batalha."}},
  eldoria_gold_47:{growth:{hp:0.0344,attack:0.0276,defense:0.027,speed:0.0134},star:{hp:0.1435,attack:0.1599,defense:0.1394,speed:0.0914},milestone:{stars:5,name:"Despertar: Jardins Eternos",effect:"Saryndra Infinitaflor restaura 13.2% da vida máxima dos aliados no início de cada batalha."}},
});

// Evolução por herói: cada herói cresce no seu próprio ritmo. A tabela
// HERO_EVOLUTION é dado explícito (gerada por scripts/gen-hero-evolution.mjs
// e revisada), não uma fórmula genérica igual para todos: vetor de
// crescimento por nível, bônus por estrela e marco de evolução próprios.
// skillPower NÃO foi tocado (âncoras documentadas: Tyren/Saryndra x6,6).
// Retrato canônico: os campos `art` (deuses) e `portrait_webp` (base)
// são duas grafias do mesmo retrato pintado. O resolvedor unifica: WebP
// quando o catálogo aponta um arquivo existente, símbolo SVG + status
// "em_producao" quando ainda não há retrato pintado. Nunca inventa caminho.
export function resolveHeroPortrait(template) {
  const webp = template?.art || template?.portrait_webp || null;
  return { webp, symbol: template?.portrait || "commander", status: webp ? "pintado" : "em_producao" };
}
export function getHeroEvolution(heroKey) {
  const key = String(heroKey || "");
  return Object.hasOwn(HERO_EVOLUTION, key) ? HERO_EVOLUTION[key] : null;
}
// Multiplicador de evolução por atributo, com teto 5x. Em nível 1 e 1
// estrela o multiplicador é 1: os atributos-base do catálogo não mudam.
export function heroEvolutionMultiplier(heroKey, level, stars, baseLevel = 1) {
  const evo = getHeroEvolution(heroKey);
  const out = { hp: 1, attack: 1, defense: 1, speed: 1 };
  if (!evo) return out;
  const levels = Math.max(0, level - baseLevel), ups = Math.max(0, stars - 1);
  for (const stat of ["hp", "attack", "defense", "speed"]) {
    out[stat] = Math.min(5, 1 + evo.growth[stat] * levels + evo.star[stat] * ups);
  }
  return out;
}
const HERO_SUMMON_RARITY_ODDS = Object.freeze({white:55,blue:30,purple:13,gold:2});
export function getHeroSummonOdds() {
  const counts = Object.fromEntries(Object.keys(HERO_SUMMON_RARITY_ODDS).map(key => [key, 0]));
  for (const hero of Object.values(HERO_TEMPLATES)) {
    // Só o pool real do sorteio: templates com status "design" (deuses em
    // proposta) não são invocáveis e não entram nas taxas exibidas.
    if (hero.status === "design") continue;
    if (Object.hasOwn(counts, hero.rarity)) counts[hero.rarity]++;
  }
  return Object.entries(HERO_SUMMON_RARITY_ODDS).map(([rarity, chancePercent]) => ({
    rarity,
    chancePercent,
    heroCount: counts[rarity] || 0,
    perHeroPercent: counts[rarity] ? Number((chancePercent / counts[rarity]).toFixed(4)) : 0
  }));
}

const HERO_COMBAT_PROFILES = Object.freeze({
  soldado_basico:{attack:0.9,defense:0.5,health:0.2,critical:0},
  arqueiro_comum:{attack:1.2,defense:0.2,health:0,critical:0.35},
  cavaleiro_iniciante:{attack:0.8,defense:0.8,health:0.7,critical:0},
  curandeiro_aldeia:{attack:0.2,defense:0.7,health:1,critical:0},
  capitao_espada:{attack:1.6,defense:1.1,health:0.5,critical:0},
  mestre_arco:{attack:1.8,defense:0.2,health:0,critical:0.7},
  cavaleiro_dragao:{attack:2,defense:0.7,health:0.7,critical:0.15},
  sacerdotisa_luar:{attack:0.6,defense:1.2,health:1.5,critical:0},
  rei_artur:{attack:2,defense:1.8,health:1.3,critical:0.25},
  merlin_arquimago:{attack:2.2,defense:0.5,health:0.5,critical:1},
  joana_darc:{attack:1.3,defense:2.2,health:1.5,critical:0},
  genghis_khan:{attack:2.4,defense:0.4,health:0.3,critical:0.6},
  kael_sunwarden:{attack:2.2,defense:1.7,health:1,critical:0.15},
  odin_awakened:{attack:1.8,defense:1.8,health:1.2,critical:0.3},
  thor_ragnarok:{attack:2.8,defense:0.6,health:0.5,critical:0.4},
  freya_vanir:{attack:1.1,defense:1.7,health:1.6,critical:0.3},
  loki_chaos:{attack:2,defense:0.6,health:0.3,critical:1.2},
  valhalla_king:{attack:2,defense:1.8,health:1.5,critical:0.4},
  amun_ra_solar:{attack:2.6,defense:1.4,health:1.1,critical:0.4},
  anubis_duat:{attack:1.4,defense:2.8,health:2.3,critical:0.1},
  isis_eternal_wings:{attack:1.4,defense:2.2,health:2.4,critical:0.2},
  horus_eternal_eye:{attack:2.8,defense:1,health:0.7,critical:0.7},
  sekhmet_crimson_lioness:{attack:2.8,defense:1.2,health:1.1,critical:0.6}
});

const HERO_COMBAT_BANDS=Object.freeze({
 white:{attack:[0.6,2.5],defense:[0.6,2.5]},
 blue:{attack:[3.0,6.0],defense:[3.0,6.0]},
 purple:{attack:[7.0,11.0],defense:[7.0,11.0]},
 gold:{attack:[13.0,20.0],defense:[13.0,20.0]}
});
// Role specialization is derived from persistent progression; no extra currency or client bonus.
const HERO_TALENT_ROLES=Object.freeze({
  infantaria:Object.freeze({name:"Bastião da Linha",attack:0,defense:0.3,health:0,critical:0}),
  arqueiro:Object.freeze({name:"Precisão Real",attack:0.15,defense:0,health:0,critical:0.15}),
  cavalaria:Object.freeze({name:"Vanguarda Montada",attack:0.3,defense:0,health:0,critical:0}),
  suporte:Object.freeze({name:"Juramento Vital",attack:0,defense:0.1,health:0.2,critical:0}),
  dano:Object.freeze({name:"Lâmina Divina",attack:0.2,defense:0,health:0,critical:0.1}),
  tanque:Object.freeze({name:"Muralha Viva",attack:0,defense:0.2,health:0.1,critical:0}),
  cerco:Object.freeze({name:"Cerco Implacável",attack:0.15,defense:0,health:0.15,critical:0})
});
const SEASONAL_TALENT_ROLES=Object.freeze({odin_awakened:"infantaria",thor_ragnarok:"infantaria",freya_vanir:"suporte",loki_chaos:"arqueiro",valhalla_king:"cavalaria"});
export function getHeroTalent(hero={}){
 const key=String(hero?.hero_key||"");
 const template=Object.hasOwn(HERO_TEMPLATES,key)?HERO_TEMPLATES[key]:null;
 const role=template?.type||(Object.hasOwn(SEASONAL_TALENT_ROLES,key)?SEASONAL_TALENT_ROLES[key]:null);
 if(!role||!Object.hasOwn(HERO_TALENT_ROLES,role))return null;
 const rarity=HERO_RARITY[template?.rarity||normalizedRarity(hero.rarity)]||HERO_RARITY.white;
 const level=integerInRange(hero.level,1,1,rarity.maxLevel),stars=integerInRange(hero.stars,1,1,rarity.maxStars);
 const milestones=[.25,.5,.75].map((fraction,i)=>({level:Math.ceil(rarity.maxLevel*fraction),stars:i+2}));
 const rank=milestones.filter(m=>level>=m.level&&stars>=m.stars).length;
 const def=HERO_TALENT_ROLES[role],scale=key=>Number((def[key]*rank/3).toFixed(2));
 return {name:def.name,role,rank,maxRank:3,nextMilestone:milestones[rank]||null,attackPercent:scale("attack"),defensePercent:scale("defense"),healthPercent:scale("health"),criticalChancePercent:scale("critical")};
}
// Expansion heroes have real role profiles instead of one generic fallback.
const EXPANSION_ROLE_PROFILES=Object.freeze({
 infantaria:Object.freeze({health:1.35,critical:0.1,attackWeight:.52,defenseWeight:.94}),
 arqueiro:Object.freeze({health:.55,critical:.85,attackWeight:.96,defenseWeight:.48}),
 cavalaria:Object.freeze({health:.95,critical:.45,attackWeight:.9,defenseWeight:.58}),
 suporte:Object.freeze({health:1.85,critical:.1,attackWeight:.45,defenseWeight:.85})
});
export function getHeroCombatBonuses(hero = {}) {
  const key=String(hero.hero_key||"");
  const expansionRole=Object.hasOwn(EXPANSION_HERO_TEMPLATES,key)?EXPANSION_ROLE_PROFILES[EXPANSION_HERO_TEMPLATES[key].type]:null;
  const profile=Object.hasOwn(HERO_COMBAT_PROFILES,key)?HERO_COMBAT_PROFILES[key]:expansionRole||{attack:1,defense:1,health:0.8,critical:0.2};
  const zero={attackPercent:0,defensePercent:0,healthPercent:0,criticalChancePercent:0};
  if(!Object.hasOwn(HERO_TEMPLATES,key)&&!Object.hasOwn(HERO_COMBAT_PROFILES,key))return zero;
  // Preserve rarity for old heroes rows (gold is stored as 'legendary' in the
  // legacy heroes table but is gold in the canonical template/inventory).
  const rarityKey=HERO_TEMPLATES[key]?.rarity||normalizedRarity(hero.rarity);
  const rarity=HERO_RARITY[rarityKey]||HERO_RARITY.white;
  const level=integerInRange(hero.level,1,1,rarity.maxLevel);
  const stars=integerInRange(hero.stars,1,1,rarity.maxStars);
  const levelProgress=rarity.maxLevel>1?(level-1)/(rarity.maxLevel-1):1;
  const starProgress=rarity.maxStars>1?(stars-1)/(rarity.maxStars-1):1;
  const progression=levelProgress*.62+starProgress*.38;
  // Deterministic small variation keeps each hero distinct without stacking
  // duplicate rarity multipliers or trusting a client-supplied percentage.
  const seed=[...key].reduce((n,ch)=>(n*31+ch.charCodeAt(0))%997,17)/997;
  const bands=HERO_COMBAT_BANDS[rarityKey]||HERO_COMBAT_BANDS.white;
  const value=(kind,offset)=>{
    const [min,max]=bands[kind];
    const legacyVariation=.3+.7*((seed+offset)%1);
    const roleWeight=kind==="attack"?expansionRole?.attackWeight:expansionRole?.defenseWeight;
    const variation=roleWeight===undefined?legacyVariation:.35*legacyVariation+.65*roleWeight;
    return Number((min+(max-min)*variation*(.25+.75*progression)).toFixed(2));
  };
  const talent=getHeroTalent({...hero,level,stars}),round=n=>Number(n.toFixed(2));
  return {
    attackPercent:round(Math.min(bands.attack[1],value("attack",0)+(talent?.attackPercent||0))),
    defensePercent:round(Math.min(bands.defense[1],value("defense",.37)+(talent?.defensePercent||0))),
    healthPercent:round(Math.min(3,Math.max(0,profile.health)*(.45+.55*progression)+(talent?.healthPercent||0))),
    criticalChancePercent:round(Math.min(2,Math.max(0,profile.critical)*(.45+.55*progression)+(talent?.criticalChancePercent||0)))
  };
}

const SEASONAL_PORTRAITS = Object.freeze({
  odin_awakened:"odin",
  thor_ragnarok:"thor",
  freya_vanir:"freya",
  loki_chaos:"loki",
  valhalla_king:"valhalla-king"
});

const integerInRange = (value, fallback, min, max) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.floor(parsed))) : fallback;
};

function parseStats(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function normalizedRarity(value) {
  if (value === "white" || value === "blue" || value === "purple" || value === "gold") return value;
  if (value === "rare") return "blue";
  if (value === "legendary" || value === "mythic" || value === "epic") return "purple";
  return "white";
}

/**
 * Builds the player-facing hero card from the canonical inventory row.
 * Template base stats already encode the intended rarity tier; applying a
 * second 1.8x/3.5x rarity multiplier here double-counted rarity.
 */
const SEASONAL_PAINTED_PORTRAITS = Object.freeze({
  "odin_awakened": "/assets/art/heroes/izzy-odin-desperto.webp",
  "thor_ragnarok": "/assets/art/heroes/izzy-thor-ragnarok.webp",
  "freya_vanir": "/assets/art/heroes/izzy-freya-vanir.webp",
  "loki_chaos": "/assets/art/heroes/izzy-loki-caos.webp",
  "valhalla_king": "/assets/art/heroes/izzy-rei-valhalla.webp"
});

export function heroView(row = {}) {
  const heroKey = String(row.hero_key || "");
  const template = Object.hasOwn(HERO_TEMPLATES, heroKey) ? HERO_TEMPLATES[heroKey] : null;
  const identity = Object.hasOwn(HERO_IDENTITIES, heroKey) ? HERO_IDENTITIES[heroKey] : null;
  const seasonalRole = Object.hasOwn(SEASONAL_TALENT_ROLES, heroKey) ? SEASONAL_TALENT_ROLES[heroKey] : null;
  // A ficha usa a raridade canônica do herói conhecido. Dados legados do D1
  // guardam alguns dourados como "legendary", que não deve virá-los roxos.
  const rarityKey = template?.rarity || normalizedRarity(row.rarity);
  const rarity = HERO_RARITY[rarityKey];
  const level = integerInRange(row.level, 1, 1, rarity.maxLevel);
  const stars = integerInRange(row.stars, 1, 1, rarity.maxStars);
  const baseLevel = template ? 1 : integerInRange(row.seasonal_base_level, 1, 1, 100);
  const baseStats = template?.stats || parseStats(row.seasonal_stats_json) || parseStats(row.stats_json);
  // Evolução própria de cada herói (crescimento por nível + bônus por
  // estrela); heróis sem template (sazonais/legado) mantêm o multiplicador
  // genérico anterior, para que valores absurdos continuem sendo
  // descartados do mesmo jeito (1e308 vira infinito e zera).
  const legacyMultiplier = 1 + Math.max(0, level - baseLevel) * 0.03 + (stars - 1) * 0.15;
  const evolutionMultipliers = template
    ? heroEvolutionMultiplier(heroKey, level, stars, baseLevel)
    : { hp: legacyMultiplier, attack: legacyMultiplier, defense: legacyMultiplier, speed: legacyMultiplier };
  const stats = baseStats
    ? Object.fromEntries(Object.entries(baseStats).map(([key, value]) => {
        const numeric = Number(value);
        const scaled = numeric * (evolutionMultipliers[key] || 1);
        return [key, Number.isFinite(scaled) && scaled >= 0 ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(scaled)) : 0];
      }))
    : {};
  const evolution = getHeroEvolution(heroKey);
  const evolutionView = template && evolution ? {
    growth: evolution.growth,
    star_bonus: evolution.star,
    milestone: evolution.milestone,
    milestone_unlocked: stars >= evolution.milestone.stars,
    next_milestone_stars: stars < evolution.milestone.stars ? evolution.milestone.stars : null,
  } : null;
  const paintedSeasonal = Object.hasOwn(SEASONAL_PAINTED_PORTRAITS, heroKey) ? SEASONAL_PAINTED_PORTRAITS[heroKey] : null;
  const resolvedPortrait = resolveHeroPortrait(template || (paintedSeasonal ? {portrait_webp: paintedSeasonal} : null));

  const seasonalRarity = !template && Object.hasOwn(SEASONAL_PORTRAITS, heroKey) ? row.seasonal_rarity : null;
  const rarityLabel = seasonalRarity === "mythic"
    ? "Mítico"
    : seasonalRarity === "legendary"
      ? "Lendário"
      : rarity.label;
  const name = template?.name || row.seasonal_hero_name || row.hero_name || heroKey || "Herói do Reino";
  const title = template?.title || row.seasonal_description || row.hero_description || "Campeão do Clash of Izzy";
  const portrait = template?.portrait || (Object.hasOwn(SEASONAL_PORTRAITS, heroKey) ? SEASONAL_PORTRAITS[heroKey] : "commander");
  const fragments = integerInRange(row.fragments, 0, 0, 100000000);

  return {
    ...row,
    name,
    title,
    type: template?.type || seasonalRole || row.hero_type || "campeão",
    rarity_key: rarityKey,
    rarity_label: rarityLabel,
    max_level: rarity.maxLevel,
    max_stars: rarity.maxStars,
    level,
    stars,
    fragments,
    stats,
    // Use the seasonal identity already approved in the catalog; this does not
    // add a new combat effect or modify the existing authoritative bonuses.
    skill: template?.skill || (seasonalRole ? identity?.aura_label || "Talento de Valhalla" : "Habilidade não catalogada"),
    skill_description: template?.skillDesc || (seasonalRole ? "Passivos de comandante e talento de especialização já apresentados na ficha." : "Descrição indisponível."),
    skill_power: Number(template?.skillPower || 1),
    fragments_to_next: template && stars < rarity.maxStars ? HERO_STAR_COST[stars + 1] || null : null,
    can_evolve: Boolean(template && stars < rarity.maxStars && HERO_STAR_COST[stars + 1]),
    portrait_symbol: portrait,
    portrait_webp: resolvedPortrait.webp,
    portrait_status: resolvedPortrait.status,
    evolution: evolutionView,
    portrait_alt: name + " — " + title,
    // Retrato WebP individual quando existir (ex.: deuses reais); null usa o símbolo SVG.
    art: template?.art || null,
    theme_key: template?.theme || (identity?.faction==="Panteão das Areias"?"egypt":"eldoria"),
    aura_key: identity?.aura || template?.aura || null,
    aura_label: identity?.aura_label || null,
    identity_faction: identity?.faction || null,
    identity_lore: identity?.lore || null,
    identity_motto: identity?.motto || null,
    talent: getHeroTalent({ ...row, hero_key: heroKey, rarity: row.rarity, level, stars }),
    combat_bonuses: getHeroCombatBonuses({ ...row, hero_key: heroKey, rarity: row.rarity, level, stars })
  };
}

export { HERO_TEMPLATES, HERO_RARITY, HERO_STAR_COST, HERO_SUMMON_RARITY_ODDS };
