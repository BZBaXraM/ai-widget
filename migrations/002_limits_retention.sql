-- Счётчики лимитов (посетитель, подсеть, сервис): переживают перезапуск.
CREATE TABLE IF NOT EXISTS usage_counters (
  key        TEXT PRIMARY KEY,               -- вид:сутки:хэш посетителя или подсети
  value      BIGINT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_counters_expires_idx ON usage_counters (expires_at);

-- Удаление старых диалогов идёт по времени последнего сообщения.
CREATE INDEX IF NOT EXISTS conversations_updated_idx ON conversations (updated_at);
