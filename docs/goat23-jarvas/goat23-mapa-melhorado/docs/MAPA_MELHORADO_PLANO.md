# GOAT 23 — Plano do mapa melhorado

**Ordem:** depois das fases 1–2 (nome GOAT 23 + 4X só em Preview). O mapa só
pode ser homologado em Preview com as flags 4X ligadas; em produção continua
desligado até o mundo canônico ser verificado.

## Fase A — Navegação (esta entrega, PR único)
1. Subir `world-map-viewport.js` (substituição direta), `world-map-hud.css`
   (novo, incluir em `world.html`) e `tests/world-map-viewport.test.js`.
2. Ligar em `world-map.js` / `world.html` (PR separado, pequeno): barra de
   coordenada + salto, chips de filtro, minimapa (canvas com
   `minimapPoint`/`minimapViewportRect`), rótulos de zona em zoom 1,
   agrupamento de nós em zoom 1, contador de proteção no próprio castelo.
   Só apresentação — nenhuma chamada nova ao servidor além do setor que já
   existe.
3. CI verde + teste manual em Preview: abrir o mapa, zoom 1→5, salto para
   uma coordenada conhecida, clique no minimapa, filtro "só monstros",
   marchas visíveis na rota.

## Fase B — Zonas e monstros (PR separado)
1. Definir as 6 zonas de recursos no servidor a partir do nível do nó
   (tabela na especificação §3.4) e expor o nível no setor que já vem.
2. Tempo de respawn do monstro no pin + filtro; ligar a caça em Preview
   (flags) e conectar combate/saque — hoje o catálogo diz que não estão
   conectados, então isto é trabalho, não só ligar flag.
3. Teste: caçar um monstro em Preview, receber o saque uma única vez,
   respawn na hora certa.

## Fase C — Teletransporte do jogador (PR separado, função nova)
1. Item de teletransporte, custo, cooldown e regras de destino, tudo
   validado no servidor.
2. Ao teleportar, atualizar juntos: castelo no mapa, cidade e skin equipada.
3. Teste em Preview com 2 contas: teleportar para perto do trono e para a
   borda, confirmar que a skin acompanhou e que não há duplicata.

## Fase D — Desempenho (medição em Android físico)
1. Medir FPS no mapa 3D e no 2D em Android intermediário, com 40 castelos
   na tela e marchas ativas.
2. Ligar o gatilho de fallback automático para 2D se FPS < 24 por 5 s.
3. Só anunciar "30 FPS" depois da medição.

## Checklist antes de abrir o PR
- [ ] `node --test tests/world-map-viewport.test.js` verde (9 testes)
- [ ] `world-map-viewport.js` mantém todas as exportações antigas
- [ ] Produção intocada (nenhuma flag mudada neste PR)
- [ ] Nenhuma coordenada de castelo alterada
- [ ] Nenhum segredo, preço ou pagamento neste PR

## Checklist antes de homologar em Preview
- [ ] Flags 4X ligadas só em Preview (fases 1–2)
- [ ] Mapa abre, zoom 1–5 funciona, salto por coordenada funciona
- [ ] Minimapa clica e leva ao ponto certo
- [ ] Marcha aparece na rota e some ao chegar
- [ ] Monstro mostra nível, HP e respawn
- [ ] FPS medido em Android físico
