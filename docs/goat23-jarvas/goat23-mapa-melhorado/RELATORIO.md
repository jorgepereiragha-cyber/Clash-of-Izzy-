# GOAT 23 — Mapa do mundo melhorado: relatório

**Base:** `jorgepereiragha-cyber/Clash-of-Izzy-`, `main` 5111b34, lida só pela
API do GitHub em 05/12/2026. **Nenhum clone/build/teste local do repo, nenhum
deploy, nenhum pagamento, nada aplicado no repo.**

**Pedido do Jorge:** mapa de mundo aberto como o Clash of Kings, mesma
configuração e mesma qualidade de imagem, melhor que a versão anterior.
Referência: as 5 capturas dele (padrão de layout/qualidade, arte original —
nada copiado). Critério de pronto: sem o padrão Clash of Kings, não estamos
prontos.

**Pasta desta entrega:** `~/workspace/goat23-mapa-melhorado/` — 6 arquivos.

## O que o mapa é hoje (verificado)

- Mundo único compartilhado, região 1; castelos em grade determinística de 20
  colunas, espaçados 5 tiles; setor carregado de 49×41 tiles, 40 castelos por
  página.
- 3D (Three.js) + 2D fallback; rio e relevo são funções puras; zoom contínuo
  de 1× a 3×; busca só por nome do reino.
- **Não há** salto por coordenada, minimapa, filtros, rótulo de zona nem
  leitura de coordenada na tela (`world.html` só tem "100%", dica de arrastar
  e legenda Neutro / Seu / Outro).
- Monstros existem no código (prévia até 50, respawn por geração), mas a caça
  está **desligada em produção** e o combate/saque "ainda não estão
  conectados".
- **Teletransporte do jogador não existe** (0 ocorrências de `teleport` no
  repo); só realocação administrativa.
- A grade 50×50 é da **cidade**, não do mundo — não confundir.

## O que foi preparado

| Arquivo | Mudança |
|---|---|
| `world-map-viewport.js` | Substituição direta: zoom em 5 níveis discretos [1, 1.5, 2, 3, 5] com rótulo em pt-BR (Reino → Detalhe), salto por coordenada, minimapa na mesma projeção tática, camadas por nível. Exportações antigas intactas |
| `world-map-hud.css` | Novo: barra de coordenada + salto, filtros em chips, minimapa, rótulos "Zona de Recursos Nv.", alvo de toque 48 px, faixa de proteção do próprio castelo |
| `tests/world-map-viewport.test.js` | Novo: 9 testes, **9 passando** (`node --test`) |
| `docs/MAPA_ESPECIFICACAO.md` | Diagnóstico + especificação: grade/coordenadas (não mudam), zoom, zonas Nv. 1–6, monstros, ícones/HUD, meta de FPS |
| `docs/MAPA_MELHORADO_PLANO.md` | Plano em 4 fases (navegação → zonas/monstros → teletransporte → FPS medido) |
| `docs/MAPA_PR.md` | Texto pronto do PR para a branch `goat23/avancar-tudo` |

Detalhes na especificação: zonas Nv. 1–2 na borda (seguro), Nv. 5–6 perto do
trono (disputa); em zoom 1 os nós próximos viram pin de grupo com a contagem
em vez de sumirem; pins passam a usar a arte original do atlas 2D, com emoji
só como fallback.

## O que ficou pendente / precisa do Jorge

1. **Escrita no GitHub bloqueada (403)** — mesmo bloqueio das fases 1–2: a
   branch `goat23/avancar-tudo` não existe e a instalação do app Muse não tem
   escrita. Jorge precisa liberar Contents/Pull requests: Read and write, ou
   criar ele mesmo a branch. Sem isso, nada sobe.
2. **Ligação do HUD em `world-map.js`/`world.html`** — os arquivos desta
   entrega são a base; a ligação (barra, filtros, minimapa) é um PR pequeno
   separado, depois que a branch existir.
3. **Caça a monstros** — ligar flags em Preview não basta: combate e saque
   precisam ser conectados (fase B).
4. **Teletransporte do jogador** — função nova (item, custo, cooldown,
   validação no servidor, skin acompanhando). Fase C, PR separado.
5. **FPS** — meta de 30 FPS não medida; medir em Android físico antes de
   anunciar.
6. **Mundo canônico em produção** — continua desligado e "não verificado";
   o mapa melhorado só vai para produção depois dessa verificação, senão o
   próximo deploy desliga o 4X (divergência health ao vivo × main).

## Validação feita (só nos arquivos preparados, sem executar código do repo)
- `node --check` nos 2 arquivos JS; `node --test`: 9 testes, 9 passando
  (um teste foi corrigido durante a validação — a expectativa do canto
  norte estava invertida; o código estava certo).
- Conferido que `world-map-viewport.js` mantém todas as exportações da main.
