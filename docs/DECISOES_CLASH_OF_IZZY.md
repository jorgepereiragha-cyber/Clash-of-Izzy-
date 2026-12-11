# Clash of Izzy — decisões vigentes

Identidade atualizada em 08/12/2026. As decisões de arquitetura e regras anteriores permanecem sujeitas à homologação; nenhuma aprovação de publicação ou comércio é implícita.

## Decisões

1. **Pacote do APK: manter `com.clashofizzy.android`.**
   Quem já instalou atualiza direto. Trocar o pacote criaria um app novo e
   quebraria a atualização direta. Não trocar nesta fase.
2. **Nome: Clash of Izzy.** Site e portal: Clash of Izzy Oficial. A mesma identidade deve aparecer no jogo, APK, telas, artes e metadados. Descontinuar campanhas paralelas e excluir componentes sem consumidor comprovado. Preservar URLs, pacote Android, identificadores persistidos e bindings necessários à compatibilidade até migração homologada.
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

## Escopo vigente e exclusões

- Um único mundo compartilhado, um único trono, castelos individuais e arte original. A abertura progressiva de mapas não é requisito do lançamento atual; o código histórico permanece apenas onde necessário à migração e compatibilidade.
- Meta de homologação (decisão do proprietário em 11/12/2026, issue #794): sem quantidade mínima de jogadores para liberar — a exigência de 900 simultâneos foi retirada. Gate vigente: estabilidade do servidor durante 24 horas sem mínimo de jogadores, banco íntegro, p95 ≤ 300 ms, erros < 0,1%, sem perda nem duplicação; APK 2.0.1 homologado em Android físico ≥ 30 FPS; coleta de 5 milhões com duas contas e reconciliação integral; componentes obsoletos excluídos, qualidade visual profissional e somente a nova versão pública. Validador: `scripts/stability-evidence-gate.mjs`. O gerador/validador de capacidade 900 permanece como diagnóstico opcional, não como gate de liberação. Nenhuma meta substitui evidência real.
- Nenhuma marca anterior constitui produto ativo. Toda proposta conflitante fica descontinuada como requisito vigente. Excluir componentes comprovadamente órfãos; manter identificadores de dados, rotas e migrações necessários até substituição comprovada.
- Fonte dos gates atuais: `qualification-release-20261208.md`. Não utilizar valores, datas ou estados históricos como autorização operacional.

## Ordem de execução (Preview primeiro, produção por último)

1. Identidade única Clash of Izzy e limpeza de componentes obsoletos.
2. Teste-gate de flags + preparo de redeploy protegido (esta fase).
3. Tela de entrada do jogo (não existe hoje; o app abre direto no reino).
4. Sistema de % e tropas T1–T19 (hoje só T1–T10 em combate ao vivo; issue #746).
5. Eventos pelo servidor + manutenção diária 04:00–04:30 de Brasília.
6. Correio, mochila, skins e teletransporte do jogador (não existe hoje).
7. Loja e pagamentos só em rascunho/sandbox, por último.

## Bloqueios registrados na avaliação anterior — revalidar antes de publicar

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
