# GOAT 23 — Avançar tudo, fases 1 e 2 (branch `goat23/avancar-tudo`)

Base: `main` 5111b34 (03/12/2026).

## O que este PR faz

### Fase 1 — Nome GOAT 23 (só o nome visível)

- `portal.html`: título, `og:title`, `twitter:title`, descrição, `h1` e `alt`
  do emblema passam de "Clash of Izzy" para "GOAT 23".
- `index.html`: título, descrição e `h1` passam para "GOAT 23".
- `tests/goat23-brand.test.js` (novo): trava o nome visível — portal e
  entrada têm de mostrar GOAT 23 e não podem mostrar "Clash of Izzy";
  o pacote Android continua `com.clashofizzy.android`.
- `docs/GOAT23_DECISOES.md` (novo): as 5 decisões aprovadas por Jorge e
  os bloqueios que só ele resolve.

Não mudam nesta fase: URLs oficiais (`clash-of-izzy…workers.dev`), nome do
Worker, nome do banco D1, pacote Android, nomes de arquivos de arte
(`eldoria-keep-cinematic.webp`, `royal-king.webp`) e identificadores de
código (`EldoriaRoom`, `eldoria-android-v1`). O arquivo do APK continua
`clash-of-izzy-android.apk` — o portal só libera o download com release
`v2.x` + `.sha256`, como antes.

### Fase 2 — Teste-gate de flags + preparo de redeploy protegido (Preview)

- `wrangler.jsonc`: **produção intocada** (todas as flags em `"false"`).
  Em `previews.vars`, ligadas para homologação: `GAME_4X_SYSTEMS_ENABLED`,
  `PREVIEW_CANONICAL_WORLD_ENABLED`, `PREVIEW_CITY_SPECIAL_BUILDINGS_ENABLED`,
  `PREVIEW_WORLD_REALTIME_INVALIDATION_ENABLED`,
  `PREVIEW_RESOURCE_EXPEDITIONS_ACCOUNTING_ENABLED`,
  `PREVIEW_RESOURCE_EXPEDITIONS_DISPATCH_ENABLED`,
  `PREVIEW_GATHERING_5M_ENABLED`.
  Vendas e pagamentos continuam `"false"` em produção **e** em Preview.
- `tests/release-gates-default-off.test.js`: mantém a trava de produção
  (4X e pacotes em `"false"`) e ganha o teste novo
  "preview may enable 4X for homologation, but never sales or payments",
  que exige 4X ligado em Preview e dinheiro desligado nos dois ambientes.

## O que este PR NÃO faz

- Nenhum deploy em produção. O deploy continua manual
  (`workflow_dispatch` + `confirm_paid_plan` + `confirm_production`).
- Nenhuma ativação de pagamento real. Sem segredos no código.
- Nenhuma mudança em tropas, eventos, entrada do jogo ou loja — essas são
  as fases 3 a 7, em PRs separados, depois que este PR estiver verde em Preview.

## Antes de fundir / antes do redeploy

1. CI verde neste PR (`node --test`, incluindo `tests/goat23-brand.test.js`).
2. Homologar em Preview: abrir o portal de Preview e confirmar GOAT 23
   visível, 4X ligado e loja/pagamentos desligados.
3. Confirmar o estado real do Worker publicado e as migrações 0030–0053 no
   D1 de produção (`d1 migrations list --remote`, só leitura). Atenção: o
   health ao vivo diz `gameplayReadiness` todo `true`, mas a main tem tudo
   `"false"` — publicar a main como está desligaria 4X e caça a monstros.

## Próximas fases (PRs separados)

3. Tela de entrada (não existe hoje).
4. Sistema de % e tropas T1–T19 (issue #746) + novos bônus de equipamento.
5. Eventos pelo servidor + manutenção diária 04:00–04:30 de Brasília
   (ver `docs/GOAT23_MANUTENCAO_EVENTOS.md` a criar na fase 5).
6. Correio, mochila, skins e teletransporte do jogador.
7. Loja e pagamentos só em sandbox, por último.
