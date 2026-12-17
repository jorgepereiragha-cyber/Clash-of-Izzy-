# Izzy — Guia de Estilo Visual (Fase A)

Documento de referência para manter a identidade visual do Izzy consistente em
todas as artes, telas e HUD. Baseado na arte original de Jorge (guerreiro
alado, dragão, classes, monstros e cidade pintados) e nos valores já usados
em `index.html` em 17/12/2026. **Arte 100% original: não copiar MU Online nem
nenhum outro jogo** — nomes, silhuetas, armaduras, asas, monstros, zonas e
interface são próprios do Izzy.

## 1. Identidade

- **Fantasia sombria e nobre**: mundo escuro, fogo, ouro e magia azul. O
  contraste é a assinatura: fundo quase preto/marrom, luz quente dourada
  (fogo, lampiões, ouro) e acento frio azul (magia, mana, céu).
- **Símbolos da marca**: o nome **IZZY** em letras douradas espaçadas
  (`letter-spacing` largo, brilho quente atrás), o guerreiro alado de armadura
  dourada e o dragão. Capa, tela de carregamento, seleção de classe e loja
  usam essa mesma linguagem.
- **Tom**: épico e sério, nunca infantil. Nada de cores pastel, traço de
  desenho animado, emoji ou visual de "figurinha".

## 2. Paleta

### Base escura (fundos e painéis)
| Uso | Cor |
|---|---|
| Fundo do mundo / página | `#0b0906` |
| Fundo de carregamento / seleção (centro) | `#160d06` → `#0b0704` |
| Painel | gradiente `#2c2114` → `#17100a` (opacidade ~0.97) |
| Slot / caixa interna | `#1c140c` |
| Borda padrão | `#4a3a24` |
| Divisória tracejada | `#3a2d1c` |

### Dourado (marca, destaque, ouro, XP)
| Uso | Cor |
|---|---|
| Dourado principal (títulos, bordas de destaque) | `#e8b64c` |
| Dourado vivo (gradientes, botões de ação) | `#f2c65e` → `#c9932f` |
| Brilho / realce claro | `#ffe9a8` |
| Dourado escuro (base do gradiente, texto sobre dourado) | `#7a5514` / texto `#2a1c08` |
| Texto principal | `#f3e6c8` |
| Texto secundário | `#b9a37e` |
| Texto de apoio | `#d9c9a8` |

### Fogo e vida (perigo, ataque, HP)
| Uso | Cor |
|---|---|
| HP / dano | gradiente `#a3271f` → `#e0483e` |
| Botão ATACAR | radial `#ef5a4e` → `#8a2a20`, borda `#e0483e` |
| Crítico / alerta quente | `#ffb020` |
| Brilho de fogo atrás do título | `rgba(255,120,30,.45)` |

### Azul (magia, mana, habilidade)
| Uso | Cor |
|---|---|
| MP | gradiente `#1d4a80` → `#4fb3ff` |
| Botão de habilidade | radial `#5cb9ff` → `#1d4a80` |
| Nome em chat / magia | `#4fb3ff` |
| Roxo sombrio (invocadora, joia da alma) | `#7d3ac0` / `#b06cff` |
| Verde de cura / poção | `#7ed957` |

### Zonas (tingimento do chão, nunca neon)
Cidade/Campo `#2c4a2c` · Neves de Brumal `#b9c9d4` · Floresta de Lume
`#1e4a34` · Masmorra de Pedra `#4a2c22` · Abismo Azul `#144a5e` · Torre
Perdida `#2c2c3a` · Deserto de Cinzas `#8a6b42` · Ilhas do Céu `#5e7a9a` ·
Fortaleza Rubra `#5e1e1e` · Ruínas de Auren `#4a4234` · Fortaleza da Guerra
`#3a2c22`. O tingimento é uma veladura translúcida sobre a arte pintada,
não uma cor chapada.

**Regras de cor**
- Dourado é destaque, não fundo de tela inteira. Botão dourado sólido só
  para a ação principal (JOGAR, Compartilhar, fechar painel).
- Vermelho = vida/perigo/ataque. Azul = mana/magia. Nunca trocar os papéis.
- Texto sobre arte sempre com sombra (`text-shadow` escura) ou caixa
  semitransparente atrás. Nunca texto claro direto sobre chão claro.

## 3. Arte pintada (personagens, monstros, cidade, itens)

- **Pintura detalhada e realista-fantasia**: luz e sombra modeladas, metal
  com reflexo, tecido com dobra, escama/pelo/pedra com textura. Sem traço
  preto de contorno, sem cor chapada, sem visual de ícone vetorial.
- **Luz quente dominante** (sol baixo / fogo) com preenchimento frio azulado
  nas sombras — combina com a paleta fogo/dourado/azul.
- **Proporção heroica adulta**: cabeça pequena em relação ao corpo, ombros
  largos, armadura e armas grandes e legíveis à distância no celular.
- Cada classe, monstro, mascote e NPC tem **silhueta própria reconhecível**
  só pelo contorno (asas, foice, tridente, chifres, cauda etc.).
- Cidade e cenário na mesma pintura: construções de pedra/madeira com
  telhado, muralha e portão, fonte, lampiões acesos, árvores, grama,
  calçamento, rio e ponte. Nada de casa infantil nem chão xadrez.
- Folhas de arte de Jorge: quadros separados, um personagem/item por quadro,
  nome embaixo, fundo simples para recorte limpo.

## 4. Sprite no mundo (regra mais importante)

- **Corpo inteiro, sem moldura**: o sprite é o personagem/monstro recortado
  da arte (fundo removido), nunca um retrato dentro de caixa, círculo ou
  cartão andando pelo mapa. Moldura só existe em cartão de seleção, loja e
  brasão do HUD — nunca no mundo.
- **Nunca "figurinha"**: proibido achatar, esticar ou colar a imagem chapada
  no chão. O corpo fica em pé, ancorado pelos pés no solo.
- **Sombra de contato obrigatória**: elipse escura e suave sob os pés
  (`rgba(0,0,0,.3–.35)`), deslocada levemente, para o corpo "pisar" no chão.
  Sem sombra, o sprite flutua e parece adesivo.
- **Movimento de corpo**: balanço ao andar (sobe/desce), leve inclinação,
  respiração parado, avanço (lunge) ao atacar, clarão ao apanhar. O sprite
  vira de lado conforme a direção (respeitar o lado natural da arte).
- **Recorte limpo**: sem halo branco, sem resto de fundo, sem borda serrilhada
  visível; transparência suave na borda (WebP com alfa).
- **Ordem de desenho por profundidade**: quem está mais ao sul (maior Y)
  desenha por cima; construções e árvores entram na mesma ordenação.

### Tamanhos no mundo (altura em px, viewport celular ~390×780)
| Entidade | Altura |
|---|---|
| Personagem do jogador | 106 |
| NPC da cidade | 94 |
| Mascote | 54 (jovem) a 62 |
| Lobo / Aranha | 64 / 62 |
| Goblin / Esqueleto | 74 / 90 |
| Orc / Golem / Demônio | 98 / 110 / 106 |
| Chefe Dragão Jovem | 134 |
| Lampião | 56 |

Escala é pela **altura**, mantendo a proporção original da arte (largura
calculada pela razão natural da imagem). Monstro maior = mais perigoso:
a escada de tamanhos acompanha a escada de força.

## 5. Tipografia

- **Fonte do sistema** (`system-ui, sans-serif`) em toda a interface: rápida,
  legível no Android e sem download. Peso forte (700–900) em títulos, botões
  e números; texto corrido em peso normal.
- **Título IZZY**: caixa alta, `letter-spacing` ~0.14–0.2em, dourado
  `#e8b64c`/`#f2c65e`, sombra quente. É o logotipo — não reescrever com
  outra fonte nem efeito diferente em cada tela.
- Tamanhos de referência (celular): título de seleção 34px; título de painel
  16px; texto de painel 14px; linhas secundárias 12–13px; HUD 10–12,5px;
  nome sobre personagem 10,5px negrito com placa escura atrás.
- **Nunca** texto cortado, transbordando botão ou menor que ~9,5px. Botão
  com texto curto em português claro ("ATACAR", "JOGAR", "Loja VIP").
- Sem emoji na interface. Ícone é arte pintada ou símbolo tipográfico simples.

## 6. HUD (celular primeiro, 390×780)

- **Topo**: brasão circular dourado (44px) com retrato da classe, nome e
  nível ao lado, barras HP (vermelha) / MP (azul) / XP (dourada fina, 5px)
  e contador de ouro em caixa escura com texto dourado. Fundo em gradiente
  que some para transparente — sem faixa sólida cobrindo o mundo.
- **Zona atual**: pílula escura com borda dourada e texto dourado, abaixo do
  topo à esquerda. **Minimapa** 92×92px com borda dourada arredondada.
- **Menu**: botão circular (46px) no canto superior direito; aberto, grade
  compacta 3 colunas de botões escuros com borda dourada. Menu pequeno,
  nunca cobrindo metade da tela.
- **Controles**: joystick circular translúcido (88px) no canto inferior
  esquerdo; botões de ação circulares (52px) no inferior direito — ATACAR
  vermelho, habilidade azul, poções neutras. Alvo de toque mínimo ~42–46px.
- **Chat**: caixa pequena e recolhível no canto inferior esquerdo, no máximo
  2 mensagens visíveis, fundo escuro translúcido, sem repetir mensagem.
- **Painéis** (Status, Bolsa, Mapa, Cidade, Social, Loja, Ajuda): cartão
  escuro arredondado (raio 18px), borda dourada, sombra forte, altura máxima
  ~52% da tela, rolagem interna, botão de fechar dourado fixo. Linhas com
  divisória tracejada `#3a2d1c`.
- **Cartões de classe/loja**: fundo escuro em gradiente, arte no topo
  (`object-fit: cover`, foco no topo), nome dourado, descrição em
  `#d9c9a8`. Item equipado/destaque ganha borda dourada viva.
- **Áreas seguras**: respeitar `env(safe-area-inset-top/bottom)` em tudo que
  encosta na borda; nada importante sob o entalhe ou a barra de gestos.
- **Feedback**: número de dano subindo (branco; crítico `#ffb020` maior),
  `+XP` e `+ouro` dourados, partículas na cor da classe/monstro, anel na
  habilidade, clarão no monstro atingido, barra de HP do alvo no topo.

## 7. O que nunca fazer

- Copiar arte, nome, mapa ou interface de MU Online ou de outro jogo.
- Sprite com moldura/caixa/círculo andando no mundo; monstro "figurinha".
- Cor pastel, chão xadrez, casa infantil, menu gigante, chat repetindo.
- Botão morto, texto cortado, emoji, fonte decorativa ilegível.
- Dourado/vermelho/azul fora dos papéis definidos acima.
- Prometer visual "perfeito" sem prova no celular de Jorge: o guia define o
  padrão; quem aprova é o olho dele no aparelho.
