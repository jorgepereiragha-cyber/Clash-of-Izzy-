# Clash of Izzy — organização interna e remoção controlada

Única identidade pública: Clash of Izzy Oficial. Único projeto: Clash of Izzy. Aplicar a todo o sistema a regra: remover o que não tem consumidor comprovado; migrar o que é usado; manter compatibilidade durante a transição. Nenhuma publicação por esta revisão.

| Área | Tratamento |
|---|---|
| Site/portal | Título oficial único; manter a separação de hosts e a verificação do APK. Campanha alternativa removida da árvore ativa. |
| Worker/realtime | Nomes de módulos internos atualizados; classe `EldoriaRoom`, binding `ELDORIA_ROOM`, IDs de salas, rotas, subprotocolo e migração do Durable Object preservados por compatibilidade. Não criar novo namespace nem migrar estado sem ensaio. |
| D1/economia | Preservar histórico de migrações, chaves persistidas, idempotência e contratos públicos; revisar duplicação sem apagar tabelas/dados. |
| Artes e interface | Carregamento sob demanda, orçamento de bytes e memória; preservar paths estáticos ainda consumidos por caches e APKs antigos até prova de substituição. |
| Castelos/heróis/tropas/dragões/alianças/eventos | Manter todos os sistemas e seus testes; consolidar implementações só com equivalência de regras, concorrência e persistência comprovada. |
| Android/autenticação | Preservar applicationId, assinatura, sessão, códigos de erro, URLs e OAuth; homologar upgrade físico. |
| CI e segurança | Workflows mortos removidos, gates preservados. Nomes/IDs de checks e referências cruzadas devem ser auditados antes de novos renomes. |
| Documentação | Atualizar documentação vigente; manter registros históricos necessários à auditoria e recuperação. |

## Critério de conclusão

Para cada exclusão ou migração: registrar consumidor, referências, razão, diff, teste de regressão e rollback. Verificar CI do SHA exato, Preview isolado, caches, duas contas com coleta 5M e replay, D1, 24h de estabilidade sem mínimo de jogadores, p95 ≤ 300 ms, erro < 0,1% e Android físico ≥ 30 FPS. Comercial continua desligado. Código aprovado em CI não equivale a deploy ou homologação remota.

A auditoria inicial de inventário não equivale a uma prova de ausência de referências dinâmicas. Contratos legados restantes devem ser migrados com compatibilidade explícita, nunca substituídos globalmente por texto.

## Revisão de estilos e interface

- Removidos dois protótipos CSS sem importador localizado: fichas de monstros e promoção VIP 50%. Consultas pelos nomes dos arquivos e seletores, conferência das páginas de reino, mapa, eventos, equipamentos e mercado, Service Worker e módulos de monstros/promoção não encontraram consumidores ativos. O Git preserva os originais para eventual reaproveitamento. Nenhuma regra de economia, catálogo, arte ou funcionalidade comercial foi excluída ou ativada.
- Atualizada a identidade nos comentários dos estilos ativos de cenário, HUD e recrutamento. Os nomes de arquivo e seletores públicos permanecem nesta revisão para preservar caches/clientes antigos; substituição integral exige atualização coordenada do HTML, JS, SW e testes.
- Teste de inventário impede a reintrodução dos dois protótipos como assets ativos. Esta revisão não comprova métricas de FPS nem ausência de consumidores externos.

## Revisão do pacote promocional — 08/12/2026

Removidas seis cópias de arte do host promocional isolado (777.175 bytes): emblema e cinco WebP da apresentação substituída. Não referenciadas pelo HTML, CSS ou favicon atuais do portal isolado. A arte social usada na página de apoio permanece. Originais do jogo e histórico Git preservados até auditoria dos demais consumidores. Inventário e testes de isolamento exigem a ausência das seis rotas. Diretrizes anteriores de identidade foram substituídas por `DECISOES_CLASH_OF_IZZY.md`; registros históricos não são fonte de requisitos atuais. Nenhum gate comercial ou operacional foi alterado.

## Inventário controlado de nomes técnicos

Quatro caminhos internos foram renomeados sem mudar seus blobs: dois registros visuais e dois testes de identidade. Os demais 40 caminhos de nome histórico estão classificados no teste `tests/project-identity-inventory.test.js` por operação, assets, documentação, runtime e regressões. O teste bloqueia novos caminhos com identidade descontinuada e a reintrodução dos quatro caminhos retirados. As exceções são transitórias, não constituem projetos ativos e devem diminuir com migração comprovada; não autorizam exclusão de dados, rotas, checks ou componentes utilizados. Busca por referências na branch padrão não substitui a validação do SHA candidato.
