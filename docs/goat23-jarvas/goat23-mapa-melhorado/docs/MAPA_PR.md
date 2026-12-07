# PR sugerido — GOAT 23: mapa do mundo melhorado (navegação)

**Título sugerido:** `GOAT 23: mapa do mundo — zoom 5 níveis, salto por coordenada e minimapa`

**Branch:** `goat23/avancar-tudo` (ainda a criar — escrita no GitHub bloqueada
com 403; ver `RELATORIO.md`)

## O que muda
- `world-map-viewport.js`: zoom discreto 1–5 (era contínuo 1–3), salto por
  coordenada (`jumpToWorldPoint`), minimapa (`minimapPoint`,
  `minimapViewportRect`), rótulo do nível de zoom e camadas por nível.
  Exportações antigas intactas.
- `styles/world-map-hud.css` (novo): barra de coordenada, filtros em chips,
  minimapa, rótulos de zona, alvo de toque 48 px, estado de proteção.
- `tests/world-map-viewport.test.js` (novo): 9 testes, todos passando.

## O que NÃO muda
- Produção intocada; nenhuma flag alterada.
- Coordenadas dos castelos intocadas (grade determinística mantida).
- Tempo de marcha, recompensas, preços e pagamentos intocados.
- Teletransporte do jogador continua inexistente — o salto aqui é só da
  câmera, não move o castelo (função nova em PR separado).

## Como testar (Preview, com 4X ligado)
1. Abrir o mapa, zoom 1→5, confirmar o rótulo (Reino → Detalhe).
2. Digitar uma coordenada conhecida e ir; confirmar o centro da tela.
3. Clicar no minimapa e confirmar que a câmera vai ao ponto.
4. Filtrar "só monstros" e confirmar que só pins de monstro aparecem.
5. Confirmar que em zoom 1 aparece "Zona de Recursos Nv." e que nós
   próximos viram um pin de grupo com a contagem.

## Riscos
- Zoom máximo 3→5: o clamp antigo travava em 3; qualquer chamador que
  assumia zoom ≤ 3 passa a ver até 5 (só apresentação).
- O minimapa e o salto dependem do setor carregado; fora do setor, o
  chamador precisa pedir o setor ao servidor antes de aplicar a viewport.
