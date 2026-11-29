# Clash of Eldoria — identidade e contratos de compatibilidade

Nome público canônico: **Clash of Eldoria**. Marca em maiúsculas: **CLASH OF ELDORIA**. Reino: Eldoria.

## Separação de identidade
- Atualizar títulos, metadados, cabeçalhos, documentação de entrada, mensagens e rótulos visíveis.
- Preservar applicationId/namespace Android `com.clashofizzy.android`, certificado de assinatura, bridges JavaScript, esquema de autenticação, nomes de APK já contratados, identificadores de cache/storage e cookies. Alterações exigem compatibilidade e testes de upgrade.
- Preservar URLs Workers, nomes/UUIDs D1, bindings, secrets, nomes de migrações já aplicadas e repositório. Um novo domínio ou nome de infraestrutura requer migração separada, aliases e rollback.
- Preservar gates de acesso por convite, pagamentos e publicação. Nenhum rename visual autoriza produção.

## Referências técnicas externas (consultadas em 2026-11-29)
- China — Cocos Creator 3.8, MeshRenderer: https://docs.cocos.com/creator/3.8/manual/en/engine/renderable/model-component.html — batching estático e instancing de objetos repetidos, com perfilamento CPU/GPU. Aplicação proposta: árvores, decoração, modelos repetidos de mapa; não unir meshes interativos sem preservar seleção e visibilidade.
- Japão — CEDEC 2024, CyberAgent, monitoramento de desempenho mobile: https://cedil.cesa.or.jp/cedil_sessions/view/2949 — instrumentar a qualidade desde o desenvolvimento. Aplicação proposta: frame time p50/p95/p99, memória, perdas de contexto, carga térmica e bateria em Android físico, comparar cenas fixas antes/depois.
- Coreia do Sul — Nexon Games, NDC 2025: https://www.nexongames.co.kr/bbs/board.php?bo_table=people&wr_id=68 — isolamento de grupos de servidores e convivência de versões para atualização sem interrupção. Aplicação proposta: implantação isolada, compatibilidade de protocolo e reconexão, rollback e gates de integridade, sem presumir equivalência de escala.
- Essas referências orientam melhorias na stack atual (WebGL/Three.js, WebView, Workers/D1); não implicam importar código, copiar ativos, trocar de engine nem afirmar ganhos sem medição.

## Critérios de integração
CI de cada SHA, revisão de rotas e sessão, testes de upgrade Android e de links de download, auditoria D1 e sequência 0052–0054, 50 liquidações concorrentes sem perda/duplicação, 300 jogadores simultâneos, 150 reconexões, >=30 FPS em aparelho físico. Pagamentos em homologação separada. O presente ajuste é visual/documental e não comprova esses resultados.
