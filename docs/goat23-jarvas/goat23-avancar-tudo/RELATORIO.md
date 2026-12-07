# GOAT 23 — Avançar tudo pela API do GitHub: relatório de execução (05/12/2026)

**Base:** `jorgepereiragha-cyber/Clash-of-Izzy-`, `main` 5111b34.
**Autorização:** Jorge — "Aplique e ative o jogo" + "Avançar tudo" + "Então avançar"
(caminho via API do GitHub).
**Regras cumpridas:** nenhum clone/build/teste local do repo, nenhum deploy em
produção, nenhum pagamento real, nenhum segredo no código.

## ⚠️ Bloqueio: branch e PR não foram criados — escrita negada pelo GitHub (403)

Tentativas feitas, todas com aprovação e todas negadas pela integração:

- `create_branch` (`goat23/avancar-tudo` a partir da `main`) →
  `403 Resource not accessible by integration`
- `create_or_update_file` (`docs/GOAT23_DECISOES.md`, branch `goat23/avancar-tudo`) →
  `403 Resource not accessible by integration`
- `fork_repository` → `403 Resource not accessible by integration`
- `list_repository_collaborators` → mesmo 403 (só leitura funciona).

Verificado: a branch `goat23/avancar-tudo` **não existe**; GitHub está conectado
(conta `jorgepereiragha-cyber`, OAuth ok); leitura funciona (`get_file_contents`,
`list_commits`, `search`); só a escrita é negada.

**Causa provável:** a instalação do app Muse no GitHub não tem permissão de
escrita neste repositório (Contents: write e Pull requests: write), ou o
repositório não está incluído na instalação com escrita.

**O que só o Jorge pode fazer para destravar:**
1. Abrir as configurações de instalação do app Muse no GitHub
   (Settings → Applications → Muse / ou o link de instalação) e confirmar que
   o repositório `Clash-of-Izzy-` está selecionado **com acesso de escrita**
   (Contents e Pull requests: Read and write).
2. Ou, em alternativa, criar ele mesmo a branch `goat23/avancar-tudo` a partir
   da `main` no GitHub e avisar — aí eu subo os arquivos preparados abaixo
   por `create_or_update_file` nessa branch e abro o PR.

## O que ficou pronto para aplicar (fases 1 e 2, validado)

Pasta: [goat23-avancar-tudo](sandbox://workspace/goat23-avancar-tudo) — 7 arquivos,
prontos para subir arquivo por arquivo para a branch `goat23/avancar-tudo`:

| Arquivo preparado | Mudança |
|---|---|
| `portal.html` | Título, `og:title`, `twitter:title`, descrição, `h1` e `alt` do emblema: "Clash of Izzy" → "GOAT 23". Zero ocorrências restantes de "Clash of Izzy". URLs oficiais e nome do arquivo do APK intocados. |
| `index.html` | Título, descrição e `h1`: "Clash of Izzy" → "GOAT 23". |
| `wrangler.jsonc` | **Produção intocada** (19 flags em `"false"`). Só em `previews.vars`: 4X, mundo canônico, edifícios especiais, invalidação realtime, expedições e coleta 5 min passam para `"true"`. Vendas e pagamentos `"false"` nos dois ambientes. Diff de 7 linhas. |
| `tests/release-gates-default-off.test.js` | Mantém a trava de produção e ganha o teste "preview may enable 4X for homologation, but never sales or payments". |
| `tests/goat23-brand.test.js` (novo) | Trava o nome visível GOAT 23 no portal e na entrada; trava o pacote `com.clashofizzy.android`. |
| `docs/GOAT23_DECISOES.md` (novo) | As 5 decisões aprovadas, ordem das 7 fases e bloqueios que só o Jorge resolve. |
| `docs/GOAT23_FASES_1_E_2_PR.md` (novo) | Texto pronto do PR (título sugerido: "GOAT 23: nome visível + 4X só em Preview (fases 1 e 2)"), com checklist pré-merge e pré-redeploy. |

Validação feita nos arquivos preparados (sem executar código do repo):
`wrangler.jsonc` parseia; produção 4X/vendas `false`, Preview 4X `true`,
Preview vendas `false`; `portal.html`/`index.html` com 0 "Clash of Izzy" e
5/3 ocorrências de "GOAT 23"; sintaxe dos 2 testes OK (`node --check`).

## O que ficou pendente por credencial/segredo (não depende do bloqueio acima)

- Keystore do APK nunca validada (falta keystore/senha — nunca no chat).
- Login Google: `GOOGLE_WEB_CLIENT_ID` ausente; Client ID Android não configurado.
- Pagamentos: Mercado Pago (conta + token/webhook) e Pix Nubank
  (`NUBANK_PIX_KEY`) como segredos — nada disso entra em código ou PR.
- Divergência pré-deploy: health ao vivo diz `gameplayReadiness` todo `true`,
  main tem tudo `"false"` — confirmar Worker publicado e migrações 0030–0053
  no D1 de produção antes de qualquer redeploy.

## Próximo passo

Assim que o Jorge destravar a escrita no GitHub (ou criar a branch), subir os
7 arquivos acima para `goat23/avancar-tudo`, abrir o PR como rascunho com o
texto de `docs/GOAT23_FASES_1_E_2_PR.md` e aguardar a CI. Depois, fases 3–7
em PRs separados (entrada, % e T1–T19, eventos + manutenção 04:00–04:30 de
Brasília, correio/mochila/skins/teletransporte, loja/sandbox por último).
