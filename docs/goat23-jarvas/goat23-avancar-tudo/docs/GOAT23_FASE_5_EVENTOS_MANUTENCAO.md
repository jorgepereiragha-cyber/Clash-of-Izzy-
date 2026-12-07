# GOAT 23 — Fase 5: eventos pelo servidor + manutenção diária (especificação pronta para aplicar)

**Data da preparação:** 05/12/2026 (sábado, 11:40 de Brasília)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Fonte verificada:** `~/workspace/goat23-eventos-ativos.md` (análise de 04–05/12/2026, só leitura, sem writes/deploys)
**Status:** especificação local, **nada aplicado no repo** — aguarda o mesmo
desbloqueio do GitHub das fases 1, 2 e 4 (Contents + Pull requests em Read and
write). Quando destravar, vira PR separado, depois das fases 1 e 2 e da Fase 4.
**Ordem:** é o item 5 de `docs/GOAT23_DECISOES.md` (depois da entrada do jogo
e do sistema de %, antes de correio/mochila/skins/teletransporte e da loja).

## 0. Por que agora

Jorge pediu eventos **tudo ativado pelo servidor, horário pelo servidor,
automático, integrado e sem falhas**, com **manutenção todo dia de madrugada
(horário de Brasília)**. Hoje, na `main`, quase nenhum evento está realmente
ativo: o único com ciclo automático é o Anjo da Morte, e a janela deste fim
de semana já está correndo — **sexta 04/12 18:00 até segunda 07/12 00:00,
horário de Brasília**. Estado ao vivo **não confirmado** (o `/api/health`
não mostra status de evento; precisa de conta de jogador). Não anunciar
nenhum evento como ativo ao vivo antes dessa confirmação.

## 1. O que está certo hoje (não mexer)

- **Cron de 1 minuto** (`triggers.crons: ["* * * * *"]` no `wrangler.jsonc`):
  o `scheduled()` do Worker resolve filas de construção/pesquisa/treino,
  marchas, rallies, expedições, o ciclo do Anjo da Morte, Runas diárias de
  Valhalla, limpeza de rate limit, expiração de replays e fila de e-mail.
  Nada disso depende do celular estar aberto.
- **Horário do servidor, nunca do celular:** Anjo da Morte usa
  `America/Sao_Paulo` com conversão correta para UTC; eventos diários e
  recompensa de login usam UTC 00:00; Trono usa `unlocked_at` do banco.
  O cliente só exibe a hora formatada em pt-BR.
- **Antiduplicação já existe onde importa:** Anjo da Morte com `requestId`
  UUID por ataque (repetir o mesmo `requestId` devolve o mesmo resultado,
  nunca cobra 2 vezes); recompensa diária com `INSERT OR IGNORE` +
  `changes()`; Runas de Valhalla com trava por dia + chave de idempotência;
  recompensas do Anjo com `world_event_rewards.paid_at` e `LEFT JOIN` para
  só pagar quem não recebeu.
- **Correio e mochila já recebem recompensas:** recompensa diária vai para
  gemas/recursos/inventário; Anjo da Morte credita gemas, recursos e
  Essência da Morte no inventário (`death_essence`).

## 2. O que está errado / desligado hoje (verificado no código)

| Evento | Estado na main |
|---|---|
| **Anjo da Morte** (chefe mundial, nível 1.000) | Único com ciclo automático. Sexta 18:00 → segunda 00:00 (Brasília), `angel-death-event.js`. Boss com 12 bilhões de HP, até 50.000 tropas por ataque, perdas de 9% a 18%. Recompensas só top 10, creditadas no servidor: 1º lugar 12.000 gemas + 500 Essências da Morte (+ recursos). **Participação fora do top 10 não recebe nada hoje.** |
| **Eventos diários rotativos** (7, um por dia) | Calendário existe, mas `dailyEventCalendar()` retorna `rewardsEnabled:false, combatBonusesEnabled:false`. O jogador vê o evento do dia e não ganha nada. A prévia de progresso só funciona em beta (`ENVIRONMENT==="beta" && DAILY_EVENTS_PREVIEW_ENABLED==="true"` — essa flag nem existe no `wrangler.jsonc` da main). Bônus no código: seg Ascensão Militar +3% ataque, ter Caçada Imperial +5%, qua Expedição Real +3%, qui Era da Tecnologia +3%, sex Legião dos Heróis +5%, sáb Glória da Aliança +5%, dom Supremacia de Izzy +5%. Fronteira em UTC 00:00. |
| **Recompensa diária de login** (7 dias) | Ativo no código, resgate único por dia UTC. Dia 1: 50 gemas; 2: 500 madeira; 3: 100 gemas; 4: 500 pedra; 5: 150 gemas; 6: 300 ferro; 7: 500 gemas + 1 fragmento de herói. Não confirmado ao vivo. |
| **Ascensão de Valhalla** (temporada) | Desligado por padrão (`game_config valhalla_mode_active = '0'`). Só ativa com admin ligando + janela de início/fim (`valhalla_start_time` / `valhalla_end_time`). Quando ativo: multiplicador de recursos padrão 5×, velocidade 0,2×, Runas do Destino diárias (padrão 100) só para reinos abertos nas últimas 24h. O cron distribui **só 10 reinos por execução** — com muitos reinos ativos, a distribuição leva várias execuções. |
| **Caçada Selvagem / caça a monstros** | Desligado em produção na main. `worldMonstersEnabled` exige `GAME_4X_SYSTEMS_ENABLED=true` + beta ou produção com `PRODUCTION_MONSTER_HUNTS_ENABLED=true` + `PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED=true` + mundo canônico. Na main as três flags de produção estão `"false"`. O catálogo diz que o banco já tem as tabelas, mas "o controlador de combate e a distribuição ainda não estão conectados" e "não há saque ativo". |
| **Shiva / Khali / Cerco de Izzy / Torneio dos Campeões** | **Só prévia, não jogáveis.** Arte e descrição existem; recompensas listadas como prévia e "ainda não são creditadas". Sem ciclo, sem combate, sem distribuição. São trabalho novo, não ativação. |
| **Guerra do Trono** | Código completo, depende do ciclo do reino: escudo 35 dias após a abertura do reino, preparação 24h, disputa 8h, ciclo de 7 dias, segurar 150 min para coroar. Cerco exige castelo nível 10, aliança, 200 a 10.000 tropas, `requestId` único e cooldown de 5 min por reino. Recompensas da coroação **não confirmadas**. |
| **Guerra de alianças** | Existe, sem processamento agendado: líder/co-líder/oficial declara guerra por sigla; dura 24h; só 1 guerra ativa por par. O cron de 1 minuto **não** processa fim de guerra nem placar — o fim só vale pela checagem de `ends_at`. Placar (`score_a`/`score_b`) existe na tabela, mas não foi confirmado como é atualizado. |
| **Manutenção diária** | **Não existe no código.** Não há cron diário, job de manutenção nem aviso de manutenção. O único "backup" é o bookmark D1 Time Travel capturado no deploy protegido (retenção de 30 dias no plano pago, 7 dias no gratuito) — e restaurar um bookmark **sobrescreve** o banco: é recuperação de desastre, não manutenção de rotina. |

## 3. O que esta fase liga / cria

### 3.1 Flags — ligar com aprovação, em Preview primeiro

`GAME_4X_SYSTEMS_ENABLED`, `PRODUCTION_MONSTER_HUNTS_ENABLED`,
`PRODUCTION_MONSTER_HUNT_ACCOUNTING_ENABLED`,
`PRODUCTION_CANONICAL_WORLD_ENABLED`,
`PRODUCTION_WORLD_COORDINATES_VERIFIED` — e atualizar o teste-gate que
hoje exige `"false"` (só trocar a flag quebra a CI). Deploy protegido depois.
Nunca ligar vendas/pagamentos nesta fase.

### 3.2 Eventos diários — ligar recompensa e bônus

- Trocar `rewardsEnabled` / `combatBonusesEnabled` de `false` para o valor
  real e ligar a prévia fora do beta.
- **Decisão de Jorge (proposta a confirmar, na mesma escala da recompensa
  de login):** uma recompensa por dia concluído — ex.: 50 gemas + 500 do
  recurso do dia nos dias de semana, 100 gemas + 500 no fim de semana.
  Hoje só existe o bônus de ataque (3%/5%) no código, sem recompensa.
  Não codificar valores sem essa confirmação.
- Testar a virada de dia em UTC: concluir o objetivo antes e depois da
  meia-noite, sem contar o progresso no dia errado.
- Bônus de ataque só em PvE e dentro do teto de 30% (Fase 4).

### 3.3 Anjo da Morte — completar o ciclo

- Manter o ciclo automático sexta 18:00 → segunda 00:00 (Brasília).
- **Decisão de Jorge (proposta):** participação fora do top 10 recebe uma
  recompensa pequena (ex.: 100 gemas + 50 Essências da Morte) em vez de
  nada — hoje só o top 10 é pago. Confirmar antes de codificar.
- Crédito continua silencioso no banco hoje — **falta avisar o jogador
  por correio quando a recompensa de evento é creditada** (ver §3.6).

### 3.4 Valhalla e caça a monstros

- **Valhalla:** admin define janela de início/fim e Runas diárias; testar
  a distribuição com mais de 10 reinos ativos (o limite de 10 por execução
  precisa ser revisto ou o cron precisa de mais de 1 página por minuto).
  **Decisão de Jorge:** datas da primeira temporada — sem janela definida,
  Valhalla continua desligado.
- **Caça a monstros:** ligar as flags (§3.1), conectar o controlador de
  combate e a distribuição de saque (hoje desconectados) e testar respawn
  por geração (só 1 respawn por geração, mesmo com leituras concorrentes).

### 3.5 Guerra do Trono e guerra de alianças

- Confirmar ao vivo o ciclo do reino 1 (escudo de 35 dias) e testar a
  coroação com ocupação de 150 min dentro da janela de 8h; recompensas da
  coroação a confirmar.
- Criar o processamento de fim de guerra e do placar no cron de 1 minuto
  (hoje o placar existe na tabela mas ninguém o atualiza).

### 3.6 Aviso ao jogador (correio + banner)

- Correio automático quando um evento começa, quando termina e quando a
  recompensa é creditada; banner na tela de eventos com contagem regressiva
  **do servidor**.
- Shiva, Khali, Cerco e Torneio continuam como prévia até terem ciclo,
  combate, placar e distribuição próprios — não prometer data nesta fase.

## 4. Manutenção diária — todo dia 04:00–04:30 de Brasília (07:00–07:30 UTC)

**Por que 04:00:** horário de menor movimento; não cruza a janela do Anjo
da Morte (termina segunda 00:00) nem a virada UTC 00:00 dos eventos diários
e da recompensa de login (21:00 de Brasília); não cruza a disputa do Trono,
que é semanal.

**O que a manutenção faz, em ordem:**
1. Avisar antes (ver abaixo).
2. Capturar bookmark Time Travel do D1 (ponto de restauração do dia).
3. Rodar o ciclo de eventos do dia — fechar eventos vencidos e distribuir
   recompensas pendentes, criar a edição do dia seguinte, respawn de
   monstros vencidos.
4. Reset diário — zerar contadores diários que não sejam por data UTC
   (ex.: energia de caça, se for diária), sem tocar em marchas e filas.
5. Aplicar migrações/deploy **só se houver um aprovado, nunca todo dia**.
6. Smoke test (`/api/health` + tela de eventos) e liberar.

**O que a manutenção NÃO faz:** não para o cron de 1 minuto (filas,
marchas e rallies resolvem por timestamp, não por uptime — uma pausa curta
não quebra, mas parar o cron por 30 min atrasa a resolução de tudo que
vence na janela); não restaura o D1; não muda flag de evento no meio de um
evento ativo; não zera progresso, tropas ou recursos.

**Sem quebrar marchas, batalhas e recompensas:** marchas e filas têm
`completes_at`/`resolved_at` no banco, então terminam quando o cron voltar;
batalhas em andamento usam `battle_token` e `requestId`, então um deploy no
meio não duplica o débito; recompensas só são marcadas `paid_at` depois de
creditadas, então repetir a distribuição não paga 2 vezes. Regra de ouro:
**durante a janela, congelar o início de novos eventos e novas guerras, mas
deixar terminar o que já está em andamento.**

**Como avisar o jogador antes:** aviso no jogo 24h antes (correio + banner
na tela inicial) e 1h / 15 min antes (banner + mensagem no chat da aliança
via correio, não por WebSocket); na tela de eventos, mostrar "Manutenção
diária 04:00–04:30 (Brasília) — eventos e recompensas não são perdidos, só
adiados se vencerem na janela". Se a manutenção atrasar, o aviso precisa
dizer o novo horário — nunca deixar o jogador sem saber se o jogo voltou.

**Para implantar:** criar um cron separado no `wrangler.jsonc` (ex.:
`0 7 * * *` em UTC = 04:00 de Brasília, fora do horário de verão) que só
roda a rotina de manutenção, ou um passo no `scheduled()` que detecta a
janela pelo horário do servidor; testar em Preview por 7 dias seguidos
antes de ligar em produção; registrar cada manutenção em log com início,
fim, bookmark e resultado do smoke test.

## 5. Arquivos a criar / mudar (quando o PR for aberto)

1. `wrangler.jsonc` — flags do §3.1 em Preview (`"true"`), produção
   intocada; novo cron de manutenção (`0 7 * * *` UTC) ou passo no
   `scheduled()`.
2. `dailyEventCalendar()` / eventos diários — `rewardsEnabled` e
   `combatBonusesEnabled` reais; prévia fora do beta; recompensa por dia
   (§3.2, após confirmação).
3. `angel-death-event.js` — recompensa de participação (§3.3, após
   confirmação); manter `requestId` e `paid_at` como estão.
4. Caça a monstros — conectar controlador de combate e distribuição de
   saque; respawn por geração com trava de 1 por geração.
5. Guerra de alianças — processamento de fim de guerra e placar no cron.
6. Correio — carta automática de início/fim de evento e de recompensa
   creditada (§3.6); banner com contagem regressiva do servidor na tela
   de eventos.
7. Testes — virada UTC, Anjo fora da janela (409), Anjo após chefe
   derrotado (409), `requestId` repetido, login 2× no mesmo dia (409),
   Valhalla com mais de 10 reinos, respawn único, coroação 150 min/8h,
   manutenção em Preview por 7 dias com marcha e fila vencendo na janela.

## 6. O que testar antes de liberar cada evento

- **Anjo da Morte:** entrar sexta 18:00, atacar, repetir o mesmo
  `requestId` (mesmo resultado, sem novo débito), atacar fora da janela
  (409), atacar depois do chefe derrotado (409), conferir o ranking e a
  distribuição só do top 10 (ou top 10 + participação, se §3.3 aprovado),
  sem pagar 2 vezes.
- **Diário:** concluir o objetivo no dia certo e no dia errado; virada UTC
  00:00 sem contar progresso no dia errado; bônus de ataque só em PvE e
  dentro do teto de 30%.
- **Login:** resgatar 2 vezes no mesmo dia (409), perder um dia (volta ao
  dia 1), dia 7 com fragmento.
- **Valhalla:** ligar/desligar no meio da distribuição (não pagar 2 vezes),
  mais de 10 reinos ativos.
- **Monstros:** caçar, vencer, respawn só 1 vez por geração, energia sem
  duplicar.
- **Trono:** cerco fora da disputa (409), sem aliança (409), castelo abaixo
  de 10 (409), cerco repetido com o mesmo `requestId` (409), coroação só
  com 150 min dentro das 8h.
- **Manutenção:** rodar a janela em Preview 7 dias, com marcha e fila
  vencendo dentro da janela, e confirmar que nada se perde nem duplica.

## 7. O que NÃO muda nesta fase

- Nenhum deploy em produção; Preview primeiro, produção por último.
- Nenhuma venda, nenhum pagamento, nenhum segredo no código.
- Shiva, Khali, Cerco e Torneio continuam só prévia — sem ciclo, combate
  ou distribuição nesta fase.
- **Divergência a resolver antes de qualquer deploy:** o health ao vivo diz
  `gameplayReadiness` todo `true`, mas a main tem todas as flags 4X/monstros
  em `"false"`. Confirmar o estado real do Worker publicado e as migrações
  0030–0053 aplicadas no D1 de produção antes do redeploy — publicar a main
  como está desligaria 4X e a caça a monstros.
- Estado ao vivo de cada evento não confirmado (health não mostra evento;
  precisa de conta de jogador ou endpoint de status). Recompensas da
  coroação do Trono, atualização do placar de guerra de aliança e recompensa
  de cada evento diário (só o bônus de ataque existe no código) seguem
  sem confirmação. Quantos reinos ativos existem hoje não foi confirmado
  (a distribuição de Runas de Valhalla é de 10 por minuto).
