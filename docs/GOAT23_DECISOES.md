# GOAT 23 — Decisões registadas (aprovadas por Jorge, 04–05/12/2026)

Estas são as decisões que destravam o avanço do jogo. Quando uma delas mudar,
atualizar este arquivo no mesmo PR da mudança.

## Decisões

1. **Pacote do APK: manter `com.clashofizzy.android`.**
   Quem já instalou atualiza direto. Trocar o pacote criaria um app novo e
   quebraria a atualização direta. Não trocar nesta fase.
2. **Nome: GOAT 23 como nome de tudo o que o jogador vê.**
   Portal, entrada do jogo, títulos e telas passam a mostrar GOAT 23.
   Não mudam nesta fase: URLs oficiais (`clash-of-izzy…workers.dev`),
   nome do Worker (`clash-of-izzy`), nome do banco D1 (`clash-of-izzy-db`),
   pacote Android e nomes de arquivos de arte. Trocar isso é migração,
   não renomeação de tela, e será decidida à parte.
   "Eldoria" continua como nome do mundo compartilhado até decisão em contrário;
   `EldoriaRoom`, `eldoria-android-v1` e identificadores de código não mudam
   por busca-e-substituição cega (173 ocorrências no código — varrer item a item).
3. **Equipamentos: novos bônus aprovados.**
   Coleta +0,5 ponto por + nas Botas (teto 15%); construção +0,3 ponto por +
   na Armadura, pesquisa +0,3 ponto por + no Elmo, treino +0,3 ponto por +
   no Acessório (teto 10% cada). Hoje esses quatro são 0%.
   A fórmula do reforço não muda: cada + dá +2,5% relativo sobre o atributo
   bruto da peça. Mostrar bruto vs. efetivo (teto 30%) na tela.
4. **Preços: P4–P8 e Pacote Master aprovados como no código.**
   P4 R$ 99,90 · P5 R$ 149,90 · P6 R$ 199,90 · P7 R$ 299,90 · P8 R$ 499,90.
   Pacote Master R$ 399,00 (provisório). Nada disso vende até a fase 8:
   primeiro sandbox ponta a ponta, depois beta fechado, produção por último.
5. **Reembolso: política em rascunho, sem vender ainda.**
   Não existe código de estorno/reembolso no jogo. Antes de qualquer venda
   real, definir procedimento manual de reembolso, prazo de entrega e suporte,
   e publicar os termos. Mercado Pago antes do Pix; Pix manual por último.

## Ordem de execução (Preview primeiro, produção por último)

1. Nome GOAT 23 (esta fase).
2. Teste-gate de flags + preparo de redeploy protegido (esta fase).
3. Tela de entrada do jogo (não existe hoje; o app abre direto no reino).
4. Sistema de % e tropas T1–T19 (hoje só T1–T10 em combate ao vivo; issue #746).
5. Eventos pelo servidor + manutenção diária 04:00–04:30 de Brasília.
6. Correio, mochila, skins e teletransporte do jogador (não existe hoje).
7. Loja e pagamentos só em rascunho/sandbox, por último.

## Bloqueios que só o Jorge resolve

- **Keystore do APK:** nunca validada; sem keystore/senha válidas (nunca no
  chat), não há release assinada.
- **Login Google:** `GOOGLE_WEB_CLIENT_ID` ausente; Client ID Android com
  pacote + SHA-1 do certificado não configurados.
- **Pagamentos:** conta Mercado Pago verificada + token/webhook como segredos;
  conta Nubank + chave Pix como segredo `NUBANK_PIX_KEY`, inserida por ele em
  sessão autorizada no Cloudflare. Segredos nunca vão para código, GitHub ou chat.
- **Divergência antes de qualquer deploy:** o health ao vivo diz
  `gameplayReadiness` todo `true`, mas a main tem todas as flags em `"false"`.
  Confirmar o estado real do Worker publicado e as migrações 0030–0053
  aplicadas no D1 de produção antes do redeploy. Publicar a main como está
  desligaria 4X e caça a monstros.
