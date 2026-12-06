# GOAT 23 — Heróis das 3 Civilizações: especificação

## As 3 civilizações (definidas por Jorge, 05/12/2026)

| Civilização | Símbolo | Foco | Heróis |
|---|---|---|---|
| Egípcios | Disco solar e pirâmide | Produção de recursos e cura das tropas | Amon-Rá, Anúbis, Ísis, Hórus, Sekhmet, Merit-Neith |
| Sumérios | Zigurate e estrela de oito pontas | Pesquisa da academia e construção | Gilgamesh, Enkidu, Inanna, Enki, Utu, Ereshkigal |
| Anunnakis | Disco alado e órbitas | Cerco e poder de marcha | Anu, Enlil, Ninhursag, Marduk, Nabu, Tiamat |

## O que cada civilização dá ao jogador (PROPOSTA)

Ao escolher uma civilização, o jogador adquire:

1. **1 herói inicial** daquela civilização (proposta: Merit-Neith nos Egípcios, Gilgamesh nos Sumérios, Anu nos Anunnakis — Jorge decide o herói inicial de cada uma).
2. **Bônus temático** da civilização (Egípcios: produção e coleta; Sumérios: pesquisa e construção; Anunnakis: cerco e marcha). **Valores em % são PROPOSTA e estão a definir por Jorge.** Nenhum valor é afirmado como fato do jogo.
3. **Visual de castelo temático** (skin proposta, a desenhar: tema do Nilo, tema de zigurate, tema estelar).

## Regra de unicidade

Paleta sozinha não é herói novo. Cada um dos 18 retratos tem combinação única de fundo, rosto, elmo, acessório, ombros e olhos — o teste compara o fingerprint de geometria sem as cores e falha se dois forem iguais. Arte original, desenhada pelo gerador em `scripts/gerar-herois-civilizacoes.mjs`. Nada copiado do Clash of Kings.

## Relação com os 70 heróis já levantados

- Contagem levantada em análise anterior: **70 = 18 base + 47 expansão + 5 sazonais — a reconfirmar.** Não anunciar o número como definitivo.
- Os 5 heróis egípcios (Amon-Rá, Anúbis, Ísis, Hórus, Sekhmet) já estão entre os 18 da base, com retrato próprio no atlas atual. Aqui eles são **atribuídos** aos Egípcios e ganham retrato novo neste pacote, com a mesma identidade.
- Os 47 da expansão já têm geometria única em `goat23-skins-unicas` (retratos próprios gerados). Os 23 base+sazonais mantêm os retratos próprios do atlas.
- Os 13 heróis novos deste pacote (1 egípcio + 6 sumérios + 6 anunnakis) **não existem no código** — são criação nova para as civilizações.

## Escolha e troca (PROPOSTA, a decidir por Jorge)

- Proposta padrão: escolha na criação do reino, 1 civilização por reino; troca com custo em gemas e espera — valores a definir.
- Perguntas pendentes: o jogador escolhe na criação ou depois? Pode trocar? Com que custo e espera? A troca muda tropa, herói, visual do castelo ou só o bônus? O bônus vale para todos os reinos ou só para o reino 1?

## O que NÃO é fato

- Não existe civilização no código hoje: 0 ocorrências de `civilization` no bundle do beta e no `worker.js`, sem migração 0054, sem tabelas `kingdom_civilization` / `civilization_progress` em nenhum D1.
- Nenhum bônus em % deste pacote está no jogo. O teto de 30% do combate é o que está no código; nada aqui muda isso.
- Raridade dos 13 heróis novos é proposta de design, não fato do código.
