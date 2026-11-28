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
