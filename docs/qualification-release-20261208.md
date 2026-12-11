# Qualificação de lançamento — 2026-12-08

Base: 8183ce8589ff18333acc0e976264c1b74e5fa6ba. Nenhuma prova remota ou autorização de produção decorre deste documento.

- Preservar main confiável, SHA exato e confirmação Workers Builds.
- Preview: executar prepare-preview-d1.yml com UUID configurado, duas confirmações verdadeiras e SHA integrado. Verificar banco vazio, histórico, bookmark Time Travel. Executar 4x-preview-http-smoke.yml com mesmo SHA e UUID, exigir live-preview e require-remote-proof success. Conferir remote-expedition-harvest-5m-idempotent, remote-expedition-return-exactly-once, two-realms-5m-reconciled-after-claim e limpeza das duas contas.
- **Estabilidade:** observar o mesmo SHA candidato por 24 horas em Preview isolado, sem deploy no período e sem mínimo de jogadores cadastrados, conectados ou simultâneos. Guardar registros de saúde, disponibilidade, p95 ≤ 300 ms, erro < 0,1%, reconexão e integridade sem perdas ou duplicações. Usar sondas e ensaios sintéticos proporcionais para produzir evidência; ausência de tráfego não equivale a aprovação. A prova de capacidade de 900 CCU é opcional e não entra na liberação.
- Android: android-candidate-apk.yml exige main exata, certificado fixado e destinatário age. APK interno 2.0.1 código 5; atualizar sobre 2.0.0 sem perda de conta. Dois dispositivos físicos, cidade/mapa/marchas, >=30 FPS. android-physical-evidence.sh é diagnóstico e não prova automática de FPS.
- Comércio: mocks/sandbox até autorização, credenciais de teste, preços e data aprovados. Provar webhook, replay, valor divergente, crédito único, cancelamento e reconciliação. Não ativar cobranças reais.
- Natal: design começa 18/12, termina 01/01, resgates até 07/01. Meta técnica 12/12 não altera calendário. JSON diz chefe fechado durante Acendimento mas primeira janela começa 18/12 às 18h; reconciliar antes de ativar. HP 3 bilhões e Lúmina em design. Não inventar balanceamento; faltam controlador de créditos/limites/ranking e arte homologada. Flag permanece off.
- Artes, Google OAuth e PJ/NuPay exigem ativos definitivos e configurações protegidas.

Gate final: nenhuma escrita D1 de produção, cobrança ou deploy automático nesta alteração. Estabilidade de 24h e APK físico exigem evidência do SHA candidato.


## Como registrar as 24 horas de estabilidade

1. Iniciar só após CI e testes funcionais aprovados, no Worker isolado de Preview que permaneça online. Registrar SHA, ID da versão publicada do Worker, identidade do D1 aprovado, horário UTC de início e registro de restauração ensaiada. O runner efêmero do smoke HTTP não serve para esta janela.
2. Sondar a saúde do Worker em intervalos de no máximo 5 minutos (planejar margem para jitter e timeout), com timeout e timestamp UTC, sem cache. Registrar todas as tentativas, inclusive timeout/erro, com status HTTP, estado de manutenção, SHA servido e latência. Guardar contagens de requisições e erros e p95 por fluxo medido, incluindo amostras funcionais sintéticas, sem confundir latência do health com a do jogo.
3. Conferir no início e no fim (e depois de qualquer alerta) o ID da versão no histórico de deploy e a identidade do D1. Mudança de versão, redeploy mesmo com SHA igual, manutenção ou lacuna maior que 5 minutos invalida a janela. Não extrapolar dados ausentes.
4. Usar contas sintéticas autorizadas para reconexão, coleta e replay de operação com verificação de saldos e recibos. Registrar integridade no início e no fim; exigir zero perda ou duplicação. Não ler dados pessoais nem usar produção como alvo.
5. Encerrar só após 24 horas contínuas. Guardar série bruta, inventário de deploy, evidências dos fluxos funcionais, erro observado inferior a 0,1% e p95 de até 300 ms. A aprovação depende de medições e integridade, nunca de quantidade de jogadores. O classificador offline `scripts/stability-evidence-gate.mjs` exige sondas positivas e transações reconciliadas; seu resultado não comprova por si só a autenticidade dos arquivos, o SHA servido ou a execução remota. A janela não substitui Preview funcional, restauração, Android físico ou aprovação protegida de publicação.

## Recuperação: prova local e prova remota são diferentes

O script .github/scripts/d1_restore_rehearsal_local.py restaura o perfil candidato SQLite em memória a partir de um backup local, injeta uma alteração sintética e compara integridade, FKs, histórico e conteúdo lógico. Não usa export SQL como backup D1, não acessa a Cloudflare e não prova Time Travel nem RTO/RPO remoto. O ensaio remoto deve ocorrer em banco descartável dedicado, com confirmação explícita do UUID, bookmark anterior à alteração sintética, restauração no alvo isolado, verificação do estado e limpeza, registrando duração e perdas. Nenhuma restauração em produção autorizada.

A latência relatada de 1,5–2,25 s ainda exige baseline por endpoint e p95 medido no staging; não substituir métricas por médias ou tempos de CI. Para atingir 300 ms, seria preciso uma redução aproximada de 80% a 86,7% se os valores anteriores forem p95 comparáveis.

## Natal — política isolada

christmas-preview-policy.js calcula janelas, limites e planos sem mutar dados. A nota do Acendimento foi alinhada às duas janelas já presentes no JSON e na migração 0058, sem alterar datas. A política usa o orçamento de uma recompensa de chefe por dia, não o limite de dez ataques, e não concede estrelas de caça direta ou login enquanto suas regras conflitantes não forem aprovadas. Não está ligada ao Worker. A seleção de missões é fornecida pelo servidor, e a persistência atômica de recibos, autoridade de ações, combate, ranking, resgates e UI continuam pendentes. Lúmina e HP não foram aprovados nem alterados. Não ativar a flag de produção.

## Natal — consulta autenticada

GET /api/game/christmas integrado ao Worker sob gameIdentity. Somente Preview com as duas flags, leitura de saldo e resgates persistidos da migração 0058. Métodos de escrita recusados, produção e beta bloqueados. Nenhum crédito, ataque ou ranking exposto; a infraestrutura de recibos transacionais e a UI ainda precisam ser implementadas e homologadas. Não ligar a flag no ambiente real.
