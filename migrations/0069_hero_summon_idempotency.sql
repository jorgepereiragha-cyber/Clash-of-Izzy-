-- Idempotência de invocação de heróis (P0). Aditivo: nenhum dado existente muda.
-- Um requestId pertence a uma única tentativa de invocação por reino: o Worker
-- grava o resultado da primeira execução e devolve-o em qualquer repetição do
-- mesmo requestId, sem novo débito de diamantes nem novo sorteio. A chave
-- primária (kingdom_id, request_id) impede o registro duplicado mesmo sob
-- concorrência; o débito é guardado por NOT EXISTS sobre esta tabela.
-- quantity/cost ficam registrados para recusar o reuso do requestId com outra
-- quantidade (SUMMON_REQUEST_MISMATCH). Perfil Preview: candidato, após 0068.
CREATE TABLE IF NOT EXISTS hero_summon_requests (
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL,
 quantity INTEGER NOT NULL CHECK(quantity IN (1,10)),
 cost INTEGER NOT NULL CHECK(cost>0),
 result_json TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY (kingdom_id, request_id)
);
