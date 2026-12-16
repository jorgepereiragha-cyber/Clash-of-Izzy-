# Ensaio local da candidata #922

Em 16/12/2026, as consultas de leitura nos consoles D1 de produção e ensaio retornaram o mesmo histórico ordenado de 55 nomes e os mesmos 326 objetos de sqlite_master. O comparador do projeto mantém 237 objetos explícitos após filtrar controles e objetos internos. Os dois bancos retornaram zero violações de chaves estrangeiras. As contagens de dados diferem. O ensaio estava sem jogadores nem pedidos. Nenhum dado de usuário foi exportado.

A observação em JSON identifica o histórico na ordem de aplicação e os dois SHA-256 de referência. Para reproduzir a base em memória, o teste considera as três restrições de 0001 ausentes no esquema observado (saldo em players e preço em skins e vip_packages) e a estrutura T19 já presente sem 0062 no histórico. O teste compara os hashes antes dos ensaios. Ele preserva a ordem real de 0012_mercadopago_payment_link após 0016.

## Execução local

Execute a partir da raiz, com Python 3.12 e SQLite com FTS5.

```sh
python3 -B .github/scripts/test_d1_922_rehearsal.py
python3 -B .github/scripts/test_d1_922_rehearsal.py --export-free-proposal > /tmp/d1-922-proposta.json
```

A opção de exportação gera somente o manifesto de revisão, com histórico projetado e definições SQL. Não grava o histórico em nenhum banco. Os hashes dos arquivos novos usam LF. O comparador normaliza o SQL e usa JSON compacto com escape ASCII e chaves ordenadas.

O plano all reproduz em memória as 20 migrações ausentes para verificar integridade e o pedido ligado às três tabelas filhas. Esse plano inclui alterações de catálogo e evento destinadas exclusivamente a ensaio. O plano free é uma proposta para análise com 15 migrações. Deixa de fora 0042 a 0044, 0058 e 0062. Inclui 0061 por causa de price_snapshot em 0071. A 0071 cria level_pack_claims se faltar. A proposta não altera flags e testa a ausência de promoção VIP ativa. A compatibilidade do Worker com o plano reduzido precisa de validação antes da escolha do perfil.

## Integridade e recuperação

As migrações 0057, 0062 e 0073 transferem o maior ID histórico antes de descartar a tabela anterior. O ensaio verifica tabelas nunca usadas, uso normal, último ID removido e exclusão de todas as linhas. Também compara os campos anteriores nas duas contas sintéticas, os saldos, as tropas, o correio, a caça, os equipamentos, o livro de recursos e os pedidos. Verifica as chaves estrangeiras e a integridade a cada etapa e compara esquema, sequências e registros após restauração local.

Não reaplicar arquivos em ambientes que já os registraram. Revisar a mudança dos três hashes e separar o D1 de ensaio preenchido do descartável vazio exigido pelo pré-voo. A existência de um marcador de recuperação não prova restauração remota. A promoção continua dependendo de revisão independente, autorização do ambiente, isolamento dos escritores e prova remota autenticada no SHA correto. Este ensaio não altera o fluxo de promoção.

## Perfil proposto para revisão

O arquivo `.github/release/d1-production-profile.json` descreve o alvo da proposta gratuita, com as 55 entradas observadas e as 15 alterações do ensaio local. Ele contém 263 definições explícitas. O teste compara os nomes ordenados e o SQL normalizado com o banco recriado em SQLite. A lista não deve ser gravada em d1_migrations. A migração 0061 exige a aprovação comercial prevista para esse arquivo mesmo com a promoção inativa.

Execute `python3 -B .github/scripts/test_d1_game_profile.py` na raiz com Python 3.12 e Node 22.24 ou 24.24. O teste usa o Worker real, SQLite local e uma sala simulada. Ele verifica o contrato Android, a criação e a retomada de um reino, o mapa, uma troca de ouro por comida e o bloqueio dos pagamentos. Não cobre login Google, o serviço de tempo real, restauração D1 remota nem instalação física do APK.

O banco de ensaio existente e o banco descartável de restauração têm identificadores distintos. A aprovação do perfil e o ensaio remoto protegido continuam pendentes. A presença do JSON, isoladamente, não habilita a publicação.
