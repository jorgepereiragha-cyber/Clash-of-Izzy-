# Coleta renovável de Eldoria — política experimental

Referência funcional: https://official-clashofkings.fandom.com/wiki/How_to_Gather_Resources (wiki comunitária). Não copiar arte, código ou tabelas proprietárias.

Plano: selecionar ponto, reservar atomicamente, marcha de ida, coleta temporizada, marcha de retorno, liquidar uma única vez. Estoque finito por ponto e regeneração permanente; sem limite global de expedições, respeitando vagas e tropas. Meta de 5.000.000 por coleta completa; a política experimental usa esse valor como teto, condicionado à carga e estoque. A decisão de permitir coletas parciais requer validação de balanceamento pelo proprietário.

O módulo puro recebe estoque, capacidade de carga e taxa em unidades reais, calculados pelo servidor. Não reutilizar o estoque escalado de apresentação como valor persistente. Fixar plano, prazo e bônus no despacho/chegada; usar CAS na reserva, persistir progressão, liberar nó e transferir carga na mesma operação. Retorno parcial é calculável, não creditado pelo módulo. Ouro planejado, exige migração explícita de tipos de nó e cargo. Integrar reserva de excedente e ledger antes de habilitar; preservar triggers 0025. Não alterar flags, produção, monetização, APK ou migrations neste incremento.

Dependências: #664, #547, #561, #583, revisão do schema e teste de carga. O módulo não está conectado a rotas, cron, renderização ou D1. Teste: node --test tests/eldoria-gathering-policy.test.js.
