# Trava de manutenção para deploy do Clash of Izzy

Este patch não ativa manutenção, não migra D1, não publica Worker e não altera pagamentos.

- Ausente ou diferente de `"true"`: modo normal. Preview e produção usam variáveis distintas; o beta não muda.
- Em manutenção: apenas `GET /api/health` é aceito na entrada dinâmica do Worker. Assets estáticos servidos diretamente por Cloudflare são leitura. A saúde real não é mascarada: 200 quando o banco está pronto, 503 se não estiver, sempre com `maintenance:true` no ambiente pausado.
- Bloqueia entradas dinâmicas antes de autenticação, limites, sessões e conciliação. A função agendada retorna antes de acessar D1. Versões de Worker anteriores em voo não são canceladas: aguardar a drenagem e medir escritas depois.
- Ensaiar com D1 descartável de Preview: ligar, verificar health e os 503, avançar pelo menos dois ciclos de cron com dados sintéticos vencidos e conferir que não houve escrita; desligar e provar retomada e quitação única. O teste local não substitui esse ensaio. Incluir uma sessão realtime já aberta e tickets pendentes: o alarme da sala deve ficar sem escritas na pausa; pings existentes não escrevem estado. Após reabrir, o próximo ticket agenda a limpeza acumulada.

## Antes de abrir a janela real

1. Aprovar primeiro o ensaio remoto. O servidor antigo não reconhece a flag; um fluxo separado deve instalar a versão que contém a trava e provar a identidade dos bindings e flags existentes. Não usar esta PR como autorização de publicação.
2. Preparar o fluxo protegido de troca para preservar a flag ligada na próxima versão. Exigir `maintenance:true` antes e depois do deploy, confirmar ambiente/banco e ausência de deploys concorrentes. Nunca inferir pausa de uma resposta 200 ou de zero marchas.
3. Registrar versão anterior para retorno e preparar reabertura separada, sem mexer no D1. Monitorar durante 24 horas após reabrir.

## Integração ao fluxo protegido

A promoção 4X exige prova remota no SHA alvo, com o job `Provar pausa e retomada com cron real (somente Preview)` do workflow `4x-preview-http-smoke.yml`, incluindo preparação, ensaio e limpeza comprovados. O executor exige confirmação explícita de D1 descartável e SHA aprovado. A prova pós-merge no SHA exato da main é obrigatória; a prova da branch não é suficiente. Na ausência de execução bem-sucedida, a promoção falha fechada. A instrumentação QA escreve apenas em tabelas de controle/observação, excluídas da comparação dos dados do jogo. Não substituir prova por CI local.

A troca exige SHA anterior e verificador de pausa antes do deploy; o bundle é gerado com `PRODUCTION_MAINTENANCE_MODE=true` e o SHA novo é verificado ainda congelado. A auditoria Cloudflare tem modo explícito de pausa, sem aceitar 503 genérico nem dispensar identidade D1/Time Travel. Reabertura é uma operação separada, ainda não automatizada: deve validar assets, smoke funcional, pagamentos desativados e APK após a retirada da trava. Não executar a primeira instalação da trava em produção por este fluxo: ela exige plano e autorização próprios, já que o Worker anterior não conhece a flag.

### Checagem antes e depois da troca

O comando de leitura `EXPECTED_ELDORIA_SHA=<SHA-aprovado> node scripts/check-frozen-worker-cutover.mjs` requer health 200, SHA exato, manutenção ligada, D1 saudável, cobranças desligadas e 503 com o código da trava em quatro rotas dinâmicas. Com a versão anterior aprovada, use imediatamente antes do corte; com a candidata aprovada, use antes de considerar qualquer reabertura. Um 503 genérico, uma página 200 ou um SHA diferente falham. O comando não liga a trava, não prova drenagem nem cron pausado, não publica. A integração no workflow e a retomada continuam separadas e não fazem parte da aprovação deste comando.

### Evidência reforçada do Preview

O ensaio compara hashes do conteúdo persistente de todas as tabelas de aplicação (incluindo `sqlite_sequence` quando presente), excluindo apenas tabelas internas do D1/SQLite e as três tabelas QA nominadas. O limite conservador por tabela falha fechado; não truncar silenciosamente. Igualdade de snapshots não prova ausência de escritas transitórias. A prova registra a invocação real de alarme pausado em tabela QA separada, verifica o hash do armazenamento da sala e exige reconexão após a pausa. O acesso HTTP/DO e o cron expiram com o timebox. A segunda etapa de limpeza consulta novamente Cloudflare; não apaga o recibo da primeira. O Worker desativado e o D1 sintético permanecem identificados para auditoria e descarte separado; isso não é prova de remoção física. Nenhum recurso de produção pode ser removido por esse executor.
