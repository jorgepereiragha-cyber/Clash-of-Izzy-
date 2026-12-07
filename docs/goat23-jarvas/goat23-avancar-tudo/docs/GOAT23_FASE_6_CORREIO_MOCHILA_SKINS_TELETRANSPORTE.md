# GOAT 23 — Fase 6: correio, mochila, skins e teletransporte do jogador (especificação pronta para aplicar)

**Data da preparação:** 05/12/2026 (sábado, 12:14 de Brasília)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Fontes verificadas:** `~/workspace/goat23-como-construir.md` (guia completo entregue
05/12/2026, capítulos 4, 9 e 13), `docs/GOAT23_DECISOES.md` (ordem de execução,
item 6) e `docs/GOAT23_FASE_5_EVENTOS_MANUTENCAO.md` (§3.6 — aviso por correio)
**Status:** especificação local, **nada aplicado no repo** — aguarda o mesmo
desbloqueio do GitHub das fases 1, 2, 4 e 5 (Contents + Pull requests em Read and
write). Quando destravar, vira PR separado, depois das fases 1 e 2, da Fase 4 e
da Fase 5.
**Ordem:** é o item 6 de `docs/GOAT23_DECISOES.md` (depois de eventos +
manutenção, antes da loja, que é por último).

## 0. Por que agora

Jorge pediu, em 04–05/12/2026: todas as skins aperfeiçoadas e integradas ao
castelo, atualizando o visual do castelo quando o jogador se teletransporta;
e o padrão Clash of Kings, em que correio e mochila nunca perdem nada e o
teletransporte leva o castelo — com a skin dele — para perto dos amigos ou
do recurso. Hoje, na `main`, o correio e a mochila existem mas o aviso de
recompensa de evento é silencioso, as skins são só paleta de cores sobre a
mesma geometria, e o teletransporte do jogador **não existe** (0 ocorrências
de `teleport` no código). Esta fase junta os três: o mecanismo de aviso que
a Fase 5 precisa, a skin acompanhando o castelo, e o teletransporte novo.

## 1. O que está certo hoje (não mexer)

- **Correio = `kingdom_mailbox`.** Tabela por reino, origem única
  (`source_key`), últimos 50 registros na leitura do reino. Carta de
  boas-vindas: 1.000 comida + 500 madeira, resgatáveis **uma única vez**,
  com carta + recursos na mesma transação. Resgatar 2 vezes devolve 409.
- **Mochila = inventário.** `inventory_items` (materiais) +
  `shop_inventory` (itens comprados, com quantidade) + equipamentos.
  Separada do saldo de recursos do reino e das skins possuídas.
- **Relatórios de batalha e chat de aliança são módulos separados** — não
  entram na caixa postal e não mudam nesta fase.
- **Dragões: 9, só 1 equipado dá bônus, até 5,5%.** O bônus do dragão não
  muda nesta fase; o que muda é só o visual do castelo (skin) acompanhar
  o teletransporte. Dragões não usam `kingdom_pets`.

## 2. O que está errado / falta hoje (verificado no código e no guia)

| Item | Estado na main |
|---|---|
| **Aviso de recompensa** | Crédito de recompensa de evento é silencioso no banco — **falta avisar o jogador por correio** quando a recompensa é creditada (Fase 5, §3.6, depende deste mecanismo). |
| **Skins** | Catálogo no Worker: **26 skins individuais + 20 peças de conjuntos = 46 itens**. Cada skin dá até 2,5% de ataque/defesa. Lançamento: só **6 skins pagas expostas inicialmente**. Hoje são só paleta/descrição sobre a mesma geometria — **não há modelo 3D distinto por skin confirmado**. PR #120 não foi mesclada. |
| **Conjuntos e coleções** | Conjuntos 4 × 5 peças (Corte Solar do Egito; Aurora dos Anunnaki; Portões de Ishtar; Maré Abissal de Poseidon), bônus por 2/3/5 peças com teto agregado de 2,5% ataque, 2,5% defesa, 2% vida, 0,75% crítico. Coleções (7): recompensas declaradas de 500 a 50.000 gemas e 20 a 1.000 fragmentos — **não confirmado** se o resgate da coleção está implementado ou se é só catálogo. |
| **"200 skins"** | Um documento fala em "200 skins" — **não confirmado** pela leitura do Worker. Não anunciar "200 skins" até conferir a migração. Unidade da moeda dos conjuntos não identificada. |
| **Teletransporte** | **Não existe para o jogador** (0 ocorrências de `teleport` no repo). Só existe realocação administrativa. |
| **"Caixa de memória"** | **Não existe no código — 0 ocorrências.** Não confirmado se Jorge, ao dizer "caixa de memória", queria dizer a caixa postal, um baú ou outra coisa — ele ainda não confirmou (ver §4, decisão 1). |
| **Mapa** | Mundo único ("Eldoria"), castelos em grade determinística de 20 colunas, espaçados 5 tiles. A melhoria do mapa já está preparada (`~/workspace/goat23-mapa-melhorado/`, zoom em 5 níveis, salto por coordenada, minimapa) — o salto por coordenada é **navegação**, não teletransporte: ele só move a câmera, não o castelo. |

## 3. O que esta fase liga / cria

### 3.1 Correio — o aviso automático (mecanismo que a Fase 5 usa)

- Uma função só no servidor para enviar carta (`sendMail` ou equivalente):
  toda recompensa de evento, manutenção e entrega de pacote gera carta —
  o crédito nunca é silencioso. A Fase 5 usa esta função para início/fim
  de evento e recompensa creditada; esta fase cria o mecanismo, a Fase 5
  liga os gatilhos de evento.
- Regras que já existem e não mudam: uma origem (`source_key`), um resgate;
  carta + recurso na mesma transação; resgate duplicado devolve 409;
  últimos 50 registros na leitura.
- Carta de evento mostra: o que começou/terminou, a recompensa creditada
  (gemas, recursos, Essência da Morte) e a contagem regressiva do servidor
  quando for início de evento. Banner na tela de eventos com a mesma
  contagem — o cliente só exibe a hora formatada em pt-BR.
- E-mail transacional (Resend) é outra coisa e não muda aqui.

### 3.2 Mochila — separar por tipo e preparar o item de teletransporte

- Tela separada por tipo: materiais, itens comprados e equipamentos, cada
  um com quantidade e origem. Nada aqui muda o saldo de recursos do reino.
- **Item de teletransporte novo** (nome, ícone e descrição a confirmar com
  a arte original): fica na mochila como item consumível, com quantidade
  visível. Sem o item, o botão de teletransporte mostra o que falta — não
  teleporta de graça por acidente.
- Homologar em Preview: criar reino, carta de boas-vindas aparece, ler,
  resgatar 1 vez, tentar de novo e bloquear (409), relogar sem perder
  nada, item de teletransporte aparece na mochila e some ao usar.

### 3.3 Skins — integradas ao castelo, em reino, mapa e cidade juntos

- **Skin = visual do castelo em três lugares ao mesmo tempo:** reino
  (cidade), mapa de mundo e pin do castelo. Trocar a skin atualiza os três
  juntos — nunca só um. Skin não possuída fica travada na tela, com o que
  falta para obter.
- **Aperfeiçoamento pedido por Jorge:** as skins deixam de ser só paleta
  sobre a mesma geometria — cada skin ganha visual distinto reconhecível
  de longe (arte original, no padrão das capturas de referência), com
  brasão no pin do mapa. O quanto é modelo novo vs. arte 2D do atlas é
  decisão de arte (§4, decisão 3); o bônus não muda: até 2,5% de
  ataque/defesa por skin, teto de 30% aplicado uma vez no servidor
  (Fase 4).
- Não anunciar "200 skins": o catálogo confirmado é 46 itens. Esclarecer
  a divergência antes de publicar qualquer número.
- Resgate de coleções: confirmar se está implementado antes de expor o
  botão de resgate — se for só catálogo, a tela mostra "em breve" e não
  promete gemas/fragmentos.

### 3.4 Teletransporte do jogador — função nova, só no servidor

- **Validação sempre no servidor, nunca no cliente:** o servidor confere
  o item na mochila, o destino livre, o cooldown e o estado do reino, e
  só então move o castelo e consome o item — tudo na mesma transação.
  Sem item, sem destino válido ou em cooldown, rejeita sem mover nada
  nem consumir o item.
- **A skin acompanha:** ao teleportar, o visual equipado é atualizado em
  reino, mapa e cidade juntos (o mesmo mecanismo do §3.3). O castelo
  chega no destino já com a skin certa — nunca com a skin padrão.
- **Destino:** tile livre dentro do mundo, validado pelo servidor
  (coordenadas fora de ±1.000.000 são rejeitadas, como no salto por
  coordenada do mapa melhorado). Não mover castelos de outros jogadores;
  as coordenadas dos demais castelos não mudam.
- **Regras a confirmar antes de codificar (§4, decisão 2):** custo (item
  só, ou item + gemas/recursos), cooldown entre teletransportes, se pode
  teleportar com marcha em andamento, em guerra ou com escudo ativo, e
  se há zona proibida (ex.: perto do trono durante disputa). Não
  codificar essas regras sem a confirmação — são elas que evitam o
  teletransporte virar fuga de batalha.

## 4. Decisões de Jorge (propostas a confirmar antes de codificar)

1. **"Caixa de memória":** era a caixa postal (`kingdom_mailbox`), um baú
   novo ou outra coisa? Sem esta confirmação, não criar nada com esse nome.
2. **Teletransporte:** custo (só o item, ou item + gemas?), cooldown
   (proposta: 24h, a confirmar), e as travas — marcha em andamento,
   guerra, escudo e disputa do trono bloqueiam ou não?
3. **Skins:** aperfeiçoar como arte 2D distinta por skin no atlas (mais
   rápido) ou modelo 3D distinto por skin (mais trabalho)? E as 6 skins
   pagas do lançamento continuam as mesmas?
4. **Coleções:** confirmar se o resgate (500 a 50.000 gemas, 20 a 1.000
   fragmentos) está implementado — se não estiver, a tela mostra só o
   catálogo até a implementação.

## 5. Arquivos a criar / mudar (quando o PR for aberto)

1. Correio — função única de envio de carta no servidor + gatilhos de
   evento/manutenção (usa a Fase 5); banner com contagem do servidor.
2. Mochila — tela separada por tipo; item de teletransporte como
   consumível com quantidade.
3. Skins — integração skin → visual do castelo em reino, mapa e cidade;
   trava de skin não possuída; esclarecer 46 vs. "200" antes de publicar.
4. Teletransporte — endpoint no servidor (validação + consumo do item +
   movimento + skin na mesma transação); botão no mapa usando o campo
   "Ir para X:Z" como destino proposto, com confirmação antes de gastar
   o item.
5. Testes — boas-vindas 1 vez (2ª = 409); relogar sem perder; carta de
   recompensa ao creditar; teletransporte sem item (rejeita, não consome);
   destino ocupado/inválido (rejeita); cooldown (2º teletransporte
   dentro do cooldown = rejeitado); skin acompanha (reino, mapa e cidade
   com a mesma skin depois do teletransporte); coleção só resgata se
   implementado.

## 6. O que NÃO muda nesta fase

- Nenhum deploy em produção; Preview primeiro, produção por último.
- Nenhuma venda, nenhum pagamento, nenhum segredo no código.
- Bônus de skin (até 2,5%) e de dragão (até 5,5%, 1 equipado) não mudam;
  só o visual e o teletransporte.
- "200 skins" não é anunciado; contagem de heróis (23 vs. 70) não é
  anunciada aqui.
- **Divergência a resolver antes de qualquer deploy:** o health ao vivo
  diz `gameplayReadiness` todo `true`, mas a main tem todas as flags
  4X/monstros em `"false"`. Confirmar o estado real do Worker publicado
  e as migrações 0030–0053 aplicadas no D1 de produção antes do redeploy.
