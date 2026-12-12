# Clash of Izzy — homologação de lançamento #580

Escopo: candidata oficial, sem presumir homologação de produção. Toda evidência deve identificar SHA, versão APK, assinatura/checksum, ambiente, data, amostra e resultado. Alteração posterior exige revalidação dos testes afetados e CI combinada. Os gates existentes de publicação e comércio continuam intactos.

## Android físico (dois perfis)
- Para a atualização 2.0.1, aguardar a CI do SHA final da main e executar **Gerar APK Android interno assinado** com esse SHA em `approved_sha` (environment production). O artefato interno do Actions (retenção de 3 dias, sem release pública) contém o APK assinado, o `.sha256` e a proveniência; conferir `sha256sum -c clash-of-izzy-android-candidato-interno.apk.sha256`, certificado e proveniência antes de entregar para teste físico. Não publicar o APK no portal antes dos gates.
- Antes de instalar, conferir o SHA-256 do arquivo e vincular o relatório à procedência (commit, certificado, versão 2.0.1 e código 5). Usar um aparelho de teste com o APK oficial 2.0.0 (código 4) já instalado. Atualizar por cima, sem desinstalar nem limpar dados; checar nome Clash of Izzy, conta, progresso e retorno após fechar e reabrir. Registrar separadamente a instalação limpa no segundo perfil. Não usar a conta principal para testes de alteração de estado.
- Com o aparelho de teste autorizado via USB, executar `node scripts/check-android-qa-install.mjs caminho/arquivo.apk.provenance.txt` com o arquivo de procedência extraído do pacote cifrado da execução aprovada. O verificador compara versão e SHA-256 dos bytes instalados, sem instalar, alterar dados ou consultar produção. Comparar com o APK oficial de lançamento separadamente; este resultado não comprova reconexão, FPS ou sessão preservada.
- O APK homologado precisa corresponder ao mesmo commit, pacote, certificado e versão da publicação. O fluxo atual recompila para a release; comparar os checksums e não declarar identidade de bytes se divergirem.
- Um aparelho intermediário de aproximadamente 4 GB RAM e outro recente. Registrar Android, WebView, modelo, RAM, APK e bateria. Testar cenário abaixo de 40% sem modo de economia; bateria baixa não implica necessariamente redução de clock. Não descarregar nem aquecer artificialmente; interromper se houver alerta térmico.
- Antes de abrir o jogo: registrar temperatura da bateria e MemAvailable; a coleta do script começa com jogo aberto, portanto a linha de base prévia deve ser separada.
- Rodar `ANDROID_QA_SECONDS=1800 node scripts/android-physical-evidence.mjs` com aparelho físico autorizado, pacote de teste apropriado instalado e app aberto. Registrar PSS, memória disponível, nível da bateria, economia, temperatura, PID e estado térmico do framework Android (0–6, somente HAL pronto e sem override); ausência de dados significa evidência incompleta, não zero. O coletor é somente leitura. Não registrar identificadores pessoais.
- Executar 30 minutos em primeiro plano: mapa mundial, movimento, zoom, marchas, castelos, dragões, carregamento GLB. Validar cidade 50×50 separadamente do mapa mundial (não presumir que compartilham dimensões). Registrar frames efetivamente renderizados via diagnóstico WebGL e distribuição de tempos de frame; meta proposta: pelo menos 30 FPS em janelas de 10s de atividade contínua. Gfxinfo e PSS não provam FPS WebGL ou VRAM.
- Em etapa separada, minimizar por 2 min, abrir outros apps e retornar; contexto perdido recuperável é aceitável se não houver reinício, perda de estado ou controles. Registrar Wi-Fi↔4G/5G e modo avião por 5–10 s durante marcha/aliança, verificar comando único e sincronização autoritativa.
- Go: ambos os perfis aprovados, sem crash, congelamento ou contexto irrecuperável; FPS e rede comprovados, integridade preservada. Não substituir por emulador. Se houver aquecimento severo, parar e analisar frame pacing/qualidade adaptativa. O coletor interrompe a coleta com relatório incompleto e motivo se detectar estado térmico >=3 ou override; o operador deve encerrar o jogo imediatamente. Estado térmico ausente não prova segurança nem aprovação; obter evidência complementar. Referência: https://developer.android.com/games/optimize/adpf/thermal?hl=ja .

## Multiplayer remoto — gate de 900 sessões ativas (NO-GO até evidência positiva)

O nome histórico deste arquivo preserva links existentes. O gate anterior de 300 CCU permanece como baseline histórico, não como autorização de lançamento. A meta de homologação é 900 contas distintas autenticadas com WebSocket ativo e ações reais de gameplay. O beta de usabilidade com 20 convidados não comprova capacidade. Clientes sintéticos completos podem demonstrar capacidade técnica, mas nunca devem ser apresentados como 900 pessoas reais; a prova humana prevista neste documento permanece distinta.

Pré-requisitos: autorização explícita e orçamento; Worker beta isolado, D1 `clash-of-izzy-beta-db` com nome e UUID confirmados, DO isolados, SHA autorizado, pagamentos desativados, contas exclusivamente de teste, plano de limpeza e observabilidade. Conferir ledger, schema, flags e health por consulta somente leitura; ausência de saída SQL positiva = INCONCLUSIVO. Time Travel drill somente em base beta descartável, sem usuários convidados, com verificação das migrações após restore. Não alterar migrações aplicadas nem gates de release, SHA ou health. O probe GET existente é apenas preflight, não carga multiplayer.

| Onda | Contas ativas na barreira | Liquidações concorrentes | Reconexões distintas | Soak mínimo |
|---|---:|---:|---:|---:|
| Entrada obrigatória | 100 | 17 | 50 | 15 min |
| Baseline obrigatório | 300 | 50 | 150 | 15 min |
| Sonda diagnóstica opcional | 600 | 100 | 300 | 15 min |
| Gate final | 900 | 150 | 450 | 30 min (estender a 60 min conforme orçamento aprovado) |

Em cada onda, todos os clientes devem estar autenticados, com handshake e heartbeat validados antes do disparo sincronizado. Medir simultaneidade efetiva de contas realizando ações (não número de sockets ou GETs); declarar previamente mix e frequência das ações e janela de atividade. Usar 2–3 geradores independentes, relógios sincronizados, partições disjuntas de contas, métricas locais de CPU, memória, atraso do event loop e falhas de conexão. Saturação do gerador, WAF externo ou ausência de telemetria invalidam a prova; não relaxar proteções para passar.

Cada patamar obrigatório (100 → 300 → 900) usa o mesmo SHA e D1 isolado, janela própria e evidência independente. Auditar antes e depois: um reino aberto, um Trono Imperial, um marcador correspondente, nenhum castelo fora do reino 1 e nenhum trono inválido. Sem transações reais reconciliadas (débitos e créditos positivos, nenhuma divergência), o resultado é inconclusivo e a próxima onda não começa.

### Sonda de orçamento em 600 (opcional)

Com o mesmo schema, build e mix das demais ondas, medir ações/s por conta ativa, consultas SQL e batches/s, instruções de escrita/s, linhas escritas/s (meta.rows_written), tempo de serviço SQL, filas, 429/5xx/overloaded, CPU/memória de Worker e DO e tráfego por shard. Separar tráfego de manutenção e baseline ocioso; identificar métricas indisponíveis. Calcular writes/s por jogador ativo e extrapolar para 900 sob mix constante, sem confundir linhas escritas, statements, transações e requisições. Exemplo exclusivamente hipotético: 3 statements de escrita por ação a 0,2 ação/s por jogador = 360 statements/s em 600 e 540 em 900; a 1 ação/s = 2700 em 900. Não inferir throughput seguro sem medir serviço/filas. A ocupação estimada do primário é soma de taxas por classe vezes tempo médio de serviço; medir caudas e margem. Manter batch e atomicidade; reduzir escritas redundantes antes de avaliar réplicas de leitura (não escalam escrita) ou sharding. Não otimizar armazenamento nem mudar arquitetura por estimativa isolada.

### Evidência e decisão

Aprovar 300 por 15 min com p95 ≤ 300 ms, erros abaixo de 0,1% e integridade preservada habilita o próximo patamar; não determina troca de provedor. Alerta amarelo sustentado por 30 min abre investigação. Só considerar troca de hospedagem com gargalo da infraestrutura atribuído por medição, após separar cliente, rede, aplicação e banco.

- PASS técnico somente com 900 contas completas ativas durante 1800 s contínuos, 150 liquidações simultâneas e 450 reconexões distintas bem sucedidas, p95 <= 300 ms por endpoint crítico, erros < 0,1% (denominador: tentativas previstas/executadas, reportar ambas), p50/p95/p99 por endpoint e heartbeat, estabilidade WS, ausência de perda/corrupção/duplicação e conflitos não resolvidos, conservação de recursos (soma de claims <= excedente protegido e igualdade entre débitos/créditos esperados e reais), integridade SQL comprovada. Registrar p99, SLO de heartbeat e mix antes do run; critérios não definidos = INCONCLUSIVO.
- FAIL/DIVERGÊNCIA: violação de integridade, ou meta de capacidade/latência/erros não atingida por causa atribuída ao jogo com evidência válida. INCONCLUSIVO: falta de métricas, barreira não comprovada, gerador saturado, WAF externo ou autorização/ambiente não confirmado. Em qualquer caso distinto de PASS, manter NO-GO.
- Parar novas admissões em 429, 503 com Retry-After, saturação, divergência ou orçamento excedido; drenar e registrar. Não repetir automaticamente. Só avançar após aprovação da onda anterior. O classificador offline da #788 no modo `--sequence` exige evidência de cada onda obrigatória e registra o primeiro bloqueio; ele não dispara tráfego, não autoriza deploy e não substitui a conferência dos artefatos de origem. Arquivar logs agregados, sem tokens, evidências SQL, identidade do build, janela, topologia e métricas por gerador.
- Dois Android físicos continuam exigidos, >=30 FPS. Não confundir prova sintética com usuários reais, nem PASS técnico com autorização de publicação. O baseline oficial só muda para capacidade comprovada após PASS em 900 e revisão do relatório.

Referências de capacidade: https://developers.cloudflare.com/d1/platform/limits/ ; https://developers.cloudflare.com/d1/best-practices/read-replication/ ; https://developers.cloudflare.com/durable-objects/platform/limits/ ; https://developers.cloudflare.com/workers/platform/limits/ .

## Publicação
- CI completa verde no SHA combinado; #643 identidade e #644 teste conectado integrados após validação, sem divergência entre portal e APK.
- Versão, assinatura, checksum do APK, instalação limpa/atualização e backend correto comprovados; portal só habilita download do artefato oficial verificado.
- Migrações D1 e flags aprovadas; smoke remoto do SHA; plano de rollback. Nunca usar D1 staging em produção.
- Pagamentos reais desligados até homologação comercial separada. Se workflow comercial exigir ativação, resolver a modalidade de release oficialmente, não suprimir verificações.
- Ausência de evidência física, PASS técnico em 900 ou prova humana exigida para lançamento mantém no-go. Para afirmar 900 jogadores reais, exigir 900 humanos simultâneos. Esta documentação não executa testes, publica APK ou altera gates.

## Referências
- Tencent WeTest, cenários de negócio e comportamento: https://developer.cloud.tencent.com/article/1359472
- CEDEC 2025, teste de carga distribuída: https://cedec.cesa.or.jp/2025/timetable/detail/s67aef6bcacad0/
- Android em japonês, desempenho térmico e perfil de frames: https://developer.android.com/games/optimize/adpf/thermal?hl=ja e https://developer.android.com/games/optimize/adpf/best-practices-adpf?hl=ja
