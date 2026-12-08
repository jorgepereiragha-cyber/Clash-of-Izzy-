# Clash of Izzy

Jogo de estratégia medieval com interface Web 3D, API em Cloudflare Workers e persistência em Cloudflare D1.

- 🧭 **Manual mestre v2.0 — integração ordenada:** [docs/MANUAL_V2_INTEGRACAO_ORDENADA.md](docs/MANUAL_V2_INTEGRACAO_ORDENADA.md)

## Produção e release

- **Site de divulgação Android:** [Clash of Izzy](https://clash-of-izzy.jorgepereiragha.workers.dev)
- **Portal isolado:** [Clash of Izzy — instalação](https://clash-of-izzy-portal.jorgepereiragha.workers.dev)
- **APK oficial:** [GitHub Releases](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases).
- **Verificação:** [GitHub Actions](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/actions) e [saúde do jogo](https://clash-of-izzy.jorgepereiragha.workers.dev/api/health). Um commit na `main` não comprova que está em produção.
- **Histórico e recuperação:** [notas de versão](docs/RELEASE_NOTES.md) e [protocolo de publicação segura](docs/PROTOCOLO_RELEASE_SEGURO_2026-11-22.md).

Use **Clash of Izzy** como única identidade do projeto e **Clash of Izzy Oficial** como título do site. [Diretrizes vigentes](docs/DECISOES_CLASH_OF_IZZY.md) substituem decisões de identidade e campanhas anteriores; material histórico não autoriza lançamento nem reintrodução de conteúdo descontinuado. Preserve os identificadores persistidos, as migrações aplicadas, URLs consumidas pelo APK e os nomes de bindings até existir um plano explícito de compatibilidade e reversão. As cópias do portal servidas por Workers distintos devem continuar equivalentes.

A política de lançamento vigente é um mundo compartilhado e um trono, com metas e gates definidos nas [diretrizes atuais](docs/DECISOES_CLASH_OF_IZZY.md). Registros de abertura progressiva de mapas são históricos e não autorizam novos mundos.

A versão do cache do Service Worker está em [`sw.js`](sw.js), a fonte de verdade para o código publicado.

## Desenvolvimento local

Requisitos: Node.js 22 ou superior.

```bash
npm install
npm run db:migrate:local
npm run dev
```

Comandos úteis:

- `npm test`: testes de regras, contratos e integração Worker+D1 local.
- `node scripts/production-smoke.js`: smoke test de produção (requer `WORKER_BASE_URL`).
- `npm run check`: valida o bundle do Worker sem publicar.
- `npm run assets:validate`: valida o manifesto 3D v2, GLBs locais, referências de textura e orçamento de arquivos.
- `npm run db:migrate:local`: aplica as migrações no D1 local.
- `npm run db:migrate:remote` e `npm run deploy`: **bloqueados intencionalmente** para impedir migrações 0040+ e publicações sem aprovação. Use os workflows protegidos com a autorização do responsável.

## Deploy manual protegido

O workflow `.github/workflows/deploy-cloudflare.yml` publica apenas sob `workflow_dispatch`, com `confirm_paid_plan` e `confirm_production` como valores booleanos `true`, na branch `main`, auditoria prévia e ambiente protegido `production` (quando as regras de aprovação estiverem configuradas). **Se qualquer confirmação ficar desmarcada, o job de deploy inteiro é ignorado: não são executados testes, bookmark, migrations ou publicação nesse job.** Para apenas verificar o banco, use **Cloudflare Paid Readiness (read-only)**.

Os dois antigos disparadores indiretos foram removidos da árvore ativa após sua desativação de segurança. Um push para `main` executa a CI de qualidade, não o deploy de produção. O workflow `primeiro-lancamento-clash-izzy.yml` é um caminho manual antigo separado e exige verificação própria; para a liberação 4X atual, use o workflow oficial protegido. Consulte `docs/PROTOCOLO_RELEASE_SEGURO_2026-11-22.md`.

O artifact `clash-of-izzy-d1-pre-migration-restore-point-*` registra o bookmark e o comando de recuperação. **Restaurar Time Travel sobrescreve o estado atual do banco**; não execute uma restauração sem plano de recuperação e autorização.

Atenção: o D1 do `wrangler.jsonc` é o banco de **produção**. Os atalhos `npm run db:migrate:remote` e `npm run deploy` retornam erro sem alterar recursos. Não substitua essas proteções por invocação manual do Wrangler. A recuperação autorizada aplica somente 0037–0039; as migrações 0040+ e a ativação 4X/comercial dependem de homologação separada.

Configure estes segredos no GitHub:

- `CLOUDFLARE_API_TOKEN`: token de API Cloudflare válido (não use a Global API Key).
- `CLOUDFLARE_ACCOUNT_ID`: ID da conta Cloudflare que contém o Worker e o banco D1.

Configure também o segredo `SESSION_SECRET` diretamente no Worker Cloudflare (por exemplo, com `npx wrangler secret put SESSION_SECRET`). Use um valor aleatório forte e não o coloque no GitHub, no código ou no `wrangler.jsonc`; sem ele, a criação de reinos retorna erro 503.

Para acessar `admin.html`, configure também `ADMIN_EMAIL` e `ADMIN_PASSWORD` como secrets do Worker Cloudflare. Use uma senha exclusiva e forte. O endpoint administrativo `/api/admin/health` exige uma sessão Master válida; sem autenticação deve responder HTTP 401. Para diagnóstico público de disponibilidade, use `/api/health`, que não revela valores de segredos.

Permissões mínimas do token para este workflow:

- D1: Edit, para executar migrações remotas.
- Workers: Editor (ou Workers Scripts Edit no modelo legado), para publicar o Worker.
- Account Settings: Read, se solicitado pelo Wrangler para identificar a conta.
## Auditoria remota automática, somente leitura

Ao integrar alterações na infraestrutura, o workflow `Cloudflare Remote Audit (read-only)` consulta saúde pública, autenticação, identidade separada dos D1, Time Travel e, quando autorizado, assinatura Workers Paid. Ele não publica nem altera o D1. Um resultado sem permissão de Billing **não confirma** que a assinatura paga está ativa. Consulte também `docs/CLOUDFLARE_VALIDACAO_FINAL.md`.
