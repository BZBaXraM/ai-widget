-- Этап 1: база знаний, диалоги и журнал запросов к модели.

CREATE TABLE IF NOT EXISTS sites (
  id          SERIAL PRIMARY KEY,
  origin      TEXT NOT NULL UNIQUE,          -- публичный адрес сайта, например https://flazer.az
  name        TEXT,
  crawled_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sources (
  id           SERIAL PRIMARY KEY,
  site_id      INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  url          TEXT NOT NULL,
  path         TEXT NOT NULL,
  lang         TEXT NOT NULL,
  title        TEXT,
  h1           TEXT,
  description  TEXT,
  breadcrumbs  JSONB NOT NULL DEFAULT '[]',
  text         TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL,
  crawled_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (site_id, url)
);
CREATE INDEX IF NOT EXISTS sources_site_lang_idx ON sources (site_id, lang);

CREATE TABLE IF NOT EXISTS chunks (
  id         TEXT PRIMARY KEY,                -- <hash(url)>:<ordinal>
  source_id  INTEGER NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  ordinal    INTEGER NOT NULL,
  lang       TEXT NOT NULL,
  heading    TEXT,
  text       TEXT NOT NULL,
  tokens     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS chunks_source_idx ON chunks (source_id);

CREATE TABLE IF NOT EXISTS conversations (
  id          UUID PRIMARY KEY,
  site_id     INTEGER REFERENCES sites(id) ON DELETE SET NULL,
  lang        TEXT,
  channel     TEXT NOT NULL DEFAULT 'text',
  client_hash TEXT,                           -- хэш IP + соль, сам IP не храним
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_created_idx ON conversations (created_at);

CREATE TABLE IF NOT EXISTS messages (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content         TEXT NOT NULL,
  meta            JSONB NOT NULL DEFAULT '{}', -- action, sources, engine, model, ошибки
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_conversation_idx ON messages (conversation_id, id);

CREATE TABLE IF NOT EXISTS llm_requests (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  message_id      BIGINT REFERENCES messages(id) ON DELETE SET NULL,
  provider        TEXT,
  model           TEXT NOT NULL,
  tier            TEXT,
  input_tokens    INTEGER NOT NULL DEFAULT 0,
  output_tokens   INTEGER NOT NULL DEFAULT 0,
  cached_tokens   INTEGER NOT NULL DEFAULT 0,
  tokens_estimated BOOLEAN NOT NULL DEFAULT false,
  cost_usd        NUMERIC(12, 6) NOT NULL DEFAULT 0,
  latency_ms      INTEGER,
  first_token_ms  INTEGER,
  ok              BOOLEAN NOT NULL,
  error           TEXT,
  error_code      TEXT,
  tool_calls      JSONB NOT NULL DEFAULT '[]',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS llm_requests_created_idx ON llm_requests (created_at);
CREATE INDEX IF NOT EXISTS llm_requests_conversation_idx ON llm_requests (conversation_id);
