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


## APK: identidade binária e ciclo de vida
A label oficial já é Clash of Eldoria nos tipos release/debug/beta. A compilação de teste, candidata assinada e publicação oficial agora verificam a label real com aapt além da identidade, versão e assinatura existentes. Preservar applicationId e chave de assinatura para atualização sobre instalação anterior; manter token UA legado e acrescentar o token Eldoria. O shell de atividade única pausa temporizadores WebView no onStop e retoma no onStart, sem reload, sem limpar sessão e sem alterar onPause/onResume existentes. Validar retorno do seletor de conta, links externos, suspensão e reconexão em Android físico; pauseTimers é global ao processo. Referências: https://developer.android.com/reference/android/webkit/WebView#pauseTimers() ; https://developer.android.com/stories/games/netmarble-got-adpf ; https://github.com/Tencent/WeTest-Assistant . Não há APK comercial publicado por este commit.


## Revisão de integração dos módulos públicos
O laboratório importava game-adapter.js, explicitamente excluído dos dois bundles Cloudflare; isso impediria a inicialização da interface no servidor apesar dos testes locais. O cliente passa a utilizar uma comparação ilustrativa derivada do catálogo canônico (1.000 pontos), sem prever resultado de batalha. Simulador e persistência continuam server-side; civilization-state.js excluído dos dois manifests de assets. Testes verificam projeção e exclusões. Mensagens de diagnóstico dos renderizadores foram alinhadas à marca oficial. Referências verificadas: https://intl.cloud.tencent.com/products/gas ; https://developer.android.com/stories/games/netmarble-got-adpf?hl=pt-br ; https://developer.android.com/develop/ui/views/layout/webapps/managing-webview .

## Integridade de civilizações — proteção de tropas estacionadas
Além de marchas, expedições e comícios, bloquear troca quando o reino ocupa ponto de coleta ou possui tropas em guarnição compartilhada (resource_nodes.garrison_json). Testes com SQLite real e adaptador transacional local verificam primeira escolha gratuita, CAS em solicitações concorrentes, limite de sete dias, isolamento de outros reinos, ausência de decreto, bloqueios de campo e rollback em falha de evento. Não equivalem a teste D1 remoto; manter a flag desligada. Referências: https://developers.cloudflare.com/d1/worker-api/d1-database/ ; https://cloud.tencent.com/product/wetest ; https://developer.android.com/stories/games/netmarble-got-adpf?hl=pt-BR .

## Validação cliente/servidor e identidade pública
Novo teste Chromium Pixel 5 com Wrangler local: solicita os módulos públicos do laboratório, verifica que módulos privados não são servidos como JavaScript, testa os controles e o resultado ilustrativo sem mutações e confirma que seleção permanente está bloqueada. O clique é programático porque o painel pode estar recolhido; não comprova usabilidade física. Teste de marca cobre páginas auditadas, manifesto PWA e label APK sem alterar applicationId. Referências: Tencent WeTest https://cloud.tencent.com/product/wetest ; Netmarble https://developer.android.com/stories/games/netmarble-got-adpf?hl=pt-BR . Exigir CI verde no novo SHA e evidência física/remota antes de produção.
