# Coleta renovável — política aritmética isolada

Extrai apenas planejamento, progresso e regeneração de #666; não incorpora a migração concorrente 0054_resource_reserves.sql, o módulo de reservas nem outro ledger. O mecanismo de depósito protegido #668 continua candidato à contabilização única. Não mesclar #666 integralmente sem decidir a política contábil e auditar D1.

A política pura usa unidades reais e inteiros, limita a 5M por coleta e à carga/estoque disponíveis, calcula duração e conserva frações de regeneração. Não importa o módulo no Worker nem altera a coleta atual. Antes de integrar ao runtime: confirmar unidades persistentes, balanceamento de tropas e taxas, temporizadores persistentes, CAS, liquidação atômica, rollback, compatibilidade e testes Worker/D1 remoto. Ouro continua fora da expedição. Nenhuma flag, migração, deploy ou pagamento alterado.
