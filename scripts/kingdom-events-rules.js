// Regra de participação dos eventos do reino (pedido do Jorge, 11/12/2026):
// eventos do reino também exigem estar em uma aliança para participar,
// no mesmo espírito das regras do Trono de Gelo.
//
// O servidor ainda NÃO impõe essa exigência (o evento do Anjo da Morte e
// os demais eventos não conferem aliança na participação), por isso a
// regra é rotulada como proposta aguardando homologação — exibida com
// clareza nas telas de eventos, sem fingir imposição nem inventar
// mecânica. Impor de verdade exige backend atrás dos gates.
export const KINGDOM_EVENTS_ALLIANCE_RULE =
  "Para participar dos eventos do reino é preciso estar em uma aliança (regra proposta, aguardando homologação no servidor).";

export const KINGDOM_EVENTS_PARTICIPATION_RULES = Object.freeze([
  KINGDOM_EVENTS_ALLIANCE_RULE,
  "Vale para os eventos mundiais e chefes do reino, como o Anjo da Morte e as caçadas de chefes.",
  "Quem ainda não tem aliança pode entrar em uma ou fundar a sua na tela da aliança antes da janela do evento.",
  "Recompensa diária e benefícios pessoais não são eventos do reino e seguem as regras próprias do servidor.",
]);

export const KINGDOM_EVENTS_RULES_NOTE =
  "Até a homologação, o servidor ainda não bloqueia quem participa sem aliança; a regra acima é proposta exibida para preparação dos jogadores.";
