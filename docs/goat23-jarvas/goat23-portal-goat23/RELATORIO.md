# Portal Worker — versão GOAT 23 (sem deploy)

Data: 06/12/2026. Base: `public-portal/` do repo local `~/workspace/goat23-work/repo`
(main `5111b34`, só leitura — clone não editado). Saída:
`~/workspace/goat23-todas-atualizacoes/public-portal/`.

**Nenhum deploy, nenhuma alteração em produção, GitHub ou Cloudflare.**

## Arquivos entregues

| Arquivo | Origem |
|---|---|
| `portal.html` | Cópia byte a byte da versão GOAT 23 já preparada em `~/workspace/goat23-avancar-tudo/portal.html` (`cmp` confirma identidade). |
| `apoie.html` | Criado a partir do original do repo, trocando só o nome visível (7 linhas, ver diff abaixo). |
| `teste-portal-goat23.js` | Teste em node (reexecutável: `node teste-portal-goat23.js`). |

## O que mudou (só o nome visível)

**portal.html — 6 linhas:** meta description, og:title, twitter:title,
`<title>`, `<h1>` (`CLASH OF IZZY` → `GOAT 23`) e `alt` do emblema.

**apoie.html — 7 linhas:** meta description, og:title, og:description
(`Ajude a expandir Eldoria.` → `Ajude a expandir GOAT 23.`), `<title>`,
cabeçalho (`CLASH OF IZZY` → `GOAT 23`), `<h1>` e rodapé.

## O que foi mantido intacto (de propósito)

- URLs oficiais: `clash-of-izzy-portal.jorgepereiragha.workers.dev`,
  `clash-of-izzy.jorgepereiragha.workers.dev`, `github.com/jorgepereiragha-cyber/Clash-of-Izzy-`,
  `api.github.com/repos/jorgepereiragha-cyber/Clash-of-Izzy-`, Mercado Pago.
- Nome do APK e do repositório no JS: `clash-of-izzy-android.apk`,
  `jorgepereiragha-cyber/Clash-of-Izzy-` (mudar quebraria o download).
- Assets e classes CSS: `/assets/brand/eldoria-keep-cinematic.webp`,
  `.eldoria-cover`, `/styles/coi-theme.css`, `coi_game_token`.
- Estrutura, scripts, preços, textos e nº de linhas: idênticos.

## Testes (node, `teste-portal-goat23.js`) — todos passaram (exit 0)

Contagem no **texto de apresentação** (título + metas de texto + corpo,
sem `<script>`/`<style>`/tags; URLs de imagem não entram):

| Termo | portal.html novo | apoie.html novo |
|---|---|---|
| GOAT 23 | 5 | 7 |
| Clash of Izzy | 0 | 0 |
| Clash of Eldoria | 0 | 0 |
| Eldoria | 0 | 0 |

No arquivo inteiro, `portal.html` ainda tem 10 ocorrências de "Eldoria",
todas em identificadores técnicos mantidos de propósito: URL do asset
`eldoria-keep-cinematic.webp` (og:image, twitter:image, preload, `<img>`),
classe CSS `.eldoria-cover` e o comentário `/* Eldoria: composition inspired
by the supplied cinematic reference. */` — igual à versão de referência em
`goat23-avancar-tudo/portal.html`. Em `apoie.html` não resta nenhuma
ocorrência de nome antigo no arquivo inteiro.

Validações adicionais, ambas aprovadas:

- **URLs/links:** conjuntos idênticos entre original e novo
  (portal.html: 9; apoie.html: 5).
- **Diff linha a linha:** só as linhas com troca de nome mudaram
  (portal.html: 6; apoie.html: 7); nº de linhas inalterado.

## Observação

A renomeação de URLs, do repositório GitHub, do nome do APK e do asset
`eldoria-keep-cinematic.webp` para GOAT 23 é decisão separada (quebra links
publicados e o download do APK) e **não** foi feita aqui.
