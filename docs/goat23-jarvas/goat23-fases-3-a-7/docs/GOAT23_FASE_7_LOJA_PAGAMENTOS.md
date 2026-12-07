# GOAT 23 — Fase 7: loja e pagamentos, só em rascunho/sandbox (especificação pronta para aplicar)

**Data da preparação:** 05/12/2026 (sábado)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Fontes verificadas:** `~/workspace/goat23-como-construir.md` (capítulo 14),
`~/workspace/goat23-equipamentos-analise.md` e
`~/workspace/analise-goat23-5111b34.md` (análise de pagamentos, 04/12/2026),
`~/workspace/goat23-avancar-tudo/docs/GOAT23_DECISOES.md` (decisões 4 e 5)
**Status:** especificação local, **nada aplicado no repo** — aguarda o mesmo
desbloqueio do GitHub das fases 1 a 6 (Contents + Pull requests em Read and
write). Quando destravar, vira PR separado, **por último**, depois das
fases 1 a 6. Nenhuma venda real nesta fase.
**Ordem:** é o item 7 de `docs/GOAT23_DECISOES.md` — loja e pagamentos
sempre por último, primeiro em Sandbox.

## 0. Por que por último

Vender antes do jogo estar pronto é o erro que desliga o jogo: o jogador
paga, não recebe, pede estorno — e **não existe código de estorno/
reembolso hoje**. A loja só abre depois que entrada, tropas, mapa, eventos,
correio e skins estiverem homologados em Preview e a homologação em
Android físico estiver feita. Esta fase prepara tudo para vender, sem
vender nada ainda.

## 1. O que está certo hoje (não mexer)

- **Loja do reino / Mercador:** troca de recursos por itens, estoque que
  renova a cada 8 h; abas Mercador, Loja de Heróis, Aceleradores,
  Suprimentos, Loja do Reino. Moedas: comida, madeira, pedra, ferro, ouro
  e diamantes (gemas).
- **Mercado Pago via Orders API + webhook HMAC + idempotência** — o código
  de pagamento existe e está bem protegido, só desligado.
- **Pacote Master com `master_bonus_claims`** — impede duplicata: só
  entrega uma vez por reino, após confirmação do provedor.
- **Recompensas grátis que já funcionam no código:** login diário 7 dias,
  bônus de tutorial 500 gemas, carta de boas-vindas 1.000 comida +
  500 madeira.

## 2. O que falta hoje (verificado no código e no guia)

| Item | Estado na main |
|---|---|
| Vendas | **Tudo desligado:** `COMMERCIAL_SALES_ENABLED=false`, `MP_PAYMENTS_ENABLED=false`, `NUBANK_PIX_ENABLED=false`, `LEVEL_PACKS_ENABLED=false`. |
| Credenciais | `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` **ausentes** no Worker (doc de status 22/11). Presença de segredos **não confirmada** — só via painel do Cloudflare ou `/api/admin/health`. |
| Preços P4–P8 | Propostas bloqueadas até `LEVEL_PACKS_PROPOSED_PRICES_APPROVED=true`. Decisão registrada: aprovados como no código (P4 R$ 99,90 · P5 R$ 149,90 · P6 R$ 199,90 · P7 R$ 299,90 · P8 R$ 499,90). Master R$ 399,00 (provisório). |
| Reembolso | **Não existe código de estorno/reembolso.** Nenhuma política publicada de reembolso, prazo de entrega e suporte. |
| Pix | **Só manual, sem API e sem QR automático:** o jogador paga no app do banco dele; o Jorge confere o crédito no extrato e aprova no painel com valor exato e EndToEndId único de 32 caracteres. Comprovante enviado pelo jogador **não basta**. |
| Cartão | **Não é direto para o Nubank:** vai pelo Mercado Pago, e a transferência para o Nubank é feita depois, no app do Mercado Pago. |

**Catálogo (não muda nesta fase):**

| Pacote | Nível | Preço | Gemas |
|---|---|---|---|
| P1 Lord Iniciante | 10 | R$ 9,90 | 500 |
| P2 Senhor Feudal | 20 | R$ 29,90 | 2.000 |
| P3 Conde Soberano | 30 | R$ 59,90 | 5.000 |
| P4 Marquês Real | 40 | R$ 99,90 | 10.000 |
| P5 Duque Imperial | 50 | R$ 149,90 | 20.000 |
| P6 Príncipe Soberano | 60 | R$ 199,90 | 35.000 |
| P7 Rei Supremo | 70 | R$ 299,90 | 60.000 |
| P8 Imperador Eterno | 80 | R$ 499,90 | 100.000 |

**Pacote Master (R$ 399,00, provisório), uma vez por reino:** 10.000 gemas
+ 50.000 comida + 50.000 madeira + 40.000 pedra + 20.000 ferro + 15.000
ouro + os 3 dragões dourados (Ascendente Solar, Égide Astral, Dragão da
Coroa). Só entrega após confirmação do provedor.

## 3. O que esta fase prepara (sem vender nada)

### 3.1 Política de reembolso — RASCUNHO (precisa de aprovação do Jorge)

> **Rascunho, não publicado.** Antes da primeira venda real, Jorge aprova
> e publica estes termos na tela da loja e no portal.
>
> 1. **Entrega:** itens e gemas são entregues no reino do comprador após
>    a confirmação do pagamento pelo provedor, em até 24 h. A entrega
>    aparece no correio do jogo, com carta de confirmação.
> 2. **Pedido não entregue:** se o pagamento foi confirmado e o item não
>    chegou em 24 h, o jogador abre um chamado no suporte com o número
>    do pedido; a equipe confere no painel de pedidos e entrega ou
>    reembolsa.
> 3. **Reembolso:** em até 7 dias após a compra, se o item não foi usado
>    e a entrega não foi confirmada, o jogador pode pedir reembolso total
>    pelo mesmo meio de pagamento. Itens já usados ou consumidos não são
>    reembolsáveis.
> 4. **Estorno:** não há estorno automático no jogo — o reembolso é feito
>    manualmente pelo procedimento da equipe, com registro do pedido,
>    do valor e do comprovante do estorno.
> 5. **Suporte:** chamado dentro do jogo (correio) e prazo de resposta de
>    até 48 h em dias úteis.
>
> **Não existe código de estorno hoje** — o procedimento manual acima
> precisa existir antes da primeira venda. Não prometer reembolso
> automático na tela da loja.

### 3.2 Ordem segura (Sandbox → beta → produção)

1. **Sandbox primeiro:** credenciais separadas de Sandbox do Mercado
   Pago (conta e aplicação diferentes das de produção). Testar: pedido
   P1 (R$ 9,90) → pagamento → entrega única; webhook duplicado (não
   entrega 2 vezes); pagamento recusado (nada entregue); valor
   divergente (nada entregue); estorno em Sandbox. **Nunca liberar item
   por pedido só `pending`.**
2. **Pix manual depois, em teste:** pedido Pix de valor baixo, pagamento
   no app do banco, conferência no extrato e aprovação no painel com
   valor exato e EndToEndId único. Comprovante do jogador não basta.
3. **Beta fechado com pagamentos reais de baixo valor,** com a política
   de reembolso já publicada.
4. **Produção com Mercado Pago primeiro e Pix por último;** pacotes e
   Master em etapas (P1–P3 primeiro, P4–P8 e Master depois).

### 3.3 Segredos — só o Jorge resolve (nunca no código, no GitHub ou no chat)

| Segredo | Para quê | Quem configura |
|---|---|---|
| `MP_ACCESS_TOKEN` | Token de produção do Mercado Pago | Jorge, na conta comercial verificada |
| `MP_WEBHOOK_SECRET` | Assinatura do webhook (mesma conta/aplicação do token) | Jorge, no painel do Mercado Pago |
| `NUBANK_PIX_KEY` | Chave Pix (CPF do titular) | Jorge, em sessão autorizada no Cloudflare, após verificar a titularidade no app do banco |
| `NUBANK_PIX_RECEIVER_VERIFIED` | Só `true` depois da titularidade verificada | Jorge, após o teste de valor baixo |

Renomear os pacotes da loja para "Pacote Nível 1" etc. (decisão do guia,
capítulo 5) para acabar com a confusão entre P1–P8 (pacotes de loja) e
VIP 1–7 (evolução do castelo) — mudança de texto, no mesmo PR.

## 4. Arquivos a criar / mudar (quando o PR for aberto)

1. `docs/GOAT23_POLITICA_REEMBOLSO.md` — o rascunho do §3.1, aprovado
   e publicado antes da primeira venda.
2. Loja — renomear pacotes para "Pacote Nível N" (texto).
3. Testes de Sandbox — matriz do §3.2 (pedido, duplicata de webhook,
   recusa, valor divergente, estorno) com resultado esperado de cada um.
4. **Não fazer:** ligar nenhuma flag de venda em produção; colocar
   nenhuma credencial no código; prometer reembolso automático.

## 5. O que testar antes de liberar cada passo

- Sandbox: P1 pago → entregue 1 vez; webhook duplicado → 1 entrega;
  recusado → 0 entregas; valor divergente → 0 entregas; estorno →
  item removido ou crédito revertido, com registro.
- Pix de teste: valor baixo, extrato conferido, aprovação com EndToEndId
  único; segunda aprovação com o mesmo EndToEndId → bloqueada.
- Beta fechado: compra real de baixo valor, entrega no correio, chamado
  de suporte respondido no prazo.
- Tela da loja: preços, política de reembolso e prazo de entrega
  visíveis antes de confirmar a compra.

## 6. O que NÃO muda nesta fase

- Nenhum deploy em produção; Preview primeiro, produção por último.
- Nenhuma venda real, nenhum pagamento real, nenhum segredo no código.
- Nenhuma mudança em tropas, eventos, mapa, correio, skins ou entrada.
- **Divergência a resolver antes de qualquer deploy:** o health ao vivo
  diz `gameplayReadiness` todo `true`, mas a main tem todas as flags
  4X/monstros em `"false"`. Confirmar o estado real do Worker publicado
  e as migrações 0030–0053 aplicadas no D1 de produção antes do redeploy.
