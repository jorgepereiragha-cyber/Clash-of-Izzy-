# GOAT 23 — Fase 4: sistema de % e tropas T1–T19 (especificação pronta para aplicar)

**Data da preparação:** 05/12/2026 (sábado, 09:14 de Brasília)
**Base:** `main` 5111b34 (03/12/2026), repo `jorgepereiragha-cyber/Clash-of-Izzy-`
**Status:** especificação local, **nada aplicado no repo** — aguarda o mesmo
desbloqueio do GitHub das fases 1 e 2 (Contents + Pull requests em Read and
write). Quando destravar, vira PR separado, depois das fases 1 e 2.
**Decisões já registadas:** `docs/GOAT23_DECISOES.md` — pacote mantido
(`com.clashofizzy.android`), GOAT 23 como nome de tudo, novos bônus de
equipamento aprovados, preços P4–P8 e Pacote Master como no código,
reembolso em rascunho sem vender ainda.

## 1. O que está errado hoje (verificado no código)

- Combate é 100% no servidor (`game-adapter.js`), mas vida/poder da tropa é
  só `base × tier` — **não existe % por tier nem % por ramo** (só infantaria
  tem bônus por ramo, via pets).
- **T11–T19 bloqueadas em combate ao vivo:** só T1–T10 liberadas.
  `makeStack()` lança erro se `tier > 10` ("Nível de tropa ainda não
  homologado para combate") e há `CHECK (tier BETWEEN 1 AND 10)` no banco —
  issue #746.
- **Teto de 30% existe na simulação, não na agregação do Worker:** a soma
  bruta pode passar de 30% e só é cortada na batalha, por isso o jogador
  não vê o % efetivo.
- Equipamento: cada + dá **+2,5% relativo sobre o atributo bruto da peça**
  (fórmula `stat = (base + crescimento × (nível−1)) × (1 + 0,025 × reforço)`,
  reforço +0 a +10, 21 peças, 5 slots, nível 1–20). Com o conjunto lendário
  no máximo (+10), a soma bruta é **ataque 45,9% / defesa 50,9% / vida
  32,6%** — tudo cortado para 30% sem o jogador ver. A Coroa de Izzy
  sozinha passa do teto de produção (53,75% bruto → 50%).
- **Coleta, construção, pesquisa e treino hoje são 0% por equipamento.**
  A coleta paga valor fixo (`resource_rate`); o equipamento só acelera a
  marcha. Construção/pesquisa/treino usam só nível do edifício e ciência.

## 2. Tabela oficial GOAT 23 — tropas T1–T19

### 2.1 Base por tier (vale para os 4 ramos)

**+0,6% de ataque e +0,6% de defesa por tier acima de T1**, até **+10,8% em T19**.

| Tier | Bônus base (ataque e defesa) |
|---|---|
| T1 | 0% |
| T5 | +2,4% |
| T10 | +5,4% |
| T15 | +8,4% |
| T19 | **+10,8%** |

### 2.2 Modificador por ramo (por tier acima de T1, somado à base)

Valores confirmados na análise de 04/12/2026 para infantaria e cavalaria;
arqueiros e cerco seguem a mesma estrutura e têm os valores abaixo como
**proposta a confirmar antes de codificar** — não estão no código hoje.

| Ramo | Ataque extra / tier | Defesa extra / tier | T19 resultante (ataque / defesa) |
|---|---|---|---|
| Infantaria | +0,2% | +0,4% | **14,4% / 18,0%** |
| Cavalaria | +0,5% | +0,1% | **19,8% / 12,6%** |
| Arqueiros | +0,4% (proposta) | +0,1% (proposta) | 18,0% / 12,6% (proposta) |
| Cerco | +0,3% ataque a construções (proposta) | +0,1% (proposta) | a confirmar |

Regra: o % da tropa entra na agregação do servidor **uma única vez**,
junto com herói, skin, dragão, VIP e equipamento, e o **teto de 30% é
aplicado uma vez na agregação**, antes da simulação — nunca só na batalha.

### 2.3 O que a tela tem de mostrar (bruto vs. efetivo)

- Antes de treinar e antes de atacar: "Com este herói: ataque +X%,
  defesa +Y%" (calculado pelo servidor) e "Bruto A% → Efetivo B% (teto 30%)".
- No relatório de batalha: o % efetivamente aplicado.
- Exemplo: ataque bruto 34,2% → efetivo 30% (teto).

## 3. Equipamentos — o que mostrar e o que muda

### 3.1 Fórmula (não muda)

Cada + soma **+2,5% relativo** sobre o atributo bruto da peça:

| + | Multiplicador | + | Multiplicador |
|---|---|---|---|
| +1 | ×1,025 | +6 | ×1,150 |
| +2 | ×1,050 | +7 | ×1,175 |
| +3 | ×1,075 | +8 | ×1,200 |
| +4 | ×1,100 | +9 | ×1,225 |
| +5 | ×1,125 | **+10** | **×1,250** |

Custo total de +0 a +10 numa peça: **1.440 fragmentos** da raridade dela
(10, 20, 35, 50, 75, 100, 150, 200, 300, 500 por passo). Conversão
bruto → %: ataque bruto ÷ 10, defesa ÷ 10, vida ÷ 25; crítico/marcha/
produção valem direto como %. Só o equipamento do **herói comandante
ativo** conta; peça travada não conta.

### 3.2 Novos bônus aprovados (hoje 0% — entram nesta fase)

| Bônus novo | Quem dá | % por + | Teto |
|---|---|---|---|
| Coleta | Botas: +0,5 ponto por + | +0,5 pp/+ | 15% |
| Construção | Armadura: +0,3 ponto por + | +0,3 pp/+ | 10% |
| Pesquisa | Elmo: +0,3 ponto por + | +0,3 pp/+ | 10% |
| Treino | Acessório: +0,3 ponto por + | +0,3 pp/+ | 10% |

Ex.: Botas lendárias +10 dão +5% de coleta. Valores pequenos de propósito,
para não desvalorizar a ciência. Entram em `calculateQueueDurationSeconds`
(construção/pesquisa/treino) e no `resource_rate` da coleta.

### 3.3 Tetos a exibir (bruto vs. efetivo, em todo lugar)

| Bônus | Teto |
|---|---|
| Ataque / Defesa / Vida | 30% |
| Crítico | 15% (só equipamento) |
| Marcha | 25% (equip.) / 50% total |
| Produção | 50% |
| Coleta (novo) | 15% |
| Construção / Pesquisa / Treino (novo) | 10% cada |

### 3.4 Lacunas a ligar depois (não nesta fase, registadas para não esquecer)

Equipamento hoje **não** entra em: PvP entre castelos
(`simulateCastlePvp` existe mas não tem chamador), caça a monstros (só
herói + dragão) e, no Anjo da Morte, vida e crítico do equipamento ficam
de fora. Ligar esses três é trabalho da fase de homologação, depois desta.

## 4. Arquivos a criar / mudar (quando o PR for aberto)

1. **Novo** `troop-tier-bonuses.js` — tabela §2 (base + ramo), com teste
   unitário: T1 = 0%, T10 = +5,4%, T19 = +10,8% base; infantaria T19 =
   14,4%/18,0%; cavalaria T19 = 19,8%/12,6%.
2. `worker.js` / `game-adapter.js` — agregar o % da tropa e aplicar o teto
   de 30% **uma vez** na agregação, antes de `simulateBattle`; devolver
   `bruto / teto / efetivo` no `/api/game/state` (ou `equipmentPreview` /
   `troopPreview`).
3. `equipment-system.js` / `equipment-ui.html` — prévia por + ("+1 = +X pp
   nesta peça"), resumo "Bruto X% → Efetivo Y%" e aviso de que só o
   comandante ativo conta.
4. Tela de treino/marcha — prévia "Com este herói/equipamento: ataque +X%
   (efetivo) · defesa +Y% · vida +Z%" antes de confirmar.
5. **Não fazer:** tabela fixa de "% por +" em pontos percentuais no código —
   o ganho por + depende do nível da peça por desenho.

## 5. Homologação de T11–T19 (issue #746) — só depois da tabela pronta

1. Remover o bloqueio de `makeStack()` para tier > 10 e o
   `CHECK (tier BETWEEN 1 AND 10)` do banco (migração, em Preview).
2. Testar o ciclo completo, em Preview, tier por tier: treino → marcha →
   batalha → baixas → hospital. **Nunca reinterpretar T15 como T10.**
3. Testar em treino, hospital, marcha, rally, trono e PvP.
4. Só então liberar T11–T19 para os jogadores, com a prévia bruto vs.
   efetivo visível.

## 6. O que NÃO muda nesta fase

- Nenhum deploy em produção; Preview primeiro, produção por último.
- Nenhuma venda, nenhum pagamento, nenhum segredo no código.
- Contagem de heróis **não** é anunciada aqui: há divergência (23
  identidades no levantamento antigo vs. 18 base + 47 expansão + 5
  sazonais = 70 na nova leitura; retratos da expansão não confirmados).
- Arqueiros e cerco (§2.2): valores marcados como proposta — confirmar
  antes de codificar, ou codificar só infantaria/cavalaria e deixar os
  outros dois com a base +0,6% até a confirmação.
