# Qualificação de lançamento — 2026-12-08

Base: 8183ce8589ff18333acc0e976264c1b74e5fa6ba. Nenhuma prova remota ou autorização de produção decorre deste documento.

- Preservar main confiável, SHA exato e confirmação Workers Builds.
- Preview: executar prepare-preview-d1.yml com UUID configurado, duas confirmações verdadeiras e SHA integrado. Verificar banco vazio, histórico, bookmark Time Travel. Executar 4x-preview-http-smoke.yml com mesmo SHA e UUID, exigir live-preview e require-remote-proof success. Conferir remote-expedition-harvest-5m-idempotent, remote-expedition-return-exactly-once, two-realms-5m-reconciled-after-claim e limpeza das duas contas.
- Capacidade: 100 → 300 → 600 (opcional) → 900 contas únicas, 900 por 86400 s, CAPACITY_REQUIRE_24H=true. Dois a três geradores distribuídos medidos, sessões reais, mix de jogabilidade, reconexões, Worker/D1/DO, conservação e recibos. staging-load-probe.yml só faz até 1000 GETs e 50 concorrentes. Falta gerador real distribuído e infraestrutura isolada; validar evidências com scripts/capacity-evidence-gate.mjs, não fabricar resultados.
- Android: android-candidate-apk.yml exige main exata, certificado fixado e destinatário age. APK interno 2.0.1 código 5; atualizar sobre 2.0.0 sem perda de conta. Dois dispositivos físicos, cidade/mapa/marchas, >=30 FPS. android-physical-evidence.sh é diagnóstico e não prova automática de FPS.
- Comércio: mocks/sandbox até autorização, credenciais de teste, preços e data aprovados. Provar webhook, replay, valor divergente, crédito único, cancelamento e reconciliação. Não ativar cobranças reais.
- Natal: design começa 18/12, termina 01/01, resgates até 07/01. Meta técnica 12/12 não altera calendário. JSON diz chefe fechado durante Acendimento mas primeira janela começa 18/12 às 18h; reconciliar antes de ativar. HP 3 bilhões e Lúmina em design. Não inventar balanceamento; faltam controlador de créditos/limites/ranking e arte homologada. Flag permanece off.
- Artes, Google OAuth e PJ/NuPay exigem ativos definitivos e configurações protegidas.

Gate final: nenhuma escrita D1 de produção, cobrança ou deploy automático nesta alteração. 900/24h e APK físico NÃO COMPROVADOS.
