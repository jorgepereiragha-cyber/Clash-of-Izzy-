# Clash of Eldoria — homologação de lançamento #580

Escopo: candidata oficial, sem presumir homologação de produção. Toda evidência deve identificar SHA, versão APK, assinatura/checksum, ambiente, data, amostra e resultado. Alteração posterior exige revalidação dos testes afetados e CI combinada. Os gates existentes de publicação e comércio continuam intactos.

## Android físico (dois perfis)
- Um aparelho intermediário de aproximadamente 4 GB RAM e outro recente. Registrar Android, WebView, modelo, RAM, APK e bateria. Testar cenário abaixo de 40% sem modo de economia; bateria baixa não implica necessariamente redução de clock. Não descarregar nem aquecer artificialmente; interromper se houver alerta térmico.
- Antes de abrir o jogo: registrar temperatura da bateria e MemAvailable; a coleta do script começa com jogo aberto, portanto a linha de base prévia deve ser separada.
- Rodar `ANDROID_QA_SECONDS=1800 node scripts/android-physical-evidence.mjs` com aparelho físico autorizado, pacote de teste apropriado instalado e app aberto. Registrar PSS, memória disponível, nível da bateria, economia, temperatura, PID e estado térmico do framework Android (0–6, somente HAL pronto e sem override); ausência de dados significa evidência incompleta, não zero. O coletor é somente leitura. Não registrar identificadores pessoais.
- Executar 30 minutos em primeiro plano: mapa mundial, movimento, zoom, marchas, castelos, dragões, carregamento GLB. Validar cidade 50×50 separadamente do mapa mundial (não presumir que compartilham dimensões). Registrar frames efetivamente renderizados via diagnóstico WebGL e distribuição de tempos de frame; meta proposta: pelo menos 30 FPS em janelas de 10s de atividade contínua. Gfxinfo e PSS não provam FPS WebGL ou VRAM.
- Em etapa separada, minimizar por 2 min, abrir outros apps e retornar; contexto perdido recuperável é aceitável se não houver reinício, perda de estado ou controles. Registrar Wi-Fi↔4G/5G e modo avião por 5–10 s durante marcha/aliança, verificar comando único e sincronização autoritativa.
- Go: ambos os perfis aprovados, sem crash, congelamento ou contexto irrecuperável; FPS e rede comprovados, integridade preservada. Não substituir por emulador. Se houver aquecimento severo, parar e analisar frame pacing/qualidade adaptativa. O coletor interrompe a coleta com relatório incompleto e motivo se detectar estado térmico >=3 ou override; o operador deve encerrar o jogo imediatamente. Estado térmico ausente não prova segurança nem aprovação; obter evidência complementar. Referência: https://developer.android.com/games/optimize/adpf/thermal?hl=ja .

## Multiplayer remoto — ambiente isolado e autorizado
Pré-requisitos: URL staging aprovada, D1 e Durable Objects isolados, identidade de build verificada, pagamentos desligados, contas de teste, consentimento de participantes, limites de custo e observabilidade. O probe GET /api/health existente é apenas preflight; não é carga multiplayer. Não usar produção nem aumentar rate limits para obter aprovação.

| Onda | Cenário | Evidência |
|---|---|---|
| 1 | 100 sessões autenticadas, clientes distribuídos | admissão, ticket, handshake, leitura inicial, 429/5xx |
| 2 | 300 sessões por 15 min, marchas, mapa, territórios e alianças | concorrência amostrada, heartbeat p95/p99, CPU/memória/filas DO quando disponíveis, D1, erros e custos |
| 3 | desconectar 30–50% simultaneamente, respeitar Retry-After e jitter | reconexão, marcha única, saldo correto, ausência de sessão fantasma |
| 4 | rajada de 150 admissões em 10 s somente após ondas anteriores e dentro das quotas aprovadas | entrada, backpressure, recuperação, integridade |

Separar bots de humanos e conexões de contas completas. Para afirmar 300 jogadores reais, exigir 300 participantes humanos simultâneos, não apenas sockets. Usar logs agregados e sem tokens; separar RTT do processamento interno quando disponível, sem derivar tempos internos de RTT. Cada onda depende da aprovação anterior. Parar novas admissões em 429, 503 com Retry-After, perda de integridade, saturação ou custo excedido; drenar e registrar. Não repetir carga automaticamente.

Go: admissão >=99% (denominador inclui todas as tentativas previstas); 300 sessões sustentadas por 900 s; zero corrupção, duplicação e conflitos não resolvidos; latência p95 e heartbeat p95/p99 dentro de SLO explicitamente acordado ANTES do teste (não confundir com o p95 de 1500 ms do probe HTTP). Limites não definidos ou métricas ausentes = no-go. Distinguir falha recuperável de inconsistência de estado.

## Publicação
- CI completa verde no SHA combinado; #643 identidade e #644 teste conectado integrados após validação, sem divergência entre portal e APK.
- Versão, assinatura, checksum do APK, instalação limpa/atualização e backend correto comprovados; portal só habilita download do artefato oficial verificado.
- Migrações D1 e flags aprovadas; smoke remoto do SHA; plano de rollback. Nunca usar D1 staging em produção.
- Pagamentos reais desligados até homologação comercial separada. Se workflow comercial exigir ativação, resolver a modalidade de release oficialmente, não suprimir verificações.
- Ausência de evidência física ou de 300 humanos mantém no-go. Esta documentação não executa testes, publica APK ou altera gates.

## Referências
- Tencent WeTest, cenários de negócio e comportamento: https://developer.cloud.tencent.com/article/1359472
- CEDEC 2025, teste de carga distribuída: https://cedec.cesa.or.jp/2025/timetable/detail/s67aef6bcacad0/
- Android em japonês, desempenho térmico e perfil de frames: https://developer.android.com/games/optimize/adpf/thermal?hl=ja e https://developer.android.com/games/optimize/adpf/best-practices-adpf?hl=ja


## Evidência de fluidez por janela (cidade e mapa)
O diagnóstico compartilhado `animationLoop.session` registra `targetFps`, `worstWindowFps` e `belowTargetWindows` em janelas completas de pelo menos 10 s. Não aprovar a meta com média global: exigir janelas válidas em ambas as cenas, zero janelas abaixo da meta e zero janelas inválidas; `belowTargetWindows` compara FPS antes de arredondar. Sem janelas completas, o pior FPS permanece null e a evidência é insuficiente. As pausas descartam janelas parciais. Esses valores medem intervalos rAF de animação visível, não tempo de GPU nem apresentação SurfaceFlinger; complementar com diagnóstico físico e térmico. A coleta é local, sem envio de dados pessoais. Referências: CEDEC 2026 https://cedec.cesa.or.jp/2026/timetable/detail/s6985bb0a56e71/ ; Tencent WeTest https://developer.cloud.tencent.com/article/1693875 ; Android https://developer.android.com/topic/performance/issues/slow-session?hl=pt-br .


## CI dos incrementos visuais (PR #661)
A branch isolada `perf/eldoria-frame-window-evidence-20261129` passa a ser alvo explícito de push da CI existente, com os mesmos testes locais Worker/D1, manifesto 3D, Chromium e bundle. Não amplia o filtro de pull_request nem dispara os probes informativos de produção exclusivos desse evento. Não altera workflows de deploy, segredos, banco remoto, flags ou regras de aprovação. Exigir resultado verde no SHA exato; se o token de integração suprimir eventos de Actions, registrar ausência de execução, não presumir aprovação. Após reconciliação com #660/#580, repetir CI do SHA final. Referências: GitHub Actions https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax ; Tencent WeTest https://developer.cloud.tencent.com/article/2658902 ; CEDEC 2026 Granblue Fantasy Relink https://cedec.cesa.or.jp/2026/timetable/detail/s69801c8a627d7/ .
