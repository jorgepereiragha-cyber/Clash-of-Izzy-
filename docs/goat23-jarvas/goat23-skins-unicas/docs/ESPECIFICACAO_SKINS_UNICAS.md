# GOAT 23 — Skins únicas: especificação

**Data:** 05/12/2026
**Pedido do Jorge:** atualizar as skins, castelos etc. — precisa ser único.
**Resposta:** pronto em arquivos locais. Nada subido no repo, nenhum deploy.
**Base:** `goat23-arte-skins-castelos-herois/` (auditoria, 12 testes) e
`goat23-comparacao-cok/arte/` (6 castelos + 6 retratos novos, já criados).
**Regra de ouro:** arte original. Nada copiado do Clash of Kings: nem traço,
nem nome, nem marca. **Paleta sozinha não é skin nova.**

## 1. O problema (verificado na main 5111b34)

| Item | Hoje | Problema |
|---|---|---|
| Skins de castelo | 10 paletas em `scripts/castle-skin-visuals.js` (ids 1–9 e 12) | Mesma geometria; só muda a cor |
| Castelo 3D | `modelIds: []` em `assets/3d/manifest.json` | Sem GLB próprio; cai no procedural |
| Heróis da expansão | 47 símbolos em `assets/art/heroes/portraits.svg` | Mesma geometria, só a matiz muda |
| Heróis base + sazonais | 23 retratos | Únicos — manter e revisar |
| Itens de skin | 58 itens verificados | Ícones adaptados de Game-icons.net (CC BY 3.0, com crédito) |
| "200 skins" | Não existe | Não anunciar |

## 2. O que esta atualização entrega

| Arquivo | Conteúdo |
|---|---|
| `arte/castelos-unicos.svg` | **10 símbolos, 1 por skin de castelo** (ids 1–9 e 12), cada um com geometria própria: torres, telhado, portão, bandeiras e props diferentes |
| `arte/herois-unicos.svg` | **47 símbolos, 1 por herói da expansão**, gerados por `scripts/gerar-herois-unicos.mjs` — cada um com combinação única de fundo, rosto, elmo/cabelo, acessório e ombros |
| `specs/skins-unicas.json` | 10 skins de castelo (paleta verificada + geometria + estágios 1/10/20/30) e os 58 itens de skin |
| `specs/herois-unicos.json` | 47 heróis com o traço único de cada um (fundo, rosto, elmo, acessório, ombros) |
| `scripts/gerar-herois-unicos.mjs` | Gerador dos 47 retratos — roda de novo a qualquer momento e gera os mesmos 47 símbolos |
| `preview.html` | Prévia visual: os 10 castelos e os 47 heróis lado a lado |

Os 6 castelos e 6 retratos de `goat23-comparacao-cok/arte/` continuam válidos
como referência de acabamento; os 10 símbolos aqui cobrem **todas** as skins
de castelo que existem no repo, e os 47 retratos cobrem **todos** os heróis
da expansão — não ficou nenhum item sem silhueta própria.

## 3. A regra de unicidade

1. **Silhueta própria por item.** Cada skin e cada herói se reconhece pela
   forma, não só pela cor. O teste verifica: nenhum par de símbolos tem o
   mesmo fingerprint de geometria.
2. **Legível a 48 px.** Rosto, telhado e torre se distinguem sem zoom.
3. **Ouro e branco sobre fundo escuro.** Borda dourada, contraste alto.
4. **SVG vetorial, ~1,5 KB por retrato.** No padrão atual, sem estourar o
   orçamento de GPU/Android. Decisão pendente do Jorge: SVG ou raster.
5. **Não trocar a geometria só mudando a cor e chamar de herói novo.**

## 4. Integração skin → castelo (a regra que o Jorge pediu)

1. O jogador equipa a skin no inventário (mochila).
2. O castelo muda **na cidade, no pin do mapa e no reino ao mesmo tempo** —
   nunca só num lugar.
3. Quando o jogador se teletransporta, o castelo chega no destino **já com
   a skin certa**, nunca com a padrão.
4. Skin não possuída fica travada na lista, mostrando o que falta para
   desbloquear.
5. Nos 4 estágios (1, 10, 20, 30) a silhueta da skin é mantida; o que cresce
   é o tamanho/altura do castelo, não a identidade da skin.
6. Validação visual em Android físico antes de anunciar qualquer número
   (70 heróis, 58 skins).

## 5. O que NÃO fazer

- Não copiar traço, nome ou marca do Clash of Kings.
- Não anunciar "200 skins" nem "70 heróis com arte própria" — os números
  verificados são 58 itens de skin, 23 retratos individuais hoje + 47 novos
  únicos aqui, totalizando 70 retratos únicos quando aplicado.
- Não remover o crédito a Game-icons.net enquanto os ícones adaptados existirem.
- Não anunciar os números antes da validação visual em Android físico.
