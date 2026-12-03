# Clash of Izzy — homologação de lançamento #580

Escopo: candidata oficial, sem presumir homologação de produção. Toda evidência deve identificar SHA, versão APK, assinatura/checksum, ambiente, data, amostra e resultado. Alteração posterior exige revalidação dos testes afetados e CI combinada. Os gates existentes de publicação e comércio continuam intactos.

## Android físico (dois perfis)
- Para a atualização 2.0.1, aguardar a CI do SHA final da main e executar **Gerar APK Android interno assinado** com esse SHA em `approved_sha`. Antes disso, o responsável de QA deve gerar localmente uma identidade com `age-keygen -o izzy-qa.key`, guardar a chave privada fora do GitHub e cadastrar somente a chave pública age1... na variável `ANDROID_QA_AGE_RECIPIENT` do ambiente protegido production. O artefato do Actions contém exclusivamente `clash-of-izzy-qa.tar.age` cifrado. Em máquina autorizada, recuperar com `age -d -i izzy-qa.key -o clash-of-izzy-qa.tar clash-of-izzy-qa.tar.age`, extrair com `tar -xf clash-of-izzy-qa.tar` e conferir `sha256sum -c clash-of-izzy-android-candidato-interno.apk.sha256`, certificado e proveniência. Não distribuir o APK decifrado nem publicá-lo no portal. O workflow não roda sem destinatário válido.
- Antes de instalar, conferir o SHA-256 do arquivo e vincular o relatório à procedência (commit, certificado, versão 2.0.1 e código 5). Usar um aparelho de teste com o APK oficial 2.0.0 (código 4) já instalado. Atualizar por cima, sem desinstalar nem limpar dados; checar nome Clash of Izzy, conta, progresso e retorno após fechar e reabrir. Registrar separadamente a instalação limpa no segundo perfil. Não usar a conta principal para testes de alteração de estado.
- Com o aparelho de teste autorizado via USB, executar `node scripts/check-android-qa-install.mjs caminho/arquivo.apk.provenance.txt` com o arquivo de procedência extraído do pacote cifrado da execução aprovada. O verificador compara versão e SHA-256 dos bytes instalados, sem instalar, alterar dados ou consultar produção. Comparar com o APK oficial de lançamento separadamente; este resultado não comprova reconexão, FPS ou sessão preservada.
- O APK homologado precisa corresponder ao mesmo commit, pacote, certificado e versão da publicação. O fluxo atual recompila para a release; comparar os checksums e não declarar identidade de bytes se divergirem.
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


## Gate hospitalar entre versões — NO-GO até prova de corte

A tabela de recibos e o helper de cura são candidatos locais; a presença deles não ativa hospital, T19 nem autoriza migração remota. O modelo SQLite negativo demonstra que um Worker legado pode ignorar K, cobrar, perder a resposta, e outro Worker aceitar K após reposição dos feridos. Não misturar versões com contratos de escrita incompatíveis.

- Antes de qualquer promoção que introduza idempotência obrigatória: bloquear novas escritas críticas por mecanismo efetivo no servidor/edge, drenar requisições em trânsito e reconciliar intenções antigas de resultado ambíguo. Confirmação manual da janela não basta. Se não houver protocolo comum, não usar rampa percentual nesse endpoint. Não reencaminhar retries antigos como operações novas.
- Provar com os dois Workers reais sobre D1 Preview isolado: operação K, perda de resposta após commit, retry na outra versão, mudança de preço, reposição de feridos, conflito de payload, concorrência, rollback provocado por falha SQL e isolamento. Aprovação exige débito/crédito únicos e recibo original; para caminho legado sem recibo, exigir rejeição segura de retry ambíguo e reconciliação antes de reabrir. O teste negativo local não equivale a essa prova.
- Reservar prefixo de migração aditiva após conferir PRs e ledgers, sem editar as migrações existentes. A versão anterior deve funcionar com schema expandido. O recibo é por reino e ação hospitalar, parâmetros canônicos e resultado armazenados na mesma transação; nenhuma remoção automática de chave que torne replay antigo executável novamente. TTL somente com rejeição de pedidos expirados/tombstone comprovados. Sem migração remota nesta fase.
- Cooldown e convalescença permanecem inativos: representar lotes de quantidades recuperadas, não marcar o stack inteiro. T19 somente após homologação de todo ciclo militar.
- Exigir CI do SHA final, gate remoto #766, provas acima, 300 CCU/15 min, 150 reconexões, p95 <=300ms, erros <0,1%, zero duplicação e dois Android físicos >=30 FPS. Manter comércio desativado até gate próprio. Rollback de Worker não desfaz D1; não restaurar banco automaticamente. Se a versão anterior ignora recibos, manter escritas fechadas também no rollback.
