import { EXPANSION_HERO_IDENTITIES } from "./hero-expansion.js";
// Identidade narrativa, auras e referências culturais do universo Clash of Izzy.
// Chaves hero_key permanecem estáveis para preservar inventários já existentes.
export const HERO_IDENTITIES=Object.freeze({
  soldado_basico:Object.freeze({faction:"Muralha de Arven",aura_label:"Brasa da Muralha",lore:"Darian cresceu entre os ferreiros de Arven e protege os portões do reino.",motto:"A coragem começa em casa.",aura:"aura-ember"}),
  arqueiro_comum:Object.freeze({faction:"Vigias de Miraval",aura_label:"Vento das Folhas",lore:"Lyria vigia a copa das árvores e avisa os aliados antes de cada invasão.",motto:"A floresta vê primeiro.",aura:"aura-leaf"}),
  cavaleiro_iniciante:Object.freeze({faction:"Lanças do Oeste",aura_label:"Centelha da Investida",lore:"Torven e seus companheiros atravessam as planícies para socorrer postos isolados.",motto:"Chego antes da tempestade.",aura:"aura-charge"}),
  curandeiro_aldeia:Object.freeze({faction:"Círculo de Âmbar",aura_label:"Luz das Ervas",lore:"Elara reúne os saberes das aldeias e trata os feridos do exército.",motto:"Nenhuma vida será esquecida.",aura:"aura-herb"}),
  capitao_espada:Object.freeze({faction:"Guarda de Arven",aura_label:"Aço Vigilante",lore:"Rovan lidera os defensores da fortaleza e treina os novos comandantes.",motto:"A espada é o último recurso.",aura:"aura-steel"}),
  mestre_arco:Object.freeze({faction:"Olhos de Miraval",aura_label:"Flecha do Horizonte",lore:"Serin coordena as torres de observação com flechas-sinal.",motto:"Vigiar também é proteger.",aura:"aura-arrow"}),
  cavaleiro_dragao:Object.freeze({faction:"Ordem da Escama",aura_label:"Fogo das Montanhas",lore:"Veyron protege os ninhos dos dragões de Vhal, que o reconhecem como aliado.",motto:"Uma chama, um juramento.",aura:"aura-dragon"}),
  sacerdotisa_luar:Object.freeze({faction:"Oráculo das Marés",aura_label:"Névoa de Pratalua",lore:"Maelis acompanha as marés de magia que atravessam Clash of Izzy.",motto:"Mesmo na noite, haverá caminho.",aura:"aura-moon"}),
  rei_artur:Object.freeze({faction:"Coroa de Aurendal",aura_label:"Aurora do Juramento",lore:"Arthelion uniu as casas de Aurendal para defender as Sete Lâminas.",motto:"Reinar é servir.",aura:"aura-crown"}),
  merlin_arquimago:Object.freeze({faction:"Colégio Astral",aura_label:"Runa das Constelações",lore:"Meridran interpreta as constelações para proteger a cidade arcana.",motto:"Sabedoria antes de poder.",aura:"aura-astral"}),
  joana_darc:Object.freeze({faction:"Sentinelas de Valen",aura_label:"Escudo da Chama Viva",lore:"Serah guarda o farol de Valen, um refúgio para quem fugiu da guerra.",motto:"A esperança é minha armadura.",aura:"aura-flame"}),
  genghis_khan:Object.freeze({faction:"Clãs de Khal",aura_label:"Trovão da Estepe",lore:"Kharzun conhece cada passagem do mar de capim e lidera as marchas de cavalaria.",motto:"O horizonte não é o limite.",aura:"aura-steppe"}),
  kael_sunwarden:Object.freeze({faction:"Guardiões do Sol",aura_label:"Guarda do Sol",lore:"Kael, o primeiro sentinela da alvorada, guia os defensores do reino.",motto:"A luz encontrará o caminho.",aura:"aura-sun"}),
  amun_ra_solar:Object.freeze({faction:"Panteão das Areias",aura_label:"Disco Solar",lore:"Releitura da figura mitológica egípcia Amon-Rá como comandante do sol em Clash of Izzy.",motto:"Que a luz guie o reino.",aura:"solar"}),
  anubis_duat:Object.freeze({faction:"Panteão das Areias",aura_label:"Balança do Duat",lore:"Releitura da figura mitológica egípcia Anúbis como guardião dos juramentos.",motto:"Nenhum voto será esquecido.",aura:"duat"}),
  isis_eternal_wings:Object.freeze({faction:"Panteão das Areias",aura_label:"Asas Eternas",lore:"Releitura da figura mitológica egípcia Ísis como protetora dos exércitos.",motto:"Cuidar também é lutar.",aura:"wings"}),
  horus_eternal_eye:Object.freeze({faction:"Panteão das Areias",aura_label:"Olho do Falcão",lore:"Releitura da figura mitológica egípcia Hórus como vigia dos céus de Clash of Izzy.",motto:"A visão antecede a vitória.",aura:"falcon"}),
  sekhmet_crimson_lioness:Object.freeze({faction:"Panteão das Areias",aura_label:"Leoa Carmesim",lore:"Releitura da figura mitológica egípcia Sekhmet como líder das forças de choque.",motto:"Uma força para defender.",aura:"crimson"}),
  odin_awakened:Object.freeze({faction:"Lendas de Valhalla",aura_label:"Corvos do Destino",lore:"Releitura da figura mitológica nórdica Odin para a temporada de Valhalla.",motto:"Toda escolha deixa memória.",aura:"aura-ravens"}),
  thor_ragnarok:Object.freeze({faction:"Lendas de Valhalla",aura_label:"Trovão Antigo",lore:"Releitura da figura mitológica nórdica Thor para a temporada de Valhalla.",motto:"O céu responde aos valentes.",aura:"aura-thunder"}),
  freya_vanir:Object.freeze({faction:"Lendas de Valhalla",aura_label:"Aurora Vanir",lore:"Releitura da figura mitológica nórdica Freyja para a temporada de Valhalla.",motto:"A esperança renova a força.",aura:"aura-vanir"}),
  loki_chaos:Object.freeze({faction:"Lendas de Valhalla",aura_label:"Sombra do Ardil",lore:"Releitura da figura mitológica nórdica Loki para a temporada de Valhalla.",motto:"A resposta pode ser um enigma.",aura:"aura-trickster"}),
  valhalla_king:Object.freeze({faction:"Lendas de Valhalla",aura_label:"Trono Estelar",lore:"Comandante lendário da temporada de Valhalla; protege as memórias dos combatentes.",motto:"Nenhuma canção é esquecida.",aura:"aura-starlight"}),
  ...EXPANSION_HERO_IDENTITIES
});
