# GOAT 23 — Skins únicas: atualização preparada

**Data:** 05/12/2026
**Pedido do Jorge:** atualiza as skins, castelos etc. — precisa ser único.
**Resposta curta: pronto em arquivos locais. Nada subido no repo, nenhum
deploy, nenhum pagamento.** Arte original, nada copiado do Clash of Kings.

## 1. O problema (verificado na main 5111b34)

- Skins de castelo: só **10 paletas** em `scripts/castle-skin-visuals.js`
  (ids 1–9 e 12) sobre a **mesma geometria**.
- Castelo 3D: `modelIds: []` — sem GLB próprio, cai no procedural.
- Heróis da expansão: **47 símbolos** em `assets/art/heroes/portraits.svg`,
  mas com a **mesma geometria** — só a matiz muda.
- Heróis base + sazonais: 23 retratos próprios (manter).
- Itens de skin: **58 verificados** (26 + 6 + 6 + 20). "200 skins" não existe.
- Ícones de skin adaptados de Game-icons.net (CC BY 3.0, com crédito).

## 2. O que foi entregue (nesta pasta)

| Arquivo | Conteúdo |
|---|---|
| `arte/castelos-unicos.svg` (12 KB) | **10 símbolos, 1 por skin de castelo** — cada um com geometria própria: torres, telhado, portão, bandeiras e props diferentes |
| `arte/herois-unicos.svg` (56 KB) | **47 símbolos, 1 por herói da expansão** — cada um com combinação única de fundo, rosto, elmo/cabelo, acessório e ombros |
| `scripts/gerar-herois-unicos.mjs` | Gerador dos 47 retratos (roda de novo e gera os mesmos 47) |
| `specs/skins-unicas.json` | 10 skins (paleta verificada + geometria + estágios 1/10/20/30) e os 58 itens |
| `specs/herois-unicos.json` | 47 heróis com o traço único de cada um |
| `docs/ESPECIFICACAO_SKINS_UNICAS.md` | Regra de unicidade + integração com castelo e teletransporte |
| `docs/APLICAR_NO_REPO.md` | Arquivo por arquivo: o que copiar e o que alterar no repo |
| `preview.html` | Prévia visual: 10 castelos + 47 heróis |
| `tests/skins-unicas.test.js` | **8 testes, 8 passando** |

## 3. A regra de unicidade (testada)

- Silhueta própria por item: o teste compara o fingerprint de geometria
  (paths/retângulos/círculos, sem as cores) e falha se dois símbolos
  forem iguais. **Paleta sozinha não é skin nova.**
- Legível a 48 px; ouro e branco sobre fundo escuro; SVG vetorial leve.

## 4. Integração skin → castelo

1. Equipa a skin na mochila.
2. O castelo muda **na cidade, no pin do mapa e no reino ao mesmo tempo**.
3. No teletransporte, o castelo chega no destino **já com a skin certa**.
4. Skin não possuída fica travada, mostrando o que falta para desbloquear.
5. Nos estágios 1/10/20/30 a silhueta é mantida; cresce o tamanho, não a
   identidade.
6. Validação visual em Android físico antes de anunciar números.

**Dependência:** o teletransporte do jogador não existe no repo (só a
realocação administrativa); o módulo preparado está em
`goat23-fases-3-a-7/teleport-rules.js`.

## 5. Validação

- `node --test tests/skins-unicas.test.js`: **8 passando, 0 falhando**.
- XML válido nos 2 SVGs; 10 + 47 símbolos, IDs únicos.
- Dois erros meus nos testes foram corrigidos nos testes, não no conteúdo
  (fingerprint lia o grupo errado do regex; a checagem do "200" exigia uma
  frase que a especificação escreve de outro jeito).
- Os 6 castelos e 6 retratos de `goat23-comparacao-cok/arte/` continuam
  válidos como referência de acabamento.

## 6. O que falta (decisões do Jorge / desbloqueio)

1. GitHub com escrita para subir (hoje 403).
2. Retratos em SVG vetorial (assumido aqui) ou raster detalhado.
3. Castelo 3D: GLB próprio em Blender ou procedural + variantes por skin.
4. Validação visual em Android físico; só então anunciar 70 retratos
   únicos e 58 itens de skin.
