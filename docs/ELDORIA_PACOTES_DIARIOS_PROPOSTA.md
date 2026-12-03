# Eldoria — loja diária e boas-vindas

Status: proposta em homologação, sem comercialização ativa.

O checkout de apoio foi encerrado. A página de metas consulta o histórico confirmado e indica a loja do APK. O webhook continua conciliando as cobranças de apoio já iniciadas.

## Boas-vindas e composição dos pacotes diários
- Boas-vindas gratuito: reaproveitar `onboarding_bonus_claims` e o tutorial autenticado; preservar 500 diamantes, acrescentar 50.000 comida, 50.000 madeira, 25.000 pedra, 10.000 ferro, 10 aceleradores de construção de 1h, 10 de treino de 1h, 5 de ciência de 1h e 2 livros de EXP. Resgate único, sem duplicar o correio welcome_v1 nem recriar recompensas para jogadores que já resgataram. Valores propostos de balanceamento.
- Pacotes diários pagos: incluir aceleração de construção, pesquisa, treino e cura, tropas compatíveis com desbloqueio, escudos, recursos, livros de EXP e skins de aquisição única. A tabela abaixo é proposta de balanceamento, não contrato de venda ativo nem paridade privada com o Revival.

| BRL | Diamantes | Construção h | Treino h | Ciência h | Cura h proposta | Tropas propostas | Escudo proposto |
|---:|---:|---:|---:|---:|---:|---:|---|
| 3,99 | 35 | 1 | 1 | 1 | 1 | 100 | — |
| 6,99 | 65 | 2 | 2 | 2 | 2 | 250 | — |
| 9,99 | 100 | 4 | 4 | 4 | 4 | 500 | 1x8h |
| 49,99 | 600 | 24 | 24 | 24 | 24 | 2500 | 1x8h |
| 150,00 | 1950 | 72 | 72 | 72 | 72 | 7500 | 1x3d |
| 200,00 | 2700 | 120 | 120 | 120 | 120 | 10000 | 1x3d |
| 300,00 | 4200 | 168 | 168 | 168 | 168 | 15000 | 2x3d |
| 350,00 | 5000 | 240 | 240 | 240 | 240 | 20000 | 2x3d |

- Skins: seleção explícita entre skins próprias homologadas, sem venda repetida da mesma skin; não vincular skin permanente a uma concessão diária repetível sem regra de propriedade e preço definidos. Escudos somente quando disponíveis no PvP. Cura: não anunciar enquanto não existir fila/consumo de item real. Tropas: não conceder T19 antes de validar schema, progressão e conservação. Entrega de itens pagos exige snapshot do pedido, recibo único e batch atômico após confirmação bancária, tanto no PIX quanto no webhook aplicável. Testar repetição, concorrência, falha parcial, valor exato e limite móvel de 24h; sem mensalidade. Não ativar pagamentos reais ou migração remota nesta etapa.
