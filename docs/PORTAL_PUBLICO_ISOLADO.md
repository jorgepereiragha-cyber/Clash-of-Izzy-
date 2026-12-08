# Portal público separado do jogo — Clash of Izzy

## Objetivo
No endereço público de divulgação, o navegador **apenas anuncia o Clash of Izzy e
oferece download do APK oficial Android**. Não contém jogo, login, WebSocket,
loja, painel administrativo, PWA ou endpoints de pagamento.

## Implementação
- `portal-worker.js` aceita somente GET/HEAD e permite exclusivamente os caminhos do inventário vigente: página oficial, CSS, favicon, capa e retratos oficiais, e página de apoio com arte social preservada enquanto seus contratos forem necessários. Todas as outras URLs, inclusive
  `/kingdom.html`, `/api/*`, `/sw.js` e `/manifest.json`, são recusadas.
- `wrangler.portal.jsonc` cria **outro Worker**, `clash-of-izzy-portal`,
  com diretório estático **isolado** `public-portal/`. Não tem acesso
  ao D1, Durable Objects, secrets, autenticação, nem ao código do jogo.
- O conteúdo promocional é uma cópia da página oficial da candidata,
  incluindo consulta da última release GitHub com APK e checksum SHA-256.
  O download permanece desabilitado na falta da release oficial.
- A raiz redireciona ao portal, preservando parâmetros UTM de campanhas.

## Publicação controlada
1. Executar os testes `node --test tests/portal-isolation.test.js`
   e o pipeline normal; revisar propaganda e links.
2. Homologar primeiro em ambiente isolado. Publicar **somente o portal** pelo workflow manual protegido `publicar-portal-cloudflare.yml`, na main aprovada, sem publicar o jogo ou escrever no D1.
   Verificar o endereço atribuído ao Worker e confirmar que
   `/kingdom.html` e `/api/game/state` retornam 404.
3. Apontar o domínio público de marketing ao novo Worker
   `clash-of-izzy-portal` em Cloudflare. Não mudar a rota do
   Worker de jogo até confirmar que o WebView Android continua
   consumindo o host de jogo correto.
4. Testar em Android real: cadastro, reino, multiplayer, pagamentos
   de teste e reinstalação/atualização por APK assinado.
5. Liberar o APK oficial somente após as verificações de assinatura,
   Cloudflare Paid, banco Preview e operação financeira.

**Limite importante:** o Worker antigo do jogo continua hospedando
`/kingdom.html` e APIs para o WebView. Separar o domínio de marketing
impede execução do jogo **na hospedagem promocional**, mas não bloqueia
usuários que descubram e visitem diretamente a URL do Worker antigo.
Um bloqueio confiável de uso apenas no APK exige atestação do aplicativo,
vinculada a uma sessão validada no backend; User-Agent ou cabeçalhos
customizados não são prova de autenticidade. Não ativar um bloqueio frágil
que possa impedir jogadores legítimos de entrar.

Nenhuma alteração de DNS, Cloudflare em produção, cobrança real,
nem publicação de APK foi feita por esta mudança.
