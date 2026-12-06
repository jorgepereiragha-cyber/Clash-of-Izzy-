# GOAT 23 — Fases 3 a 7 prontas para subir (branch `goat23/avancar-tudo`)

**Data:** 05/12/2026 (sábado)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Fontes:** `~/workspace/goat23-como-construir.md` (guia completo, 15 capítulos),
`~/workspace/goat23-avancar-tudo/` (fases 1–2, 4, 5 e 6),
`~/workspace/goat23-mapa-melhorado/` (mapa),
`~/workspace/goat23-apk-servidor/` (APK ↔ servidor),
`~/workspace/goat23-eventos-ativos.md`,
`~/workspace/goat23-equipamentos-analise.md`
**Regras cumpridas:** só leitura via API do GitHub no repo — nenhum clone,
build ou teste local do repo, nenhum write no repo, nenhum deploy, nenhum
pagamento real, nenhum segredo. **Nada foi subido** — o GitHub está com a
escrita negada (403) e a branch `goat23/avancar-tudo` não existe.

## O que ficou pronto nesta pasta — 15 arquivos

| # | Arquivo | Fase | O que é |
|---|---|---|---|
| 1 | `docs/GOAT23_FASE_3_ENTRADA.md` | 3 | Especificação da tela de entrada (não existe hoje) |
| 2 | `entry.html` | 3 | Tela de entrada completa, pronta para subir (5× "GOAT 23", 0× "Clash of Izzy") |
| 3 | `docs/GOAT23_FASE_4_PERCENTUAL_TROPAS.md` | 4 | Especificação já pronta (copiada de `goat23-avancar-tudo/`) |
| 4 | `troop-tier-bonuses.js` | 4 | Tabela de % por tier/ramo + teto de 30% aplicado uma vez |
| 5 | `tests/troop-tier-bonuses.test.js` | 4 | 9 testes |
| 6 | `docs/GOAT23_FASE_5_EVENTOS_MANUTENCAO.md` | 5 | Especificação já pronta (copiada) |
| 7 | `maintenance-window.js` | 5 | Janela de manutenção 04:00–04:30 de Brasília |
| 8 | `tests/maintenance-window.test.js` | 5 | 7 testes |
| 9 | `docs/GOAT23_FASE_6_CORREIO_MOCHILA_SKINS_TELETRANSPORTE.md` | 6 | Especificação já pronta (copiada) |
| 10 | `teleport-rules.js` | 6 | Regras do teletransporte (função nova) |
| 11 | `tests/teleport-rules.test.js` | 6 | 5 testes |
| 12 | `docs/GOAT23_FASE_7_LOJA_PAGAMENTOS.md` | 7 | Especificação da loja/pagamentos, só rascunho/sandbox |
| 13 | `docs/O_QUE_FALTA_GERAL.md` | — | **Complemento:** o que falta, sistema por sistema (14 itens), com a atualização que resolve e de que cada um depende |
| 14 | `docs/GOAT23_FASES_3_A_7_PR.md` | — | Textos prontos dos 5 PRs (um por fase) |
| 15 | `RELATORIO.md` | — | Este relatório |

**Validação feita só nos arquivos preparados (não no repo):**
`node --check` OK nos 3 módulos JS; **21 testes, 21 passando**
(`node --test` nos 3 arquivos de teste); `entry.html` com 5 ocorrências
de "GOAT 23", 0 de "Clash of Izzy" e 2 links para `kingdom.html`.

## Fase por fase — resumo

- **Fase 3 — Entrada:** não existe hoje. `entry.html` com arte original
  em CSS, barra de carregamento real (`/api/health`), login primeiro
  (Google nativo, fora do WebView), lista de reinos, banner de evento/
  manutenção e botão "Entrar no jogo". Decisão pendente: login padrão no
  APK e reutilizar a arte do download.
- **Fase 4 — % e tropas T1–T19:** +0,6% por tier acima de T1 (T19
  +10,8%); infantaria T19 14,4%/18,0%, cavalaria T19 19,8%/12,6%; teto
  de 30% aplicado uma vez na agregação, com prévia bruto vs. efetivo;
  novos bônus de equipamento (coleta, construção, pesquisa, treino);
  homologação T11–T19 (issue #746). **Arqueiros e cerco: valores
  propostos, NÃO aplicados** — até a confirmação, usam só a base.
- **Fase 5 — Eventos + manutenção:** flags em Preview, recompensa dos
  diários, participação fora do top 10 no Anjo (proposta), caça a
  monstros com combate/saque conectados, fim de guerra e placar no cron,
  aviso por correio; manutenção todo dia **04:00–04:30 de Brasília**.
- **Fase 6 — Correio, mochila, skins e teletransporte:** função única de
  carta (o crédito nunca é silencioso), mochila por tipo, item de
  teletransporte consumível, skin integrada ao castelo em reino, mapa e
  cidade juntos. Teletransporte é função nova (0 ocorrências no repo).
  Decisões pendentes: "caixa de memória", custo/cooldown (proposta 24h)
  e travas do teletransporte, arte das skins (2D ou 3D).
- **Fase 7 — Loja e pagamentos:** só rascunho/sandbox. Política de
  reembolso em rascunho (entrega em até 24 h, reembolso em até 7 dias se
  não usado, procedimento manual — não existe código de estorno);
  pacotes renomeados para "Pacote Nível N"; ordem Sandbox → beta
  fechado → produção, Mercado Pago primeiro, Pix manual por último.
  Nenhuma venda real nesta fase.

## O que já estava pronto fora desta pasta (não duplicado aqui)

- **Fases 1–2:** 7 arquivos em `~/workspace/goat23-avancar-tudo/`
  (nome GOAT 23 + 4X só em Preview, produção intocada).
- **Mapa melhorado:** 6 arquivos em `~/workspace/goat23-mapa-melhorado/`
  (zoom 5 níveis, salto por coordenada, minimapa, filtros, zonas Nv. 1–6;
  9 testes passando).
- **Total preparado aguardando o desbloqueio: 28 arquivos**
  (7 + 6 + 15).

## O que precisa do Jorge para destravar

1. **GitHub (o bloqueio geral):** liberar a escrita do app Muse no repo
   — Settings → Integrations → Applications → Installed GitHub Apps →
   Configure → Contents e Pull requests em Read and write → Save
   (ver `~/workspace/goat23-desbloqueio-github.md`). Responder
   "liberei", "só aparece leitura" ou "não achei o Muse na lista".
   Criar a branch sozinho provavelmente **não basta** (o envio de
   arquivo também foi negado com 403).
2. **Keystore do APK + senha** (nunca no chat) — sem ela, não há release
   assinada nem atualização por cima.
3. **Login Google** — projeto no Google Cloud + `GOOGLE_WEB_CLIENT_ID` +
   Client ID Android (pacote + SHA-1, que depende da keystore).
4. **Pagamentos** — conta Mercado Pago verificada + token/webhook, e
   conta Nubank + chave Pix, como segredos (nunca no código/chat).
5. **Decisões pendentes** (listadas no § "O que precisa do Jorge" de
   `docs/O_QUE_FALTA_GERAL.md`): arqueiros/cerco, recompensas dos
   diários e do Anjo, datas de Valhalla, "caixa de memória",
   custo/cooldown do teletransporte, arte das skins, política de
   reembolso, login padrão no APK.
6. **Verificação ao vivo** (não confirmada): estado real do Worker
   publicado, migrações 0030–0053 no D1, release v2.0.0, estado de cada
   evento, contagem de heróis (23 vs. 70), "200 skins".

## Ordem depois do desbloqueio

PR fases 1–2 → homologar em Preview → Fase 3 (entrada) → Fase 4
(% e tropas) → mapa (HUD + caça) → Fase 5 (eventos + manutenção) →
Fase 6 (correio/mochila/skins/teletransporte) → Fase 7 (loja/sandbox)
→ beta fechado → produção, com a loja por último. Critério de pronto:
sem o padrão Clash of Kings, não estamos prontos.
