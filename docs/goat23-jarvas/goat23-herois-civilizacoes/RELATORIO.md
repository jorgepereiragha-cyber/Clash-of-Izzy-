# Heróis das 3 Civilizações — GOAT 23

**Resposta curta: sim, consigo criar. Criados: 18 heróis, 6 por civilização.**

## O que foi entregue

Pasta: `~/workspace/goat23-herois-civilizacoes/`

| Arquivo | Conteúdo |
|---|---|
| [RELATORIO.md](sandbox://workspace/goat23-herois-civilizacoes/RELATORIO.md) | Este relatório |
| [arte/herois-civilizacoes.svg](sandbox://workspace/goat23-herois-civilizacoes/arte/herois-civilizacoes.svg) | 18 retratos SVG, geometria própria cada um |
| [specs/herois-civilizacoes.json](sandbox://workspace/goat23-herois-civilizacoes/specs/herois-civilizacoes.json) | 18 heróis: nome, papel, tipo, raridade, habilidade, bônus (proposta) |
| [specs/civilizacoes.json](sandbox://workspace/goat23-herois-civilizacoes/specs/civilizacoes.json) | As 3 civilizações, foco, bônus e o que cada uma dá |
| [scripts/gerar-herois-civilizacoes.mjs](sandbox://workspace/goat23-herois-civilizacoes/scripts/gerar-herois-civilizacoes.mjs) | Gerador da arte (rode de novo para regenerar tudo) |
| [preview.html](sandbox://workspace/goat23-herois-civilizacoes/preview.html) | Prévia visual dos 18 heróis, por civilização |
| [docs/ESPECIFICACAO.md](sandbox://workspace/goat23-herois-civilizacoes/docs/ESPECIFICACAO.md) | Regras, unicidade e o que não é fato |
| [docs/APLICAR_NO_REPO.md](sandbox://workspace/goat23-herois-civilizacoes/docs/APLICAR_NO_REPO.md) | Passo a passo para aplicar (migração 0054, código, ordem) |
| [tests/herois-civilizacoes.test.js](sandbox://workspace/goat23-herois-civilizacoes/tests/herois-civilizacoes.test.js) | **6 testes, 6 passando** |

## As 3 civilizações (definidas por Jorge, 05/12/2026)

| Civilização | Foco | Herói inicial (proposta) |
|---|---|---|
| **Egípcios** | Produção de recursos e cura das tropas | Merit-Neith |
| **Sumérios** | Pesquisa da academia e construção | Gilgamesh |
| **Anunnakis** | Cerco e poder de marcha | Anu |

## Os 18 heróis

### Egípcios (6)

| Herói | Papel | Tipo | Raridade | Habilidade | Origem |
|---|---|---|---|---|---|
| Amon-Rá | Comandante Solar | infantaria | purple | Coroa Solar | existente — base do jogo |
| Anúbis | Guardião de Duat | infantaria | purple | Balança de Duat | existente — base do jogo |
| Ísis | Sacerdotisa Alada | suporte | purple | Asas Eternas | existente — base do jogo |
| Hórus | Olho do Céu | arqueiro | purple | Olho de Hórus | existente — base do jogo |
| Sekhmet | Leoa Carmesim | cavalaria | purple | Fúria da Leoa | existente — base do jogo |
| Merit-Neith | Rainha do Nilo | suporte | gold | Cheia do Nilo | **novo** |

### Sumérios (6 — todos novos)

| Herói | Papel | Tipo | Raridade | Habilidade |
|---|---|---|---|---|
| Gilgamesh | Rei de Uruk | infantaria | gold | Muralha de Uruk |
| Enkidu | Guardião da Estepe | cavalaria | purple | Fúria Selvagem |
| Inanna | Rainha do Céu | suporte | gold | Estrela da Manhã |
| Enki | Senhor das Águas | suporte | purple | Sabedoria de Eridu |
| Utu | Juiz do Sol | arqueiro | blue | Olho do Sol |
| Ereshkigal | Rainha de Kur | infantaria | purple | Portão de Kur |

### Anunnakis (6 — todos novos)

| Herói | Papel | Tipo | Raridade | Habilidade |
|---|---|---|---|---|
| Anu | Pai do Céu | suporte | gold | Trono Celeste |
| Enlil | Senhor do Vento | cavalaria | purple | Tempestade de Enlil |
| Ninhursag | Mãe da Terra | suporte | gold | Seio da Montanha |
| Marduk | Matador de Tiamat | infantaria | gold | Lança de Marduk |
| Nabu | Escriba dos Deuses | suporte | blue | Tábua do Destino |
| Tiamat | Mãe dos Dragões | cerco | gold | Mar Primordial |

## O que cada civilização dá ao jogador (PROPOSTA)

Ao escolher uma civilização, o jogador adquire: **1 herói inicial** daquela civilização, **bônus temático** (Egípcios: produção e coleta; Sumérios: pesquisa e construção; Anunnakis: cerco e marcha) e **visual de castelo temático** (skin proposta). **Todos os valores em % são PROPOSTA e estão a definir por Jorge** — nenhum número foi inventado como fato do jogo. O teste verifica que não há nenhum valor em % nas especificações.

## Relação com os 70 heróis já levantados

- Contagem levantada: **70 = 18 base + 47 expansão + 5 sazonais — a reconfirmar.** Não anunciar como definitivo.
- Os 5 egípcios já estão na base, com retrato próprio no atlas. Aqui foram **atribuídos** aos Egípcios, com a mesma identidade.
- Os 47 da expansão já têm geometria única em `goat23-skins-unicas`; os 23 base+sazonais mantêm os retratos próprios do atlas.
- **13 heróis novos** neste pacote (1 egípcio + 6 sumérios + 6 anunnakis). Não existem no código.

## Regra de unicidade (testada)

Paleta sozinha não é herói novo. Cada retrato tem combinação única de fundo, rosto, elmo, acessório, ombros e olhos — o teste compara o fingerprint de geometria sem as cores. Arte original, gerada pelo script. Nada copiado do Clash of Kings.

## Testes

**6 testes, 6 passando** (`node --test tests/herois-civilizacoes.test.js`): 18 heróis, 6 por civilização; geometria própria; 5 existentes + 13 novos; nenhum bônus em % como fato; arte original e prévia completa; herói inicial e o que cada civilização dá.

## O que NÃO foi feito (de propósito)

- **Nada aplicado no jogo, nada no GitHub, nenhum deploy.** As civilizações não existem no código (0 ocorrências de `civilization`, sem migração 0054, sem tabelas) — a aplicação está em `docs/APLICAR_NO_REPO.md`, aguardando as decisões de Jorge.
- **Pendente de Jorge:** herói inicial de cada civilização, valores dos bônus, escolha e troca (quando escolhe, se pode trocar, custo e espera), raridade dos 13 novos.
