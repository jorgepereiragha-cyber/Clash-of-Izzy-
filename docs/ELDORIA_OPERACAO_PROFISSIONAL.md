# Clash of Eldoria — revisão de lançamento e operação profissional

Auditoria 2026-11-29. Nome comercial oficial: Clash of Eldoria. Preservar nomes de repositório, workers, D1 bindings, package Android, cookies, chaves de armazenamento, URLs, endpoints e nomes de arquivos já usados por integrações. Mudanças de identificador exigem migração compatível e rollback; não substituir em massa.

## Benchmark operacional China e Coreia do Sul
- Tencent WeTest: https://intl.cloud.tencent.com/products/gas e https://kr.wetest.net/products/server-performance — medir carga, compatibilidade, rede e cliente conjuntamente.
- NCSOFT: https://about.ncsoft.com/en/news/article/news-update-230404 — interesse regional do mapa, segmentação de terreno e rede; adaptar ao Worker/Durable Object, não copiar arquitetura nativa.
- Netmarble: https://developer.android.com/android-performance-analyzer/case-study/netmarble-perf-analyzer — investigar GPU com traces de hardware; complementar rAF com Android físico.
- Samsung/Lineage 2 Mobile: https://developer.samsung.com/galaxy-gamedev/gamedev-blog/l2m.html — validar custo de renderização e formatos, sem presumir equivalência Vulkan/WebGL.

## Gates de lançamento
1. #660: aprovação independente, integração na #580 e CI exata do SHA final.
2. #661/#662: homologar incrementos visuais e civilizações separadamente; falhas de CI bloqueiam integração. Não tornar prévias em compras/atributos ativos.
3. D1: validar 0052 em ambiente isolado; 0053 somente em candidata de civilizações com flag desligada. Testes de concorrência, restauração e integridade.
4. Rede: 300 sessões e 150 reconexões no ambiente autorizado, sem confundir sessões sintéticas com jogadores humanos; observar p95, erros, latência e consistência dos dados.
5. Android físico: 30 minutos, cidade e mapa, >=30 FPS sustentados, memória, temperatura, reconexão, comparação de capturas. Perfis adaptativos e fallback 2D.
6. Economia, heróis, equipamentos, dragões, civilizações, ciências, alianças, trono e coletas: autoridade do servidor, idempotência, limites e relatórios. Seleção de civilização em homologação; nenhuma alteração em combate real.
7. APK oficial assinado e checksum, portal e smoke de produção, pagamentos desativados até homologação comercial. Não declarar publicação com base em Workers Builds.

## Revisão de marca
Atualizar títulos, cabeçalhos, metadados e textos de interface restantes; manifest PWA, tela inicial Android e navegação já usam Eldoria. Manter espelhos do portal idênticos. Esta revisão não altera imagens, identidade técnica, configuração Cloudflare, migrações remotas ou publicação.
