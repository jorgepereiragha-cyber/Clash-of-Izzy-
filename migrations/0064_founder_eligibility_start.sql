-- Migração 0064 — Início de elegibilidade da skin de fundador (Clash of Izzy).
--
-- Colisão C-012: a janela de resgate da skin de fundador é contada da
-- criação do reino (30 dias), então reinos de teste/seed criados pouco
-- antes do lançamento ainda estariam dentro da janela e tomariam os
-- seriais 1–121 — que pertencem aos 300 primeiros reinos NOVOS. Esta
-- migração grava o instante da ativação; o código (patch 03) só deixa
-- resgatar quem foi criado a partir daqui.
--
-- O instante é gravado em UTC com 'Z' (strftime ISO), para o Date.parse
-- do Worker não depender de fuso local. INSERT OR IGNORE: reaplicar não
-- duplica nem move o instante (o primeiro instante aplicado é o que vale).
-- Sem a linha, o código mantém o comportamento antigo (banco sem a
-- migração e testes unitários continuam passando).
--
-- Ordem de aplicação: depois de 0062. Não depende de 0063 (não existe:
-- o slot NULL da Aurora já está na branch; ver README, C-011).
CREATE TABLE IF NOT EXISTS founder_eligibility (
  id INTEGER PRIMARY KEY,
  eligible_from TEXT NOT NULL
);
INSERT OR IGNORE INTO founder_eligibility(id, eligible_from)
VALUES (1, strftime('%Y-%m-%dT%H:%M:%SZ', 'now'));
