# Clash of Eldoria

Identidade pública oficial: **Clash of Eldoria**. Identificadores legados de infraestrutura e compatibilidade permanecem estáveis; consulte [identidade e contratos](docs/ELDORIA_BRAND_CONTRACT.md).
**Status verificado em 22/11/2026:** código e CI aprovados na `main` (PR #277), mas a auditoria remota mais recente retornou **HTTP 503** por três tabelas D1 ainda não criadas. A recuperação 0037–0039 foi comprovada com Wrangler em banco local sintético, **não executada em produção**; use somente o [reparo D1 protegido](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/actions/workflows/repair-production-d1-core.yml). Depois de comprovar `GET /api/health` como HTTP 200, use o [deploy Worker-only protegido](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/actions/workflows/deploy-worker-only.yml). O **APK oficial assinado ainda não foi publicado**; o APK interno de teste não equivale à distribuição comercial. A publicação e os recebimentos comerciais permanecem bloqueados.

Veja [guia de distribuição](docs/DISTRIBUICAO_APK_OFICIAL.md), [auditoria da candidata](docs/AUDITORIA_COMPLETA_2026-11-21.md) [monetização segura](docs/MONETIZACAO_SEGURA.md) e [status auditado do lançamento](docs/STATUS_LANCAMENTO_ANDROID.md).

Jogo de estratégia medieval com interface Web 3D, API em Cloudflare Workers e persistência em Cloudflare D1.

- 🧭 **Manual mestre v2.0 — integração ordenada:** [docs/MANUAL_V2_INTEGRACAO_ORDENADA.md](docs/MANUAL_V2_INTEGRACAO_ORDENADA.md)

## Produção e release

- **Site de divulgação Android:** [Clash of Eldoria](https://clash-of-izzy.jorgepereiragha.workers.dev)
- **Portal isolado:** [Clash of Eldoria — instalação](https://clash-of-izzy-portal.jorgepereiragha.workers.dev)
- **APK oficial:** [GitHub Releases](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/releases) — nenhuma release assinada disponível na última auditoria.
- 📘 **Relatório oficial:** [docs/RELEASE_NOTES.md](docs/RELEASE_NOTES.md)
- ⚙️ **Deploy Cloudflare atualizado e validado (22/11/2026):** [GitHub Actions — run #45018496723](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/actions/runs/45018496723) — migrações remotas 0031–0035, Worker/assets, auditoria de schema Android e smoke test de produção aprovados. Bookmark de recuperação D1 arquivado como artifact da execução.
- ✅ **CI validada (22/11/2026):** [GitHub Actions — run #45018277023](https://github.com/jorgepereiragha-cyber/Clash-of-Izzy-/actions/runs/45018277023)

Histórico: Release Visual Premium e Gravador Cinematográfico publicada em 16/11/2026. O deploy final aprovou 224 testes automatizados, publicação do Worker/assets e smoke test de produção. O cache atual do Service Worker na branch `main` auditada é v26. A validação automática confirma que os módulos do gravador estão publicados; a gravação física pós-deploy no Android continua sendo uma conferência recomendada.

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

Esta alteração de segurança aposenta dois antigos disparadores indiretos (`liberar-eldoria-prod-apos-ci.yml` e `publicar-visual-real-apos-ci.yml`), que antes podiam solicitar o deploy após uma CI bem-sucedida mediante marcador na mensagem de commit. Depois de integrar esta mudança, pushes e merges comuns não devem iniciar a publicação comercial por esses caminhos. Um push para `main` executa a CI de qualidade, não o deploy de produção. Ambos permanecem como workflows legados sem capacidade de publicar. O workflow `primeiro-lancamento-clash-izzy.yml` é um caminho manual antigo separado e exige verificação própria; para a liberação 4X atual, use o workflow oficial protegido. Consulte `docs/PROTOCOLO_RELEASE_SEGURO_2026-11-22.md`.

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
