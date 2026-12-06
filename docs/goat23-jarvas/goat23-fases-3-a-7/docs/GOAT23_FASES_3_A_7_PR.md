# GOAT 23 — Fases 3 a 7: textos prontos dos PRs (branch `goat23/avancar-tudo`)

Base: `main` 5111b34 (03/12/2026). Um PR separado por fase, nesta ordem.
Nenhum PR faz deploy em produção nem ativa pagamento real. Produção
continua intocada em todas as fases; Preview primeiro, produção por último.

---

## PR 3 — Fase 3: tela de entrada do jogo

**Título sugerido:** `GOAT 23: tela de entrada (Fase 3)`

**Arquivos:**
- Novo `entry.html` (tela completa: arte original, carregamento real com
  `/api/health`, login primeiro, lista de reinos, banner de evento/
  manutenção, botão "Entrar no jogo" → `kingdom.html`).
- `index.html` — redirecionar para `/entry.html` (1 linha).
- `MainActivity.java` — abrir `entry.html` na primeira abertura (só a URL
  inicial).

**O que este PR faz:** cria a tela que não existe hoje (o app abre direto
no reino). **O que NÃO faz:** não muda tropas, eventos, mapa, correio,
skins ou loja; não muda login Google (nativo, fora do WebView) nem o
tutorial de 500 gemas.

**Checklist pré-merge:** CI verde; entrada mostra GOAT 23 e não mostra
"Clash of Izzy"; servidor fora do ar mostra falha + "Tentar de novo";
sem login, nenhum reino visível; "Entrar no jogo" abre o reino escolhido.
**Homologação em Preview:** abrir, fechar e reabrir o app; criar reino
(1 só, sem duplicar no clique repetido); banner com a hora do servidor.

---

## PR 4 — Fase 4: sistema de % e tropas T1–T19

**Título sugerido:** `GOAT 23: % por tier/ramo e tropas T1–T19 (Fase 4, issue #746)`

**Arquivos:**
- Novo `troop-tier-bonuses.js` + `tests/troop-tier-bonuses.test.js`
  (9 testes, passando).
- `worker.js` / `game-adapter.js` — agregar o % da tropa uma única vez
  no servidor e aplicar o teto de 30% uma vez na agregação, antes de
  `simulateBattle`; devolver bruto/efetivo no estado do jogo.
- `equipment-system.js` / `equipment-ui.html` — prévia por + e resumo
  "Bruto X% → Efetivo Y%"; novos bônus (coleta, construção, pesquisa,
  treino) nas filas e na coleta.
- Migração (Preview): remover o bloqueio de `makeStack()` para tier > 10
  e o `CHECK (tier BETWEEN 1 AND 10)` do banco.

**Atenção — arqueiros e cerco:** os valores propostos NÃO estão aplicados
no código desta fase. Arqueiros e cerco usam só a base (+0,6% por tier)
até a confirmação do Jorge; as constantes propostas estão marcadas como
`PROPOSED_BRANCH_MODIFIERS` e não entram no cálculo.

**O que este PR NÃO faz:** não anuncia contagem de heróis (divergência
23 vs. 70); não liga equipamento em PvP, caça a monstros ou Anjo da
Morte (vida/crítico) — isso é homologação posterior.

**Checklist pré-merge:** testes verdes (T1 = 0%, T10 = +5,4%, T19 =
+10,8% base; infantaria T19 14,4%/18,0%; cavalaria T19 19,8%/12,6%).
**Homologação em Preview:** ciclo completo tier por tier (treino →
marcha → batalha → baixas → hospital) em treino, hospital, marcha,
rally, trono e PvP. **Nunca reinterpretar T15 como T10.**

---

## PR 5 — Fase 5: eventos pelo servidor + manutenção diária

**Título sugerido:** `GOAT 23: eventos pelo servidor + manutenção 04:00–04:30 (Fase 5)`

**Arquivos:**
- `wrangler.jsonc` — flags do §3.1 em Preview (`"true"`), produção
  intocada; novo cron de manutenção (`0 7 * * *` UTC).
- Novo `maintenance-window.js` + `tests/maintenance-window.test.js`
  (7 testes, passando).
- Eventos diários — `rewardsEnabled` / `combatBonusesEnabled` reais e
  prévia fora do beta (recompensa por dia após confirmação).
- `angel-death-event.js` — recompensa de participação após confirmação.
- Caça a monstros — conectar controlador de combate e distribuição de
  saque; respawn por geração com trava de 1 por geração.
- Guerra de alianças — processamento de fim de guerra e placar no cron.
- Correio — carta automática de início/fim de evento e de recompensa
  creditada; banner com contagem do servidor.

**O que este PR NÃO faz:** Shiva, Khali, Cerco e Torneio continuam só
prévia; nenhuma venda, nenhum pagamento.

**Checklist pré-merge:** testes verdes (janela 04:00–04:30 de Brasília;
virada UTC; Anjo fora da janela = 409; `requestId` repetido sem novo
débito; login 2× no mesmo dia = 409).
**Homologação em Preview:** rodar a manutenção 7 dias seguidos, com
marcha e fila vencendo dentro da janela, sem perder nem duplicar nada.

---

## PR 6 — Fase 6: correio, mochila, skins e teletransporte

**Título sugerido:** `GOAT 23: correio, mochila, skins e teletransporte (Fase 6)`

**Arquivos:**
- Correio — função única de envio de carta no servidor + gatilhos de
  evento/manutenção (usa a Fase 5); banner com contagem do servidor.
- Mochila — tela separada por tipo; item de teletransporte como
  consumível com quantidade.
- Skins — integração skin → visual do castelo em reino, mapa e cidade;
  trava de skin não possuída; esclarecer 46 vs. "200" antes de publicar.
- Novo `teleport-rules.js` + `tests/teleport-rules.test.js` (5 testes,
  passando) + endpoint no servidor (validação + consumo do item +
  movimento + skin na mesma transação).

**Atenção — decisões pendentes:** custo e cooldown do teletransporte
(proposta: 24h), travas (marcha, guerra, escudo, disputa do trono),
"caixa de memória" e arte das skins (2D ou 3D) estão marcados como
proposta no documento da fase e NÃO entram no código sem confirmação.

**O que este PR NÃO faz:** não anuncia "200 skins" nem contagem de
heróis; bônus de skin (até 2,5%) e de dragão (até 5,5%) não mudam.

**Checklist pré-merge:** testes verdes; boas-vindas 1 vez (2ª = 409);
relogar sem perder; teletransporte sem item rejeita sem consumir;
destino ocupado/inválido rejeita; cooldown rejeita o 2º; skin acompanha
(reino, mapa e cidade com a mesma skin depois do teletransporte).

---

## PR 7 — Fase 7: loja e pagamentos, só em rascunho/sandbox

**Título sugerido:** `GOAT 23: loja e pagamentos — rascunho e Sandbox (Fase 7, sem vender)`

**Arquivos:**
- Novo `docs/GOAT23_POLITICA_REEMBOLSO.md` — rascunho da política
  (entrega em até 24 h, reembolso em até 7 dias se não usado,
  procedimento manual — não existe código de estorno).
- Loja — renomear pacotes para "Pacote Nível N" (texto).
- Testes de Sandbox — matriz (pedido, webhook duplicado, recusa, valor
  divergente, estorno) com resultado esperado de cada um.

**O que este PR NÃO faz:** nenhuma venda real, nenhum pagamento real,
nenhuma credencial no código, nenhuma flag de venda ligada em produção.
**Nunca liberar item por pedido só `pending`.**

**Checklist pré-merge:** política em rascunho (não publicada como final);
nenhuma flag de venda mudada; nenhum segredo no diff.
**Depois deste PR (fora do PR):** Sandbox ponta a ponta → Pix manual de
teste → beta fechado com valores baixos → produção com Mercado Pago
primeiro e Pix por último.
