import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, getPublicConfig } from './config.mjs';
import { crawlSite } from './crawler.mjs';
import { SiteKnowledgeBase, detectLanguage } from './rag.mjs';
import { ElevenLabsService } from './elevenlabs-service.mjs';
import { LeadStore } from './leads.mjs';
import { TtsTokenSigner, TtsDailyBudget, pickAllowed } from './tts-guard.mjs';
import { LeadGuard } from './lead-guard.mjs';
import { generateSalesReply } from './sales-dialogue.mjs';
import { VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { EMOTION_PROFILES, LANGUAGE_VOICE_PRESETS } from './voice-profile.mjs';
import { LlmClient } from './llm.mjs';
import { MemoryStore, createStore, isConversationId } from './store.mjs';
import { ChatService, ChatError, hashClient } from './chat-service.mjs';
import { t, normalizeLang, pickRequestLang } from './messages.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export class SlidingWindowLimiter {
  constructor(windowMs = 60_000) {
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  check(key, limit) {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const list = (this.hits.get(key) || []).filter((ts) => ts > cutoff);
    if (list.length >= limit) {
      const retryAfterSec = Math.max(1, Math.ceil((list[0] + this.windowMs - now) / 1000));
      this.hits.set(key, list);
      return { allowed: false, retryAfterSec, remaining: 0 };
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits.entries()) {
        if (!v.length || v[v.length - 1] <= cutoff) this.hits.delete(k);
      }
    }
    return { allowed: true, retryAfterSec: 0, remaining: Math.max(0, limit - list.length) };
  }
}

/**
 * IP клиента. За прокси (TRUST_PROXY=true) берём X-Real-IP или КРАЙНЕЕ ПРАВОЕ значение X-Forwarded-For —
 * его добавил наш прокси; левые значения клиент может подделать (CODE_REVIEW H4).
 */
export function getClientIp(req, trustProxy, clientIpHeader = '') {
  if (trustProxy) {
    if (clientIpHeader) {
      const v = req.headers[clientIpHeader];
      if (typeof v === 'string' && v.trim()) return v.split(',')[0].trim();
    }
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) {
      return realIp.trim();
    }
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const parts = xff.split(',').map((x) => x.trim()).filter(Boolean);
      if (parts.length) return parts[parts.length - 1];
    }
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isLoopback(req) {
  const a = String(req.socket?.remoteAddress || '');
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

async function readBodyBuffer(req, maxBytes) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Request body too large');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  const buf = await readBodyBuffer(req, maxBytes);
  const text = buf.toString('utf8').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error('Invalid JSON body');
    err.statusCode = 400;
    throw err;
  }
}

async function pipeReadableStream(webStream, res) {
  if (!webStream) {
    res.end();
    return;
  }
  if (typeof webStream.getReader === 'function') {
    const reader = webStream.getReader();
    // Клиент ушёл (barge-in) — прекращаем читать апстрим (CODE_REVIEW C1).
    const onClose = () => {
      if (!res.writableFinished) reader.cancel().catch(() => {});
    };
    res.on('close', onClose);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && !res.destroyed) res.write(Buffer.from(value));
      }
    } finally {
      res.off('close', onClose);
      try {
        reader.releaseLock();
      } catch {
        /* reader already released */
      }
      if (!res.destroyed) res.end();
    }
    return;
  }
  for await (const chunk of webStream) {
    res.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  res.end();
}

export function createAssistantApp({
  config,
  dataPath = path.join(__dirname, 'data', 'knowledge.json'),
  leadsPath = path.join(__dirname, 'data', 'leads.json'),
  agentStatePath = path.join(__dirname, 'data', 'agent-state.json'),
  publicDir = path.join(__dirname, 'public'),
  initialKnowledge = null,
  elevenlabsService = null,
  leadStore = null,
  store = null,
  llmClient = null,
  ttsSigner = null,
  leadGuard = null,
} = {}) {
  const cfg = config || loadConfig({ baseDir: __dirname });
  const db = store || new MemoryStore({ utcOffsetHours: cfg.usageUtcOffsetHours ?? 4 });
  const llm = llmClient || new LlmClient(cfg.llm || {});
  const limiter = new SlidingWindowLimiter(60_000);
  const startedAt = Date.now();

  const elService =
    elevenlabsService ||
    new ElevenLabsService({
      config: cfg,
      statePath: agentStatePath,
    });

  const leads =
    leadStore ||
    new LeadStore({
      filePath: leadsPath,
      webhookUrl: cfg.leadWebhookUrl,
      webhookSecret: cfg.leadWebhookSecret,
      dedupHours: cfg.leadDedupHours ?? 24,
    });
  // CODE_REVIEW M7: заявки, доставка которых прервалась перезапуском или временной ошибкой, досылаются.
  Promise.resolve(leads.retryPendingWebhooks?.())
    .then((n) => {
      if (n) console.log(`Lead webhook: retrying delivery of ${n} lead(s)`);
    })
    .catch((err) => console.error(`Lead webhook retry scan failed: ${err.message}`));
  // CODE_REVIEW H2: заявки только с leadToken от сервера, с лимитами на посетителя и диалог.
  const leadsGuard =
    leadGuard ||
    new LeadGuard({
      secret: cfg.leadTokenSecret,
      perClientPerDay: cfg.leadsPerClientPerDay ?? 5,
      perTokenMax: cfg.leadsPerConversation ?? 3,
      utcOffsetHours: cfg.usageUtcOffsetHours ?? 4,
    });

  let kb = initialKnowledge ? makeKb(initialKnowledge) : null;
  let crawlingPromise = null;
  let crawlTimer = null;

  // CODE_REVIEW H1: озвучивается только текст, который выдал сам сервер; голос и модель — из белого списка.
  const tts = ttsSigner || new TtsTokenSigner({ secret: cfg.ttsTokenSecret, ttlSec: cfg.ttsTokenTtlSec });
  const ttsBudget = new TtsDailyBudget({
    limitChars: cfg.dailyTtsCharLimit ?? 0,
    utcOffsetHours: cfg.usageUtcOffsetHours ?? 4,
  });
  const ttsAllowedVoices = cfg.ttsAllowedVoiceIds instanceof Set ? cfg.ttsAllowedVoiceIds : new Set();
  const ttsAllowedModels = cfg.ttsAllowedModels instanceof Set ? cfg.ttsAllowedModels : new Set();

  // CODE_REVIEW L3: ошибки для посетителя — на его языке; подробности (текст SDK и т. п.) — только в лог.
  function visitorLang(req, url, body = null) {
    return pickRequestLang(
      { lang: body?.lang || url.searchParams.get('lang') || req.headers['x-audio-lang'], acceptLanguage: req.headers['accept-language'] },
      normalizeLang(cfg.defaultLang)
    );
  }
  function sendVisitorError(req, res, status, key, lang, { code = key, vars = {}, headers = {}, detail = null } = {}) {
    if (detail) console.warn(`${req.method} ${req.url}: ${code}: ${detail}`);
    const text = t(key, lang, {
      phone: VERIFIED_COMPANY_CONTACTS.officePhone,
      email: VERIFIED_COMPANY_CONTACTS.salesEmail,
      ...vars,
    });
    return sendJson(req, res, status, { ok: false, error: text, code }, headers);
  }
  /** Ошибка сервиса голоса → статус и текст для посетителя. */
  function voiceFailure(err, fallbackKey) {
    if (err?.code === 'elevenlabs_timeout') return { status: 504, key: 'service_timeout' };
    if (err?.statusCode === 503) return { status: 503, key: 'voice_disabled' };
    if (err?.statusCode === 413) return { status: 413, key: 'audio_too_large' };
    return { status: err?.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 502, key: fallbackKey };
  }

  const chat = new ChatService({
    cfg,
    store: db,
    llm,
    getKb: () => kb,
    leadStore: leads,
    ttsSigner: tts,
    leadGuard: leadsGuard,
  });

  function makeKb(knowledge) {
    return new SiteKnowledgeBase(knowledge, {
      companyName: cfg.companyName,
      companyDescription: cfg.companyDescription,
      systemPromptExtra: cfg.systemPromptExtra,
      customIntentRules: cfg.intentRules,
      defaultLang: cfg.defaultLang,
    });
  }

  /** База знаний: из PostgreSQL (если подключён), иначе из data/knowledge.json. */
  async function loadKnowledgeFromDisk() {
    if (db.kind === 'postgres') {
      try {
        const fromDb = await db.loadKnowledge(cfg.publicSiteUrl);
        if (fromDb) {
          kb = makeKb(fromDb);
          return fromDb;
        }
      } catch (err) {
        console.warn(`Failed to load knowledge from database: ${err.message}`);
      }
    }
    try {
      const raw = await fs.readFile(dataPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (db.kind === 'postgres') {
        // База пустая, а снимок есть — переносим его в базу, чтобы источники и фрагменты жили в PostgreSQL.
        try {
          const saved = await db.saveKnowledge({ ...parsed, publicUrl: cfg.publicSiteUrl });
          console.log(`Imported knowledge.json into database: ${saved.pages} pages, ${saved.chunks} chunks.`);
        } catch (err) {
          console.warn(`Failed to import knowledge.json into database: ${err.message}`);
        }
      }
      kb = makeKb(parsed);
      return parsed;
    } catch {
      kb = null;
      return null;
    }
  }

  async function runCrawl() {
    if (crawlingPromise) return crawlingPromise;
    crawlingPromise = (async () => {
      const knowledge = await crawlSite({
        targetUrl: cfg.targetSiteUrl,
        publicUrl: cfg.publicSiteUrl,
        outputPath: dataPath,
        maxPages: cfg.crawlMaxPages,
        concurrency: cfg.crawlConcurrency,
        excludePaths: cfg.crawlExcludePaths,
        defaultLang: cfg.defaultLang,
      });
      // Страницы и фрагменты — в базу (sources/chunks); knowledge.json остаётся локальным снимком.
      try {
        const saved = await db.saveKnowledge(knowledge);
        knowledge.chunks = (await db.loadKnowledge(cfg.publicSiteUrl))?.chunks || knowledge.chunks;
        console.log(`Knowledge saved to ${db.kind}: ${saved.pages} pages, ${saved.chunks} chunks.`);
      } catch (err) {
        console.warn(`Failed to save knowledge to ${db.kind}: ${err.message}`);
      }
      kb = makeKb(knowledge);
      return knowledge;
    })().finally(() => {
      crawlingPromise = null;
    });
    return crawlingPromise;
  }

  function setCorsHeaders(req, res) {
    const origin = String(req.headers.origin || '').replace(/\/$/, '');
    if (cfg.allowedOrigins.includes('*')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    } else if (origin && cfg.allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token, X-Audio-Lang');
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }

  function sendJson(req, res, status, data, extraHeaders = {}) {
    setCorsHeaders(req, res);
    const body = JSON.stringify(data);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      ...extraHeaders,
    });
    res.end(body);
  }

  function hasAdminToken(req) {
    if (!cfg.adminToken) return false;
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(req.headers['x-admin-token'] || '').trim();
    return (bearer && safeEqual(bearer, cfg.adminToken)) || (headerToken && safeEqual(headerToken, cfg.adminToken));
  }

  /**
   * Админ-маршруты (CODE_REVIEW C3). Токен задан — нужен токен.
   * Токена нет — доступ только с этой же машины (127.0.0.1) и только вне рабочей среды.
   */
  function isAdmin(req) {
    if (cfg.adminToken) return Boolean(hasAdminToken(req));
    return cfg.appEnv !== 'production' && isLoopback(req) && !req.headers['x-forwarded-for'];
  }

  function checkAdminAuth(req, res) {
    if (isAdmin(req)) return true;
    sendJson(req, res, cfg.adminToken ? 401 : 403, {
      error: cfg.adminToken ? 'Unauthorized: valid ADMIN_TOKEN required' : 'Admin routes are disabled: ADMIN_TOKEN is not configured',
    });
    return false;
  }

  function getStatusPayload() {
    const k = kb?.knowledge;
    return {
      ready: Boolean(k && k.pageCount > 0),
      crawling: Boolean(crawlingPromise),
      pageCount: k?.pageCount || 0,
      byLang: k?.byLang || {},
      totalChars: k?.totalChars || 0,
      crawledAt: k?.crawledAt || null,
      durationMs: k?.durationMs || null,
      targetUrl: cfg.targetSiteUrl,
      publicUrl: cfg.publicSiteUrl,
      provider: 'elevenlabs',
      voiceId: elService.getEffectiveVoiceId(),
      ttsModel: elService.getEffectiveTtsModel(),
      sttModel: elService.getEffectiveSttModel(),
      hasApiKey: Boolean(cfg.elevenlabsApiKey),
      voiceReady: Boolean(cfg.voiceEnabled && cfg.elevenlabsApiKey),
      brandName: cfg.brandName,
      headerBrand: cfg.headerBrand,
      chunkCount: kb?.chunks?.length || 0,
      llm: llm.describe(),
      store: db.kind,
      appEnv: cfg.appEnv,
    };
  }

  async function serveStatic(req, res, filePath, contentType) {
    try {
      const data = await fs.readFile(filePath);
      setCorsHeaders(req, res);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': data.length,
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    } catch {
      sendJson(req, res, 404, { error: 'Not found' });
    }
  }

  /**
   * POST /api/chat
   * Тело: { message, conversation_id?, lang?, stream? }  (+ для администратора: engine, model — для eval).
   * Поток (Accept: text/event-stream или stream:true) — события meta, delta, action, done, error.
   * Иначе — один JSON со всем ответом.
   */
  async function handleChat(req, res, url) {
    const ip = getClientIp(req, cfg.trustProxy, cfg.clientIpHeader);
    let body = {};
    try {
      body = await readJsonBody(req);
    } catch (err) {
      return sendJson(req, res, err.statusCode || 400, { error: err.message, code: 'bad_request' });
    }
    const lang = normalizeLang(body.lang, cfg.defaultLang);
    const wantsStream =
      body.stream === true || String(req.headers.accept || '').includes('text/event-stream') || url.searchParams.get('stream') === '1';

    const admin = isAdmin(req);
    // Администратор (eval) не ограничивается лимитом по IP; дневной потолок расхода действует для всех.
    const rl = admin ? { allowed: true } : limiter.check(`chat:${ip}`, cfg.rateLimitChatRpm);
    if (!rl.allowed) {
      return sendJson(
        req,
        res,
        429,
        { error: t('rate_limited', lang, { sec: rl.retryAfterSec }), code: 'rate_limited', retryAfterSec: rl.retryAfterSec },
        { 'Retry-After': String(rl.retryAfterSec) }
      );
    }

    const overrides = admin
      ? {
          engine: body.engine === 'templates' ? 'templates' : undefined,
          model: typeof body.model === 'string' && body.model.trim() ? body.model.trim().slice(0, 100) : undefined,
        }
      : {};

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableFinished) controller.abort();
    };
    res.on('close', onClose);

    const params = {
      message: body.message,
      conversationId: body.conversation_id || body.conversationId || null,
      lang: body.lang || 'auto',
      clientHash: hashClient(ip, cfg.clientHashSalt),
      userAgent: req.headers['user-agent'] || null,
      overrides,
      signal: controller.signal,
    };

    if (!wantsStream) {
      try {
        const result = await chat.handle(params);
        return sendJson(req, res, 200, result);
      } catch (err) {
        if (err instanceof ChatError) {
          return sendJson(req, res, err.statusCode, { error: err.message, code: err.code, ...err.extra });
        }
        console.error(`[chat] ${err.stack || err.message}`);
        return sendJson(req, res, 500, { error: t('server_error', lang), code: 'server_error' });
      } finally {
        res.off('close', onClose);
      }
    }

    // --- Server-Sent Events ---
    setCorsHeaders(req, res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    const send = (event, data) => {
      if (res.destroyed || res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    const keepAlive = setInterval(() => {
      if (!res.destroyed) res.write(': ping\n\n');
    }, 15000);
    try {
      await chat.handle({ ...params, emit: send });
    } catch (err) {
      if (err instanceof ChatError) {
        send('error', { code: err.code, message: err.message, ...err.extra });
      } else {
        console.error(`[chat] ${err.stack || err.message}`);
        send('error', { code: 'server_error', message: t('server_error', lang) });
      }
    } finally {
      clearInterval(keepAlive);
      res.off('close', onClose);
      if (!res.destroyed) res.end();
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'OPTIONS') {
      setCorsHeaders(req, res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === 'GET' && url.pathname === '/') {
      return serveStatic(req, res, path.join(publicDir, 'index.html'), 'text/html; charset=utf-8');
    }

    if (req.method === 'GET' && url.pathname === '/widget.js') {
      return serveStatic(req, res, path.join(publicDir, 'widget.js'), 'application/javascript; charset=utf-8');
    }

    if (req.method === 'GET' && url.pathname === '/audio-engine.js') {
      return serveStatic(
        req,
        res,
        path.join(publicDir, 'audio-engine.js'),
        'application/javascript; charset=utf-8'
      );
    }

    if (req.method === 'GET' && url.pathname === '/elevenlabs-session.js') {
      return serveStatic(
        req,
        res,
        path.join(publicDir, 'elevenlabs-session.js'),
        'application/javascript; charset=utf-8'
      );
    }

    if (req.method === 'GET' && url.pathname === '/assets/flazer-logo.svg') {
      return serveStatic(
        req,
        res,
        path.join(publicDir, 'assets', 'flazer-logo.svg'),
        'image/svg+xml; charset=utf-8'
      );
    }

    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(req, res, 200, {
        ok: true,
        status: 'ok',
        provider: 'elevenlabs',
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/config') {
      return sendJson(req, res, 200, {
        ...getPublicConfig(cfg),
        presets: LANGUAGE_VOICE_PRESETS,
        emotions: EMOTION_PROFILES,
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/status') {
      return sendJson(req, res, 200, getStatusPayload());
    }

    if (req.method === 'GET' && url.pathname === '/api/catalog/search') {
      const q = String(url.searchParams.get('q') || '').trim();
      const langParam = String(url.searchParams.get('lang') || 'auto').toLowerCase();
      const intent = String(url.searchParams.get('intent') || '').toLowerCase();

      if (intent === 'contacts') {
        const lang = ['az', 'ru', 'en', 'tr'].includes(langParam) ? langParam : cfg.defaultLang;
        return sendJson(req, res, 200, {
          contacts: {
            companyName: VERIFIED_COMPANY_CONTACTS.companyName,
            address: VERIFIED_COMPANY_CONTACTS.address[lang] || VERIFIED_COMPANY_CONTACTS.address.ru,
            officePhone: VERIFIED_COMPANY_CONTACTS.officePhone,
            email: VERIFIED_COMPANY_CONTACTS.email,
            salesEmail: VERIFIED_COMPANY_CONTACTS.salesEmail,
            workingHours: VERIFIED_COMPANY_CONTACTS.workingHours[lang] || VERIFIED_COMPANY_CONTACTS.workingHours.ru,
          },
        });
      }

      if (!q) {
        return sendJson(req, res, 400, { error: 'Query parameter q is required' });
      }
      const lang = detectLanguage(q, langParam, cfg.defaultLang);
      const hits = kb ? kb.retrieve(q, lang, { topK: 6 }) : [];
      return sendJson(req, res, 200, {
        query: q,
        lang,
        results: hits.map(({ page, score }) => ({
          title: page.h1 || page.title,
          url: page.url,
          path: page.path,
          lang: page.lang,
          description: page.description || '',
          preview: (page.text || '').slice(0, 260),
          score: Number(score.toFixed(2)),
        })),
      });
    }

    // Проверка адреса для «открыть раздел» голосового агента: только страницы из базы знаний сайта.
    if (req.method === 'GET' && url.pathname === '/api/resolve-page') {
      let publicOrigin = null;
      try {
        publicOrigin = new URL(cfg.publicSiteUrl).origin;
      } catch {
        /* ignore */
      }
      const page = kb?.resolvePage(url.searchParams.get('url'), { publicOrigin }) || null;
      if (!page) return sendJson(req, res, 404, { ok: false, error: 'Page is not part of this site' });
      return sendJson(req, res, 200, { ok: true, url: page.url, title: page.h1 || page.title, lang: page.lang });
    }

    // Список голосов аккаунта ElevenLabs (включая клонированные) — только администратору.
    if (req.method === 'GET' && url.pathname === '/api/voices') {
      if (!checkAdminAuth(req, res)) return;
      try {
        const search = String(url.searchParams.get('search') || '').trim();
        const voices = await elService.listVoices({ search });
        return sendJson(req, res, 200, {
          defaultVoiceId: elService.getEffectiveVoiceId(),
          count: voices.length,
          voices,
        });
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { error: err.message || 'Failed to load voices' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/session') {
      const ip = getClientIp(req, cfg.trustProxy, cfg.clientIpHeader);
      const rl = limiter.check(`session:${ip}`, cfg.rateLimitChatRpm);
      if (!rl.allowed) {
        return sendVisitorError(req, res, 429, 'voice_rate_limited', visitorLang(req, url), {
          code: 'rate_limited',
          vars: { sec: rl.retryAfterSec },
          headers: { 'Retry-After': String(rl.retryAfterSec) },
        });
      }
      let body = null;
      try {
        body = await readJsonBody(req);
        const lang = String(body.lang || cfg.defaultLang || 'ru').toLowerCase();
        const session = await elService.createSession({ lang });
        if (session?.greeting) session.greetingTtsToken = tts.sign(session.greeting);
        if (session) session.leadToken = leadsGuard.issueForSession();
        return sendJson(req, res, 200, session);
      } catch (err) {
        const f = voiceFailure(err, 'voice_session_failed');
        return sendVisitorError(req, res, f.status, f.key, visitorLang(req, url, body), { detail: err.message });
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/pages') {
      if (!checkAdminAuth(req, res)) return;
      const langFilter = url.searchParams.get('lang');
      const pages = (kb?.pages || [])
        .filter((p) => !langFilter || langFilter === 'all' || p.lang === langFilter)
        .map((p) => ({
          url: p.url,
          path: p.path,
          lang: p.lang,
          title: p.title,
          h1: p.h1,
          charCount: p.charCount,
          preview: (p.text || '').slice(0, 220),
        }));
      return sendJson(req, res, 200, { count: pages.length, pages });
    }

    if (req.method === 'GET' && url.pathname === '/api/leads') {
      if (!checkAdminAuth(req, res)) return;
      try {
        let items = await leads.list();
        // ?webhook=failed|pending|delivered — заявки по статусу доставки вебхука
        const webhookStatus = url.searchParams.get('webhook');
        if (webhookStatus) items = items.filter((l) => l?.webhook?.status === webhookStatus);
        return sendJson(req, res, 200, { count: items.length, leads: items });
      } catch (err) {
        console.error(`GET /api/leads failed: ${err.message}`);
        return sendJson(req, res, 500, { error: 'Leads file is unreadable; see server log' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/leads') {
      const ip = getClientIp(req, cfg.trustProxy, cfg.clientIpHeader);
      const rl = limiter.check(`leads:${ip}`, cfg.rateLimitLeadsRpm || 3);
      if (!rl.allowed) {
        return sendVisitorError(req, res, 429, 'lead_rate_limited', visitorLang(req, url), {
          code: 'rate_limited',
          vars: { sec: rl.retryAfterSec },
          headers: { 'Retry-After': String(rl.retryAfterSec) },
        });
      }
      let body = null;
      try {
        body = await readJsonBody(req);
        // CODE_REVIEW H2: заявка — только из диалога или голосовой сессии, которые выдал сервер.
        const token = leadsGuard.verify(body.leadToken || req.headers['x-lead-token']);
        if (!token.ok) {
          return sendVisitorError(req, res, 403, 'lead_token_invalid', visitorLang(req, url, body), {
            code: token.reason === 'expired' ? 'lead_token_expired' : 'lead_token_invalid',
          });
        }
        const clientKey = hashClient(ip, cfg.clientHashSalt);
        const allowed = leadsGuard.check({ clientKey, ref: token.ref });
        if (!allowed.ok) {
          return sendVisitorError(req, res, 429, 'lead_limit', visitorLang(req, url, body), { code: allowed.code });
        }
        // Переписку для менеджера берём из базы сервера, присланную клиентом — игнорируем.
        const trusted = { source: token.ref.startsWith('conv:') ? 'chat-tool' : 'voice' };
        if (token.ref.startsWith('conv:')) {
          const conversationId = token.ref.slice(5);
          trusted.conversationId = conversationId;
          const messages = await db.getMessages(conversationId, { limit: 20 }).catch(() => []);
          trusted.transcript = messages.map((m) => ({ role: m.role, content: m.content }));
        }
        const lead = await leads.create(body, trusted);
        if (lead.duplicate) return sendJson(req, res, 200, { ok: true, duplicate: true, lead });
        leadsGuard.record({ clientKey, ref: token.ref });
        return sendJson(req, res, 201, { ok: true, lead });
      } catch (err) {
        const lang = visitorLang(req, url, body);
        if (err.code === 'lead_contact_required' || err.code === 'lead_contact_invalid') {
          return sendVisitorError(req, res, 400, err.code, lang);
        }
        if (err.statusCode === 400) return sendVisitorError(req, res, 400, 'lead_failed', lang, { code: 'bad_request', detail: err.message });
        console.error(`POST /api/leads failed: ${err.message}`);
        return sendVisitorError(req, res, 500, 'lead_failed', lang);
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/crawl') {
      if (!checkAdminAuth(req, res)) return;
      try {
        const k = await runCrawl();
        return sendJson(req, res, 200, {
          ok: true,
          pageCount: k.pageCount,
          byLang: k.byLang,
          totalChars: k.totalChars,
          durationMs: k.durationMs,
          crawledAt: k.crawledAt,
          errors: k.errors,
        });
      } catch (err) {
        return sendJson(req, res, 500, { ok: false, error: err.message });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/agent/sync') {
      if (!checkAdminAuth(req, res)) return;
      // Агент общий для всех сред: база со ссылками на localhost (копия сайта) в него не уходит.
      const localHosts = [...new Set((kb?.knowledge?.pages || []).map((p) => { try { return new URL(p.url).host; } catch { return ''; } }))]
        .filter((h) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(h));
      if (localHosts.length && url.searchParams.get('allowLocal') !== '1') {
        return sendJson(req, res, 409, {
          ok: false,
          code: 'local_knowledge',
          error: `Knowledge base links to ${localHosts.join(', ')}; the agent is shared by all environments. Run: npm run sync-agent -- --site https://flazer.az`,
        });
      }
      try {
        const result = await elService.syncAgent({ crawledKnowledge: kb?.knowledge || null });
        // Нехватка прав ключа — штатный ответ с подсказкой (ok: false), а не ошибка сервера.
        return sendJson(req, res, 200, result);
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { ok: false, error: err.message || 'Agent sync failed' });
      }
    }

    if (req.method === 'POST' && (url.pathname === '/api/tts' || url.pathname === '/api/qa/preview')) {
      const isPreview = url.pathname === '/api/qa/preview';
      if (isPreview && !checkAdminAuth(req, res)) return;
      if (!cfg.voiceEnabled) {
        return sendVisitorError(req, res, 403, 'voice_disabled', visitorLang(req, url));
      }
      const ip = getClientIp(req, cfg.trustProxy, cfg.clientIpHeader);
      const rl = limiter.check(`tts:${ip}`, cfg.rateLimitTtsRpm || 30);
      if (!rl.allowed) {
        return sendVisitorError(req, res, 429, 'voice_rate_limited', visitorLang(req, url), {
          code: 'rate_limited',
          vars: { sec: rl.retryAfterSec },
          headers: { 'Retry-After': String(rl.retryAfterSec) },
        });
      }

      let body = null;
      try {
        body = await readJsonBody(req);
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        if (!text || text.length > 2500) {
          return sendVisitorError(req, res, 400, 'tts_failed', visitorLang(req, url, body), {
            code: text ? 'text_too_long' : 'text_required',
          });
        }

        // Публичный /api/tts: только текст с подписью сервера, голос и модель — из белого списка.
        // Админский /api/qa/preview (прослушивание голосов) — любой текст и голос.
        let skipNormalization = Boolean(body.skipNormalization);
        let voiceId = typeof body.voiceId === 'string' ? body.voiceId : '';
        let modelId = typeof body.modelId === 'string' ? body.modelId : '';
        if (!isPreview) {
          const check = tts.verify(body.ttsToken, text);
          if (!check.ok) {
            return sendVisitorError(req, res, 403, 'tts_not_allowed', visitorLang(req, url, body), {
              code: check.reason === 'expired' ? 'tts_token_expired' : 'tts_token_invalid',
            });
          }
          skipNormalization = check.skipNormalization;
          voiceId = pickAllowed(voiceId, ttsAllowedVoices, '');
          modelId = pickAllowed(modelId, ttsAllowedModels, '');
          if (!ttsBudget.take(text.length)) {
            console.warn(`TTS daily limit reached (${cfg.dailyTtsCharLimit} chars)`);
            return sendVisitorError(req, res, 429, 'tts_budget_exceeded', visitorLang(req, url, body));
          }
        }

        const synth = await elService.synthesizeSpeech({
          text,
          emotion: typeof body.emotion === 'string' ? body.emotion : 'warm',
          lang: typeof body.lang === 'string' ? body.lang : cfg.defaultLang,
          voiceId,
          modelId,
          speed: body.speed,
          stability: isPreview ? body.stability : undefined,
          similarityBoost: isPreview ? body.similarityBoost : undefined,
          style: isPreview ? body.style : undefined,
          skipNormalization,
        });

        setCorsHeaders(req, res);
        res.writeHead(200, {
          'Content-Type': synth.contentType,
          'Cache-Control': 'no-store',
          'X-Flazer-Emotion': synth.emotion,
          'X-Flazer-Voice-Id': synth.voiceId,
          'X-Flazer-Model-Id': synth.modelId,
        });
        await pipeReadableStream(synth.stream, res);
        return;
      } catch (err) {
        // Стрим уже начат — заголовки отправлены, второй writeHead уронил бы процесс (CODE_REVIEW C1).
        if (res.headersSent) {
          res.destroy(err);
          return;
        }
        const f = voiceFailure(err, 'tts_failed');
        return sendVisitorError(req, res, f.status, f.key, visitorLang(req, url, body), { detail: err.message });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/transcribe') {
      if (!cfg.voiceEnabled) {
        return sendVisitorError(req, res, 403, 'voice_disabled', visitorLang(req, url));
      }
      const ip = getClientIp(req, cfg.trustProxy, cfg.clientIpHeader);
      const rl = limiter.check(`stt:${ip}`, cfg.rateLimitSttRpm);
      if (!rl.allowed) {
        return sendVisitorError(req, res, 429, 'voice_rate_limited', visitorLang(req, url), {
          code: 'rate_limited',
          vars: { sec: rl.retryAfterSec },
          headers: { 'Retry-After': String(rl.retryAfterSec) },
        });
      }

      let sttLang = visitorLang(req, url);
      try {
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        let audioBuffer;
        let mimeType = 'audio/webm';
        let langHint = (url.searchParams.get('lang') || String(req.headers['x-audio-lang'] || '')).toLowerCase();

        if (contentType.includes('application/json')) {
          const body = await readJsonBody(req, Math.ceil(MAX_AUDIO_BYTES * 1.45));
          const b64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
          if (typeof body.lang === 'string') sttLang = pickRequestLang({ lang: body.lang }, sttLang);
          if (!b64) {
            return sendVisitorError(req, res, 400, 'audio_required', sttLang);
          }
          const cleaned = b64.replace(/^data:[^;]+;base64,/, '');
          audioBuffer = Buffer.from(cleaned, 'base64');
          mimeType = body.mimeType || 'audio/webm';
          if (typeof body.lang === 'string' && body.lang) {
            langHint = body.lang.toLowerCase();
          }
        } else {
          audioBuffer = await readBodyBuffer(req, MAX_AUDIO_BYTES);
          mimeType = contentType || 'audio/webm';
        }

        if (!audioBuffer || audioBuffer.length < 128) {
          return sendVisitorError(req, res, 400, 'audio_too_short', sttLang);
        }
        if (audioBuffer.length > MAX_AUDIO_BYTES) {
          return sendVisitorError(req, res, 413, 'audio_too_large', sttLang);
        }

        const result = await elService.transcribeAudio(audioBuffer, mimeType, langHint === 'auto' ? '' : langHint);
        return sendJson(req, res, 200, result);
      } catch (err) {
        const f = voiceFailure(err, 'transcribe_failed');
        return sendVisitorError(req, res, f.status, f.key, sttLang, { detail: err.message });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      return handleChat(req, res, url);
    }

    // Проверка после развёртывания: какой IP сервер считает IP посетителя и какие заголовки пришли от прокси.
    // Лимиты считаются по этому IP; если он одинаков у всех посетителей или подделывается — поправьте
    // TRUST_PROXY / CLIENT_IP_HEADER.
    if (req.method === 'GET' && url.pathname === '/api/admin/client-ip') {
      if (!checkAdminAuth(req, res)) return;
      const h = (name) => (typeof req.headers[name] === 'string' ? req.headers[name] : null);
      return sendJson(req, res, 200, {
        resolvedIp: getClientIp(req, cfg.trustProxy, cfg.clientIpHeader),
        trustProxy: cfg.trustProxy,
        clientIpHeader: cfg.clientIpHeader || null,
        socket: req.socket?.remoteAddress || null,
        headers: {
          'x-forwarded-for': h('x-forwarded-for'),
          'x-real-ip': h('x-real-ip'),
          'true-client-ip': h('true-client-ip'),
          'cf-connecting-ip': h('cf-connecting-ip'),
        },
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/usage') {
      if (!checkAdminAuth(req, res)) return;
      try {
        const usage = await db.usageForDay(url.searchParams.get('day') || null);
        return sendJson(req, res, 200, {
          ...usage,
          limits: { dailyTokenLimit: cfg.dailyTokenLimit || null, dailyBudgetUsd: cfg.dailyBudgetUsd || null },
          store: db.kind,
        });
      } catch (err) {
        return sendJson(req, res, 500, { error: err.message });
      }
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/admin/conversations/')) {
      if (!checkAdminAuth(req, res)) return;
      const id = decodeURIComponent(url.pathname.slice('/api/admin/conversations/'.length));
      if (!isConversationId(id)) return sendJson(req, res, 400, { error: 'Invalid conversation id' });
      const transcript = await db.getTranscript(id);
      if (!transcript) return sendJson(req, res, 404, { error: 'Conversation not found' });
      return sendJson(req, res, 200, transcript);
    }

    sendJson(req, res, 404, { error: 'Route not found' });
  });

  function startAutoCrawlSchedule() {
    if (cfg.autoCrawlIntervalHours > 0 && !crawlTimer) {
      const ms = cfg.autoCrawlIntervalHours * 3600 * 1000;
      crawlTimer = setInterval(() => {
        runCrawl().catch((err) => console.warn(`Scheduled crawl failed: ${err.message}`));
      }, ms);
      crawlTimer.unref();
    }
  }

  function stopAutoCrawlSchedule() {
    if (crawlTimer) {
      clearInterval(crawlTimer);
      crawlTimer = null;
    }
  }

  return {
    server,
    config: cfg,
    elevenlabs: elService,
    leads,
    store: db,
    llm,
    chat,
    loadKnowledgeFromDisk,
    runCrawl,
    getStatusPayload,
    startAutoCrawlSchedule,
    stopAutoCrawlSchedule,
  };
}

async function start() {
  const cfg = loadConfig({ baseDir: __dirname });

  // Рабочая среда без ADMIN_TOKEN не запускается: иначе заявки и журнал были бы открыты (задача 11).
  if (cfg.appEnv === 'production' && !cfg.adminToken) {
    console.error('APP_ENV=production requires ADMIN_TOKEN. Refusing to start.');
    process.exit(1);
  }
  if (cfg.appEnv === 'production' && !cfg.databaseUrl) {
    console.warn('APP_ENV=production without DATABASE_URL: dialogues and the LLM journal are kept in memory only.');
  }

  process.on('unhandledRejection', (reason) => {
    console.error(`[unhandledRejection] ${reason?.stack || reason}`);
  });

  let store;
  try {
    store = await createStore({ databaseUrl: cfg.databaseUrl, utcOffsetHours: cfg.usageUtcOffsetHours });
  } catch (err) {
    console.error(`Database connection failed: ${err.message}`);
    process.exit(1);
  }
  const app = createAssistantApp({ config: cfg, store });

  const existing = await app.loadKnowledgeFromDisk();
  if (existing) {
    console.log(
      `Loaded cached knowledge base: ${existing.pageCount} pages (${JSON.stringify(existing.byLang)}) from ${existing.crawledAt}`
    );
  } else if (cfg.autoCrawlOnStart) {
    // Первая индексация идёт в фоне уже после открытия порта: хостинг (Render и т. п.) ждёт порт
    // ограниченное время, а обход сайта может занять минуту. Пока её нет, отвечают шаблоны.
    console.log(`No cached knowledge base yet. Crawling ${cfg.targetSiteUrl} in the background ...`);
    app
      .runCrawl()
      .then((k) => console.log(`Initial crawl complete: ${k.pageCount} pages in ${k.durationMs}ms.`))
      .catch((err) => console.warn(`Initial crawl failed (${err.message}). You can trigger POST /api/crawl later.`));
  }

  app.startAutoCrawlSchedule();

  app.server.listen(cfg.port, cfg.host, () => {
    console.log(`${cfg.headerBrand} AI running at http://${cfg.host}:${cfg.port}`);
    console.log(`Target site for crawling: ${cfg.targetSiteUrl} (links -> ${cfg.publicSiteUrl})`);
    console.log(
      `ElevenLabs: key=${cfg.elevenlabsApiKey ? 'OK' : 'MISSING'} | voice=${cfg.elevenlabsVoiceId} | TTS=${cfg.elevenlabsTtsModel} | STT=${cfg.elevenlabsSttModel}`
    );
    const l = app.llm.describe();
    console.log(
      `Text LLM: ${l.enabled ? `${l.provider} fast=${l.modelFast} strong=${l.modelStrong}${l.modelFallback ? ` fallback=${l.modelFallback}` : ''}` : 'NOT CONFIGURED (templates only)'} | store=${store.kind} | env=${cfg.appEnv}`
    );
  });

  const shutdown = (sig) => {
    console.log(`Received ${sig}, shutting down gracefully...`);
    app.stopAutoCrawlSchedule();
    app.server.close(() => {
      store
        .close()
        .catch(() => {})
        .finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start();
}
