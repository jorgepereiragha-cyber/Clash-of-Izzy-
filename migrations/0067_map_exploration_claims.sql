-- 0067: tabela de degraus de exploração do mapa mundial.
--
-- A fiação da exploração (GET /api/game/map/exploration e
-- POST /api/game/map/exploration/claim) precisa de uma fonte de
-- verdade durável por reino/degrau. A tabela não existia no repo:
-- o resgate seria 409 em toda tentativa (tabela inexistente).
-- Um degrau resgatado uma vez, nunca duas: a chave primária
-- (kingdom_id, tier) + INSERT OR IGNORE garante idempotência no
-- servidor, e o evento map_exploration_claimed registra a recompensa.
-- Sem migração de dados: tabela nova, vazia por definição.
-- Testar primeiro no D1 descartável da prévia; homologar com duas
-- contas (resgatar o mesmo degrau duas vezes, conferir crédito único).
CREATE TABLE IF NOT EXISTS map_exploration_claims (
  kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  tier INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 5),
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY (kingdom_id, tier)
);
