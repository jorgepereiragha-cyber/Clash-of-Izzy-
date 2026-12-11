// Trono de Gelo no centro do mapa-múndi (pedido do Jorge).
// Apresentação pintada sobre o marcador central já existente (território
// "throne" em X 0 · Z 0): nenhum sistema novo, nenhuma conquista ou poder
// inventados. A Guerra do Trono real segue as regras do servidor; a pele
// de gelo é proposta visual aguardando homologação.
//
// Regra de participação pedida pelo Jorge (11/12/2026): só alianças com
// no mínimo 20 membros podem participar do Trono. O servidor ainda NÃO
// impõe esse mínimo (throne-war.js exige apenas ser membro de uma
// aliança), por isso a regra é rotulada como proposta aguardando
// homologação — exibida com clareza, sem fingir imposição.
export const ICE_THRONE_MIN_ALLIANCE_MEMBERS = 20;

export const ICE_THRONE_PARTICIPATION_RULES = Object.freeze([
  "Somente alianças com no mínimo 20 membros podem participar do Trono de Gelo (regra proposta, aguardando homologação no servidor).",
  "É preciso pertencer a uma aliança e ter Castelo nível 10 ou mais.",
  "Cerco com 200 a 10.000 tropas, somente na fase Guerra do Trono.",
  "Escudo inicial de 35 dias, preparação de 24 horas, disputa de 8 horas e ciclo de 7 dias.",
  "Vence quem mantiver 150 minutos de ocupação contínua dentro da disputa para a coroação.",
  "A aliança precisa estar ativa no reino para participar (regra proposta, aguardando homologação no servidor).",
  "A liderança da aliança declara a participação antes da janela da Guerra do Trono (regra proposta, aguardando homologação no servidor).",
  "A aliança vencedora mantém o Trono de Gelo até a próxima guerra (regra proposta, aguardando homologação no servidor).",
]);

export const ICE_THRONE_CENTER = Object.freeze({
  name: "Trono de Gelo de Eldoria",
  shortName: "Trono de Gelo",
  x: 0,
  z: 0,
  coordsLabel: "X 0 · Z 0",
  art: "/assets/art/items/izzy-trono-gelo.webp",
  minimumAllianceMembers: ICE_THRONE_MIN_ALLIANCE_MEMBERS,
  participationRule:
    "Alianças com no mínimo 20 membros (regra proposta, aguardando homologação)",
  participationRules: ICE_THRONE_PARTICIPATION_RULES,
  note: "Proposta visual aguardando homologação · sem conquista nem poder novos; a Guerra do Trono segue as regras do servidor.",
});

export function isIceThroneCenter(territory) {
  return territory?.territory_kind === "throne";
}
