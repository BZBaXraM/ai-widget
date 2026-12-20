import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, getPublicConfig } from './config.mjs';
import { crawlSite } from './crawler.mjs';
import { SiteKnowledgeBase, detectLanguage } from './rag.mjs';
import { ElevenLabsService } from './elevenlabs-service.mjs';
import { LeadStore } from './leads.mjs';
import { generateSalesReply } from './sales-dialogue.mjs';
import { VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { EMOTION_PROFILES, LANGUAGE_VOICE_PRESETS } from './voice-profile.mjs';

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

function getClientIp(req, trustProxy) {
  if (trustProxy) {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      return xff.split(',')[0].trim();
    }
    const realIp = req.headers['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) {
      return realIp.trim();
    }
  }
  return req.socket?.remoteAddress || 'unknown';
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
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(Buffer.from(value));
      }
    } finally {
      reader.releaseLock();
      res.end();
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
} = {}) {
  const cfg = config || loadConfig({ baseDir: __dirname });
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
    });

  let kb = initialKnowledge ? makeKb(initialKnowledge) : null;
  let crawlingPromise = null;
  let crawlTimer = null;

  function makeKb(knowledge) {
    return new SiteKnowledgeBase(knowledge, {
      companyName: cfg.companyName,
      companyDescription: cfg.companyDescription,
      systemPromptExtra: cfg.systemPromptExtra,
      customIntentRules: cfg.intentRules,
      defaultLang: cfg.defaultLang,
    });
  }

  async function loadKnowledgeFromDisk() {
    try {
      const raw = await fs.readFile(dataPath, 'utf8');
      const parsed = JSON.parse(raw);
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

  function checkAdminAuth(req, res) {
    if (!cfg.adminToken) return true;
    const authHeader = String(req.headers.authorization || '');
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = String(req.headers['x-admin-token'] || '').trim();
    if (bearer === cfg.adminToken || headerToken === cfg.adminToken) {
      return true;
    }
    sendJson(req, res, 401, { error: 'Unauthorized: valid ADMIN_TOKEN required' });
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

    if (req.method === 'GET' && url.pathname === '/api/voices') {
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
      const ip = getClientIp(req, cfg.trustProxy);
      const rl = limiter.check(`session:${ip}`, cfg.rateLimitChatRpm);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: 'Too many session requests. Please wait a moment.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }
      try {
        const body = await readJsonBody(req);
        const lang = String(body.lang || cfg.defaultLang || 'ru').toLowerCase();
        const session = await elService.createSession({ lang });
        return sendJson(req, res, 200, session);
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { error: err.message || 'Failed to initialize voice session' });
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
      const items = await leads.list();
      return sendJson(req, res, 200, { count: items.length, leads: items });
    }

    if (req.method === 'POST' && url.pathname === '/api/leads') {
      const ip = getClientIp(req, cfg.trustProxy);
      const rl = limiter.check(`leads:${ip}`, cfg.rateLimitChatRpm);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: 'Too many lead submissions. Please wait a moment.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }
      try {
        const body = await readJsonBody(req);
        const lead = await leads.create(body);
        return sendJson(req, res, 201, { ok: true, lead });
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { ok: false, error: err.message || 'Failed to save lead' });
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
      try {
        const result = await elService.syncAgent({ crawledKnowledge: kb?.knowledge || null });
        return sendJson(req, res, result.ok ? 200 : 200, result);
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { ok: false, error: err.message || 'Agent sync failed' });
      }
    }

    if (req.method === 'POST' && (url.pathname === '/api/tts' || url.pathname === '/api/qa/preview')) {
      if (url.pathname === '/api/qa/preview' && !checkAdminAuth(req, res)) return;
      if (!cfg.voiceEnabled) {
        return sendJson(req, res, 403, { error: 'Voice synthesis is disabled' });
      }
      const ip = getClientIp(req, cfg.trustProxy);
      const rl = limiter.check(`tts:${ip}`, Math.max(cfg.rateLimitChatRpm, 30));
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: 'Too many voice synthesis requests. Please wait a moment.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }

      try {
        const body = await readJsonBody(req);
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        if (!text) {
          return sendJson(req, res, 400, { error: 'text is required' });
        }
        if (text.length > 2500) {
          return sendJson(req, res, 400, { error: 'text exceeds 2500 characters' });
        }

        const synth = await elService.synthesizeSpeech({
          text,
          emotion: typeof body.emotion === 'string' ? body.emotion : 'warm',
          lang: typeof body.lang === 'string' ? body.lang : cfg.defaultLang,
          voiceId: typeof body.voiceId === 'string' ? body.voiceId : '',
          modelId: typeof body.modelId === 'string' ? body.modelId : '',
          speed: body.speed,
          stability: body.stability,
          similarityBoost: body.similarityBoost,
          style: body.style,
          skipNormalization: Boolean(body.skipNormalization),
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
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { error: err.message || 'Voice synthesis failed' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/transcribe') {
      if (!cfg.voiceEnabled) {
        return sendJson(req, res, 403, { error: 'Voice transcription is disabled' });
      }
      const ip = getClientIp(req, cfg.trustProxy);
      const rl = limiter.check(`stt:${ip}`, cfg.rateLimitSttRpm);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: 'Too many voice requests. Please wait a moment.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }

      try {
        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        let audioBuffer;
        let mimeType = 'audio/webm';
        let langHint = (url.searchParams.get('lang') || String(req.headers['x-audio-lang'] || '')).toLowerCase();

        if (contentType.includes('application/json')) {
          const body = await readJsonBody(req, Math.ceil(MAX_AUDIO_BYTES * 1.45));
          const b64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
          if (!b64) {
            return sendJson(req, res, 400, { error: 'audioBase64 is required' });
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
          return sendJson(req, res, 400, { error: 'Audio recording is too short or empty' });
        }
        if (audioBuffer.length > MAX_AUDIO_BYTES) {
          return sendJson(req, res, 413, { error: 'Audio file exceeds 10 MB limit' });
        }

        const result = await elService.transcribeAudio(audioBuffer, mimeType, langHint === 'auto' ? '' : langHint);
        return sendJson(req, res, 200, result);
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { error: err.message || 'Transcription failed' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      const ip = getClientIp(req, cfg.trustProxy);
      const rl = limiter.check(`chat:${ip}`, cfg.rateLimitChatRpm);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: 'Too many requests. Please slow down.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }

      try {
        const body = await readJsonBody(req);
        const message = typeof body.message === 'string' ? body.message.trim() : '';
        if (!message) {
          return sendJson(req, res, 400, { error: 'Пустой вопрос' });
        }
        if (message.length > 2000) {
          return sendJson(req, res, 400, { error: 'Слишком длинный вопрос (макс. 2000 символов)' });
        }

        const history = Array.isArray(body.history) ? body.history : [];
        const result = await generateSalesReply({
          message,
          history,
          preferredLang: body.lang || 'auto',
          defaultLang: cfg.defaultLang,
          kb,
          leadStore: leads,
          ttsModel: elService.getEffectiveTtsModel(),
        });

        return sendJson(req, res, 200, result);
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { error: err.message || 'Internal error' });
      }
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
    loadKnowledgeFromDisk,
    runCrawl,
    getStatusPayload,
    startAutoCrawlSchedule,
    stopAutoCrawlSchedule,
  };
}

async function start() {
  const cfg = loadConfig({ baseDir: __dirname });
  const app = createAssistantApp({ config: cfg });

  const existing = await app.loadKnowledgeFromDisk();
  if (existing) {
    console.log(
      `Loaded cached knowledge base: ${existing.pageCount} pages (${JSON.stringify(existing.byLang)}) from ${existing.crawledAt}`
    );
  } else if (cfg.autoCrawlOnStart) {
    console.log(`No cached knowledge base yet. Crawling ${cfg.targetSiteUrl} ...`);
    try {
      const k = await app.runCrawl();
      console.log(`Initial crawl complete: ${k.pageCount} pages in ${k.durationMs}ms.`);
    } catch (err) {
      console.warn(`Initial crawl failed (${err.message}). You can trigger POST /api/crawl later.`);
    }
  }

  app.startAutoCrawlSchedule();

  app.server.listen(cfg.port, cfg.host, () => {
    console.log(`${cfg.headerBrand} AI running at http://${cfg.host}:${cfg.port}`);
    console.log(`Target site for crawling: ${cfg.targetSiteUrl} (links -> ${cfg.publicSiteUrl})`);
    console.log(
      `ElevenLabs: key=${cfg.elevenlabsApiKey ? 'OK' : 'MISSING'} | voice=${cfg.elevenlabsVoiceId} | TTS=${cfg.elevenlabsTtsModel} | STT=${cfg.elevenlabsSttModel}`
    );
  });

  const shutdown = (sig) => {
    console.log(`Received ${sig}, shutting down gracefully...`);
    app.stopAutoCrawlSchedule();
    app.server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  start();
}
