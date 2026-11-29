# Benchmark de estratégia China/Japão — Eldoria (2026-11-28)
Pesquisa pública; não inspeciona código proprietário nem reproduz arte ou marca. As ideias são referências de design, não evidência de paridade.

| Referência | Aplicação original | Gate |
|---|---|---|
| Clash of Kings (Elex) | cidade, trono, eventos e progressão | ciclo completo e estado persistido |
| Rise of Kingdoms (Lilith) | transição cidade/mapa, coordenação de marchas | câmera e seleção coerentes em 2D/3D |
| Lords Mobile (IGG) | composição e recrutamento, heróis integrados | formação legível, bônus e tropas autoritativos |
| Nobunaga's Ambition (Koei Tecmo) | identidade de castelos, relevo e cercos | silhuetas distintas, terreno legível em celular |
| Romance of the Three Kingdoms XIV (Koei Tecmo) | fronteiras, logística e abastecimento | mapa de controle e simulação antes de alterar regras |
| Fire Emblem Heroes (Nintendo) | especialidades e previsões de combate | atributos e vantagens explícitos, sem bônus fictícios |

## Incremento técnico
Reutilizar o controlador de escala adaptativa do reino no mapa mundial durante marchas visíveis. Ajuste gradual do framebuffer apenas no modo automático, respeitando orçamento de pixels e fallback existentes. Não modificar coordenadas, regras, economia, D1, APIs ou pagamentos. Medir p50/p95, FPS sustentado, bateria e legibilidade em Android real; a redução de pixels não é garantia de FPS. Preservar arte própria e licenças, priorizar LOD, atlas e compressão conforme perfil de GPU. Não habilitar PvP ou expedições remotas sem homologação.

## Fontes públicas
- https://play.google.com/store/apps/details?id=com.hcg.cok.gp
- https://play.google.com/store/apps/details?id=com.lilithgame.roc.gp
- https://play.google.com/store/apps/details?id=com.igg.android.lordsmobile
- https://www.koeitecmoamerica.com/news/conquer-japans-warring-states-period-through-military-might-and-political-cunning-in-%EF%BB%BFnobunagas-ambition-awakening-now-available/
- https://www.koeitecmoamerica.com/rtk14/system-battle.html
- https://fire-emblem-heroes.com/en/system/
- https://unity.com/blog/games/optimize-your-mobile-game-performance-expert-tips-on-graphics-and-assets
- https://developer.samsung.com/galaxy-gamedev/resources/articles/asset.html


## Referências adicionais verificadas
- Infinite Borders (NetEase, China): rotas estratégicas de aliança e marcações privadas, terreno que condiciona passagem e abastecimento. https://www.infinitebordersgame.com/news/update/20240830/39304_1178009.html ; https://www.infinitebordersgame.com/news/notice/20260106/39306_1280386.html
- Romance of the Three Kingdoms XIV (Japão): linhas de abastecimento, fronteiras e consumo dependente da rota. https://www.koeitecmoamerica.com/manual/rtk14/en/5100.html
- Android: estabilidade de frames e controle térmico. https://developer.android.com/games/optimize/power ; https://developer.android.com/games/optimize/adpf

## Sequência de aplicação em Eldoria
1. Mapa: testar legibilidade de rotas de marcha e fronteiras com 10+ destacamentos; proposta futura de marcações privadas de aliança, autorizadas no servidor. Não introduzir bloqueio de rota nem custo de abastecimento sem simulação e migração compatível.
2. Operação: medir intervalos de frames e consumo térmico por 20 minutos em dois aparelhos físicos. A resolução adaptativa só altera o framebuffer; não confundir esse controle WebGL com integração nativa de ADPF/Swappy.
3. Ativação: primeiro validar SHA combinado, D1 isolado com migrations, operações concorrentes e retorno; depois preview remoto, APK e aprovação de produção. Não habilitar expedições novas sem confirmar migração 0051, reconciliar estado e testar desligamento seguro. Manter pagamentos separados.


## LOD de sombras das marchas (incremento isolado)
No perfil equilibrado, somente a silhueta principal do soldado, montaria e chassi de cerco projeta sombra; detalhes continuam visíveis e recebem sombra. Alto preserva o original, baixo não projeta sombras das tropas. Sem alterar posições, composições, tempos, recursos ou combate. Validar capturas equivalentes em zoom próximo/distante, draw calls, p95 e pior janela de FPS no Android físico; não presumir melhoria percentual. Referências: NetEase (https://www.gdcvault.com/play/1028763), CEDEC 2026/Bandai Namco Studios (https://cedec.cesa.or.jp/2026/timetable/detail/s698455ae50692/), documentação Three.js (https://threejs.org/manual/pages/shadows.html).


## Coleção de heróis: navegação mobile e evolução
Filtros de nome, título, classe, facção e raridade canônica operam exclusivamente sobre o snapshot existente, sem chamadas de jogo ou alteração de economia. Busca tolera acentos; progresso nativo de fragmentos é limitado ao custo da próxima estrela informado pelo servidor. Índice de heróis por chave evita busca repetida no inventário durante a renderização. Referências: Tencent Cloud https://developer.cloud.tencent.com/article/2658722 ; CEDEC+KYUSHU 2026 https://gamemakers.jp/article/2026_11_20_151270/ . Validar em Chromium e Android, sem presumir redução de latência medida.


## Civilizações originais: laboratório de equilíbrio
Aurendal (5% ataque / 1% defesa), Valeforte (1% / 5%) e Celestia (3% / 3%) têm orçamento inicial igual de seis pontos percentuais, não garantia de equilíbrio real. Catálogo e simulador compartilham os tetos existentes de 30%; ausência de civilização preserva o comportamento anterior. A interface usa apenas um cenário fixo sem efeito no servidor. Referências: TiMi/World's Edge https://www.ageofempires.com/news/a-brand-new-take-on-a-strategy-classic-age-of-empires-mobile-launches-worldwide/ ; Koei Tecmo https://www.koeitecmoamerica.com/rtk14/system-battle.html . Próximos gates: persistência D1, seleção autorizada e atômica, política de troca, snapshot de marcha/replay, PvE, caça, eventos, PvP e guerra do trono, identidade visual própria. Não habilitar bônus live até validar todos os caminhos. Nenhuma migração ou monetização nesta etapa.


## Troca de civilização e ciências próprias — etapa isolada
Migração 0053 aditiva, flag BETA_CIVILIZATION_SELECTION_ENABLED desligada. Primeira escolha grátis; mudança posterior exige um Decreto de Civilização, confirmação, CAS de revisão, sete dias e ausência de marchas/expedições/comícios ativos. O lote D1 condiciona o débito do item ao sucesso da alteração. Popularidade individual tem esquema de armazenamento; ganhos, penalidade na saída, distribuição de decretos e pesquisas efetivas ainda não implementados. Duas ciências propostas por civilização, Academia 5, 10 níveis, orçamento de três pontos adicionais, sem aplicar ao combate real. Não ativar antes de homologação D1, snapshots e todos os modos de batalha (inclusive trono e eventos). Referência histórica de CoK: https://www.ipa4fun.com/history/14072/24/ . Sete dias e valores são design original, não regras confirmadas de CoK.
