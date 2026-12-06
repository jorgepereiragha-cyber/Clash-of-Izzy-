# GOAT 23 — O que falta (geral), sistema por sistema, com a atualização que resolve

**Data:** 05/12/2026 (sábado)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Fontes:** `~/workspace/goat23-como-construir.md` (guia completo),
`~/workspace/goat23-avancar-tudo/RELATORIO.md`,
`~/workspace/goat23-mapa-melhorado/RELATORIO.md`,
`~/workspace/goat23-apk-servidor/RELATORIO.md`,
`~/workspace/goat23-eventos-ativos.md`,
`~/workspace/goat23-equipamentos-analise.md`,
`~/workspace/analise-goat23-5111b34.md`
**Status de cada item:** 🟢 pronto para subir (aguarda só o desbloqueio do
GitHub) · 🟡 depende do desbloqueio do GitHub · 🔴 depende de credencial
ou decisão do Jorge · ⚪ não confirmado (precisa verificar antes de anunciar)

**O bloqueio geral:** nada do que está pronto subiu ainda — o GitHub negou
a escrita com 403 e a branch `goat23/avancar-tudo` não existe. Ver
`~/workspace/goat23-desbloqueio-github.md` (3 minutos, Settings →
Integrations → Applications → Installed GitHub Apps → Configure → Contents
e Pull requests em Read and write → Save). Criar a branch sozinho
provavelmente **não basta**: o envio de arquivo também foi negado.

---

## 1. Nome GOAT 23

| | |
|---|---|
| **O que falta** | GOAT 23 tem 0 ocorrências no código. Portal, site, APK e splash ainda dizem Clash of Izzy / Eldoria. "Eldoria" aparece 173 vezes no código. |
| **Atualização que resolve** | Fases 1–2: `portal.html` e `index.html` com GOAT 23 visível; teste `goat23-brand.test.js` travando o nome; `GOAT23_DECISOES.md`. URLs, Worker, banco D1, pacote e arquivos de arte não mudam. |
| **Status** | 🟢 Pronto para subir — 7 arquivos em `~/workspace/goat23-avancar-tudo/` |

## 2. Redeploy do servidor

| | |
|---|---|
| **O que falta** | Worker publicado está um deploy atrás da main (releaseSha de 02/12, main de 03/12). **Divergência perigosa:** o health ao vivo diz 4X todo ligado, a main tem tudo `"false"` — publicar a main como está desliga 4X, monstros e expedições. Migrações 0030–0053 aplicadas no D1 de produção não confirmadas. |
| **Atualização que resolve** | Fase 2: teste-gate atualizado (produção travada em `"false"`, Preview com 4X ligado, vendas desligadas nos dois); redeploy protegido manual (`workflow_dispatch` + `confirm_paid_plan` + `confirm_production`); `/api/health` com o SHA novo; conferir migrações no D1 antes. |
| **Status** | 🟡 Depende do desbloqueio do GitHub (fases 1–2) + 🔴 confirmar o estado real do Worker publicado e do D1 (só o Jorge tem o acesso de admin ao Cloudflare) |

## 3. Keystore e assinatura do APK

| | |
|---|---|
| **O que falta** | Keystore nunca validada — o diagnóstico anterior falhou ao abrir a keystore com a senha; fingerprint e SHA-1 do certificado permanente não confirmados. Sem isso não há release assinada nem atualização por cima da versão instalada. Release v2.0.0 com APK + `.sha256` não reconfirmada. |
| **Atualização que resolve** | Validar a keystore (abrir com a senha, confirmar fingerprint e SHA-1); publicar a release `v2.x` no GitHub com APK + `.sha256` — só aí o botão do portal ativa; homologar download → instalação → atualização por cima em Android físico. |
| **Status** | 🔴 Depende de credencial do Jorge (keystore + senha — nunca no chat) |

## 4. Login Google

| | |
|---|---|
| **O que falta** | `GOOGLE_WEB_CLIENT_ID` ausente na auditoria de 22/11; Client ID Android (pacote + SHA-1 do certificado) não configurado. Login é nativo via Credential Manager, fora do WebView, mas incompleto. Qual é o login padrão no APK hoje não está confirmado. |
| **Atualização que resolve** | Projeto no Google Cloud + tela de consentimento + Client ID Web (`GOOGLE_WEB_CLIENT_ID` no Worker) + Client ID Android (pacote + SHA-1); entrada (Fase 3) com Google como padrão e senha como alternativa. |
| **Status** | 🔴 Depende de credencial do Jorge (Google Cloud + SHA-1, que depende da keystore do item 3) |

## 5. Tela de entrada do jogo

| | |
|---|---|
| **O que falta** | Não existe tela de entrada dedicada — o app abre direto no reino (`kingdom.html`). Não há carregamento real, seleção de reino/servidor, notícias nem botão "Entrar no jogo". |
| **Atualização que resolve** | Fase 3: `entry.html` novo (arte original, barra de progresso real com `/api/health`, login primeiro, lista de reinos, banner de evento/manutenção, botão "Entrar no jogo"); `index.html` redirecionando para `/entry.html`. |
| **Status** | 🟢 Pronto para subir — especificação + `entry.html` em `~/workspace/goat23-fases-3-a-7/` |

## 6. Tropas T11–T19 e sistema de %

| | |
|---|---|
| **O que falta** | T11–T19 bloqueadas em combate ao vivo (só T1–T10 liberadas): `makeStack()` lança erro se `tier > 10` e há `CHECK tier 1–10` no banco (issue #746). Não existe % por tier nem por ramo — poder/vida é só `base × tier`. O teto de 30% existe só na simulação, não na agregação, e o jogador não vê o % efetivo. Coleta, construção, pesquisa e treino são 0% por equipamento. |
| **Atualização que resolve** | Fase 4: `troop-tier-bonuses.js` novo (+0,6% por tier acima de T1, até +10,8% em T19; infantaria T19 14,4%/18,0%, cavalaria T19 19,8%/12,6%; teto de 30% aplicado uma vez na agregação, com prévia bruto vs. efetivo); novos bônus de equipamento (coleta +0,5 pp/+ nas Botas, teto 15%; construção/pesquisa/treino +0,3 pp/+, teto 10%); homologação tier por tier em Preview. |
| **Status** | 🟢 Pronto para subir — especificação + `troop-tier-bonuses.js` + 9 testes passando (21 testes no total da pasta, 21 passando) · ⚪ Arqueiros e cerco: valores propostos, **pendente de confirmação do Jorge** — até lá, usam só a base +0,6% |

## 7. Mapa de mundo aberto

| | |
|---|---|
| **O que falta** | Sem salto por coordenada, minimapa, filtros, rótulo de zona ou leitura de coordenada na tela. Monstros desligados e com combate/saque desconectados. Mundo canônico em produção desligado e "não verificado". FPS nunca medido em Android físico. |
| **Atualização que resolve** | Melhoria já preparada: zoom em 5 níveis, salto por coordenada, minimapa, filtros, zonas Nv. 1–6 (Nv. 1–2 na borda, Nv. 5–6 perto do trono), pins de grupo; depois ligar o HUD, conectar caça a monstros e medir FPS. As coordenadas dos castelos **não mudam**. |
| **Status** | 🟢 Pronto para subir — 6 arquivos em `~/workspace/goat23-mapa-melhorado/`, 9 testes passando |

## 8. Eventos pelo servidor + manutenção

| | |
|---|---|
| **O que falta** | Quase nenhum evento realmente ativo: só o Anjo da Morte tem ciclo automático (sexta 18:00 → segunda 00:00, Brasília). Eventos diários existem como calendário mas recompensa e bônus desligados. Login diário ativo no código (não confirmado ao vivo). Valhalla desligado; caça a monstros desligada; Shiva/Khali/Cerco/Torneio só prévia. Manutenção diária de madrugada **não existe no código**. Crédito de recompensa é silencioso (sem aviso por correio). |
| **Atualização que resolve** | Fase 5: ligar flags em Preview, recompensa e bônus dos diários, participação fora do top 10 no Anjo (proposta), conectar combate/saque da caça, processamento de fim de guerra e placar no cron, aviso por correio + banner; manutenção todo dia **04:00–04:30 de Brasília** (cron `0 7 * * *` UTC, 8 passos, sem parar o cron de 1 minuto, sem tocar em marchas/filas). |
| **Status** | 🟢 Pronto para subir — especificação + `maintenance-window.js` + testes · ⚪ Recompensa de cada evento diário e do Anjo fora do top 10, e as datas da primeira temporada de Valhalla: propostas, **pendentes de confirmação do Jorge** · ⚪ Estado ao vivo de cada evento não confirmado (precisa de conta de jogador) |

## 9. Correio e mochila

| | |
|---|---|
| **O que falta** | O aviso de recompensa de evento é silencioso. Não existe "caixa de memória" (0 ocorrências no código) — não confirmado se o Jorge queria dizer a caixa postal, um baú ou outra coisa. |
| **Atualização que resolve** | Fase 6: função única de envio de carta no servidor (toda recompensa gera carta — o crédito nunca é silencioso); mochila separada por tipo (materiais, itens comprados, equipamentos); homologação em Preview (resgate único, 2ª tentativa = 409, nada perdido ao relogar). |
| **Status** | 🟢 Pronto para subir — especificação em `~/workspace/goat23-fases-3-a-7/docs/` · ⚪ "Caixa de memória": **pendente de confirmação do Jorge** — sem ela, nada é criado com esse nome |

## 10. Skins integradas ao castelo

| | |
|---|---|
| **O que falta** | Skins hoje são só paleta/descrição sobre a mesma geometria — não há modelo visual distinto por skin confirmado. PR #120 não foi mesclada. Catálogo confirmado: 46 itens (26 skins + 20 peças de conjuntos); "200 skins" de um documento **não foi confirmado**. Resgate de coleções (500 a 50.000 gemas) não confirmado se está implementado. |
| **Atualização que resolve** | Fase 6: skin = visual do castelo em reino, mapa e cidade ao mesmo tempo (trocar atualiza os três juntos); skin não possuída travada; cada skin ganha visual distinto reconhecível de longe (arte original); esclarecer 46 vs. "200" antes de publicar qualquer número; coleção só mostra resgate se implementado. |
| **Status** | 🟢 Pronto para subir — especificação · ⚪ Arte 2D distinta por skin ou modelo 3D distinto: **pendente de decisão do Jorge** · ⚪ "200 skins" e resgate de coleções não confirmados |

## 11. Teletransporte do jogador

| | |
|---|---|
| **O que falta** | **Não existe** (0 ocorrências de `teleport` no repo). Só existe realocação administrativa. Sem ele, a skin não tem como acompanhar o castelo quando o jogador muda de lugar. |
| **Atualização que resolve** | Fase 6: função nova, só no servidor — item consumível na mochila, validação (item, destino livre, cooldown, estado do reino) e movimento + consumo do item na mesma transação; a skin acompanha (reino, mapa e cidade juntos); botão no mapa usando o campo "Ir para X:Z" como destino proposto, com confirmação antes de gastar o item. |
| **Status** | 🟢 Pronto para subir — especificação + `teleport-rules.js` + testes · ⚪ Custo (só o item ou item + gemas?), cooldown (proposta: 24h) e travas (marcha, guerra, escudo, disputa do trono): **pendentes de confirmação do Jorge** |

## 12. Alianças

| | |
|---|---|
| **O que falta** | Guerra de alianças existe mas sem processamento agendado: o cron não processa fim de guerra nem placar — o fim só vale pela checagem de `ends_at`. O placar (`score_a`/`score_b`) existe na tabela, mas **não foi confirmado** como é atualizado. Cargos, limite de membros, reforços/ajuda e recompensas de aliança **não confirmados** se existem. Chat de aliança é por polling HTTP (até 300 caracteres), não WebSocket — não confirmado se usa o WebSocket. |
| **Atualização que resolve** | Criar o processamento de fim de guerra e do placar no cron de 1 minuto (Fase 5, §3.5); definir cargos (líder, oficial, membro) e o que cada um pode fazer; ajuda entre membros (reforço, aceleração, doação com limite por dia); aviso de evento e manutenção por correio, não só por chat. |
| **Status** | 🟡 Depende do desbloqueio do GitHub (o processamento do placar vai no PR da Fase 5) · ⚪ Cargos, limites e recompensas de aliança não confirmados |

## 13. Loja

| | |
|---|---|
| **O que falta** | Loja existe no código (Mercador, Loja de Heróis, Aceleradores, Suprimentos, Loja do Reino) mas tudo desligado. Pacotes P1–P8 com preços P4–P8 bloqueados até aprovação. Confusão entre P1–P8 (pacotes de loja) e VIP 1–7 (evolução do castelo). Os 3 dragões dourados só chegam via Pacote Master (pago, desligado). |
| **Atualização que resolve** | Fase 7: renomear pacotes para "Pacote Nível 1" etc.; catálogo mantido (P1 R$ 9,90 → P8 R$ 499,90; Master R$ 399,00 provisório); abrir só depois de Sandbox + beta fechado, Mercado Pago primeiro. |
| **Status** | 🟢 Pronto para subir — especificação em `~/workspace/goat23-fases-3-a-7/docs/` (sem vender nada nesta fase) |

## 14. Pagamentos

| | |
|---|---|
| **O que falta** | Tudo desligado e sem credenciais: `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` ausentes; Pix só manual, sem API e sem QR automático. **Não existe código de estorno/reembolso** e nenhuma política publicada. Cartão não é direto para o Nubank — vai pelo Mercado Pago. |
| **Atualização que resolve** | Fase 7: política de reembolso em rascunho (entrega em até 24 h, reembolso em até 7 dias se não usado, procedimento manual); ordem Sandbox → beta fechado → produção (Mercado Pago primeiro, Pix manual por último); segredos só como segredos do Worker, inseridos pelo Jorge. |
| **Status** | 🔴 Depende de credencial do Jorge (conta Mercado Pago verificada + token/webhook; conta Nubank + chave Pix como `NUBANK_PIX_KEY`) · 🔴 Política de reembolso em rascunho — **precisa de aprovação do Jorge antes da primeira venda** |

---

## Resumo — o que trava o quê

| Trava | Itens que ela segura |
|---|---|
| GitHub 403 (permissão de escrita) | Nome, redeploy, entrada, tropas, mapa, eventos, correio/mochila, skins, teletransporte, alianças, loja — **tudo o que já está pronto para subir** (28 arquivos no total: 7 das fases 1–2, 6 do mapa, 15 das fases 3–7) |
| Keystore + senha do APK | Release assinada, atualização por cima, SHA-1 para o login Google |
| Login Google (Cloud) | Entrada com login padrão, conta Google no APK |
| Segredos de pagamento | Qualquer venda real (Mercado Pago e Pix) |
| Decisões do Jorge ainda pendentes | Arqueiros/cerco (Fase 4), recompensa dos diários e do Anjo fora do top 10 + datas de Valhalla (Fase 5), "caixa de memória" + custo/cooldown do teletransporte + arte das skins (Fase 6), política de reembolso (Fase 7), login padrão no APK (Fase 3) |
| Verificação ao vivo (não confirmada) | Estado real do Worker publicado, migrações 0030–0053 no D1, release v2.0.0, estado de cada evento, contagem de heróis (23 vs. 70), "200 skins" |

**Ordem depois do desbloqueio:** PR fases 1–2 → homologar em Preview → Fase 3 (entrada) → Fase 4 (% e tropas) → mapa (HUD + caça) → Fase 5 (eventos + manutenção) → Fase 6 (correio/mochila/skins/teletransporte) → Fase 7 (loja/sandbox) → beta fechado → produção, com a loja por último.
