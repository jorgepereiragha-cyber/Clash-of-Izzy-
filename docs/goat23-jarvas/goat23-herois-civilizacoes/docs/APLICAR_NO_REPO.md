# Aplicar no repo — Heróis das 3 Civilizações

Nada aqui foi aplicado. Este documento é o passo a passo para quando Jorge aprovar.

## 1. Decisões de Jorge (antes de qualquer código)

- Herói inicial de cada civilização (proposta: Merit-Neith, Gilgamesh, Anu).
- Bônus de cada civilização — valores em % (hoje só o tema está proposto).
- Escolha e troca: quando escolhe, se pode trocar, custo e espera.
- Raridade dos 13 heróis novos (hoje é proposta de design).

## 2. Migração 0054 (nova — não existe no repo)

Criar `migrations/0054_civilizations.sql`:

```sql
CREATE TABLE IF NOT EXISTS kingdom_civilization (
  kingdom_id INTEGER PRIMARY KEY,
  civilization TEXT NOT NULL CHECK (civilization IN ('egipcios','sumerios','anunnakis')),
  chosen_at INTEGER NOT NULL,
  FOREIGN KEY (kingdom_id) REFERENCES kingdoms(id)
);
CREATE TABLE IF NOT EXISTS civilization_progress (
  kingdom_id INTEGER NOT NULL,
  hero_key TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (kingdom_id, hero_key)
);
```

Aplicar primeiro no D1 beta, testar, depois na produção. Nunca aplicar direto em produção.

## 3. Código

- Copiar `arte/herois-civilizacoes.svg` para `assets/art/heroes/civilizacoes.svg` (ou o atlas de heróis atual, sem apagar os 70 existentes).
- Copiar `specs/herois-civilizacoes.json` e `specs/civilizacoes.json` para a pasta de dados do jogo, como fonte dos 18 heróis.
- Criar o módulo de civilização no Worker (escolha na criação do reino, bônus aplicado no servidor, nunca no cliente) e ligar o herói inicial à mochila/correio do jogador.
- O bônus de cada civilização entra na agregação do servidor, com o teto de 30% aplicado uma vez — igual ao restante do jogo.

## 4. Ordem de aplicação

Migração 0054 no beta → código no beta → teste com 1 reino por civilização → teste do herói inicial e do bônus (bruto vs. efetivo na prévia) → produção, com backup e rollback como nos deploys anteriores.

## 5. O que NÃO fazer

- Não inventar valores de % sem a decisão do Jorge.
- Não apagar nem substituir os 70 heróis existentes; os 5 egípcios continuam os mesmos, só ganham a civilização.
- Não publicar a main enquanto as flags divergirem (regra já conhecida).
