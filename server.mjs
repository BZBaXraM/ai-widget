import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, getPublicConfig, hasNeuralTtsConfigured } from './config.mjs';
import { crawlSite } from './crawler.mjs';
import { SiteKnowledgeBase, detectLanguage } from './rag.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_TTS_TEXT_CHARS = 2500;
const TTS_CACHE_MAX_ITEMS = 32;
const TTS_CACHE_MAX_BYTES = 20 * 1024 * 1024;

export function stripMarkdownForSpeech(md) {
  return String(md || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>|]/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const MIME_TO_EXT = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/flac': 'flac',
};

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

function normalizeMime(rawMime) {
  const base = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (MIME_TO_EXT[base]) return base;
  return 'audio/webm';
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

export function createAssistantApp({
  config,
  dataPath = path.join(__dirname, 'data', 'knowledge.json'),
  publicDir = path.join(__dirname, 'public'),
  initialKnowledge = null,
  fetchImpl = fetch,
} = {}) {
  const cfg = config || loadConfig({ baseDir: __dirname });
  const limiter = new SlidingWindowLimiter(60_000);
  const ttsCache = new Map(); // key -> { buf, engine, lang }
  let ttsCacheBytes = 0;
  const startedAt = Date.now();

  function ttsCacheGet(key) {
    const entry = ttsCache.get(key);
    if (!entry) return null;
    ttsCache.delete(key);
    ttsCache.set(key, entry);
    return entry;
  }

  function ttsCacheSet(key, entry) {
    if (entry.buf.length > TTS_CACHE_MAX_BYTES / 2) return;
    if (ttsCache.has(key)) {
      ttsCacheBytes -= ttsCache.get(key).buf.length;
      ttsCache.delete(key);
    }
    ttsCache.set(key, entry);
    ttsCacheBytes += entry.buf.length;
    while (ttsCache.size > TTS_CACHE_MAX_ITEMS || ttsCacheBytes > TTS_CACHE_MAX_BYTES) {
      const oldestKey = ttsCache.keys().next().value;
      const oldest = ttsCache.get(oldestKey);
      ttsCache.delete(oldestKey);
      ttsCacheBytes -= oldest ? oldest.buf.length : 0;
    }
  }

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

  async function callGroqChatWithModel(apiKey, model, messages) {
    const payload = {
      model,
      messages,
      temperature: 0.25,
      max_completion_tokens: 2048,
    };
    if (model.startsWith('openai/gpt-oss')) {
      payload.reasoning_effort = 'low';
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 40_000);
    try {
      const res = await fetchImpl(GROQ_CHAT_URL, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  async function callGroqChat(messages) {
    const apiKey = cfg.groqApiKey;
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is not configured in .env');
    }

    let res = await callGroqChatWithModel(apiKey, cfg.groqModel, messages);
    if (!res.ok && res.status === 429 && cfg.groqFallbackModel && cfg.groqFallbackModel !== cfg.groqModel) {
      res = await callGroqChatWithModel(apiKey, cfg.groqFallbackModel, messages);
    }
    if (!res.ok) {
      const msg = res.data?.error?.message || `Groq API HTTP ${res.status}`;
      throw new Error(msg);
    }

    let reply = res.data?.choices?.[0]?.message?.content || '';
    reply = reply.replace(/<think>[\s\S]*?<\/think>\s*/gi, '').trim();
    return {
      reply,
      model: res.data.model || cfg.groqModel,
      usage: res.data.usage || null,
    };
  }

  async function callGroqTranscribe(audioBuffer, mimeType, langHint) {
    const apiKey = cfg.groqApiKey;
    if (!apiKey) {
      throw new Error('GROQ_API_KEY is not configured in .env');
    }

    const cleanMime = normalizeMime(mimeType);
    const ext = MIME_TO_EXT[cleanMime] || 'webm';
    const form = new FormData();
    form.append('file', new Blob([audioBuffer], { type: cleanMime }), `voice.${ext}`);
    form.append('model', cfg.groqSttModel);
    form.append('response_format', 'verbose_json');
    form.append('temperature', '0');
    if (langHint && ['ru', 'az', 'en', 'tr'].includes(langHint)) {
      form.append('language', langHint);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const res = await fetchImpl(GROQ_STT_URL, {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error?.message || `Groq Whisper HTTP ${res.status}`;
        throw new Error(msg);
      }
      return {
        text: String(data.text || '').trim(),
        language: data.language || langHint || null,
        duration: typeof data.duration === 'number' ? Number(data.duration.toFixed(2)) : null,
        model: cfg.groqSttModel,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function callNeuralTts(text, lang) {
    const langOverride = cfg.ttsLangUrls?.[lang] || '';
    const baseUrl = langOverride || cfg.ttsServiceUrl || '';
    if (!baseUrl) {
      const err = new Error('Neural TTS service is not configured');
      err.statusCode = 503;
      throw err;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), cfg.ttsTimeoutMs || 60_000);
    try {
      let res;
      let defaultEngine = lang === 'az'
        ? 'inflect-micro-v2-az'
        : lang === 'en'
          ? 'kokoro-82m-en'
          : lang === 'tr'
            ? 'piper-tr'
            : 'silero-v3_1-ru';

      // Direct compatibility with standalone zxcq544/russian_text_to_speech GET /get_audio_file
      if (lang === 'ru' && /\/get_audio_file$/i.test(baseUrl)) {
        const u = new URL(baseUrl);
        u.searchParams.set('words', text);
        u.searchParams.set('speaker', cfg.ttsVoices?.ruSpeaker || 'xenia');
        u.searchParams.set('sample_rate', String(cfg.ttsVoices?.ruSampleRate || 24000));
        res = await fetchImpl(u.toString(), { method: 'GET', signal: ctrl.signal });
      } else {
        const endpoint = /\/synthesize$/i.test(baseUrl) ? baseUrl : `${baseUrl}/synthesize`;
        const payload = { text, lang };
        if (lang === 'az') payload.speed = cfg.ttsVoices?.azSpeed || 1.0;
        if (lang === 'en') {
          payload.speaker = cfg.ttsVoices?.enVoice || 'af_heart';
          payload.speed = cfg.ttsVoices?.enSpeed || 1.0;
        }
        if (lang === 'tr') {
          payload.speaker = cfg.ttsVoices?.trSpeaker || 'fahrettin';
          payload.speed = cfg.ttsVoices?.trSpeed || 1.0;
        }
        if (lang === 'ru') {
          payload.speaker = cfg.ttsVoices?.ruSpeaker || 'xenia';
          payload.sample_rate = cfg.ttsVoices?.ruSampleRate || 24000;
        }
        res = await fetchImpl(endpoint, {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', Accept: 'audio/wav, application/octet-stream' },
          body: JSON.stringify(payload),
        });
      }

      if (!res.ok) {
        let detail = `TTS upstream HTTP ${res.status}`;
        try {
          const errJson = await res.json();
          if (errJson?.detail || errJson?.error) detail = String(errJson.detail || errJson.error);
        } catch {}
        const err = new Error(detail);
        err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
        throw err;
      }

      const arrBuf = await res.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      if (buf.length < 44) {
        const err = new Error('TTS upstream returned empty audio');
        err.statusCode = 502;
        throw err;
      }

      return {
        buf,
        contentType: res.headers.get('content-type') || 'audio/wav',
        engine: res.headers.get('x-tts-engine') || defaultEngine,
        lang,
      };
    } catch (err) {
      if (err && err.name === 'AbortError') {
        const timeoutErr = new Error('TTS synthesis timed out');
        timeoutErr.statusCode = 504;
        throw timeoutErr;
      }
      if (!err.statusCode) {
        err.statusCode = 503;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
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
      model: cfg.groqModel,
      sttModel: cfg.groqSttModel,
      hasApiKey: Boolean(cfg.groqApiKey),
      voiceReady: Boolean(cfg.voiceEnabled && cfg.groqApiKey),
      ttsReady: hasNeuralTtsConfigured(cfg),
      ttsEngines: {
        az: 'HuseynliIlqar/Inflect_Micro_v2_Azerbaijan',
        en: 'hexgrad/Kokoro-82M (kokoro-onnx)',
        tr: 'rhasspy/piper-voices (tr_TR-fahrettin-medium)',
        ru: 'zxcq544/russian_text_to_speech',
      },
      brandName: cfg.brandName,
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

    if (req.method === 'GET' && url.pathname === '/api/health') {
      return sendJson(req, res, 200, {
        ok: true,
        status: 'ok',
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/config') {
      return sendJson(req, res, 200, getPublicConfig(cfg));
    }

    if (req.method === 'GET' && url.pathname === '/api/status') {
      return sendJson(req, res, 200, getStatusPayload());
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

        const result = await callGroqTranscribe(audioBuffer, mimeType, langHint === 'auto' ? '' : langHint);
        return sendJson(req, res, 200, result);
      } catch (err) {
        const code = err.statusCode || 500;
        return sendJson(req, res, code, { error: err.message || 'Transcription failed' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/tts') {
      if (!cfg.ttsEnabled) {
        return sendJson(req, res, 403, { error: 'TTS is disabled' });
      }
      if (!hasNeuralTtsConfigured(cfg)) {
        return sendJson(req, res, 503, { error: 'Neural TTS service is not configured', fallback: 'browser' });
      }
      const ip = getClientIp(req, cfg.trustProxy);
      const rl = limiter.check(`tts:${ip}`, cfg.rateLimitTtsRpm);
      if (!rl.allowed) {
        return sendJson(
          req,
          res,
          429,
          { error: 'Too many TTS requests. Please wait a moment.' },
          { 'Retry-After': String(rl.retryAfterSec) }
        );
      }

      try {
        const body = await readJsonBody(req, 32 * 1024);
        const rawText = typeof body.text === 'string' ? body.text : '';
        const cleanText = stripMarkdownForSpeech(rawText).slice(0, MAX_TTS_TEXT_CHARS).trim();
        if (!cleanText) {
          return sendJson(req, res, 400, { error: 'Text is required for TTS' });
        }

        const lang = detectLanguage(cleanText, body.lang || 'auto', cfg.defaultLang);
        const cacheKey = `${lang}|${cleanText}`;
        const cached = ttsCacheGet(cacheKey);
        if (cached) {
          setCorsHeaders(req, res);
          res.writeHead(200, {
            'Content-Type': cached.contentType || 'audio/wav',
            'Content-Length': cached.buf.length,
            'X-TTS-Engine': cached.engine,
            'X-TTS-Lang': cached.lang,
            'X-TTS-Cache': 'HIT',
            'Cache-Control': 'private, max-age=3600',
          });
          res.end(cached.buf);
          return;
        }

        const audio = await callNeuralTts(cleanText, lang);
        ttsCacheSet(cacheKey, audio);
        setCorsHeaders(req, res);
        res.writeHead(200, {
          'Content-Type': audio.contentType || 'audio/wav',
          'Content-Length': audio.buf.length,
          'X-TTS-Engine': audio.engine,
          'X-TTS-Lang': audio.lang,
          'X-TTS-Cache': 'MISS',
          'Cache-Control': 'private, max-age=3600',
        });
        res.end(audio.buf);
        return;
      } catch (err) {
        const code = err.statusCode || 503;
        return sendJson(req, res, code, { error: err.message || 'TTS synthesis failed', fallback: 'browser' });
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

        if (!kb || kb.pages.length === 0) {
          await runCrawl();
        }
        if (!kb || kb.pages.length === 0) {
          return sendJson(req, res, 503, {
            error: `Не удалось получить страницы с ${cfg.targetSiteUrl}. Убедитесь, что сайт доступен.`,
          });
        }

        const history = Array.isArray(body.history) ? body.history : [];
        const detectedLang = detectLanguage(message, body.lang || 'auto', cfg.defaultLang);
        const { messages, sources } = kb.buildPromptMessages({
          query: message,
          history,
          lang: detectedLang,
        });

        const llm = await callGroqChat(messages);
        return sendJson(req, res, 200, {
          reply: llm.reply,
          sources,
          detectedLang,
          model: llm.model,
          usage: llm.usage,
        });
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
    console.log(`${cfg.brandName} running at http://${cfg.host}:${cfg.port}`);
    console.log(`Target site for crawling: ${cfg.targetSiteUrl} (links -> ${cfg.publicSiteUrl})`);
    console.log(`LLM: ${cfg.groqModel} | STT: ${cfg.voiceEnabled ? cfg.groqSttModel : 'disabled'} | Neural TTS: ${cfg.ttsServiceUrl || 'browser-only'}`);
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
