# Integração oficial de Eldoria — sete etapas e evidências
Escopo: branch beta, sem operação remota, pagamentos ou publicação. Referência de qualidade CoK, arte e regras próprias. Este documento organiza os bloqueadores existentes; não constitui homologação.

| Etapa | Dependências existentes (revisar SHA/diff antes de integrar) | Gate de aceitação |
|---|---|---|
| 1 Cidade | #228, #422, #414, #441, #443, #488, #501 | construção e upgrade, produção e pesquisa persistidas; saldo não negativo, sem duplicação em requests concorrentes |
| 2 Tropas | filas e hospital existentes, #439, #499 | treinar os 11 tipos, destacar e retornar sobreviventes, feridos e cura sem duplicação |
| 3 Mapa e marchas | #547, #561 / #573, #445, #339, #438, #123 | 10 expedições consecutivas; ida, coleta/caça e retorno persistidos; recarga, reconexão e concorrência |
| 4 Heróis e dragões | #425, #264, #261, #581 | 70 heróis e 9 dragões conferidos; raridade e progressão influenciam combate; equipagem exclusiva e bônus server-side |
| 5 Alianças e PvP | #419, #420, #415, #125, #12 | três contas isoladas; aliança, ajuda e território; PvP só depois da liquidação atômica bilateral e escudo |
| 6 Visual | #473, #474, #479, #488, #492, #499, #500, #501, #460 | capturas reais por cenário, modelos licenciados, skins, asas, marcha animada e fallback 2D; revisão visual em aparelho |
| 7 Android e release | #336, #146, #255 | CI no SHA candidato, health 200 e D1 correto, 20 min contínuos em dois aparelhos, meta 30 FPS, sem crash; APK assinado, certificado, hash e versionCode monotônico |

## Execução
- Integrar uma dependência por vez, sem duplicar PRs. Revalidar cada cabeça e resolver conflitos sem retirar proteções.
- Rodar workflow Beta gameplay and economy checks (offline) e Beta isolation checks (no deploy); este último executa Worker + D1 descartável e Chromium.
- Em runtime local, usar contas sintéticas e a configuração beta isolada. Testar upgrade e marcha simultâneos, duas requisições idênticas, reconexão e liquidação repetida. O saldo, exército e ledger devem permanecer consistentes.
- Para 5 milhões por ponto: separar estoque do nó, capacidade de carga da formação e taxa/tempo; não conceder cinco milhões instantaneamente nem ultrapassar estoque.
- Preview online e Android físico: registrar SHA, dispositivo, FPS, fluxo, latências, falhas e screenshots; não declarar capacidade de 250 simultâneos com transporte simulado. Teste de carga somente em ambiente autorizado e com orçamento.
- Release oficial somente com evidência dos sete gates, aprovação e workflow protegido. Não habilitar monetização nem distribuir APK em razão de um CI verde.
