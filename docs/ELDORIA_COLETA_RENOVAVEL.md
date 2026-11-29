# Coleta renovável de Eldoria — política experimental

Referência funcional: https://official-clashofkings.fandom.com/wiki/How_to_Gather_Resources (wiki comunitária). Não copiar arte, código ou tabelas proprietárias.

Plano: selecionar ponto, reservar atomicamente, marcha de ida, coleta temporizada, marcha de retorno, liquidar uma única vez. Estoque finito por ponto e regeneração permanente; sem limite global de expedições, respeitando vagas e tropas. Meta de 5.000.000 por coleta completa; a política experimental usa esse valor como teto, condicionado à carga e estoque. A decisão de permitir coletas parciais requer validação de balanceamento pelo proprietário.

O módulo puro recebe estoque, capacidade de carga e taxa em unidades reais, calculados pelo servidor. Não reutilizar o estoque escalado de apresentação como valor persistente. Fixar plano, prazo e bônus no despacho/chegada; usar CAS na reserva, persistir progressão, liberar nó e transferir carga na mesma operação. Retorno parcial é calculável, não creditado pelo módulo. Ouro planejado, exige migração explícita de tipos de nó e cargo. Integrar reserva de excedente e ledger antes de habilitar; preservar triggers 0025. Não alterar flags, produção, monetização, APK ou migrations neste incremento.

Dependências: #664, #547, #561, #583, revisão do schema e teste de carga. O módulo não está conectado a rotas, cron, renderização ou D1. Teste: node --test tests/eldoria-gathering-policy.test.js.

## Invariantes adicionais (sem ativação)

Regeneração usa inteiros e resto em unidades-segundo, satura no estoque máximo e descarta excesso quando cheio. Rejeita relógio regressivo. A cada coleta concluída o nó pode regenerar novamente: ilimitado no tempo, sem geração instantânea ilimitada.

Divisão de crédito e transferência são apenas funções puras, não transações. A divisão precisa ser calculada no SQL da mesma transação que reserva, saldo, ledger e tropas; não confiar em leituras antigas. O exemplo 5M com saldo 100/teto 71.500 distribui 71.400 e 4.928.600; transferir após gasto de 20.000 conserva o total. Não habilitar antes do schema aditivo e da validação distribuída; não remover os triggers 0025.

Referências técnicas: https://developers.cloudflare.com/d1/observability/find-expensive-queries/ ; https://developers.cloudflare.com/durable-objects/best-practices/websockets/ ; https://heroiclabs.com/docs/nakama/concepts/multiplayer/authoritative/ ; https://threejs.org/manual/pages/how-to-dispose-of-objects.html ; https://developer.android.com/games/optimize/adpf/best-practices-adpf .

## Reserva SQL 0054
Migração aditiva e módulo D1 isolado com comprovantes idempotentes. O Worker ainda não importa este módulo; nenhum novo endpoint, flag ou deploy foi habilitado. A migração deve ser reconciliada com a 0053 de civilizações e a política de retenção dos comprovantes; testes completos do Worker e schema remoto são obrigatórios. Ouro permanece fora das expedições até migração explícita. O bloqueio provisório da #664 permanece ativo até a integração segura.
