// 47 heróis novos com chaves imutáveis. 18 anteriores + 47 = 65 invocáveis; 5 sazonais = 70.
const EXPANSION_DATA = Object.freeze([
  {
    "key": "eldoria_white_01",
    "faction": "Guarda de Corvos",
    "motto": "Defender primeiro",
    "aura": "aura-eldoria-01",
    "name": "Brann Corvapedra",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-01"
  },
  {
    "key": "eldoria_white_02",
    "faction": "Campos Rosados",
    "motto": "Avançar com honra",
    "aura": "aura-eldoria-02",
    "name": "Ina Rosaforte",
    "type": "cavalaria",
    "rarity": "white",
    "portrait": "eldoria-white-02"
  },
  {
    "key": "eldoria_white_03",
    "faction": "Mata do Ouro",
    "motto": "Cada folha é sinal",
    "aura": "aura-eldoria-03",
    "name": "Taren Bosquedouro",
    "type": "arqueiro",
    "rarity": "white",
    "portrait": "eldoria-white-03"
  },
  {
    "key": "eldoria_white_04",
    "faction": "Vale do Cedro",
    "motto": "A vida persiste",
    "aura": "aura-eldoria-04",
    "name": "Milla Valtim",
    "type": "suporte",
    "rarity": "white",
    "portrait": "eldoria-white-04"
  },
  {
    "key": "eldoria_white_05",
    "faction": "Círculo de Gelo",
    "motto": "A muralha resiste",
    "aura": "aura-eldoria-05",
    "name": "Orin Pedrafria",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-05"
  },
  {
    "key": "eldoria_white_06",
    "faction": "Planícies Claras",
    "motto": "O caminho é nosso",
    "aura": "aura-eldoria-06",
    "name": "Sela Campolume",
    "type": "cavalaria",
    "rarity": "white",
    "portrait": "eldoria-white-06"
  },
  {
    "key": "eldoria_white_07",
    "faction": "Torres do Poente",
    "motto": "A flecha se lembra",
    "aura": "aura-eldoria-07",
    "name": "Fenric Arcoledo",
    "type": "arqueiro",
    "rarity": "white",
    "portrait": "eldoria-white-07"
  },
  {
    "key": "eldoria_white_08",
    "faction": "Círculo Âmbar",
    "motto": "Curar é resistir",
    "aura": "aura-eldoria-08",
    "name": "Nara Ambravia",
    "type": "suporte",
    "rarity": "white",
    "portrait": "eldoria-white-08"
  },
  {
    "key": "eldoria_white_09",
    "faction": "Ponte da Aurora",
    "motto": "Passagem segura",
    "aura": "aura-eldoria-09",
    "name": "Alden Ponteluz",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-09"
  },
  {
    "key": "eldoria_white_10",
    "faction": "Forte do Trigo",
    "motto": "Uma vida por vez",
    "aura": "aura-eldoria-10",
    "name": "Tessa Grangarda",
    "type": "cavalaria",
    "rarity": "white",
    "portrait": "eldoria-white-10"
  },
  {
    "key": "eldoria_white_11",
    "faction": "Montes Vinhedos",
    "motto": "Toda casa é reino",
    "aura": "aura-eldoria-11",
    "name": "Rurik Vinhamar",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-11"
  },
  {
    "key": "eldoria_white_12",
    "faction": "Bosque dos Corvos",
    "motto": "O sol ainda brilha",
    "aura": "aura-eldoria-12",
    "name": "Elin Corvassol",
    "type": "arqueiro",
    "rarity": "white",
    "portrait": "eldoria-white-12"
  },
  {
    "key": "eldoria_white_13",
    "faction": "Campos da Colheita",
    "motto": "Nenhuma vila cai",
    "aura": "aura-eldoria-13",
    "name": "Ciro Palhaforte",
    "type": "infantaria",
    "rarity": "white",
    "portrait": "eldoria-white-13"
  },
  {
    "key": "eldoria_white_14",
    "faction": "Fontes do Cristal",
    "motto": "A paz se protege",
    "aura": "aura-eldoria-14",
    "name": "Vina Cristalina",
    "type": "suporte",
    "rarity": "white",
    "portrait": "eldoria-white-14"
  },
  {
    "key": "eldoria_blue_15",
    "faction": "Muralha Boreal",
    "motto": "Ao norte não cedemos",
    "aura": "aura-eldoria-15",
    "name": "Ivar Ferronévoa",
    "type": "infantaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-15"
  },
  {
    "key": "eldoria_blue_16",
    "faction": "Torre do Vento",
    "motto": "O céu informa",
    "aura": "aura-eldoria-16",
    "name": "Lyss Tecevento",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-16"
  },
  {
    "key": "eldoria_blue_17",
    "faction": "Faróis Altos",
    "motto": "Eu vejo a passagem",
    "aura": "aura-eldoria-17",
    "name": "Corvin Lumealto",
    "type": "cavalaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-17"
  },
  {
    "key": "eldoria_blue_18",
    "faction": "Forjas de Arven",
    "motto": "Meu aço não falha",
    "aura": "aura-eldoria-18",
    "name": "Adria Talhapedra",
    "type": "infantaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-18"
  },
  {
    "key": "eldoria_blue_19",
    "faction": "Cordilheira Vhal",
    "motto": "Fogo com disciplina",
    "aura": "aura-eldoria-19",
    "name": "Beren Escamaluz",
    "type": "cavalaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-19"
  },
  {
    "key": "eldoria_blue_20",
    "faction": "Costa das Âncoras",
    "motto": "A maré avisa",
    "aura": "aura-eldoria-20",
    "name": "Veyla Marebrava",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-20"
  },
  {
    "key": "eldoria_blue_21",
    "faction": "Estradas Rubras",
    "motto": "Nenhum viajante só",
    "aura": "aura-eldoria-21",
    "name": "Garric Ventroura",
    "type": "infantaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-21"
  },
  {
    "key": "eldoria_blue_22",
    "faction": "Prado Estelar",
    "motto": "Magia para todos",
    "aura": "aura-eldoria-22",
    "name": "Isen Roscaelo",
    "type": "suporte",
    "rarity": "blue",
    "portrait": "eldoria-blue-22"
  },
  {
    "key": "eldoria_blue_23",
    "faction": "Jardins Cinzentos",
    "motto": "Luz após a cinza",
    "aura": "aura-eldoria-23",
    "name": "Selene Cinderval",
    "type": "suporte",
    "rarity": "blue",
    "portrait": "eldoria-blue-23"
  },
  {
    "key": "eldoria_blue_24",
    "faction": "Mar da Bruma",
    "motto": "Luto pelo futuro",
    "aura": "aura-eldoria-24",
    "name": "Tork Brumamar",
    "type": "cavalaria",
    "rarity": "blue",
    "portrait": "eldoria-blue-24"
  },
  {
    "key": "eldoria_blue_25",
    "faction": "Rio das Safiras",
    "motto": "A corrente ensina",
    "aura": "aura-eldoria-25",
    "name": "Naia Cristalflo",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-25"
  },
  {
    "key": "eldoria_blue_26",
    "faction": "Mirante das Runas",
    "motto": "Cada marca é aviso",
    "aura": "aura-eldoria-26",
    "name": "Aeron Falcorruna",
    "type": "arqueiro",
    "rarity": "blue",
    "portrait": "eldoria-blue-26"
  },
  {
    "key": "eldoria_blue_27",
    "faction": "Santuário Vesper",
    "motto": "A noite é caminho",
    "aura": "aura-eldoria-27",
    "name": "Livra Vesper",
    "type": "suporte",
    "rarity": "blue",
    "portrait": "eldoria-blue-27"
  },
  {
    "key": "eldoria_purple_28",
    "faction": "Fortaleza Alada",
    "motto": "A distância obedece",
    "aura": "aura-eldoria-28",
    "name": "Eldrin Setearcos",
    "type": "arqueiro",
    "rarity": "purple",
    "portrait": "eldoria-purple-28"
  },
  {
    "key": "eldoria_purple_29",
    "faction": "Vale Celeste",
    "motto": "Que o céu responda",
    "aura": "aura-eldoria-29",
    "name": "Aelira Valnox",
    "type": "suporte",
    "rarity": "purple",
    "portrait": "eldoria-purple-29"
  },
  {
    "key": "eldoria_purple_30",
    "faction": "Coração da Montanha",
    "motto": "Forjamos o amanhã",
    "aura": "aura-eldoria-30",
    "name": "Vardek Solferro",
    "type": "infantaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-30"
  },
  {
    "key": "eldoria_purple_31",
    "faction": "Escarpas dos Dragões",
    "motto": "Voamos em união",
    "aura": "aura-eldoria-31",
    "name": "Sylena Dragonave",
    "type": "cavalaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-31"
  },
  {
    "key": "eldoria_purple_32",
    "faction": "Trono do Estuário",
    "motto": "A água sustenta",
    "aura": "aura-eldoria-32",
    "name": "Draven Corsal",
    "type": "infantaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-32"
  },
  {
    "key": "eldoria_purple_33",
    "faction": "Biblioteca da Aurora",
    "motto": "Conhecer é defender",
    "aura": "aura-eldoria-33",
    "name": "Miren Aureliar",
    "type": "suporte",
    "rarity": "purple",
    "portrait": "eldoria-purple-33"
  },
  {
    "key": "eldoria_purple_34",
    "faction": "Patrulha Celeste",
    "motto": "Vejo antes da aurora",
    "aura": "aura-eldoria-34",
    "name": "Keldra Pratocéu",
    "type": "arqueiro",
    "rarity": "purple",
    "portrait": "eldoria-purple-34"
  },
  {
    "key": "eldoria_purple_35",
    "faction": "Portões Rúnicos",
    "motto": "A ordem protege",
    "aura": "aura-eldoria-35",
    "name": "Eryon Coraçãoruna",
    "type": "infantaria",
    "rarity": "purple",
    "portrait": "eldoria-purple-35"
  },
  {
    "key": "eldoria_purple_36",
    "faction": "Fonte da Montanha",
    "motto": "A memória cura",
    "aura": "aura-eldoria-36",
    "name": "Thalia Neromanto",
    "type": "suporte",
    "rarity": "purple",
    "portrait": "eldoria-purple-36"
  },
  {
    "key": "eldoria_gold_37",
    "faction": "Coroa Real",
    "motto": "A luz nos une",
    "aura": "aura-eldoria-37",
    "name": "Aurelion Auriforte",
    "type": "infantaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-37"
  },
  {
    "key": "eldoria_gold_38",
    "faction": "Templo Radiante",
    "motto": "O sol pertence a todos",
    "aura": "aura-eldoria-38",
    "name": "Zerya Coroasolar",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-38"
  },
  {
    "key": "eldoria_gold_39",
    "faction": "Trono Astral",
    "motto": "Meu aço é promessa",
    "aura": "aura-eldoria-39",
    "name": "Vhaldrin Espadaestelar",
    "type": "infantaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-39"
  },
  {
    "key": "eldoria_gold_40",
    "faction": "Jardim Celeste",
    "motto": "Todo horizonte chama",
    "aura": "aura-eldoria-40",
    "name": "Iskaria Alvorada",
    "type": "arqueiro",
    "rarity": "gold",
    "portrait": "eldoria-gold-40"
  },
  {
    "key": "eldoria_gold_41",
    "faction": "Estepes Reais",
    "motto": "A honra guia",
    "aura": "aura-eldoria-41",
    "name": "Tyren Valcar",
    "type": "cavalaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-41"
  },
  {
    "key": "eldoria_gold_42",
    "faction": "Ninho das Chamas",
    "motto": "Renascer é vencer",
    "aura": "aura-eldoria-42",
    "name": "Maeritha Fênixmar",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-42"
  },
  {
    "key": "eldoria_gold_43",
    "faction": "Salões Radiantes",
    "motto": "Vigio o infinito",
    "aura": "aura-eldoria-43",
    "name": "Caldor Lendaurora",
    "type": "infantaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-43"
  },
  {
    "key": "eldoria_gold_44",
    "faction": "Observatório Solar",
    "motto": "A visão é eterna",
    "aura": "aura-eldoria-44",
    "name": "Lysandra Coronalume",
    "type": "arqueiro",
    "rarity": "gold",
    "portrait": "eldoria-gold-44"
  },
  {
    "key": "eldoria_gold_45",
    "faction": "Céu das Torres",
    "motto": "O trovão é justiça",
    "aura": "aura-eldoria-45",
    "name": "Fenrion Tormenta",
    "type": "cavalaria",
    "rarity": "gold",
    "portrait": "eldoria-gold-45"
  },
  {
    "key": "eldoria_gold_46",
    "faction": "Palácio dos Ventos",
    "motto": "Nenhuma estrela cai",
    "aura": "aura-eldoria-46",
    "name": "Orarya Tronoalto",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-46"
  },
  {
    "key": "eldoria_gold_47",
    "faction": "Jardins Eternos",
    "motto": "Florescemos em guerra",
    "aura": "aura-eldoria-47",
    "name": "Saryndra Infinitaflor",
    "type": "suporte",
    "rarity": "gold",
    "portrait": "eldoria-gold-47"
  }
]);
const HERO_METADATA=Object.freeze([
  {
    "key": "eldoria_white_01",
    "name": "Brann Corvapedra",
    "title": "Escudo de Vento",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-01",
    "portrait_webp": "/assets/art/heroes/izzy-brann-corvapedra.webp",
    "stats": {
      "hp": 775,
      "attack": 127,
      "defense": 158,
      "speed": 37
    },
    "skill": "Dom de Guarda de Corvos",
    "skillDesc": "Dom de Guarda de Corvos: Brann Corvapedra firma a linha de frente em Guarda de Corvos. A infantaria aliada ganha +3.7% de defesa enquanto Brann Corvapedra estiver em campo.",
    "skillPower": 1.42
  },
  {
    "key": "eldoria_white_02",
    "name": "Ina Rosaforte",
    "title": "Lança da Colina",
    "rarity": "white",
    "type": "cavalaria",
    "portrait": "eldoria-white-02",
    "portrait_webp": "/assets/art/heroes/izzy-ina-rosaforte.webp",
    "stats": {
      "hp": 780,
      "attack": 179,
      "defense": 121,
      "speed": 58
    },
    "skill": "Dom de Campos Rosados",
    "skillDesc": "Ina Rosaforte invoca Dom de Campos Rosados: A cavalaria aliada ganha +2.8% de ataque nas marchas lideradas por Ina Rosaforte.",
    "skillPower": 1.54
  },
  {
    "key": "eldoria_white_03",
    "name": "Taren Bosquedouro",
    "title": "Vigia da Fronteira",
    "rarity": "white",
    "type": "arqueiro",
    "portrait": "eldoria-white-03",
    "portrait_webp": "/assets/art/heroes/izzy-taren-bosquedouro.webp",
    "stats": {
      "hp": 705,
      "attack": 221,
      "defense": 104,
      "speed": 51
    },
    "skill": "Dom de Mata do Ouro",
    "skillDesc": "O dom de Mata do Ouro pertence a Taren Bosquedouro. Os arqueiros aliados ganham +4.8% de chance crítica sob o comando de Taren Bosquedouro.",
    "skillPower": 1.66
  },
  {
    "key": "eldoria_white_04",
    "name": "Milla Valtim",
    "title": "Tecelã de Curativos",
    "rarity": "white",
    "type": "suporte",
    "portrait": "eldoria-white-04",
    "portrait_webp": "/assets/art/heroes/izzy-milla-valtim.webp",
    "stats": {
      "hp": 890,
      "attack": 133,
      "defense": 120,
      "speed": 45
    },
    "skill": "Dom de Vale do Cedro",
    "skillDesc": "Milla Valtim sustenta os aliados em Vale do Cedro: Milla Valtim restaura 4.1% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 1.78
  },
  {
    "key": "eldoria_white_05",
    "name": "Orin Pedrafria",
    "title": "Escudeiro das Rochas",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-05",
    "portrait_webp": "/assets/art/heroes/izzy-orin-pedrafria.webp",
    "stats": {
      "hp": 710,
      "attack": 175,
      "defense": 158,
      "speed": 41
    },
    "skill": "Dom de Círculo de Gelo",
    "skillDesc": "Orin Pedrafria firma a linha de frente em Círculo de Gelo: A infantaria aliada ganha +4.5% de defesa enquanto Orin Pedrafria estiver em campo.",
    "skillPower": 1.9
  },
  {
    "key": "eldoria_white_06",
    "name": "Sela Campolume",
    "title": "Cavaleira das Campinas",
    "rarity": "white",
    "type": "cavalaria",
    "portrait": "eldoria-white-06",
    "portrait_webp": "/assets/art/heroes/izzy-sela-campolume.webp",
    "stats": {
      "hp": 715,
      "attack": 227,
      "defense": 121,
      "speed": 56
    },
    "skill": "Dom de Planícies Claras",
    "skillDesc": "Sela Campolume invoca Dom de Planícies Claras: A cavalaria aliada ganha +3.4% de ataque nas marchas lideradas por Sela Campolume.",
    "skillPower": 1.3
  },
  {
    "key": "eldoria_white_07",
    "name": "Fenric Arcoledo",
    "title": "Arco do Poente",
    "rarity": "white",
    "type": "arqueiro",
    "portrait": "eldoria-white-07",
    "portrait_webp": "/assets/art/heroes/izzy-fenric-arcoledo.webp",
    "stats": {
      "hp": 640,
      "attack": 185,
      "defense": 104,
      "speed": 49
    },
    "skill": "Dom de Torres do Poente",
    "skillDesc": "Em Torres do Poente, Fenric Arcoledo usa Dom de Torres do Poente — Os arqueiros aliados ganham +2.6% de chance crítica sob o comando de Fenric Arcoledo.",
    "skillPower": 1.42
  },
  {
    "key": "eldoria_white_08",
    "name": "Nara Ambravia",
    "title": "Guardião do Bálsamo",
    "rarity": "white",
    "type": "suporte",
    "portrait": "eldoria-white-08",
    "portrait_webp": "/assets/art/heroes/izzy-nara-ambravia.webp",
    "stats": {
      "hp": 825,
      "attack": 97,
      "defense": 120,
      "speed": 43
    },
    "skill": "Dom de Círculo Âmbar",
    "skillDesc": "Sob Dom de Círculo Âmbar, Nara Ambravia sustenta os aliados — Nara Ambravia restaura 2.5% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 1.54
  },
  {
    "key": "eldoria_white_09",
    "name": "Alden Ponteluz",
    "title": "Defensor da Ponte",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-09",
    "portrait_webp": "/assets/art/heroes/izzy-alden-ponteluz.webp",
    "stats": {
      "hp": 970,
      "attack": 139,
      "defense": 158,
      "speed": 39
    },
    "skill": "Dom de Ponte da Aurora",
    "skillDesc": "Dom de Ponte da Aurora: Alden Ponteluz firma a linha de frente em Ponte da Aurora. A infantaria aliada ganha +3.9% de defesa enquanto Alden Ponteluz estiver em campo.",
    "skillPower": 1.66
  },
  {
    "key": "eldoria_white_10",
    "name": "Tessa Grangarda",
    "title": "Lança da Guarda",
    "rarity": "white",
    "type": "cavalaria",
    "portrait": "eldoria-white-10",
    "portrait_webp": "/assets/art/heroes/izzy-tessa-grangarda.webp",
    "stats": {
      "hp": 650,
      "attack": 191,
      "defense": 121,
      "speed": 60
    },
    "skill": "Dom de Forte do Trigo",
    "skillDesc": "Em Forte do Trigo, Tessa Grangarda usa Dom de Forte do Trigo — A cavalaria aliada ganha +3.8% de ataque nas marchas lideradas por Tessa Grangarda.",
    "skillPower": 1.78
  },
  {
    "key": "eldoria_white_11",
    "name": "Rurik Vinhamar",
    "title": "Sentinela do Vinhedo",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-11",
    "portrait_webp": "/assets/art/heroes/izzy-rurik-vinhamar.webp",
    "stats": {
      "hp": 775,
      "attack": 163,
      "defense": 194,
      "speed": 41
    },
    "skill": "Dom de Montes Vinhedos",
    "skillDesc": "Rurik Vinhamar invoca Dom de Montes Vinhedos: A infantaria aliada ganha +4.5% de defesa enquanto Rurik Vinhamar estiver em campo.",
    "skillPower": 1.9
  },
  {
    "key": "eldoria_white_12",
    "name": "Elin Corvassol",
    "title": "Arqueira do Sol Baixo",
    "rarity": "white",
    "type": "arqueiro",
    "portrait": "eldoria-white-12",
    "portrait_webp": "/assets/art/heroes/izzy-elin-corvassol.webp",
    "stats": {
      "hp": 640,
      "attack": 245,
      "defense": 50,
      "speed": 48
    },
    "skill": "Dom de Bosque dos Corvos",
    "skillDesc": "Em Bosque dos Corvos, Elin Corvassol usa Dom de Bosque dos Corvos — Os arqueiros aliados ganham +3.2% de chance crítica sob o comando de Elin Corvassol.",
    "skillPower": 1.3
  },
  {
    "key": "eldoria_white_13",
    "name": "Ciro Palhaforte",
    "title": "Escudo da Colheita",
    "rarity": "white",
    "type": "infantaria",
    "portrait": "eldoria-white-13",
    "portrait_webp": "/assets/art/heroes/izzy-ciro-palhaforte.webp",
    "stats": {
      "hp": 905,
      "attack": 187,
      "defense": 158,
      "speed": 37
    },
    "skill": "Dom de Campos da Colheita",
    "skillDesc": "O dom de Campos da Colheita pertence a Ciro Palhaforte. A infantaria aliada ganha +2.9% de defesa enquanto Ciro Palhaforte estiver em campo.",
    "skillPower": 1.42
  },
  {
    "key": "eldoria_white_14",
    "name": "Vina Cristalina",
    "title": "Voz das Fontes",
    "rarity": "white",
    "type": "suporte",
    "portrait": "eldoria-white-14",
    "portrait_webp": "/assets/art/heroes/izzy-vina-cristalina.webp",
    "stats": {
      "hp": 890,
      "attack": 85,
      "defense": 156,
      "speed": 43
    },
    "skill": "Dom de Fontes do Cristal",
    "skillDesc": "Vina Cristalina sustenta os aliados em Fontes do Cristal: Vina Cristalina restaura 2.5% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 1.54
  },
  {
    "key": "eldoria_blue_15",
    "name": "Ivar Ferronévoa",
    "title": "Capitão do Norte",
    "rarity": "blue",
    "type": "infantaria",
    "portrait": "eldoria-blue-15",
    "portrait_webp": "/assets/art/heroes/izzy-ivar-ferronevoa.webp",
    "stats": {
      "hp": 1720,
      "attack": 267,
      "defense": 319,
      "speed": 48
    },
    "skill": "Dom de Muralha Boreal",
    "skillDesc": "Dom de Muralha Boreal: Ivar Ferronévoa firma a linha de frente em Muralha Boreal. A infantaria aliada ganha +6.4% de defesa enquanto Ivar Ferronévoa estiver em campo.",
    "skillPower": 2.66
  },
  {
    "key": "eldoria_blue_16",
    "name": "Lyss Tecevento",
    "title": "Mestra das Brisas",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-16",
    "portrait_webp": "/assets/art/heroes/izzy-lyss-tecevento.webp",
    "stats": {
      "hp": 1585,
      "attack": 349,
      "defense": 175,
      "speed": 61
    },
    "skill": "Dom de Torre do Vento",
    "skillDesc": "Lyss Tecevento crava flechas certeiras em Torre do Vento: Os arqueiros aliados ganham +4.8% de chance crítica sob o comando de Lyss Tecevento.",
    "skillPower": 2.78
  },
  {
    "key": "eldoria_blue_17",
    "name": "Corvin Lumealto",
    "title": "Cavaleiro da Baliza",
    "rarity": "blue",
    "type": "cavalaria",
    "portrait": "eldoria-blue-17",
    "portrait_webp": "/assets/art/heroes/izzy-corvin-lumealto.webp",
    "stats": {
      "hp": 1790,
      "attack": 331,
      "defense": 228,
      "speed": 70
    },
    "skill": "Dom de Faróis Altos",
    "skillDesc": "Dom de Faróis Altos: Corvin Lumealto lidera a carga em Faróis Altos. A cavalaria aliada ganha +5.7% de ataque nas marchas lideradas por Corvin Lumealto.",
    "skillPower": 2.9
  },
  {
    "key": "eldoria_blue_18",
    "name": "Adria Talhapedra",
    "title": "Forjadora de Escudos",
    "rarity": "blue",
    "type": "infantaria",
    "portrait": "eldoria-blue-18",
    "portrait_webp": "/assets/art/heroes/izzy-adria-talhapedra.webp",
    "stats": {
      "hp": 1915,
      "attack": 303,
      "defense": 301,
      "speed": 45
    },
    "skill": "Dom de Forjas de Arven",
    "skillDesc": "O dom de Forjas de Arven pertence a Adria Talhapedra. A infantaria aliada ganha +5.7% de defesa enquanto Adria Talhapedra estiver em campo.",
    "skillPower": 2.3
  },
  {
    "key": "eldoria_blue_19",
    "name": "Beren Escamaluz",
    "title": "Lança da Montanha",
    "rarity": "blue",
    "type": "cavalaria",
    "portrait": "eldoria-blue-19",
    "portrait_webp": "/assets/art/heroes/izzy-beren-escamaluz.webp",
    "stats": {
      "hp": 1920,
      "attack": 355,
      "defense": 264,
      "speed": 66
    },
    "skill": "Dom de Cordilheira Vhal",
    "skillDesc": "O dom de Cordilheira Vhal pertence a Beren Escamaluz. A cavalaria aliada ganha +6.1% de ataque nas marchas lideradas por Beren Escamaluz.",
    "skillPower": 2.42
  },
  {
    "key": "eldoria_blue_20",
    "name": "Veyla Marebrava",
    "title": "Vigia das Ondas",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-20",
    "portrait_webp": "/assets/art/heroes/izzy-veyla-marebrava.webp",
    "stats": {
      "hp": 1520,
      "attack": 397,
      "defense": 175,
      "speed": 59
    },
    "skill": "Dom de Costa das Âncoras",
    "skillDesc": "Dom de Costa das Âncoras: Veyla Marebrava crava flechas certeiras em Costa das Âncoras. Os arqueiros aliados ganham +6.2% de chance crítica sob o comando de Veyla Marebrava.",
    "skillPower": 2.54
  },
  {
    "key": "eldoria_blue_21",
    "name": "Garric Ventroura",
    "title": "Guarda da Rota",
    "rarity": "blue",
    "type": "infantaria",
    "portrait": "eldoria-blue-21",
    "portrait_webp": "/assets/art/heroes/izzy-garric-ventroura.webp",
    "stats": {
      "hp": 1785,
      "attack": 255,
      "defense": 283,
      "speed": 48
    },
    "skill": "Dom de Estradas Rubras",
    "skillDesc": "Dom de Estradas Rubras: Garric Ventroura firma a linha de frente em Estradas Rubras. A infantaria aliada ganha +6.9% de defesa enquanto Garric Ventroura estiver em campo.",
    "skillPower": 2.66
  },
  {
    "key": "eldoria_blue_22",
    "name": "Isen Roscaelo",
    "title": "Maga das Estepes",
    "rarity": "blue",
    "type": "suporte",
    "portrait": "eldoria-blue-22",
    "portrait_webp": "/assets/art/heroes/izzy-isen-roscaelo.webp",
    "stats": {
      "hp": 1770,
      "attack": 237,
      "defense": 281,
      "speed": 54
    },
    "skill": "Dom de Prado Estelar",
    "skillDesc": "Sob Dom de Prado Estelar, Isen Roscaelo sustenta os aliados — Isen Roscaelo restaura 5.9% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 2.78
  },
  {
    "key": "eldoria_blue_23",
    "name": "Selene Cinderval",
    "title": "Curandeira do Vento",
    "rarity": "blue",
    "type": "suporte",
    "portrait": "eldoria-blue-23",
    "portrait_webp": "/assets/art/heroes/izzy-selene-cinderval.webp",
    "stats": {
      "hp": 1835,
      "attack": 249,
      "defense": 299,
      "speed": 55
    },
    "skill": "Dom de Jardins Cinzentos",
    "skillDesc": "Dom de Jardins Cinzentos: Selene Cinderval sustenta os aliados em Jardins Cinzentos. Selene Cinderval restaura 4.9% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 2.9
  },
  {
    "key": "eldoria_blue_24",
    "name": "Tork Brumamar",
    "title": "Saqueador Convertido",
    "rarity": "blue",
    "type": "cavalaria",
    "portrait": "eldoria-blue-24",
    "portrait_webp": "/assets/art/heroes/izzy-tork-brumamar.webp",
    "stats": {
      "hp": 1920,
      "attack": 331,
      "defense": 210,
      "speed": 65
    },
    "skill": "Dom de Mar da Bruma",
    "skillDesc": "Tork Brumamar invoca Dom de Mar da Bruma: A cavalaria aliada ganha +5.4% de ataque nas marchas lideradas por Tork Brumamar.",
    "skillPower": 2.3
  },
  {
    "key": "eldoria_blue_25",
    "name": "Naia Cristalflo",
    "title": "Arqueira das Águas",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-25",
    "portrait_webp": "/assets/art/heroes/izzy-naia-cristalflo.webp",
    "stats": {
      "hp": 1520,
      "attack": 373,
      "defense": 193,
      "speed": 58
    },
    "skill": "Dom de Rio das Safiras",
    "skillDesc": "Em Rio das Safiras, Naia Cristalflo usa Dom de Rio das Safiras — Os arqueiros aliados ganham +4% de chance crítica sob o comando de Naia Cristalflo.",
    "skillPower": 2.42
  },
  {
    "key": "eldoria_blue_26",
    "name": "Aeron Falcorruna",
    "title": "Vigia dos Glifos",
    "rarity": "blue",
    "type": "arqueiro",
    "portrait": "eldoria-blue-26",
    "portrait_webp": "/assets/art/heroes/izzy-aeron-falcorruna.webp",
    "stats": {
      "hp": 1585,
      "attack": 385,
      "defense": 211,
      "speed": 59
    },
    "skill": "Dom de Mirante das Runas",
    "skillDesc": "Sob Dom de Mirante das Runas, Aeron Falcorruna crava flechas certeiras — Os arqueiros aliados ganham +4.6% de chance crítica sob o comando de Aeron Falcorruna.",
    "skillPower": 2.54
  },
  {
    "key": "eldoria_blue_27",
    "name": "Livra Vesper",
    "title": "Sacerdotisa do Eclipse",
    "rarity": "blue",
    "type": "suporte",
    "portrait": "eldoria-blue-27",
    "portrait_webp": "/assets/art/heroes/izzy-livra-vesper.webp",
    "stats": {
      "hp": 1770,
      "attack": 297,
      "defense": 299,
      "speed": 53
    },
    "skill": "Dom de Santuário Vesper",
    "skillDesc": "Dom de Santuário Vesper: Livra Vesper sustenta os aliados em Santuário Vesper. Livra Vesper restaura 5% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 2.66
  },
  {
    "key": "eldoria_purple_28",
    "name": "Eldrin Setearcos",
    "title": "Comandante dos Sete Arcos",
    "rarity": "purple",
    "type": "arqueiro",
    "portrait": "eldoria-purple-28",
    "portrait_webp": "/assets/art/heroes/izzy-eldrin-setearcos.webp",
    "stats": {
      "hp": 4355,
      "attack": 785,
      "defense": 545,
      "speed": 71
    },
    "skill": "Dom de Fortaleza Alada",
    "skillDesc": "O dom de Fortaleza Alada pertence a Eldrin Setearcos. Os arqueiros aliados ganham +8% de chance crítica sob o comando de Eldrin Setearcos.",
    "skillPower": 4.98
  },
  {
    "key": "eldoria_purple_29",
    "name": "Aelira Valnox",
    "title": "Sentinela das Estrelas",
    "rarity": "purple",
    "type": "suporte",
    "portrait": "eldoria-purple-29",
    "portrait_webp": "/assets/art/heroes/izzy-aelira-valnox.webp",
    "stats": {
      "hp": 4540,
      "attack": 697,
      "defense": 633,
      "speed": 65
    },
    "skill": "Dom de Vale Celeste",
    "skillDesc": "Dom de Vale Celeste: Aelira Valnox sustenta os aliados em Vale Celeste. Aelira Valnox restaura 9.9% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 5.1
  },
  {
    "key": "eldoria_purple_30",
    "name": "Vardek Solferro",
    "title": "Senhor das Forjas",
    "rarity": "purple",
    "type": "infantaria",
    "portrait": "eldoria-purple-30",
    "portrait_webp": "/assets/art/heroes/izzy-vardek-solferro.webp",
    "stats": {
      "hp": 4360,
      "attack": 739,
      "defense": 671,
      "speed": 55
    },
    "skill": "Dom de Coração da Montanha",
    "skillDesc": "Vardek Solferro firma a linha de frente em Coração da Montanha: A infantaria aliada ganha +11.1% de defesa enquanto Vardek Solferro estiver em campo.",
    "skillPower": 4.5
  },
  {
    "key": "eldoria_purple_31",
    "name": "Sylena Dragonave",
    "title": "Dama das Asas",
    "rarity": "purple",
    "type": "cavalaria",
    "portrait": "eldoria-purple-31",
    "portrait_webp": "/assets/art/heroes/izzy-sylena-dragonave.webp",
    "stats": {
      "hp": 4365,
      "attack": 791,
      "defense": 634,
      "speed": 76
    },
    "skill": "Dom de Escarpas dos Dragões",
    "skillDesc": "Sylena Dragonave lidera a carga em Escarpas dos Dragões: A cavalaria aliada ganha +8.7% de ataque nas marchas lideradas por Sylena Dragonave.",
    "skillPower": 4.62
  },
  {
    "key": "eldoria_purple_32",
    "name": "Draven Corsal",
    "title": "Guardião das Marés",
    "rarity": "purple",
    "type": "infantaria",
    "portrait": "eldoria-purple-32",
    "portrait_webp": "/assets/art/heroes/izzy-draven-corsal.webp",
    "stats": {
      "hp": 4490,
      "attack": 763,
      "defense": 635,
      "speed": 57
    },
    "skill": "Dom de Trono do Estuário",
    "skillDesc": "Sob Dom de Trono do Estuário, Draven Corsal firma a linha de frente — A infantaria aliada ganha +9.5% de defesa enquanto Draven Corsal estiver em campo.",
    "skillPower": 4.74
  },
  {
    "key": "eldoria_purple_33",
    "name": "Miren Aureliar",
    "title": "Voz das Runas",
    "rarity": "purple",
    "type": "suporte",
    "portrait": "eldoria-purple-33",
    "portrait_webp": "/assets/art/heroes/izzy-miren-aureliar.webp",
    "stats": {
      "hp": 4475,
      "attack": 745,
      "defense": 633,
      "speed": 63
    },
    "skill": "Dom de Biblioteca da Aurora",
    "skillDesc": "Em Biblioteca da Aurora, Miren Aureliar usa Dom de Biblioteca da Aurora — Miren Aureliar restaura 13.1% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 4.86
  },
  {
    "key": "eldoria_purple_34",
    "name": "Keldra Pratocéu",
    "title": "Arqueira do Firmamento",
    "rarity": "purple",
    "type": "arqueiro",
    "portrait": "eldoria-purple-34",
    "portrait_webp": "/assets/art/heroes/izzy-keldra-pratoceu.webp",
    "stats": {
      "hp": 4420,
      "attack": 857,
      "defense": 581,
      "speed": 71
    },
    "skill": "Dom de Patrulha Celeste",
    "skillDesc": "Dom de Patrulha Celeste: Keldra Pratocéu crava flechas certeiras em Patrulha Celeste. Os arqueiros aliados ganham +11.9% de chance crítica sob o comando de Keldra Pratocéu.",
    "skillPower": 4.98
  },
  {
    "key": "eldoria_purple_35",
    "name": "Eryon Coraçãoruna",
    "title": "Custódio do Selo",
    "rarity": "purple",
    "type": "infantaria",
    "portrait": "eldoria-purple-35",
    "portrait_webp": "/assets/art/heroes/izzy-eryon-coracaoruna.webp",
    "stats": {
      "hp": 4360,
      "attack": 715,
      "defense": 689,
      "speed": 60
    },
    "skill": "Dom de Portões Rúnicos",
    "skillDesc": "Sob Dom de Portões Rúnicos, Eryon Coraçãoruna firma a linha de frente — A infantaria aliada ganha +13.1% de defesa enquanto Eryon Coraçãoruna estiver em campo.",
    "skillPower": 5.1
  },
  {
    "key": "eldoria_purple_36",
    "name": "Thalia Neromanto",
    "title": "Guardião das Fontes",
    "rarity": "purple",
    "type": "suporte",
    "portrait": "eldoria-purple-36",
    "portrait_webp": "/assets/art/heroes/izzy-thalia-neromanto.webp",
    "stats": {
      "hp": 4345,
      "attack": 697,
      "defense": 615,
      "speed": 60
    },
    "skill": "Dom de Fonte da Montanha",
    "skillDesc": "Thalia Neromanto sustenta os aliados em Fonte da Montanha: Thalia Neromanto restaura 12.9% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 4.5
  },
  {
    "key": "eldoria_gold_37",
    "name": "Aurelion Auriforte",
    "title": "Rei da Primeira Aurora",
    "rarity": "gold",
    "type": "infantaria",
    "portrait": "eldoria-gold-37",
    "portrait_webp": "/assets/art/heroes/izzy-aurelion-auriforte.webp",
    "stats": {
      "hp": 7490,
      "attack": 1199,
      "defense": 1043,
      "speed": 71
    },
    "skill": "Dom da Coroa Real",
    "skillDesc": "O dom de Coroa Real pertence a Aurelion Auriforte. A infantaria aliada ganha +9.9% de defesa enquanto Aurelion Auriforte estiver em campo.",
    "skillPower": 6.12
  },
  {
    "key": "eldoria_gold_38",
    "name": "Zerya Coroasolar",
    "title": "Imperatriz da Alvorada",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-38",
    "portrait_webp": "/assets/art/heroes/izzy-zerya-coroasolar.webp",
    "stats": {
      "hp": 7475,
      "attack": 1181,
      "defense": 1041,
      "speed": 77
    },
    "skill": "Dom de Templo Radiante",
    "skillDesc": "O dom de Templo Radiante pertence a Zerya Coroasolar. Zerya Coroasolar restaura 18.1% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 6.24
  },
  {
    "key": "eldoria_gold_39",
    "name": "Vhaldrin Espadaestelar",
    "title": "General das Estrelas",
    "rarity": "gold",
    "type": "infantaria",
    "portrait": "eldoria-gold-39",
    "portrait_webp": "/assets/art/heroes/izzy-vhaldrin.webp",
    "stats": {
      "hp": 7620,
      "attack": 1223,
      "defense": 1079,
      "speed": 73
    },
    "skill": "Dom de Trono Astral",
    "skillDesc": "Sob Dom de Trono Astral, Vhaldrin Espadaestelar firma a linha de frente — A infantaria aliada ganha +10.4% de defesa enquanto Vhaldrin Espadaestelar estiver em campo.",
    "skillPower": 6.36
  },
  {
    "key": "eldoria_gold_40",
    "name": "Iskaria Alvorada",
    "title": "Senhora dos Mil Ventos",
    "rarity": "gold",
    "type": "arqueiro",
    "portrait": "eldoria-gold-40",
    "portrait_webp": "/assets/art/heroes/izzy-iskaria-alvorada.webp",
    "stats": {
      "hp": 7160,
      "attack": 1305,
      "defense": 935,
      "speed": 86
    },
    "skill": "Dom de Jardim Celeste",
    "skillDesc": "Iskaria Alvorada crava flechas certeiras em Jardim Celeste: Os arqueiros aliados ganham +15.1% de chance crítica sob o comando de Iskaria Alvorada.",
    "skillPower": 6.48
  },
  {
    "key": "eldoria_gold_41",
    "name": "Tyren Valcar",
    "title": "Cavaleiro da Coroa",
    "rarity": "gold",
    "type": "cavalaria",
    "portrait": "eldoria-gold-41",
    "portrait_webp": "/assets/art/heroes/izzy-tyren.webp",
    "stats": {
      "hp": 7365,
      "attack": 1287,
      "defense": 988,
      "speed": 95
    },
    "skill": "Dom de Estepes Reais",
    "skillDesc": "O dom de Estepes Reais pertence a Tyren Valcar. A cavalaria aliada ganha +14.4% de ataque nas marchas lideradas por Tyren Valcar.",
    "skillPower": 6.6
  },
  {
    "key": "eldoria_gold_42",
    "name": "Maeritha Fênixmar",
    "title": "Guardião da Fênix",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-42",
    "portrait_webp": "/assets/art/heroes/izzy-maeritha-fenixmar.webp",
    "stats": {
      "hp": 7410,
      "attack": 1145,
      "defense": 1041,
      "speed": 75
    },
    "skill": "Dom de Ninho das Chamas",
    "skillDesc": "Maeritha Fênixmar invoca Dom de Ninho das Chamas: Maeritha Fênixmar restaura 15.1% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 6
  },
  {
    "key": "eldoria_gold_43",
    "name": "Caldor Lendaurora",
    "title": "Mestre das Lâminas",
    "rarity": "gold",
    "type": "infantaria",
    "portrait": "eldoria-gold-43",
    "portrait_webp": "/assets/art/heroes/izzy-caldor-lendaurora.webp",
    "stats": {
      "hp": 7555,
      "attack": 1187,
      "defense": 1079,
      "speed": 71
    },
    "skill": "Dom de Salões Radiantes",
    "skillDesc": "Caldor Lendaurora firma a linha de frente em Salões Radiantes: A infantaria aliada ganha +15.6% de defesa enquanto Caldor Lendaurora estiver em campo.",
    "skillPower": 6.12
  },
  {
    "key": "eldoria_gold_44",
    "name": "Lysandra Coronalume",
    "title": "Vigia do Sol Duplo",
    "rarity": "gold",
    "type": "arqueiro",
    "portrait": "eldoria-gold-44",
    "portrait_webp": "/assets/art/heroes/izzy-lysandra-coronalume.webp",
    "stats": {
      "hp": 7420,
      "attack": 1269,
      "defense": 935,
      "speed": 84
    },
    "skill": "Dom de Observatório Solar",
    "skillDesc": "Em Observatório Solar, Lysandra Coronalume usa Dom de Observatório Solar — Os arqueiros aliados ganham +14.3% de chance crítica sob o comando de Lysandra Coronalume.",
    "skillPower": 6.24
  },
  {
    "key": "eldoria_gold_45",
    "name": "Fenrion Tormenta",
    "title": "Lança da Tempestade",
    "rarity": "gold",
    "type": "cavalaria",
    "portrait": "eldoria-gold-45",
    "portrait_webp": "/assets/art/heroes/izzy-fenrion.webp",
    "stats": {
      "hp": 7300,
      "attack": 1251,
      "defense": 988,
      "speed": 93
    },
    "skill": "Dom de Céu das Torres",
    "skillDesc": "Fenrion Tormenta invoca Dom de Céu das Torres: A cavalaria aliada ganha +11.4% de ataque nas marchas lideradas por Fenrion Tormenta.",
    "skillPower": 6.36
  },
  {
    "key": "eldoria_gold_46",
    "name": "Orarya Tronoalto",
    "title": "Protetora do Firmamento",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-46",
    "portrait_webp": "/assets/art/heroes/izzy-orarya-tronoalto.webp",
    "stats": {
      "hp": 7345,
      "attack": 1193,
      "defense": 1041,
      "speed": 79
    },
    "skill": "Dom de Palácio dos Ventos",
    "skillDesc": "O dom de Palácio dos Ventos pertence a Orarya Tronoalto. Orarya Tronoalto restaura 12.1% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 6.48
  },
  {
    "key": "eldoria_gold_47",
    "name": "Saryndra Infinitaflor",
    "title": "Dama da Rosa Dourada",
    "rarity": "gold",
    "type": "suporte",
    "portrait": "eldoria-gold-47",
    "portrait_webp": "/assets/art/heroes/izzy-saryndra.webp",
    "stats": {
      "hp": 7410,
      "attack": 1205,
      "defense": 1059,
      "speed": 80
    },
    "skill": "Dom de Jardins Eternos",
    "skillDesc": "Dom de Jardins Eternos: Saryndra Infinitaflor sustenta os aliados em Jardins Eternos. Saryndra Infinitaflor restaura 13.2% da vida máxima dos aliados no início de cada batalha.",
    "skillPower": 6.6
  }
]);
export const EXPANSION_HERO_TEMPLATES=Object.freeze(Object.fromEntries(HERO_METADATA.map(({key,...rest})=>[key,Object.freeze(rest)])));
export const EXPANSION_HERO_IDENTITIES=Object.freeze(Object.fromEntries(EXPANSION_DATA.map(hero=>[hero.key,Object.freeze({
 faction:hero.faction,
 aura:hero.aura,
 aura_label:"Insígnia de "+hero.name,
 lore:hero.name+" protege "+hero.faction+" e conduz os "+({infantaria:"defensores",arqueiro:"batedores",cavalaria:"cavaleiros",suporte:"aliados"}[hero.type])+" do reino do Clash of Izzy.",
 motto:hero.motto
})])));
export const EXPANSION_HERO_PORTRAITS=Object.freeze(EXPANSION_DATA.map(hero=>hero.portrait));
