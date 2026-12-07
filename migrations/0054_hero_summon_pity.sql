-- Pity da convocação de heróis (servidor). Aditivo: nenhum dado existente muda.
-- Contador único por reino; o código não tem banners, então não há contador por banner.
-- since_gold = convocações consecutivas sem dourado. A partir da 70ª sem dourado, a
-- chance de dourado sobe +1pp por convocação, com teto de 12%; na 90ª sem dourado o
-- dourado é garantido. O Worker zera o contador quando sai dourado e só o persiste
-- dentro do mesmo batch guardado pelo débito de diamantes.
CREATE TABLE IF NOT EXISTS hero_summon_pity (
 kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,
 since_gold INTEGER NOT NULL DEFAULT 0 CHECK(since_gold>=0 AND since_gold<=89),
 updated_at INTEGER NOT NULL CHECK(updated_at>0)
);
