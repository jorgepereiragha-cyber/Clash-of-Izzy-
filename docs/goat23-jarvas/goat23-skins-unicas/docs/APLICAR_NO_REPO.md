# GOAT 23 — Como aplicar as skins únicas no repo

**Status:** preparado em arquivos locais. Nada subido, nenhum deploy.
**Pré-requisito:** GitHub com escrita (branch `goat23/avancar-tudo`) — hoje 403.

## 1. Arquivos novos (copiar para o repo)

| Arquivo local | Destino no repo |
|---|---|
| `arte/castelos-unicos.svg` | `assets/art/skins/castelos-unicos.svg` |
| `arte/herois-unicos.svg` | `assets/art/heroes/herois-unicos.svg` |
| `specs/skins-unicas.json` | `docs/skins-unicas.json` |
| `specs/herois-unicos.json` | `docs/herois-unicos.json` |
| `scripts/gerar-herois-unicos.mjs` | `scripts/gerar-herois-unicos.mjs` |

## 2. Arquivos a alterar (sem apagar os antigos)

| Arquivo no repo | Mudança |
|---|---|
| `assets/art/skins/castle-previews.svg` | Manter os 10 IDs antigos (`castle-1`…`castle-12`); os 10 símbolos novos vivem em `castelos-unicos.svg` e passam a ser a referência visual |
| `scripts/castle-skin-visuals.js` | Além da paleta, aplicar a **silhueta** da skin (campo `symbol` em `specs/skins-unicas.json`) no mapa 3D/2D e na cidade. Hoje só muda a cor |
| `scripts/kingdom-3d.js`, `scripts/castle-visual-upgrades.js`, `scripts/kingdom-2d-art-atlas.js` | Usar a geometria da skin no castelo procedural e no fallback 2D, nos 4 estágios (1, 10, 20, 30) |
| `assets/art/heroes/portraits.svg` | Manter os 23 retratos próprios; os 47 novos vivem em `herois-unicos.svg` até a migração do atlas |
| `scripts/skin-art.js` | Acrescentar os símbolos novos à lista de skins; teste atualizado para cobrir os novos IDs, sem órfãos |
| `assets/art/skins/*.svg` (ícones) | Substituir os ícones adaptados de terceiros por ícones próprios, 1 por item (briefing em `goat23-arte-skins-castelos-herois/specs/skin-items.json`); manter o crédito a Game-icons.net enquanto os adaptados existirem |
| `assets/3d/manifest.json` | **Decisão do Jorge:** GLB próprio do castelo em Blender ou castelo procedural + variantes de geometria por skin (passo 1, recomendado) |

## 3. Teletransporte (dependência)

A regra "o castelo chega com a skin certa" depende do teletransporte do
jogador, que **não existe** no repo — só a realocação administrativa.
O módulo preparado está em `goat23-fases-3-a-7/teleport-rules.js`.
Ordem: aplicar as skins únicas primeiro, ligar o teletransporte depois,
e só então validar a skin acompanhando o teletransporte em Android físico.

## 4. Ordem depois do desbloqueio

1. Subir esta pasta (PR de arte, separada dos PRs de código).
2. Aplicar a silhueta da skin no mapa, na cidade e no reino (§2).
3. Ligar o teletransporte e validar a skin no destino.
4. Revisão visual em Android físico; só então anunciar 70 retratos únicos
   e 58 itens de skin.
