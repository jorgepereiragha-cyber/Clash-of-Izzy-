# Clash of Izzy — integração incremental do cliente Android próprio

Os quatro arquivos de referência descrevem 164 entradas (150 nomes distintos identificados, 12 UNKNOWN e dois nomes repetidos). Não demonstram implementação completa, formato binário SFS, licença de distribuição de cliente de terceiros ou compatibilidade em execução. Nenhum APK, arte, Lua ou Java de terceiros é incorporado.

## Primeira entrega
POST /api/game/nickname/availability, com a sessão existente do jogador e JSON {"nickName":"ComandanteIzzy"}. O Worker aplica limites por jogador e rede e consulta o registro canônico player_nicknames no D1. Retorna {"cmd":"user.check.nickName","params":{"nickName":"ComandanteIzzy","available":true}} se disponível; conflito retorna 409 e E100001. A consulta é indicativa; somente a ação set_nickname existente pode efetivar o nome e resolver concorrência. Erros de autenticação, rate limit e falhas HTTP externas ao handler seguem o contrato HTTP atual; não alegar equivalência com mensagens binárias SFS.

## Cinco operações de entrada
| Operação | Estado / destino |
| --- | --- |
| Verificar nickname | Handler HTTP acima; não testa transporte SFS |
| Criar nova conta | Não implementar reset a partir de old/confirm: preservar conta e progresso; definir semântica e vínculo com player-accounts.js |
| Inicializar ciência | GET /api/game/state já retorna research; definir serialização e ciência da aliança antes de adaptar |
| Inicializar saldo | GET /api/game/state já retorna player.gems e kingdom; validar chaves/unidades antes de adaptar |
| Consultar tile | GET /api/game/state retorna territories; definir point/serverId e regras de visibilidade antes de adaptar |

O contrato original informa somente parte dos campos; não retornar sucesso fictício nem criar segundo banco. O servidor atual é Workers/D1/Durable Objects, não SmartFoxServer 2X. Caso o cliente próprio precise de SFS, um runtime compatível separado e licenciado deve ser homologado, com autenticação, framing, TLS e persistência definidos. Não substituir o Worker atual por um JAR.

## Homologação
Executar node --test tests/nickname-availability.test.js, CI completa, teste D1 local e preview autenticado com duas contas sintéticas, concorrência na gravação do nome e teste físico do APK próprio. Não há deploy, alteração de flags, migração ou pagamento nesta PR.
