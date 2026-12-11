// Trono de Gelo no centro do mapa-múndi (pedido do Jorge).
// Apresentação pintada sobre o marcador central já existente (território
// "throne" em X 0 · Z 0): nenhum sistema novo, nenhuma conquista ou poder
// inventados. A Guerra do Trono real segue as regras do servidor; a pele
// de gelo é proposta visual aguardando homologação.
export const ICE_THRONE_CENTER = Object.freeze({
  name: "Trono de Gelo de Eldoria",
  shortName: "Trono de Gelo",
  x: 0,
  z: 0,
  coordsLabel: "X 0 · Z 0",
  art: "/assets/art/items/izzy-trono-gelo.webp",
  note: "Proposta visual aguardando homologação · sem conquista nem poder novos; a Guerra do Trono segue as regras do servidor.",
});

export function isIceThroneCenter(territory) {
  return territory?.territory_kind === "throne";
}
