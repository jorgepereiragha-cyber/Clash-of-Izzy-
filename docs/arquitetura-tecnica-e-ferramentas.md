# Arquitetura técnica e ferramentas — Clash of Izzy

Atualizado em 15/11/2026. Este documento transforma a pesquisa técnica em decisões de engenharia para o repositório atual.

## Decisão executiva

**Não migrar o projeto inteiro de engine agora.** O repositório já possui cliente Web, Three.js na arena, Cloudflare Workers e D1. A opção de menor risco é evoluir essa base e provar primeiro uma cidade 3D integrada ao estado real do reino. Uma migração para Unity ou Unreal só deve ser aprovada após um protótipo comparativo que demonstre ganho mensurável em qualidade, desempenho, produtividade e distribuição Android.

## Ferramentas recomendadas por função

| Função | Ferramenta | Uso no projeto |
|---|---|---|
| Cliente 3D Web | Three.js | Cidade, câmera isométrica, mapa e cenas de combate |
| Modelagem 3D | Blender | Edifícios, heróis, dragões, cenário e animações |
| Intercâmbio de assets | glTF 2.0 / GLB | Formato padrão de entrega de modelos ao cliente |
| Compressão de modelos | glTF Transform e extensões Draco/Meshopt, após benchmark | Reduzir download e custo de renderização |
| Texturas | KTX2/Basis quando suportado e validado | Reduzir memória e transferência |
| Backend | Cloudflare Workers | API, autenticação, validação e regras do jogo |
| Dados persistentes | Cloudflare D1 | Reinos, inventário, progresso, marchas e histórico |
| Tempo real | Durable Objects + WebSockets | Chat, presença, salas e coordenação de eventos |
| Testes | Node.js test runner + testes de integração D1 | Regressões, regras e concorrência |
| Automação | GitHub Actions + Wrangler | Testar, validar migrações e publicar |
| Controle visual | Figma ou Penpot | Componentes, fluxos e protótipos de interface |
| Versionamento de arte | Git LFS ou armazenamento de assets apropriado | Arquivos grandes, modelos e texturas |

## Arquitetura alvo

1. **Apresentação:** HTML/CSS/JS e Three.js. A tela não decide saldo, recompensa, tempo concluído ou resultado de combate.
2. **Domínio do jogo:** módulos JavaScript sem dependência do DOM para economia, construção, treinamento, pesquisa, combate e progressão.
3. **API:** Worker autentica, valida payloads, aplica limites e encaminha operações.
4. **Persistência:** D1 guarda estado durável, transações e ledger.
5. **Coordenação em tempo real:** Durable Objects são introduzidos por domínio (por exemplo, sala de chat ou evento), não como substitutos indiscriminados do D1.
6. **Operação:** migrações versionadas, testes, observabilidade, backups/exportação e deploy controlado.

## Regras de engenharia obrigatórias

- Servidor é autoridade para recursos, inventário, equipamentos, temporizadores, marcha, combate, compras e recompensas.
- Cliente envia intenção (ex.: `upgrade_building`), nunca o saldo final nem o resultado calculado.
- Toda ação mutável deve validar autenticação, propriedade, autorização, limites, custo, pré-requisitos e idempotência.
- Ações econômicas devem registrar ledger e atualizar saldo de forma atômica.
- Operações concorrentes devem ser testadas com duas requisições simultâneas.
- Datas e durações usam relógio do servidor; cliente apenas exibe contagem regressiva.
- Eventos agendados precisam ser recuperáveis após reinício; não depender de timer em aba aberta.
- Não guardar segredos no código, no cliente ou em commits.
- Toda migração deve ser compatível com dados existentes e ter teste de aplicação local.
- Evitar dependências sem necessidade; fixar versões e revisar changelogs antes de atualizar.

## Estratégia de engine

- **Agora:** manter Three.js e provar cidade 3D Web, pois preserva o investimento atual e permite distribuição por navegador.
- **Unity:** considerar se a prioridade migrar para pipeline mobile nativo, ecossistema de plugins e ferramentas integradas justificar reescrita do cliente.
- **Unreal:** considerar apenas se a direção visual exigir recursos 3D de alto custo e houver orçamento/equipe para pipeline e otimização mobile.
- **Godot:** considerar como alternativa open-source em protótipo isolado, não como migração automática do projeto atual.

Nenhuma engine é universalmente melhor. A decisão deve ser baseada em protótipo com a mesma cena, dispositivo Android de referência, orçamento de memória, FPS, tamanho do download e tempo de desenvolvimento.

## Pipeline de assets 3D

1. Modelar no Blender usando escala, pivô e orientação padronizados.
2. Criar LODs para objetos distantes e colisores simples.
3. Aplicar materiais compartilhados e atlas de textura quando adequado.
4. Exportar GLB com nomes estáveis e animações nomeadas.
5. Validar visualmente e otimizar o arquivo.
6. Carregar com GLTFLoader; liberar geometria, materiais e texturas quando a cena for descartada.
7. Testar em Android real, não apenas no desktop.

## Plano de implementação

### P0 — segurança e integridade
- Migrar equipamentos do estado mutável no navegador para operações server-authoritative.
- Revisar CORS, autenticação, autorização e rate limiting.
- Testar idempotência e concorrência da economia.

### P1 — cidade 3D integrada
- Criar cena única com terreno, castelo, fazenda, serraria, pedreira e quartel.
- Cada objeto visual deve ser dirigido pelo registro de edifício retornado pela API.
- Upgrade concluído no servidor altera nível e aparência após atualização do estado.

### P2 — progressão e mundo
- Filas persistentes de construção, treinamento e pesquisa.
- Mapa com coordenadas, estados de território, recursos e marchas.
- Relatórios de combate reproduzíveis e auditáveis.

### P3 — tempo real e operação
- Durable Objects para chat/presença/eventos que realmente necessitam de coordenação ao vivo.
- Monitoramento de erros, métricas, alertas e procedimentos de recuperação.
- Teste de carga progressivo antes de campanhas de aquisição.

## Critérios de aceite

- Nenhum recurso ou item pode ser criado por alteração exclusiva do cliente.
- Recarregar ou trocar de dispositivo preserva o estado confirmado pelo servidor.
- Duas operações concorrentes não duplicam recompensa nem ultrapassam saldo.
- A mesma identidade visual é usada na cidade, mapa, inventário e alianças.
- Cidade 3D mantém desempenho aceitável no Android de referência e degrada qualidade de forma controlada.
- CI executa testes e dry-run antes de qualquer deploy.

## Licenciamento, proveniência e ferramentas gratuitas

Ferramenta gratuita ou open-source **não torna automaticamente livre para uso comercial** todo modelo, textura, fonte, áudio, plugin ou arquivo encontrado nela. Cada asset tem licença própria e precisa ser analisado separadamente.

Para cada arquivo incorporado ao jogo, registrar no manifesto ou no registro de proveniência: caminho do arquivo, autor, URL de origem, licença exata, data de obtenção, atribuição exigida e modificações realizadas. Priorizar arte original, CC0 e licenças comerciais claras. Não publicar assets com cláusula NonCommercial (NC), licença desconhecida ou condições incompatíveis com redistribuição.

Referências de ferramentas gratuitas/open-source para a equipe:
- [Blender](https://www.blender.org/): modelagem, rigging, animação e exportação GLB. A licença do programa não substitui a licença de assets incorporados.
- [Krita](https://krita.org/) e [GIMP](https://www.gimp.org/): pintura, concept art, composição e edição de texturas; verificar a origem de imagens usadas como referência.
- [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator): validação de conformidade do GLB; conferir a licença da distribuição fixada.
- [meshoptimizer / gltfpack](https://meshoptimizer.org/) e [glTF Transform](https://gltf-transform.dev/): otimização e transformação de modelos; fixar versões e revisar as licenças das dependências.
- [KTX-Software / Basis Universal](https://github.com/KhronosGroup/KTX-Software): compressão de texturas KTX2/Basis, somente depois de testar compatibilidade e qualidade no Android.
- [Godot](https://godotengine.org/): alternativa para protótipos isolados; não adicionar uma segunda engine ao runtime Web sem comparação mensurável.

O verificador local do manifesto é uma primeira barreira de integridade, não um substituto para o Khronos Validator, inspeção visual ou teste em dispositivo real.

## Métricas antes de otimizar ou prometer desempenho

Comparar a mesma cena antes e depois em um aparelho Android de referência: tamanho do download, tempo de carregamento, memória, triângulos, draw calls, frame time, estabilidade, aquecimento e bateria. Registrar aparelho, versão do sistema, perfil gráfico e condições de teste. Não declarar FPS, compatibilidade universal ou desempenho global sem medições reproduzíveis. Preservar o fallback 2D e os perfis gráficos de menor capacidade.

## Organização e retirada segura de legado

O nome de apresentação vigente é **Clash of Izzy**; o título da aba do site e do portal é **Clash of Izzy Oficial**. Nomes em rotas antigas, migrações já aplicadas, chaves persistidas, sessões, nomes de Durable Objects e identificadores/assinaturas do APK são contratos de compatibilidade, não uma segunda marca.

| Superfície | Fonte usada em execução | O que fica fora do pacote |
| --- | --- | --- |
| Site, portal e APK | Páginas oficiais, Worker promocional separado e artefato de release | Campanhas antigas, protótipos e fontes de arte para Android |
| Cidade, mapa, heróis, dragões, tropas, monstros, eventos e economia | Módulos carregados pelo cliente e catálogos/estado confirmados pela API | Especificações e propostas de balanceamento em `docs/`; dependências de testes em `tests/` |
| Worker, D1 e tempo real | Bundle do Worker, configurações específicas por ambiente e histórico de migrações | Ferramentas e configurações de servidor fora dos arquivos estáticos |
| Build, homologação e recuperação | Workflows vigentes, arquivos de lock e testes | Rascunhos e disparadores aposentados, preservando o histórico no Git |

Antes de retirar algo, procure referências no código, estilos, Service Worker, testes, workflows, links externos e configurações dos ambientes. Se ainda existir consumidor, preserve o contrato ou adapte seus consumidores e prove compatibilidade. Não use o nome do arquivo nem um hash igual como única prova: o jogo e o portal isolado têm cópias intencionais para publicação independente. Rode os testes focados, os testes dos dois pacotes e o CI integral da candidata antes de integrar.

### Inventário do portal promocional

- **Ativo:** a capa oficial e os três retratos usados no portal, a identidade e os recursos de apoio ainda referenciados. O verificador de publicação confere os bytes do portal e das artes vigentes.
- **Retirado do portal isolado:** cinco cópias da vitrine antiga sem consumidores no HTML novo. Esses caminhos retornam 404 no portal; os originais no host do jogo e no histórico Git ficam preservados. Quatro deles ainda compõem cenas no jogo, por isso a retirada é limitada ao portal.
- **Fora da entrega oficial:** pacotes de treino, capturas, protótipos e exportações antigas não entram por nome ou por estarem no diretório de trabalho. Só entram arquivos versionados e vinculados aos manifestos atuais.
