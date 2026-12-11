-- Denúncias do chat de aliança (moderação). Aplicar só pelo fluxo protegido, Preview primeiro.
CREATE TABLE IF NOT EXISTS alliance_chat_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alliance_id INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE,
  message_id INTEGER NOT NULL,
  reporter_kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,
  reason TEXT NOT NULL DEFAULT 'conteúdo inadequado' CHECK (length(reason) <= 120),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewed','closed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (message_id, reporter_kingdom_id)
);
CREATE INDEX IF NOT EXISTS idx_alliance_chat_reports_alliance
  ON alliance_chat_reports(alliance_id, status, id DESC);
