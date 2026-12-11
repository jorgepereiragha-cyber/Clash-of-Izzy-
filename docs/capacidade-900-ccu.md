# Prova de capacidade 900 CCU — base do gerador e ficha de decisão

Estado: gerador implementado e testado localmente
(`scripts/capacity-load-generator.mjs`, `tests/capacity-load-generator.test.js`).
Nenhuma carga foi gerada contra produção ou Preview real. A qualificação
continua dependendo de decisão de infraestrutura/custo do Jorge e do
ambiente isolado de beta.

Limite de homologação: o gerador HTTP padrão não estabelece sessões WebSocket.
O modo opcional `CAPACITY_REALTIME_PROBE=true` acrescenta diagnóstico de
handshake com ticket descartável e sala atribuída pelo servidor, ping/pong,
fechamento e reconexão, com métricas separadas em `realtimeDiagnostic`.
Ainda não comprova a janela contínua, agregação entre geradores, recursos
reais ou integridade remota. Ambos os modos permanecem diagnósticos
(`generatorMeasurementComplete=false`); o gate deve retornar INCONCLUSIVO
até a implementação e validação dos requisitos restantes. Recibos SQL precisam trazer contadores de integridade
medidos; não se substituem por estimativas do cliente. Cada partição usa seu
índice local na rampa, preservando o índice global das contas.

## Consolidação diagnóstica das partições

Para execução particionada, informar o mesmo CAPACITY_RUN_ID, SHA esperado,
UUID beta, alvo, população, rampa, soak e modo realtime em todos os geradores;
usar IDs distintos e faixas sem sobreposição. O gerador exige confirmação
de beta isolado e CAPACITY_OUTPUT_DIR; não permite recibo SQL por partição.
Cada arquivo é gravado sem sobrescrita em
<output>/<população>/<runId>/partitions/<generatorId>.json.

Após recolher os arquivos da mesma execução, o comando offline
`node scripts/capacity-partition-diagnostic.mjs <partição1.json> <partição2.json> <partição3.json>`
consolida contadores, valida cobertura das faixas e calcula a janela temporal
comum. Não combina percentis individuais por média, não soma picos como
se fossem simultâneos e não declara que as contas permaneceram conectadas.
O resultado é sempre INCONCLUSIVO, mesmo com dados diagnósticos completos;
a classificação final depende de amostras sincronizadas, identidade única
das contas efetivamente criadas, recursos medidos e recibos SQL reais.

Os relatórios agora incluem amostras temporais de contas ativas e sockets
abertos. O agregador calcula a interseção das janelas observadas com todos
os sockets abertos e intervalo entre amostras de até 5 segundos. Uma queda
ou lacuna interrompe a janela; não há extrapolação antes ou depois das
amostras. Os relógios dos geradores ainda exigem sincronização comprovada,
e o resultado não certifica conectividade contínua entre observações.

O diagnóstico de recursos usa diferenças dos contadores de CPU do sistema
operacional e memória ocupada em relação à memória total reportada pelo SO,
com RSS do processo em bytes e picos observados nas amostras. Não assume
1 GiB de RAM nem apresenta média de CPU da execução como pico. A visão do
SO pode incluir outros processos ou ignorar quotas de contêiner; por isso
quotaVerified e continuousPeakVerified continuam false. As métricas não
qualificam a infraestrutura até a validação de isolamento, quotas e
cobertura temporal.

## O que o validador offline exige (auditoria)

`scripts/capacity-evidence-gate.mjs` + `capacity-evidence-bundle.mjs`:

- Sequência obrigatória de estágios: **100 → 300 → [600 opcional] → 900**,
  janelas de evidência não sobrepostas e recibos SQL/medições reais com
  SHA-256 conferido (`reports.json` + `<estágio>/sql.json` +
  `<estágio>/measurements.json`).
- Alvo exato: SHA aprovado de 40 hex, UUID do banco beta, banco
  `clash-of-izzy-beta-db`, `isolatedBeta=true`, pagamentos desligados,
  autorização registrada. Qualquer divergência = INCONCLUSIVO.
- Duração mínima: 900s nos estágios 100/300/600; 1800s no 900
  diagnóstico; **86400s (24h) no 900 de qualificação**
  (`CAPACITY_REQUIRE_24H=true`). Não há como enfraquecer o gate por env.
- Por estágio: contas na barreira e mínimo ativo = população do estágio,
  liquidações concorrentes = população/6, reconexões distintas =
  população/2, erro total (incl. tentativas não executadas) < 0,1%,
  p95 ≤ 300ms em `/api/game/state`, `/api/game/action` e
  `/api/realtime/eldoria/ticket`, heartbeat p95 ≤ 300ms e p99 ≤ 600ms,
  zero quedas inesperadas de WebSocket, gap de amostragem ≤ 5s.
- Geradores: 2 ou 3 partições somando a população, CPU/memória de pico
  ≤ 80% e event-loop p99 ≤ 100ms em cada um — gerador saturado invalida
  a prova (INCONCLUSIVO), não reprova o jogo.
- Integridade SQL: zero duplicação/perda/conflitos, débitos e créditos
  esperados = reais e > 0, mundo com 1 reino/1 trono antes e depois,
  métricas D1/Worker/DO presentes, sem WAF externo mascarando a carga.
- Mesmo com PASS, `launchAuthorized` continua `false`: a prova é um gate,
  não uma autorização de publicação.

## Bloqueio de provisionamento e limites reais do Worker

O código atual limita criação de convidados a 20 por IP/hora e ações a
600 por IP/minuto. Com 300 contas por gerador e rampa de 300 s, o
provisionamento público é incompatível com a quota; com intervalo de 5 s,
o mix de 30% de ações prevê nominalmente 1.080 ações/minuto por gerador.
O preflight bloqueia planos remotos incompatíveis antes de emitir requisições.
Essas estimativas não são medições nem autorização de carga. Não remover
ou contornar rate limits, nem alterar a produção. A prova exige um plano de
provisionamento de identidades sintéticas autorizado, estritamente isolado,
e revisão do cenário realista de ações sem comprometer as proteções.

Os contadores HTTP registram uma falha por tentativa, inclusive exceções,
respostas não JSON e respostas 2xx incompatíveis com o contrato da rota.
Falhas de socket são mantidas separadamente. A latência HTTP inclui leitura
do corpo JSON; o gate permanece INCONCLUSIVO.

## Cenários do jogador sintético

Fluxos reais do jogo, sem tocar dados de jogadores reais (contas novas
pelo fluxo público de início, só no ambiente alvo):

1. **Sessão**: `POST /api/game/start` cria conta sintética e token.
2. **Reino/estado**: `GET /api/game/state` (50% do mix + leitura extra).
3. **Ação**: `POST /api/game/action` (30%) com mutação segura e
   idempotente (`mail_read`), sem conceder valor.
4. **Realtime/heartbeat**: `POST /api/realtime/eldoria/ticket` (10%),
   também usado na reconexão distinta de metade da população.
5. **Liquidação concorrente**: população/6 contas selecionadas. O Worker
   atual concede automaticamente a recompensa de boas-vindas na fundação
   e registra `claimed_at`. O gerador só tenta `mail_claim` em mensagem
   `welcome_v1` com ID válido e `claimed_at === null` explícito, como em fixture
   isolada de teste. Não resgata outras mensagens nem altera a economia.
   Sem fixture aprovada ou outro cenário legítimo de liquidação, os resgates
   ficam não confirmados. O diagnóstico HTTP não comprova replay concorrente,
   débitos, créditos, duplicação ou perdas no D1.

Marchas/coleta pesadas (expedições de 5M, rallies) já têm prova própria
no Preview; na qualificação de capacidade elas entram como mix adicional
somente depois do smoke, para não misturar dois gates.

## Travas de segurança do gerador

- Sem `CAPACITY_TARGET_BASE_URL` explícito, o gerador não roda.
- Hosts de produção conhecidos são recusados sem
  `CAPACITY_ALLOW_PRODUCTION=I_UNDERSTAND_THIS_IS_PRODUCTION_LOAD`.
- Alvo não-loopback exige `CAPACITY_CONFIRM_ISOLATED_BETA=true`.
- O gerador não fabrica recibo SQL/D1/mundo: sem
  `CAPACITY_SQL_EVIDENCE_PATH`, ele emite só o resumo de medições;
  `buildCapacityEvidence()` recusa montar evidência incompleta.

## Ficha de decisão para o Jorge

### Onde rodar os geradores (2–3 partições de 300–450 contas)

| Opção | Prós | Contras/riscos |
|---|---|---|
| 2–3 VMs pequenas em nuvem, mesma região do Worker/D1 | Latência estável, CPU/memória mensuráveis, isolamento do ambiente do Jorge | Custo por hora durante ~26h de sequência; precisa provisionar e descartar |
| Máquinas locais/escritório | Sem custo de nuvem | Banda/latência doméstica distorce p95; queda de energia/rede invalida 24h; IP residencial pode sofrer rate-limit |
| Runners de CI (GitHub Actions) | Já existe no projeto | Limite de duração por job inviabiliza 24h; CPU compartilhada satura e invalida a prova |

Recomendação: 3 VMs pequenas descartáveis (300 contas cada), ligadas só
durante a sequência e desligadas ao final. Custo qualitativo: baixo e
limitado às horas de prova; o custo dominante é o ambiente beta
(Worker + D1) sob carga por 24h, não os geradores. Sem preços inventados:
confirmar na calculadora do provedor escolhido antes de aprovar.

### Ambiente alvo

- Beta isolado existente (`clash-of-izzy-beta-db`), pagamentos
  desligados, SHA candidato final aprovado, contas sintéticas novas.
- Nunca produção: além do risco ao jogador, a evidência seria
  INCONCLUSIVO pelo validador.
- Pré-condições: migração/schema do SHA candidato aplicados no beta,
  recibo SQL antes/depois (mundo, integridade, D1) produzido por
  operação somente-leitura aprovada.

### Ordem de qualificação

1. **Smoke curto local** (loopback, minutos): validar gerador e mix.
2. **100 jogadores / 900s** no beta isolado.
3. **300 jogadores / 900s**.
4. **450 jogadores** (diagnóstico intermediário opcional; o validador
   aceita 600 como estágio formal opcional — 450 serve como ensaio,
   não como evidência de sequência).
5. **900 jogadores / 1800s** diagnóstico.
6. **900 jogadores / 24h** (`CAPACITY_REQUIRE_24H=true`) — só com os
   anteriores PASS, geradores sem saturação e janela sem deploy no beta.

Critério de parada em qualquer estágio: duplicação/perda > 0, erro
≥ 0,1%, p95 > 300ms sustentado ou saturação do gerador — corrigir a
causa e recomeçar a sequência, sem reaproveitar janela de evidência.

### Decisões que dependem do Jorge

1. Provedor/região das VMs geradoras e teto de custo da sequência.
2. Janela de 24h sem deploy nem manutenção no beta.
3. Aprovação do SHA candidato final e do UUID do banco beta para a prova.
4. Quem produz o recibo SQL (somente leitura) antes/depois de cada estágio.

O diagnóstico de resgates do cliente (`claimDiagnostic`) nunca substitui a
integridade SQL. Para montar evidência, o recibo externo deve conter kind=sql,
stage, SHA, UUID, nome do banco, flags de isolamento/pagamento/autorização e
janela temporal idênticos aos da etapa; divergência impede a montagem. Essa
comparação de contexto não autentica a origem do recibo nem qualifica a carga.
