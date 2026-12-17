# Izzy — análise de qualidade e produção profissional (17/12/2026, 18h11–18h15 BRT)

Análise somente leitura. Nada foi publicado nem alterado no jogo durante esta análise
(outro agente estava publicando arte/entrada ao mesmo tempo; os números ao vivo abaixo
são do instante da conferência e podem mudar quando essa publicação terminar).

## Estado conferido

Ao vivo (18h11 BRT):
- `/api/health` 200: `{"ok":true,"status":"ready","game":"Izzy","prototype":true,"classes":10,"monsters":8,"zones":12,"store":20,"pets":5}`
- `/` 200, 163.286 bytes (landing antiga, ainda sem a arte nova no instante da checagem)
- `/jogar` 200, 3.383.666 bytes; com gzip 2.510.275 bytes; download medido ~3,5 s nesta rede
- `/izzy.apk` 200, 168.761 bytes (versão anterior à que estava sendo preparada)
- Headers: só `Cache-Control: no-store`. Sem ETag, sem CSP, sem headers de segurança.

Local (workspace):
- `index.html`: 3.427.187 bytes, 853 linhas, 1 `<script>`, 1 `<style>`.
  - 102 imagens WebP embutidas em base64 = 3.329.704 caracteres (**97% do arquivo**).
  - Código real sem imagens: ~96 KB. 48 funções num escopo global único.
  - Maior imagem embutida: ~229 KB; várias entre 38–98 KB.
- `landing.html`: 268.971 bytes, 15 linhas, 1 imagem embutida.
- `teste-jogador.js`: 9.201 bytes, 123 linhas (DOM simulado em Node).
- `worker-live.js`: 1.749 bytes — serve página/APK/landing de pedaços em KV, health fixo no código.
- APK: WebView de 1 Activity (`MainActivity.java`, ~15 linhas), abre `/jogar`.
  `build-apk.sh` manual com aapt2/d8/zipalign/apksigner; manifesto versionCode 4 / 1.0.3 local.
- Sem repositório git no workspace, sem `package.json`, sem CI, sem wrangler.toml versionado
  junto do jogo, sem lockfile, sem changelog de versões do jogo.

## Veredito honesto

O Izzy hoje é um **protótipo jogável bem recheado**, não um produto profissional.
Ele tem muito sistema (10 classes, 8 monstros, 12 zonas, loja de 20 itens, mascotes,
compartilhar) rodando num arquivo único, sem servidor, sem contas, sem outros jogadores.
O amadorismo não está na quantidade de conteúdo — está na **produção**: tudo embutido
num HTML gigante, publicação manual em pedaços de KV, teste que simula o DOM em vez de
rodar num navegador/celular de verdade, loja com código de ativação calculável por
qualquer um que leia a página, e visual refeito por cima do anterior (três gerações de
CSS empilhadas no mesmo `<style>`, regras se sobrescrevendo).

Qualidade profissional = separar arte de código, versionar, testar no aparelho real,
medir performance, e só vender o que o servidor consegue garantir.

---

## 1. Defeitos atuais provados (com evidência)

### Arquitetura
1. **Arquivo único gigante**: 3,4 MB de HTML, 97% base64. Qualquer troca de uma arte
   obriga republicar o jogo inteiro em pedaços de KV. Não há cache: `no-store` em tudo,
   então **toda abertura baixa 3,4 MB de novo** (2,5 MB com gzip). No 4G fraco isso é
   espera e consumo de dados do jogador a cada entrada.
2. **Três gerações de CSS empilhadas** no mesmo arquivo (base, "Overhaul visual 17/12",
   "Qualidade máxima 17/12 noite"), com os mesmos seletores redefinidos 2–3 vezes.
   Funciona porque a última regra vence, mas ninguém sabe qual regra manda sem ler tudo.
   É a causa clássica de "mexi aqui e quebrou ali".
3. **Estado global único** (`S` + dezenas de variáveis soltas), 48 funções sem módulos,
   painéis montados com `innerHTML` (15 usos) e lógica misturada com desenho.
   Sem tipos, sem lint, sem formatação — erro só aparece jogando.
4. **Publicação manual frágil**: Worker monta a página de `chunk0..N` em KV e guarda em
   cache de memória sem versão. Se um pedaço faltar/atrasar, serve página quebrada ou
   velha sem avisar. O health é **texto fixo no código** — ele diz "ready" mesmo se o KV
   estiver vazio. Health que não mede nada é enfeite.
5. **Sem versionamento**: não há git do jogo. Não dá para voltar atrás com segurança,
   comparar o que mudou, nem saber qual versão está no ar (a página não carrega número
   de versão/build). Dois agentes mexendo ao mesmo tempo sobrescrevem um ao outro —
   foi exatamente o risco hoje à tarde.

### Performance no celular
6. **102 imagens decodificadas na abertura** (`new Image()` para ART, SPR e CITY de uma
   vez), incluindo loja, classes avançadas e cidade inteira, mesmo que o jogador só veja
   a entrada. Memória e tempo de abertura pagam por arte que talvez nem apareça.
7. Canvas em tela cheia com DPR até 1,5 redesenhando o mundo todo a cada frame
   (`requestAnimationFrame`), sem camadas (fundo estático redesenhado junto), sem
   limitar FPS em aparelho fraco, sem modo de qualidade reduzida. Em celular de entrada
   isso vira calor, bateria e engasgo — e não há medição nenhuma registrada (sem FPS
   médio, sem tempo de abertura medido no S21 FE nem em aparelho fraco).
8. Sem service worker/offline: sem internet o APK é uma tela morta, apesar de o jogo
   inteiro ser local. Sem tela de carregamento com progresso — o jogador espera o
   download de 3,4 MB olhando para nada (ou para o fundo do WebView).

### Arte e animação
9. Arte de origens e estilos misturados (folhas do Jorge recortadas, cidade gerada,
   texturas geradas, capa gerada) sem guia de estilo, sem paleta travada, sem padrão de
   tamanho/ângulo de sprite. O resultado já foi rejeitado duas vezes no celular do Jorge
   (figurinha; casa infantil/chão xadrez) — sintoma de falta de direção de arte e de
   conferência visual antes de publicar, não de falta de esforço.
10. Animação é truque de código sobre imagem parada (balanço, inclinação, flash, queda).
    Não há spritesheet de andar/atacar/apanhar/morrer por direção. Para o padrão que o
    Jorge pede (corpo e movimentação de verdade), isso tem teto baixo: personagem sempre
    de frente, sem virar de costas/lado de verdade, sem ciclo de pernas.
11. Ícones de item quase todos são o mesmo caractere `◆` (só alguns têm imagem).
    Bolsa/forja com losango repetido passa impressão de inacabado.

### Game design, progressão e economia
12. **12 zonas são o mesmo mapa com multiplicador** (`mult` 1 → 21) e cor de tema.
    Não há mapa próprio, monstro próprio nem mecânica própria por zona. O jogador
    "teleporta" e caça os mesmos 8 monstros mais fortes. Conteúdo de verdade hoje:
    1 cidade + 1 campo + 8 monstros.
13. Progressão sem simulação: XP `80*lv^1.55`, dano/defesa por fórmulas soltas, drop por
    probabilidade fixa, forja +1..+15, VIP até +150% EXP, mascote até +25%, skin +20% —
    nada disso foi balanceado com planilha/simulação de tempo-para-nível, ouro por hora
    ou poder pago vs. grátis. Risco real: ou o jogo fica fácil demais e acaba em 1 dia,
    ou o pagante esmaga o grátis e o grátis sai.
14. Sistemas sociais são **teatro local**: chat com NPC fingindo ser jogador (frases
    prontas a cada 45 s), guilda/party/PvP/arena/leilão/ranking simulados no aparelho.
    Como protótipo, ok se dito com honestidade; como produto vendido, é promessa falsa.
15. Sem onboarding medido: tutorial curto existe, mas ninguém mediu onde o jogador novo
    trava (funil entrada → classe → primeiro monstro → nível 5). Sem telemetria, qualquer
    ajuste de dificuldade é chute.

### UX/HUD
16. HUD refeita várias vezes no mesmo dia a partir de prints — sinal de que falta teste
    em tamanhos de tela variados (celular pequeno, grande, paisagem, fonte ampliada do
    Android). Botões de ação com 52 px e texto de 9,5 px estão no limite de leitura/toque.
17. Acessibilidade zero: sem foco/teclado, sem `aria-label` na maioria dos botões, sem
    opção de reduzir movimento, contraste não conferido. `user-scalable=no` impede zoom.
18. Erro não tem tela: se o save corrompe, se a rede cai, se o KV falha — o jogador vê
    página quebrada ou volta ao nível 1 sem explicação. Save em `localStorage` sem
    backup/exportar: trocou de celular ou limpou o navegador, perdeu tudo.

### Testes e qualidade de entrega
19. O teste (`teste-jogador.js`) roda o JS num **DOM falso**: canvas é um Proxy que
    aceita qualquer desenho, imagem nunca carrega (`complete=false`), não há layout,
    toque real, nem renderização. Ele prova lógica de percurso, **não prova visual,
    performance nem que abre no celular**. As duas rejeições visuais do Jorge passaram
    por esse teste com "zero erro". Falta: teste em navegador real (Playwright/Chromium),
    captura de tela automática das telas principais, e teste no aparelho físico como
    etapa obrigatória antes de dizer "pronto".
20. Sem CI: nada roda automaticamente ao publicar. Publicação depende de aprovação manual
    de cartão e de conferência manual depois. Sem ambiente de teste (staging) separado do
    oficial — publica direto onde o jogador está.

### Segurança, anti-cheat e loja Pix
21. **Código de ativação é calculável por qualquer um**: `activationCode()` é um hash
    simples de `codigo|item|izzy-entrega` dentro da própria página. Quem abrir o código
    fonte gera código válido para qualquer item **sem pagar**. Idem: save editável no
    aparelho (nível, ouro, VIP, mascote), recompensa de convite forjável pelo link.
    Hoje a loja só é segura enquanto ninguém olhar — isso não é segurança.
22. `/api/pix` é GET público: qualquer robô coleta a chave Pix. Chave Pix não é senha,
    mas expor sem necessidade facilita golpe com nome parecido e spam. O certo é mostrar
    só dentro de um pedido criado no servidor.
23. Sem headers de segurança (CSP, X-Content-Type-Options, Referrer-Policy), sem limite
    de taxa em nenhuma rota, sem registro de pedidos no servidor: pedido vive no aparelho
    do jogador; se ele fechar a aba, o Jorge não tem como saber que houve pedido, nem
    conferir valor, nem evitar entrega duplicada de forma confiável.
24. Senha da keystore em arquivo de texto no workspace (`SENHA-KEYSTORE.txt`, não lido
    nesta análise) e script de build que a lê. Se esse workspace vazar, a identidade do
    APK vaza junto. Profissional: segredo fora do código, backup da chave em dois lugares
    (Jorge já foi orientado), e nunca senha em arquivo comum.

### APK
25. APK é só um WebView apontando para o site: sem tela de abertura própria, sem ícone
    adaptativo conferido em todos os launchers, sem tratamento de offline/erro de rede,
    sem atualização interna, sem splash, botão voltar navega no histórico web.
    `setMediaPlaybackRequiresUserGesture(false)` ligado sem necessidade.
    Não está na Play Store: instalação manual com aviso de "fonte desconhecida" espanta
    jogador e não tem atualização automática.
26. Build manual por script solto, sem Gradle, sem AAB, sem assinatura gerenciada,
    sem teste de instalação automatizado. Já aconteceu o APK inválido (dex fora da raiz)
    chegar ao Jorge — com pipeline e teste de instalação isso não passa.

### Observabilidade e backup
27. Zero telemetria de erro: se o jogo quebra no celular de um jogador, ninguém fica
    sabendo. Sem log de servidor, sem alerta, sem métrica de jogadores/versão.
28. Backup frágil: o "backup" do que está no ar são os pedaços em KV e os arquivos do
    workspace, sem cópia versionada fora daqui. Já houve exclusão total sem backup por
    ordem do Jorge — decisão dele, mas produção profissional precisa de cópia do código
    e das artes fora de um único lugar, nem que seja um repositório privado.

---

## 2. Melhorias rápidas (dias, sem servidor novo, sem custo novo)

Em ordem de impacto:

1. **Separar arte do HTML**: servir as 102 imagens como arquivos com nome e hash
   (`/art/classe-guerreiro.<hash>.webp`), cache longo (`immutable`), e o HTML cair de
   3,4 MB para ~100 KB. Segunda abertura baixa só o que mudou. É a maior melhoria de
   performance e de publicação ao mesmo tempo.
2. **Cache de verdade + versão na página**: HTML com `no-cache` + ETag, assets com cache
   longo, número de versão/build visível no rodapé/ajuda e no health. Health passar a
   medir KV de verdade (ler um pedaço e conferir tamanho/hash).
3. **Carregamento preguiçoso de arte**: entrada carrega só capa + classes; cidade, loja e
   mascotes carregam ao abrir a tela. Tela de carregamento com barra e arte do Izzy.
4. **Limpar o CSS**: fundir as três gerações numa folha só, apagar regra morta, travar
   tamanhos de toque ≥ 44 px e fonte mínima legível. Conferir em 3 tamanhos de tela.
5. **Teste visual automático**: Playwright abrindo `/jogar` em viewport de celular,
   capturando entrada/cidade/campo/loja/compartilhar e comparando com referência;
   publicar só se passar. Manter o teste de percurso atual como teste de lógica.
6. **Git privado do jogo** (código + artes-fonte + scripts), commit a cada publicação,
   tag por versão. Resolve sobrescrita entre agentes e permite voltar atrás.
7. **Staging**: endereço de teste separado; publica no oficial só depois de conferir no
   staging e no celular do Jorge.
8. **Save com exportar/importar** (código/texto) e aviso claro de que o progresso mora no
   aparelho até existir conta no servidor. Validação de save com versão e migração.
9. **Loja honesta e menos forjável no curto prazo**: deixar claro no pedido que a entrega
   é manual após conferência; registrar pedido também por um endpoint simples no Worker
   (KV/D1) com código, item, valor e estado — Jorge confere numa lista, entrega uma vez,
   e o código de ativação passa a ser gerado no servidor com segredo (HMAC), não na página.
   Isso ainda não é anti-cheat completo, mas fecha o furo de "gerar código de graça".
10. **Headers de segurança + limite de taxa** nas rotas `/api/*`; Pix só dentro do pedido.
11. **APK decente**: splash com a arte IZZY, tela de erro offline com botão tentar de novo,
    ícone adaptativo, `versionCode` automático a partir da versão do jogo, teste de
    instalação (emulador ou aparelho) antes de publicar o APK.
12. **Telemetria mínima de erro**: endpoint que recebe erro de JS (mensagem, versão,
    aparelho) sem dado pessoal, e um resumo diário. Sem isso, qualidade é opinião.
13. **Guia de estilo de arte** (1 página): paleta, ângulo, tamanho de sprite, sombra,
    moldura, fonte. Toda arte nova nasce no padrão; nada de estilo misturado.
14. **Planilha de balanceamento**: tempo para cada nível, ouro/hora, dano necessário por
    zona, poder grátis vs. pago. Ajustar números com conta, não com sensação.

## 3. Caminho profissional em fases

### Fase A — Fundação (sem custo novo; depende só de trabalho)
Itens 1–14 acima. Resultado: jogo leve, versionado, testado visualmente, publicável sem
medo, loja manual organizada. Continua protótipo local, mas com produção profissional.
**Depende de Jorge:** aprovar publicações (cartões), testar no celular e julgar o visual,
guardar a chave do APK em dois lugares, decidir se quer repositório privado no GitHub dele.

### Fase B — Contas e servidor leve (custo baixo, ainda sem MMORPG em tempo real)
Conta do jogador (login), personagem e inventário salvos no servidor (Cloudflare
Workers + D1 ou equivalente), loja com pedido/entrega no servidor, ranking real,
convite com recompensa conferida no servidor, anti-cheat básico (servidor valida
progresso e compras). O jogo continua o mesmo no celular, mas o progresso não se perde
e a loja fica séria.
**Depende de Jorge:** decidir se quer contas (e-mail/Google), política de reembolso/suporte,
e aprovar qualquer custo de serviço se passar do plano gratuito — sem preço inventado aqui;
cotar na hora com o provedor escolhido.

### Fase C — MMORPG de verdade (o plano já registrado em ANALISE-TECNICA-IZZY.md)
Cliente Unity, servidor Nakama + PostgreSQL em VPS paga, combate/economia autoritativos,
chat/guilda/party/PvP reais, eventos no servidor, moderação, testes de carga, alfa/beta.
É outro produto: meses de trabalho e custo mensal contínuo de servidor e manutenção.
**Depende de Jorge:** orçamento mensal aprovado, decisão de investir antes de provar
demanda, e paciência de beta fechado antes de abrir para jogadores pagantes.
Recomendação honesta: só entrar na Fase C depois que a Fase A/B provar que há jogador
voltando todo dia. Servidor vazio pago é o erro mais caro de jogo indie.

### Fase D — Loja de aplicativo e operação
Play Store (conta de desenvolvedor, ficha, política de privacidade, classificação etária),
atualização automática, suporte, calendário de eventos, temporadas, métricas de retenção.
**Depende de Jorge:** conta/documentos na Play Store e decisões comerciais (preços,
reembolso, suporte). Sem inventar valores.

## Prioridade resumida (o que eu faria primeiro)

1. Arte fora do HTML + cache + versão (performance e publicação).
2. Git + staging + teste visual automático (parar de quebrar e de publicar feio).
3. Pedido da loja registrado no servidor + código de ativação com segredo (fechar o furo).
4. Carregamento preguiçoso + tela de carregamento + APK com splash/offline.
5. Balanceamento em planilha + telemetria de erro/funil.
6. Só depois: contas no servidor (Fase B) e, com demanda provada, MMORPG real (Fase C).

## O que não fazer

- Não vender como MMORPG/multiplayer o que é simulação local.
- Não adicionar mais sistema antes de fundação (mais conteúdo em cima de arquivo único
  gigante só aumenta o custo de cada correção).
- Não prometer data nem preço de servidor sem cotação real.
- Não publicar sem prova no celular do Jorge quando a mudança é visual.
