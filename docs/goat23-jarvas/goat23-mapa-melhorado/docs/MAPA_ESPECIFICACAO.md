# GOAT 23 — Mapa do mundo: especificação da melhoria

**Base:** `jorgepereiragha-cyber/Clash-of-Izzy-`, `main` 5111b34, lida só pela API
do GitHub em 05/12/2026. **Nada foi aplicado no repo, nenhum deploy, nenhum
pagamento.** Arquivos prontos para a branch `goat23/avancar-tudo` (ainda
bloqueada por falta de escrita no GitHub — ver `RELATORIO.md`).

**Referência:** as 5 capturas do Jorge, em especial `32213_0_23se.jpg` (mapa do
mundo) e `32217_2_cou6.jpg` (cidade isométrica). O padrão é de layout e
qualidade: losango do mapa, etiquetas de zona, HUD no topo, menu em baixo.
**Arte original** — nada aqui copia imagem, logo ou marca do Clash of Kings.

**Critério de pronto do Jorge (05/12/2026):** sem o padrão Clash of Kings, não
estamos prontos. O mapa é parte desse critério.

---

## 1. O que o mapa é hoje (verificado no código)

| Item | Hoje (main 5111b34) |
|---|---|
| Mundo | Um mundo compartilhado ("Eldoria"), região 1. Castelos em grade determinística de 20 colunas, espaçados 5 tiles: `mapX = ((id−1 mod 20) − 10) × 5`, `mapZ = (floor((id−1)/20) − 10) × 5` (`shared-world-coordinates.js`) |
| Setor carregado | 49×41 tiles (`world-map-sector.js`: `HALF_WIDTH 24`, `HALF_HEIGHT 20`), 40 castelos por página com cursor, recursos sem paginação no setor |
| Visual | 3D Three.js (`world-map-3d.js`) + 2D fallback; fundo é gradiente radial verde + grade de pontos; rio e relevo são funções puras (`scripts/world-map-terrain.js`: rio de x −50 a 52, altura por senos) |
| Zoom | Contínuo, de 1× a 3×, com pinça ancorada (`world-map-viewport.js`) |
| Navegação | Arrastar + botões +/−. Busca só por nome do reino (`?search=`). **Não há salto por coordenada, minimapa, filtros nem rótulo de zona** (`world.html` só tem "100%", dica de arrastar e legenda Neutro / Seu / Outro) |
| Pins | Emoji (🌾🪵🪨⛓️🪙) + arte 2D do atlas (`kingdom-2d-art-atlas.js`); castelo com arte por skin/nível; trono com estado (escudo/disputa); monstro com HP, retrato e prontidão (pronto/energia/bloqueado/renascendo) |
| Marchas | Animadas no 2D fallback; rota cortada no limite do setor (`clipWorldRoute`); relógio do servidor |
| Monstros | `world-monsters.js`: prévia até 50 por região, respawn por geração com anti-duplicata. **Desligados em produção** — exigem 4X + contabilidade + caça + mundo canônico, tudo `"false"` na main; catálogo admite combate e saque "ainda não conectados" |
| Recursos/expedições | Nós no mapa com coleta, retorno e overflow; 3 flags de produção `"false"`; coleta de 5 min `"false"` |
| Teletransporte | **Não existe para o jogador** (busca por `teleport` no repo: 0 ocorrências). Só existe realocação administrativa canônica |
| Realtime | Durable Object `EldoriaRoom` avisa `world_changed`; mapa recarrega por invalidação, não por decisão do cliente |
| Grade 50×50 | **É da cidade, não do mundo** (`kingdom_buildings.position_x/z`, −25 a +25). Não confundir: o mapa do mundo não tem grade 50×50 |

## 2. O que está errado para o padrão Clash of Kings

1. **Não dá para achar nada.** Sem coordenada, sem minimapa, sem filtro, o jogador só acha o próprio castelo e o que estiver na tela. Na referência, o mapa mostra zonas nomeadas e o jogador vai direto ao ponto.
2. **Zoom curto e sem níveis.** 3× não basta para ler nível de nó e nome de castelo; zoom contínuo deixa texto em escala quebrada.
3. **Legibilidade.** Pins de emoji + texto de 9–10 px somem em zoom 1; nós de recurso próximos se sobrepõem (só existe a separação de 44 px, sem agrupar — o nó some sem aviso).
4. **Sem contexto de zona.** Não há "Zona de Recursos Nv. 1–6" como na captura de referência; o jogador não sabe onde vale a pena coletar.
5. **Monstro sem contexto.** O pin existe, mas sem filtro "só monstros" e sem tempo de respawn visível; e a caça está desligada em produção.
6. **Sem FPS medido.** Não há medição de FPS no mapa nem queda automática para o 2D; o 3D é 50 KB e a cena tem até 96 segmentos por eixo — em Android fraco, isso é risco, não fato medido.
7. **Teletransporte inexistente.** O pedido do Jorge (skin acompanhar o teletransporte) depende de uma função que não existe.

## 3. A melhoria (esta entrega)

### 3.1 Grade e coordenadas — NÃO mudam
As coordenadas determinísticas dos castelos são o contrato do mundo: mudar
`mapX/mapZ` moveria todos os castelos. A melhoria é só navegação e leitura.
O setor continua 49×41 no servidor; o cliente passa a pedir o setor vizinho
antes de o jogador chegar à borda (pré-carregamento, mesma API, mesmo
`parseWorldSector` que já valida `x/z/after`).

### 3.2 Zoom — 5 níveis discretos
`[1, 1.5, 2, 3, 5]`, um nível por toque no +/−. Rótulo em pt-BR no HUD:
Reino (1) → Região (1,5) → Zona (2) → Tático (3) → Detalhe (5).
Camadas por nível (`mapZoomLayers`): rótulos de zona só em zoom 1; nomes de
castelo a partir de 2; coordenada, nível do nó e HP do monstro a partir de 3.

### 3.3 Salto por coordenada + minimapa
- Campo "Ir para X:Z" na barra do mapa; o servidor valida e devolve o setor
  (`parseWorldSector` já rejeita valores fora de ±1.000.000 e duplicados).
- `jumpToWorldPoint` centraliza a câmera no ponto; se fora do setor, pede o
  setor e só depois aplica a viewport.
- Minimapa no canto inferior direito (132×104, 96×76 em tela pequena), com a
  mesma projeção tática do mapa (`minimapPoint` / `minimapViewportRect`),
  retângulo da viewport, pontos de casa (verde), trono (dourado), monstros
  (vermelho) e marchas. Clique no minimapa = salto.
- Leitura de coordenada do centro da tela sob o zoom ("X: 12 · Z: −8").

### 3.4 Zonas de recursos (como na referência)
Seis zonas por nível (Nv. 1 a Nv. 6), definidas pela distância ao trono/centro
do setor e pelo nível do nó que o servidor já devolve (`resource_rate`,
`level`). Na visão aberta (zoom 1) o mapa mostra etiquetas à direita —
"Zona de Recursos Nv. 3" — como na captura 32213. O nível do nó continua
vindo do servidor; a etiqueta é só apresentação. Regra: zona Nv. 6 só perto
do trono/centro (disputa), Nv. 1 na borda (seguro para iniciante).

| Zona | Onde | Para quem |
|---|---|---|
| Nv. 1–2 | Borda do setor | Iniciante, coleta segura |
| Nv. 3–4 | Meio do setor | Reino em crescimento |
| Nv. 5–6 | Perto do trono/centro | Disputa, maior taxa, maior risco |

### 3.5 Monstros no mapa
Pin com nível, barra de HP e cor de prontidão (já existem — manter);
acrescentar tempo de respawn ("volta em 12:34") e filtro "só monstros".
**A caça continua desligada em produção** até as flags 4X serem ligadas em
Preview e o combate/saque serem conectados (fora desta entrega).

### 3.6 Ícones e HUD
- Pins com arte original do atlas 2D (não emoji) para comida, madeira, pedra,
  ferro e ouro; emoji fica só como fallback se a arte falhar.
- Alvo de toque mínimo 48×48 px (padrão Android).
- Filtros em chips: Castelos, Recursos, Monstros, Marchas, Trono — com
  `aria-pressed`, espelhados na legenda.
- Estado de proteção do próprio castelo no pin (faixa rosa + contador),
  como na referência ("Estado de proteção 65:47:05").
- Em zoom 1, nós próximos demais viram um pin de grupo com a contagem
  ("×6"), em vez de sumirem.
- HUD do mapa: barra de coordenadas + salto, filtros, minimapa, escala com
  nome do nível, legenda estendida.

### 3.7 FPS e desempenho (meta, a medir em Android físico)
- Meta: 30 FPS sustentados em Android intermediário; 2D fallback automático
  se FPS < 24 por 5 s seguidos (o fallback já existe — falta o gatilho).
- Teto mantido: 40 castelos por página, marcadores com pool e reutilização
  (já existe em `world-map.js`), rótulos desligados em zoom 1, cena 3D com
  no máximo 96 segmentos por eixo (já existe em `worldSceneFrame`).
- **Não medido ainda:** nenhum FPS foi medido neste trabalho (só leitura de
  código). Medir em Android físico antes de anunciar "30 FPS".

### 3.8 Teletransporte (preparação, não entrega)
O mapa prepara a UI (salto por coordenada + confirmação de destino), mas o
teletransporte do jogador é função nova e fica para PR separado: item de
inventário, custo, cooldown, regras de destino, validação no servidor e a
skin do castelo acompanhando (castelo, mapa e cidade juntos). Não prometer
data sem esse PR.

## 4. Arquivos desta entrega

| Arquivo | O que é |
|---|---|
| `world-map-viewport.js` | Substituição direta do arquivo da main: zoom 1–5, salto, minimapa, rótulos por nível. Exportações antigas intactas |
| `world-map-hud.css` | Novo: incluir em `world.html` depois de `coi-theme.css` |
| `tests/world-map-viewport.test.js` | Novo: 9 testes (`node --test`), 9 passando |
| `docs/MAPA_MELHORADO_PLANO.md` | Plano por fase, ordem de aplicação e testes |
| `docs/MAPA_PR.md` | Texto pronto do PR |
| `RELATORIO.md` | Diagnóstico, o que mudou, pendências |

## 5. O que NÃO muda nesta entrega
Produção intocada (flags 4X/monstros continuam `"false"`); coordenadas dos
castelos intocadas; tempo de marcha intocado; nenhuma recompensa, preço ou
pagamento; nenhum segredo; nome GOAT 23 já tratado nas fases 1–2.
