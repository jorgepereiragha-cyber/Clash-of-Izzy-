Auditoria D1 de snapshots de marcha: revisão, não autorização de deploy

1. Revisar e integrar somente pelos gates normais. O workflow não dispara por push,
   não aceita SQL/UUID livre, só roda na main e não usa credenciais de deploy.
2. Um administrador autorizado configura os environments d1-audit-preview e
   d1-audit-production, restritos à main, com aprovação independente para
   produção. Configurar CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_D1_READ_TOKEN em cada
   environment. O token precisa ter apenas D1 Read para a conta autorizada;
   nunca usar o token de deploy nem colar credenciais no chat. A seleção dos
   dois bancos é fixa no script; não presumir escopo por banco para o token.
3. Rodar manualmente na main e guardar URL da run, SHA e a linha
   D1_MARCH_SNAPSHOT_AUDIT de cada job. Coluna ausente: status schema_missing,
   contadores nulos. Falha da API ou falta de credenciais não produz contagem.
4. A evidência final precisa ser recolhida durante a janela protegida, com novos
   despachos suspensos. Zero nos dois contadores fecha só o risco auditado,
   não libera deploy por si só. Com não-zero, não prosseguir; não publicar
   detalhes de marchas ou jogadores nos logs.
5. Na raiz do repositório, rode `python3 tests/d1-march-snapshot-audit.test.py`.
   O CI executa o mesmo comando em uma etapa separada. Os cinco testes não
   consultam o D1 remoto nem usam credenciais.

As leituras são independentes: falha no Preview não cancela a medição de
produção, mas tampouco a autoriza. O environment de produção mantém revisão
independente; deploy exige evidência válida dos dois ambientes.
schema_missing indica ausência da tabela ou da coluna exigida.
