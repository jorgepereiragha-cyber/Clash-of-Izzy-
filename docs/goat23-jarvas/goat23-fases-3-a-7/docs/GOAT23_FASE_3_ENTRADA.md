# GOAT 23 — Fase 3: tela de entrada do jogo (especificação pronta para aplicar)

**Data da preparação:** 05/12/2026 (sábado)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Fontes verificadas:** `~/workspace/goat23-como-construir.md` (capítulo 3),
`~/workspace/goat23-apk-servidor/RELATORIO.md` (APK ↔ servidor),
`~/workspace/goat23-avancar-tudo/docs/GOAT23_DECISOES.md` (ordem de execução,
item 3)
**Status:** especificação + arquivo `entry.html` preparados localmente,
**nada aplicado no repo** — aguarda o mesmo desbloqueio do GitHub das
fases 1 e 2 (Contents + Pull requests em Read and write). Quando destravar,
vira PR separado, depois das fases 1 e 2 e antes da Fase 4.
**Ordem:** é o item 3 de `docs/GOAT23_DECISOES.md` (depois do nome e do
redeploy, antes do sistema de % e das tropas).

## 0. Por que agora

Hoje **não existe tela de entrada dedicada**: o app abre direto no reino
(`kingdom.html` é a tela principal). Num jogo como o Clash of Kings, a
entrada é a primeira impressão — arte do rei e do dragão, nome do jogo,
carregamento, login, escolha do servidor/reino, notícias e um botão grande
"Entrar no jogo". Sem ela, o jogador cai no meio do jogo sem entender onde
está, e não há lugar para avisar de evento nem de manutenção. O critério de
pronto do Jorge é o padrão Clash of Kings — a entrada faz parte dele.

## 1. O que está certo hoje (não mexer)

- O APK é um WebView que carrega o jogo do servidor; o login Google é
  **nativo via Credential Manager, nunca dentro do WebView** — a entrada
  mantém isso: o botão Google chama o fluxo nativo, não um formulário web.
- A sessão usa token `coi_game_token` (Bearer); criar reino exige
  `SESSION_SECRET` no Worker, senão 503.
- O onboarding/tutorial com 3 ações (apelido, enfileirar construção de
  fazenda, enfileirar treinamento) libera **500 gemas, uma única vez** —
  a entrada não recria o tutorial, só leva a ele depois do primeiro login.
- Convites por link `?ref=izzy_…` registram novos reinos (as recompensas
  "ainda não são creditadas automaticamente" — **não confirmado** o motivo;
  não muda nesta fase).
- O beta por convite (`beta-access.html`, código `IZZY-…`) continua como
  está; a entrada do beta não muda nesta fase.

## 2. O que falta hoje (verificado no código e no guia)

| Item | Estado na main |
|---|---|
| Tela de entrada | **Não existe.** `index.html` só redireciona para `/portal.html` (download). Não há `home.html` / `entry.html` de seleção de reino/servidor. |
| Carregamento | Não há barra de progresso real nem botão "Tentar de novo" se o servidor não responder. |
| Seleção de reino | Não há lista de reinos do jogador (nome, castelo, poder, última vez jogado) nem botão "Criar novo reino". |
| Notícias e eventos | Não há banner do evento do dia nem aviso de manutenção na entrada. |
| Login padrão no APK | **Não confirmado** qual método de login é o padrão hoje. |

## 3. O que esta fase cria

### 3.1 Estrutura da tela (de cima para baixo)

1. **Abertura em tela cheia:** arte original (rei de armadura dourada +
   dragão, nome GOAT 23 com coroa), selos "APK OFICIAL" e versão.
   Arte original, no padrão das capturas de referência — nunca copiar a
   arte, o texto, o logo ou as marcas do Clash of Kings.
2. **Barra de carregamento real:** progresso ligado a uma checagem de
   verdade do servidor (`/api/health` — contrato `eldoria-android-v1`).
   Se o servidor não responder em até 45 s (mesmo timeout do APK), mostra
   falha com botão "Tentar de novo". Nunca barra falsa.
3. **Login primeiro:** botão Google (fluxo nativo) e, como alternativa,
   conta por senha. Só depois de logado aparecem os reinos — nunca mostrar
   reino de quem não logou.
4. **Seleção de servidor/reino:** lista dos reinos do jogador (nome do
   reino, nível do castelo, poder, última vez jogado) + "Criar novo reino".
   Um reino por vez. O reino escolhido é o que abre em `kingdom.html`.
5. **Notícias e eventos:** banner do evento do dia e da manutenção da
   madrugada (04:00–04:30 de Brasília, Fase 5), com contagem regressiva
   **do servidor** — o cliente só formata a hora em pt-BR.
6. **Entrar no jogo:** um só botão "Entrar no jogo" leva a `kingdom.html`.
   Nada de cair direto no reino sem passar por aqui.

### 3.2 Regras que não mudam

- Servidor decide tudo: a entrada só mostra e pede; login, reino e evento
  são validados no servidor.
- Horário do servidor, nunca do celular: contagem regressiva e datas vêm
  do servidor.
- Nada duplica: criar reino usa `requestId` único; repetir o clique não
  cria 2 reinos.
- O nome visível é **GOAT 23** em tudo: título, `h1`, selos e botão.
  URLs oficiais, pacote Android e identificadores de código não mudam
  nesta fase (ver `GOAT23_DECISOES.md`).

### 3.3 Arquivo preparado nesta entrega

- `entry.html` (na raiz desta pasta): tela completa, pronta para subir
  como `entry.html` no repo. Arte em CSS (gradientes originais, sem
  imagem copiada); pontos de integração marcados com `TODO` no código:
  lista de reinos (endpoint de estado do jogo), fluxo Google nativo
  (chamado pelo APK, fora do WebView) e contagem regressiva (dados do
  servidor). O botão "Entrar no jogo" leva a `kingdom.html`.
- `index.html` passa a redirecionar para `/entry.html` em vez de
  `/portal.html` — mudança de 1 linha, no mesmo PR.

## 4. Arquivos a criar / mudar (quando o PR for aberto)

1. **Novo** `entry.html` — a tela desta fase (arquivo preparado aqui).
2. `index.html` — redirecionar para `/entry.html` (1 linha).
3. `android-sideload/app/src/main/.../MainActivity.java` — abrir
   `entry.html` em vez de `kingdom.html` na primeira abertura (só a URL
   inicial; nada de lógica nova no APK).
4. Testes — entrada mostra GOAT 23 e não mostra "Clash of Izzy";
   servidor fora do ar mostra falha + "Tentar de novo"; sem login, não
   mostra reino; "Entrar no jogo" abre o reino escolhido.

## 5. O que testar antes de liberar

- Abrir o app: aparece a entrada com GOAT 23, não o reino direto.
- Servidor fora do ar: falha + "Tentar de novo" (sem travar o app).
- Login Google (nativo) e por senha: depois de logado, aparecem os reinos.
- Sem login: nenhum reino visível.
- Criar novo reino: 1 reino criado; repetir o clique não cria 2.
- "Entrar no jogo": abre `kingdom.html` com o reino escolhido.
- Banner de evento e de manutenção com a hora do servidor, em pt-BR.
- Em Android físico: abrir, fechar e reabrir o app — a entrada volta a
  aparecer; o reino não se perde.

## 6. Decisões de Jorge (propostas a confirmar antes de codificar)

1. **Login padrão no APK:** Google nativo como padrão, senha como
   alternativa — confirmar (hoje não está confirmado qual é o padrão).
2. **Arte da entrada:** usar a arte original já feita para o site de
   download (rei + dragão, GOAT 23) ou criar uma arte nova só para a
   entrada? A arte do download já existe e é original — a proposta é
   reutilizá-la aqui.

## 7. O que NÃO muda nesta fase

- Nenhum deploy em produção; Preview primeiro, produção por último.
- Nenhuma venda, nenhum pagamento, nenhum segredo no código.
- Nenhuma mudança em tropas, eventos, mapa, correio, skins ou loja —
  são as fases 4 a 7, em PRs separados.
- O tutorial de 500 gemas, os convites `?ref=` e o beta por convite
  continuam como estão.
- **Divergência a resolver antes de qualquer deploy:** o health ao vivo
  diz `gameplayReadiness` todo `true`, mas a main tem todas as flags
  4X/monstros em `"false"`. Confirmar o estado real do Worker publicado
  e as migrações 0030–0053 aplicadas no D1 de produção antes do redeploy.
