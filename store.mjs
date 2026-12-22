/**
 * Хранилище этапа 1 (задачи 4 и 5): база знаний, диалоги, сообщения и журнал запросов к модели.
 *
 * PgStore — PostgreSQL (DATABASE_URL), рабочий вариант.
 * MemoryStore — то же API в памяти процесса: для тестов и локального запуска без базы.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chunkPages, hashText } from './chunker.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isConversationId(id) {
  return typeof id === 'string' && UUID_RE.test(id);
}

/** Начало «сегодняшних» суток в заданном часовом поясе (по умолчанию Asia/Baku, UTC+4 без перехода на летнее время). */
export function dayRange(date = new Date(), utcOffsetHours = 4) {
  const shifted = new Date(date.getTime() + utcOffsetHours * 3600_000);
  const day = shifted.toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${day}T00:00:00Z`) - utcOffsetHours * 3600_000);
  const end = new Date(start.getTime() + 24 * 3600_000);
  return { day, start, end };
}

function parseDayArg(dayStr, utcOffsetHours) {
  if (typeof dayStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayStr)) {
    const start = new Date(Date.parse(`${dayStr}T00:00:00Z`) - utcOffsetHours * 3600_000);
    return { day: dayStr, start, end: new Date(start.getTime() + 24 * 3600_000) };
  }
  return dayRange(new Date(), utcOffsetHours);
}

function emptyUsage(day) {
  return { day, requests: 0, errors: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, costUsd: 0, conversations: 0, byModel: {} };
}

/** Собирает knowledge-объект (формат data/knowledge.json) из страниц и фрагментов. */
function toKnowledge({ origin, crawledAt, pages, chunks }) {
  const byLang = {};
  let totalChars = 0;
  for (const p of pages) {
    byLang[p.lang] = (byLang[p.lang] || 0) + 1;
    totalChars += (p.text || '').length;
  }
  return {
    version: 3,
    targetUrl: origin,
    publicUrl: origin,
    crawledAt: crawledAt || null,
    pageCount: pages.length,
    byLang,
    totalChars,
    errors: [],
    pages,
    chunks,
  };
}

// ---------------------------------------------------------------------------

export class MemoryStore {
  constructor({ utcOffsetHours = 4 } = {}) {
    this.kind = 'memory';
    this.utcOffsetHours = utcOffsetHours;
    this.sites = new Map();
    this.knowledge = new Map();
    this.conversations = new Map();
    this.messagesByConv = new Map();
    this.llmRequests = [];
    this.counters = new Map();
    this.seq = 0;
  }

  async init() {}
  async close() {}

  async saveKnowledge(knowledge) {
    const origin = new URL(knowledge.publicUrl || knowledge.targetUrl).origin;
    const chunks = Array.isArray(knowledge.chunks) && knowledge.chunks.length ? knowledge.chunks : chunkPages(knowledge.pages || []);
    this.knowledge.set(origin, toKnowledge({ origin, crawledAt: knowledge.crawledAt, pages: knowledge.pages || [], chunks }));
    return { origin, pages: (knowledge.pages || []).length, chunks: chunks.length };
  }

  async loadKnowledge(origin) {
    if (origin) return this.knowledge.get(new URL(origin).origin) || null;
    return [...this.knowledge.values()][0] || null;
  }

  async createConversation({ lang = null, channel = 'text', clientHash = null, userAgent = null } = {}) {
    const id = crypto.randomUUID();
    const now = new Date();
    this.conversations.set(id, { id, lang, channel, clientHash, userAgent, createdAt: now, updatedAt: now });
    return id;
  }

  async getConversation(id) {
    if (!isConversationId(id)) return null;
    return this.conversations.get(id) || null;
  }

  async addMessage(conversationId, { role, content, meta = {} }) {
    const id = ++this.seq;
    const list = this.messagesByConv.get(conversationId) || [];
    list.push({ id, conversationId, role, content: String(content || ''), meta, createdAt: new Date() });
    this.messagesByConv.set(conversationId, list);
    const conv = this.conversations.get(conversationId);
    if (conv) conv.updatedAt = new Date();
    return id;
  }

  async countMessages(conversationId) {
    return this.messagesByConv.get(conversationId)?.length || 0;
  }

  async getMessages(conversationId, { limit = 10 } = {}) {
    const list = limit > 0 ? this.messagesByConv.get(conversationId) || [] : [];
    return list.slice(-limit).map(({ role, content, meta, createdAt, id }) => ({ id, role, content, meta, createdAt }));
  }

  async logLlmRequest(entry) {
    const row = { id: ++this.seq, createdAt: new Date(), ...entry };
    this.llmRequests.push(row);
    return row.id;
  }

  /** Списывает все счётчики или ни одного. @returns {{ok:true}|{ok:false,key:string}} */
  async consumeCounters(items) {
    const now = Date.now();
    const value = (key) => {
      const c = this.counters.get(key);
      return c && c.expiresAt > now ? c.value : 0;
    };
    const blocked = items.find((i) => value(i.key) + i.amount > i.limit);
    if (blocked) return { ok: false, key: blocked.key };
    for (const i of items) this.counters.set(i.key, { value: value(i.key) + i.amount, expiresAt: +i.expiresAt });
    if (this.counters.size > 20_000) for (const [k, c] of this.counters) if (c.expiresAt <= now) this.counters.delete(k);
    return { ok: true };
  }

  async adjustCounter({ key, delta, expiresAt }) {
    const c = this.counters.get(key) || { value: 0 };
    this.counters.set(key, { value: Math.max(0, c.value + delta), expiresAt: +expiresAt });
  }

  /** Удаляет старые диалоги, записи журнала и истёкшие счётчики. */
  async purgeOld({ conversationDays = 90, journalDays = 365 } = {}) {
    const now = Date.now();
    let conversations = 0;
    for (const [id, c] of this.conversations) {
      if (conversationDays > 0 && +c.updatedAt < now - conversationDays * 86_400_000) {
        this.conversations.delete(id);
        this.messagesByConv.delete(id);
        conversations += 1;
      }
    }
    const before = this.llmRequests.length;
    if (journalDays > 0) this.llmRequests = this.llmRequests.filter((r) => +r.createdAt >= now - journalDays * 86_400_000);
    for (const [k, c] of this.counters) if (c.expiresAt <= now) this.counters.delete(k);
    return { conversations, llmRequests: before - this.llmRequests.length };
  }

  async usageForDay(dayStr = null) {
    const { day, start, end } = parseDayArg(dayStr, this.utcOffsetHours);
    const u = emptyUsage(day);
    const convs = new Set();
    for (const r of this.llmRequests) {
      if (r.createdAt < start || r.createdAt >= end) continue;
      u.requests += 1;
      if (!r.ok) u.errors += 1;
      u.inputTokens += r.inputTokens || 0;
      u.outputTokens += r.outputTokens || 0;
      u.costUsd += Number(r.costUsd || 0);
      if (r.conversationId) convs.add(r.conversationId);
      const m = (u.byModel[r.model] ||= { requests: 0, inputTokens: 0, outputTokens: 0, errors: 0 });
      m.requests += 1;
      m.inputTokens += r.inputTokens || 0;
      m.outputTokens += r.outputTokens || 0;
      if (!r.ok) m.errors += 1;
    }
    u.totalTokens = u.inputTokens + u.outputTokens;
    u.conversations = convs.size;
    u.costUsd = Number(u.costUsd.toFixed(6));
    return u;
  }

  async getTranscript(conversationId) {
    const conversation = await this.getConversation(conversationId);
    if (!conversation) return null;
    return {
      conversation,
      messages: this.messagesByConv.get(conversationId) || [],
      llmRequests: this.llmRequests.filter((r) => r.conversationId === conversationId),
    };
  }
}

// ---------------------------------------------------------------------------

function uniqueBy(items, key) {
  return [...new Map(items.map((i) => [key(i), i])).values()];
}
function batches(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

export class PgStore {
  constructor({ connectionString, utcOffsetHours = 4, poolSize = 10 } = {}) {
    this.kind = 'postgres';
    this.connectionString = connectionString;
    this.utcOffsetHours = utcOffsetHours;
    this.poolSize = poolSize;
    this.pool = null;
  }

  async init({ migrate = true } = {}) {
    const { default: pg } = await import('pg');
    this.pool = new pg.Pool({
      connectionString: this.connectionString,
      max: this.poolSize,
      // Без таймаутов зависшая база держит запросы посетителей бесконечно (ревью этапа 1, M6).
      connectionTimeoutMillis: 5000,
      statement_timeout: 10_000,
      query_timeout: 15_000,
      idle_in_transaction_session_timeout: 30_000,
    });
    this.pool.on('error', (err) => console.error(`[db] pool error: ${err.message}`));
    await this.pool.query('SELECT 1');
    if (migrate) await runMigrations(this.pool);
  }

  async close() {
    await this.pool?.end();
    this.pool = null;
  }

  async saveKnowledge(knowledge) {
    const origin = new URL(knowledge.publicUrl || knowledge.targetUrl).origin;
    const pages = knowledge.pages || [];
    const chunks = Array.isArray(knowledge.chunks) && knowledge.chunks.length ? knowledge.chunks : chunkPages(pages);
    const crawledAt = knowledge.crawledAt ? new Date(knowledge.crawledAt) : new Date();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const site = await client.query(
        `INSERT INTO sites (origin, crawled_at) VALUES ($1, $2)
         ON CONFLICT (origin) DO UPDATE SET crawled_at = EXCLUDED.crawled_at RETURNING id`,
        [origin, crawledAt]
      );
      const siteId = site.rows[0].id;
      const keepUrls = pages.map((p) => p.url);
      await client.query('DELETE FROM sources WHERE site_id = $1 AND NOT (url = ANY($2::text[]))', [siteId, keepUrls]);
      const sourceIds = new Map();
      // Пакетами, а не построчно: сотни страниц и фрагментов — это единицы запросов (ревью этапа 1, M6).
      for (const part of batches(uniqueBy(pages, (p) => p.url), 200)) {
        const col = (f) => part.map(f);
        const r = await client.query(
          `INSERT INTO sources (site_id, url, path, lang, title, h1, description, breadcrumbs, text, content_hash, crawled_at)
           SELECT $1, u.url, u.path, u.lang, u.title, u.h1, u.description, u.breadcrumbs::jsonb, u.text, u.hash, $2
             FROM unnest($3::text[],$4::text[],$5::text[],$6::text[],$7::text[],$8::text[],$9::text[],$10::text[],$11::text[])
               AS u(url, path, lang, title, h1, description, breadcrumbs, text, hash)
           ON CONFLICT (site_id, url) DO UPDATE SET path=EXCLUDED.path, lang=EXCLUDED.lang, title=EXCLUDED.title,
             h1=EXCLUDED.h1, description=EXCLUDED.description, breadcrumbs=EXCLUDED.breadcrumbs, text=EXCLUDED.text,
             content_hash=EXCLUDED.content_hash, crawled_at=EXCLUDED.crawled_at
           RETURNING id, url`,
          [
            siteId,
            crawledAt,
            col((p) => p.url),
            col((p) => p.path || new URL(p.url).pathname),
            col((p) => p.lang || 'ru'),
            col((p) => p.title || null),
            col((p) => p.h1 || null),
            col((p) => p.description || null),
            col((p) => JSON.stringify(p.breadcrumbs || [])),
            col((p) => p.text || ''),
            col((p) => hashText(`${p.title}\n${p.h1}\n${p.description}\n${p.text}`)),
          ]
        );
        for (const row of r.rows) sourceIds.set(row.url, row.id);
      }
      await client.query('DELETE FROM chunks WHERE source_id IN (SELECT id FROM sources WHERE site_id = $1)', [siteId]);
      const rows = uniqueBy(chunks.filter((c) => sourceIds.has(c.pageUrl)), (c) => c.id);
      for (const part of batches(rows, 500)) {
        const col = (f) => part.map(f);
        await client.query(
          `INSERT INTO chunks (id, source_id, ordinal, lang, heading, text, tokens)
           SELECT * FROM unnest($1::text[],$2::int[],$3::int[],$4::text[],$5::text[],$6::text[],$7::int[])`,
          [
            col((c) => c.id),
            col((c) => sourceIds.get(c.pageUrl)),
            col((c) => c.ordinal),
            col((c) => c.lang || 'ru'),
            col((c) => c.heading || null),
            col((c) => c.text),
            col((c) => c.tokens || 0),
          ]
        );
      }
      await client.query('COMMIT');
      return { origin, siteId, pages: pages.length, chunks: chunks.length };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async loadKnowledge(origin = null) {
    const site = origin
      ? await this.pool.query('SELECT id, origin, crawled_at FROM sites WHERE origin = $1', [new URL(origin).origin])
      : await this.pool.query('SELECT id, origin, crawled_at FROM sites ORDER BY crawled_at DESC NULLS LAST LIMIT 1');
    if (site.rowCount === 0) return null;
    const { id, origin: siteOrigin, crawled_at: crawledAt } = site.rows[0];
    const src = await this.pool.query(
      'SELECT id, url, path, lang, title, h1, description, breadcrumbs, text, crawled_at FROM sources WHERE site_id = $1 ORDER BY lang, path',
      [id]
    );
    if (src.rowCount === 0) return null;
    const urlById = new Map(src.rows.map((r) => [r.id, r.url]));
    const ch = await this.pool.query(
      'SELECT c.id, c.source_id, c.ordinal, c.lang, c.heading, c.text, c.tokens FROM chunks c JOIN sources s ON s.id = c.source_id WHERE s.site_id = $1 ORDER BY c.source_id, c.ordinal',
      [id]
    );
    const pages = src.rows.map((r) => ({
      url: r.url,
      path: r.path,
      lang: r.lang,
      title: r.title || '',
      h1: r.h1 || '',
      description: r.description || '',
      breadcrumbs: Array.isArray(r.breadcrumbs) ? r.breadcrumbs : [],
      text: r.text || '',
      charCount: (r.text || '').length,
      crawledAt: r.crawled_at,
    }));
    const chunks = ch.rows.map((r) => ({
      id: r.id,
      pageUrl: urlById.get(r.source_id),
      lang: r.lang,
      ordinal: r.ordinal,
      heading: r.heading,
      text: r.text,
      tokens: r.tokens,
    }));
    return toKnowledge({ origin: siteOrigin, crawledAt: crawledAt?.toISOString?.() || crawledAt, pages, chunks });
  }

  async createConversation({ lang = null, channel = 'text', clientHash = null, userAgent = null, siteUrl = null } = {}) {
    const id = crypto.randomUUID();
    await this.pool.query(
      `INSERT INTO conversations (id, site_id, lang, channel, client_hash, user_agent)
       VALUES ($1, (SELECT id FROM sites WHERE origin = $2), $3, $4, $5, $6)`,
      [id, siteUrl ? new URL(siteUrl).origin : null, lang, channel, clientHash, userAgent ? String(userAgent).slice(0, 300) : null]
    );
    return id;
  }

  async getConversation(id) {
    if (!isConversationId(id)) return null;
    const r = await this.pool.query('SELECT * FROM conversations WHERE id = $1', [id]);
    return r.rows[0] ? { ...r.rows[0], clientHash: r.rows[0].client_hash } : null;
  }

  /** Списывает все счётчики одной транзакцией или ни одного. */
  async consumeCounters(items) {
    const over = items.find((i) => i.amount > i.limit);
    if (over) return { ok: false, key: over.key };
    // Одинаковый порядок ключей — параллельные запросы не блокируют друг друга взаимно.
    const sorted = [...items].sort((a, b) => (a.key < b.key ? -1 : 1));
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const i of sorted) {
        const r = await client.query(
          `INSERT INTO usage_counters AS c (key, value, expires_at) VALUES ($1, $2, $3)
           ON CONFLICT (key) DO UPDATE SET value = c.value + EXCLUDED.value
             WHERE c.value + EXCLUDED.value <= $4
           RETURNING value`,
          [i.key, i.amount, i.expiresAt, i.limit]
        );
        if (r.rowCount === 0) {
          await client.query('ROLLBACK');
          return { ok: false, key: i.key };
        }
      }
      await client.query('COMMIT');
      return { ok: true };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async adjustCounter({ key, delta, expiresAt }) {
    await this.pool.query(
      `INSERT INTO usage_counters AS c (key, value, expires_at) VALUES ($1, GREATEST(0, $2::bigint), $3)
       ON CONFLICT (key) DO UPDATE SET value = GREATEST(0, c.value + $2::bigint)`,
      [key, delta, expiresAt]
    );
  }

  /** Удаляет старые диалоги (сообщения — каскадом), записи журнала и истёкшие счётчики. */
  async purgeOld({ conversationDays = 90, journalDays = 365 } = {}) {
    const out = { conversations: 0, llmRequests: 0 };
    if (conversationDays > 0) {
      out.conversations = (
        await this.pool.query('DELETE FROM conversations WHERE updated_at < now() - make_interval(days => $1)', [conversationDays])
      ).rowCount;
    }
    if (journalDays > 0) {
      out.llmRequests = (
        await this.pool.query('DELETE FROM llm_requests WHERE created_at < now() - make_interval(days => $1)', [journalDays])
      ).rowCount;
    }
    await this.pool.query('DELETE FROM usage_counters WHERE expires_at < now()');
    return out;
  }

  async addMessage(conversationId, { role, content, meta = {} }) {
    const r = await this.pool.query(
      'INSERT INTO messages (conversation_id, role, content, meta) VALUES ($1,$2,$3,$4) RETURNING id',
      [conversationId, role, String(content || ''), JSON.stringify(meta || {})]
    );
    await this.pool.query('UPDATE conversations SET updated_at = now() WHERE id = $1', [conversationId]);
    return Number(r.rows[0].id);
  }

  async countMessages(conversationId) {
    const r = await this.pool.query('SELECT count(*)::int AS n FROM messages WHERE conversation_id = $1', [conversationId]);
    return r.rows[0].n;
  }

  async getMessages(conversationId, { limit = 10 } = {}) {
    const r = await this.pool.query(
      `SELECT id, role, content, meta, created_at FROM (
         SELECT * FROM messages WHERE conversation_id = $1 ORDER BY id DESC LIMIT $2
       ) t ORDER BY id ASC`,
      [conversationId, limit]
    );
    return r.rows.map((m) => ({ id: Number(m.id), role: m.role, content: m.content, meta: m.meta, createdAt: m.created_at }));
  }

  async logLlmRequest(e) {
    const r = await this.pool.query(
      `INSERT INTO llm_requests (conversation_id, message_id, provider, model, tier, input_tokens, output_tokens, cached_tokens,
         tokens_estimated, cost_usd, latency_ms, first_token_ms, ok, error, error_code, tool_calls)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
      [
        e.conversationId || null,
        e.messageId || null,
        e.provider || null,
        e.model || 'unknown',
        e.tier || null,
        e.inputTokens || 0,
        e.outputTokens || 0,
        e.cachedTokens || 0,
        Boolean(e.tokensEstimated),
        e.costUsd || 0,
        e.latencyMs ?? null,
        e.firstTokenMs ?? null,
        Boolean(e.ok),
        e.error ? String(e.error).slice(0, 1000) : null,
        e.errorCode || null,
        JSON.stringify(e.toolCalls || []),
      ]
    );
    return Number(r.rows[0].id);
  }

  async usageForDay(dayStr = null) {
    const { day, start, end } = parseDayArg(dayStr, this.utcOffsetHours);
    const r = await this.pool.query(
      `SELECT model, count(*)::int AS requests, sum(CASE WHEN ok THEN 0 ELSE 1 END)::int AS errors,
              coalesce(sum(input_tokens),0)::bigint AS input_tokens, coalesce(sum(output_tokens),0)::bigint AS output_tokens,
              coalesce(sum(cost_usd),0)::float AS cost_usd
         FROM llm_requests WHERE created_at >= $1 AND created_at < $2 GROUP BY model`,
      [start, end]
    );
    const c = await this.pool.query(
      'SELECT count(DISTINCT conversation_id)::int AS n FROM llm_requests WHERE created_at >= $1 AND created_at < $2',
      [start, end]
    );
    const u = emptyUsage(day);
    for (const row of r.rows) {
      const inp = Number(row.input_tokens);
      const out = Number(row.output_tokens);
      u.requests += row.requests;
      u.errors += row.errors;
      u.inputTokens += inp;
      u.outputTokens += out;
      u.costUsd += Number(row.cost_usd);
      u.byModel[row.model] = { requests: row.requests, inputTokens: inp, outputTokens: out, errors: row.errors };
    }
    u.totalTokens = u.inputTokens + u.outputTokens;
    u.conversations = c.rows[0].n;
    u.costUsd = Number(u.costUsd.toFixed(6));
    return u;
  }

  async getTranscript(conversationId) {
    const conversation = await this.getConversation(conversationId);
    if (!conversation) return null;
    const m = await this.pool.query('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY id', [conversationId]);
    const l = await this.pool.query('SELECT * FROM llm_requests WHERE conversation_id = $1 ORDER BY id', [conversationId]);
    return { conversation, messages: m.rows, llmRequests: l.rows };
  }
}

// ---------------------------------------------------------------------------

/** Применяет SQL-миграции из migrations/ по порядку имён; каждая — один раз. */
export async function runMigrations(pool, { dir = MIGRATIONS_DIR, log = () => {} } = {}) {
  await pool.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())'
  );
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  const applied = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
  const done = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await fs.readFile(path.join(dir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Блокировка: две копии сервиса не применят миграцию одновременно.
      await client.query('SELECT pg_advisory_xact_lock(4242001)');
      const again = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [file]);
      if (again.rowCount === 0) {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        done.push(file);
        log(`applied ${file}`);
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw new Error(`Migration ${file} failed: ${err.message}`);
    } finally {
      client.release();
    }
  }
  return done;
}

export async function createStore({ databaseUrl = '', utcOffsetHours = 4 } = {}) {
  if (!databaseUrl) {
    const s = new MemoryStore({ utcOffsetHours });
    await s.init();
    return s;
  }
  const s = new PgStore({ connectionString: databaseUrl, utcOffsetHours });
  await s.init();
  return s;
}
