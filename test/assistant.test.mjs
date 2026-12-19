import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, getPublicConfig } from '../config.mjs';
import { SiteKnowledgeBase, detectLanguage, tokenize } from '../rag.mjs';
import { decodeHtmlEntities, extractMainContent } from '../crawler.mjs';
import { createAssistantApp, SlidingWindowLimiter, stripMarkdownForSpeech } from '../server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const SAMPLE_KNOWLEDGE = {
  version: 2,
  targetUrl: 'https://example.com',
  publicUrl: 'https://example.com',
  crawledAt: '2026-12-18T10:00:00.000Z',
  durationMs: 120,
  pageCount: 3,
  byLang: { ru: 2, en: 1 },
  totalChars: 600,
  errors: [],
  pages: [
    {
      url: 'https://example.com/ru/kontakty',
      path: '/ru/kontakty',
      lang: 'ru',
      title: 'Контакты',
      h1: 'Контакты офиса',
      description: 'Телефон и адрес офиса',
      breadcrumbs: ['Главная', 'Контакты'],
      text: 'Наш офис расположен в центре города. Телефон: +994 12 555 01 02. График работы: Пн–Пт 09:00–18:00.',
      charCount: 105,
    },
    {
      url: 'https://example.com/ru/catalog/box-426',
      path: '/ru/catalog/box-426',
      lang: 'ru',
      title: 'Коробка для пиццы FEFCO 426',
      h1: 'Коробка для пиццы FEFCO 426',
      description: 'Самосборная коробка для пиццы из гофрокартона',
      breadcrumbs: ['Главная', 'Каталог', 'Коробки'],
      text: 'Коробка FEFCO 426 предназначена для горячей пиццы. Доступны размеры 300x300 и 330x330 мм.',
      charCount: 95,
    },
    {
      url: 'https://example.com/en/services',
      path: '/en/services',
      lang: 'en',
      title: 'Packaging Services',
      h1: 'Custom Packaging Services',
      description: 'Printing and die-cutting services',
      breadcrumbs: ['Home', 'Services'],
      text: 'We provide flexographic printing, die-cutting, and custom box design.',
      charCount: 72,
    },
  ],
};

describe('config.mjs', () => {
  it('loads white-label defaults and strips secrets in getPublicConfig', () => {
    const cfg = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: {
        GROQ_API_KEY: 'gsk_secret_test_key',
        ADMIN_TOKEN: 'super_secret_admin',
        WIDGET_BRAND_NAME: 'TestBot',
        WIDGET_ACCENT_COLOR: '#10B981',
        VOICE_ENABLED: 'true',
      },
    });
    assert.equal(cfg.brandName, 'TestBot');
    assert.equal(cfg.accentColor, '#10B981');
    assert.equal(cfg.voiceEnabled, true);

    const pub = getPublicConfig(cfg);
    assert.equal(pub.brandName, 'TestBot');
    assert.equal(pub.features.serverStt, true);
    assert.equal('groqApiKey' in pub, false);
    assert.equal('adminToken' in pub, false);
    assert.equal(JSON.stringify(pub).includes('gsk_secret'), false);
    assert.equal(JSON.stringify(pub).includes('super_secret_admin'), false);
  });
});

describe('rag.mjs', () => {
  it('detects ru, az, tr, en accurately', () => {
    assert.equal(detectLanguage('Какие у вас контакты?'), 'ru');
    assert.equal(detectLanguage('Salam, məhsullar haqqında məlumat verin'), 'az');
    assert.equal(detectLanguage('Merhaba, ürün fiyatları nedir?'), 'tr');
    assert.equal(detectLanguage('What services do you provide?'), 'en');
    assert.equal(detectLanguage('426', 'auto', 'az'), 'az');
    assert.equal(detectLanguage('hello', 'ru'), 'ru');
  });

  it('retrieves relevant pages and builds white-label prompt', () => {
    assert.ok(tokenize('Коробка FEFCO 426').includes('426'));

    const kb = new SiteKnowledgeBase(SAMPLE_KNOWLEDGE, {
      companyName: 'Acme Packaging',
      companyDescription: 'corrugated boxes manufacturer',
      systemPromptExtra: 'Always be concise.',
    });

    const hits = kb.retrieve('Расскажите про 426 коробку', 'ru');
    assert.ok(hits.length > 0);
    assert.equal(hits[0].page.path, '/ru/catalog/box-426');

    const prompt = kb.buildPromptMessages({ query: 'Где находится офис?', lang: 'ru' });
    assert.equal(prompt.messages[0].role, 'system');
    assert.ok(prompt.messages[0].content.includes('Acme Packaging'));
    assert.ok(prompt.messages[0].content.includes('Always be concise.'));
    assert.ok(prompt.messages[0].content.includes('+994 12 555 01 02'));
  });
});

describe('crawler.mjs helpers', () => {
  it('decodes HTML entities and extracts clean body text', () => {
    assert.equal(decodeHtmlEntities('A &amp; B &laquo;Test&raquo; &#x2014; &#65;'), 'A & B «Test» — A');
    const html = `
      <html><body>
        <header><nav>Menu Item</nav></header>
        <main><h1>Hello &amp; Welcome</h1><p>Main content here.</p></main>
        <script>alert("xss")</script>
        <footer>Copyright 2026</footer>
      </body></html>`;
    const text = extractMainContent(html);
    assert.ok(text.includes('Hello & Welcome'));
    assert.ok(text.includes('Main content here.'));
    assert.equal(text.includes('Menu Item'), false);
    assert.equal(text.includes('Copyright 2026'), false);
    assert.equal(text.includes('alert'), false);
  });
});

describe('SlidingWindowLimiter', () => {
  it('enforces request cap and returns retryAfterSec', () => {
    const limiter = new SlidingWindowLimiter(10_000);
    assert.equal(limiter.check('ip1', 2).allowed, true);
    assert.equal(limiter.check('ip1', 2).allowed, true);
    const blocked = limiter.check('ip1', 2);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSec >= 1);
    assert.equal(limiter.check('ip2', 2).allowed, true);
  });
});

describe('server.mjs HTTP API', () => {
  let app;
  let baseUrl;

  before(async () => {
    const testConfig = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: {
        GROQ_API_KEY: 'gsk_mock_key',
        ADMIN_TOKEN: 'secret-token-123',
        WIDGET_BRAND_NAME: 'Acme AI',
        COMPANY_NAME: 'Acme Corp',
        RATE_LIMIT_CHAT_RPM: '5',
        RATE_LIMIT_STT_RPM: '5',
        RATE_LIMIT_TTS_RPM: '10',
        TTS_SERVICE_URL: 'http://tts.local:5050',
        TTS_RU_URL: 'http://ru-tts.local:8080/get_audio_file',
        TTS_EN_VOICE: 'af_heart',
        TTS_TR_SPEAKER: 'fahrettin',
        TTS_RU_SPEAKER: 'xenia',
      },
    });

    const mockWav = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(64, 7)]);
    let ttsCalls = 0;

    const mockFetch = async (url, opts) => {
      const urlStr = String(url);
      if (urlStr.includes('/audio/transcriptions')) {
        return new Response(
          JSON.stringify({ text: 'Какие у вас контакты?', language: 'ru', duration: 2.1 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (urlStr.includes('ru-tts.local:8080/get_audio_file')) {
        ttsCalls += 1;
        assert.ok(urlStr.includes('speaker=xenia'));
        return new Response(mockWav, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav', 'X-TTS-Engine': 'silero-v3_1-ru' },
        });
      }
      if (urlStr.includes('tts.local:5050/synthesize')) {
        ttsCalls += 1;
        const body = JSON.parse(opts.body);
        const engine =
          body.lang === 'tr'
            ? 'piper-tr'
            : body.lang === 'en'
              ? 'kokoro-82m-en'
              : `inflect-micro-v2-${body.lang}`;
        if (body.lang === 'en') {
          assert.equal(body.speaker, 'af_heart');
        }
        if (body.lang === 'tr') {
          assert.equal(body.speaker, 'fahrettin');
        }
        return new Response(mockWav, {
          status: 200,
          headers: { 'Content-Type': 'audio/wav', 'X-TTS-Engine': engine },
        });
      }
      return new Response(
        JSON.stringify({
          model: 'mock-llm',
          choices: [{ message: { content: 'Наш телефон: +994 12 555 01 02.' } }],
          usage: { total_tokens: 42 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    app = createAssistantApp({
      config: testConfig,
      publicDir: path.join(ROOT_DIR, 'public'),
      initialKnowledge: SAMPLE_KNOWLEDGE,
      fetchImpl: mockFetch,
    });

    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const addr = app.server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
  });

  it('serves health, status, config, and static assets', async () => {
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.ok, true);

    const status = await (await fetch(`${baseUrl}/api/status`)).json();
    assert.equal(status.ready, true);
    assert.equal(status.voiceReady, true);
    assert.equal(status.brandName, 'Acme AI');

    const cfg = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(cfg.brandName, 'Acme AI');
    assert.equal(cfg.features.voice, true);
    assert.equal(cfg.features.tts, true);

    const widgetRes = await fetch(`${baseUrl}/widget.js`);
    assert.equal(widgetRes.status, 200);
    const widgetJs = await widgetRes.text();
    assert.ok(widgetJs.includes('allow="microphone; autoplay; clipboard-write"'));

    const audioRes = await fetch(`${baseUrl}/audio-engine.js`);
    assert.equal(audioRes.status, 200);
  });

  it('protects /api/pages when ADMIN_TOKEN is configured', async () => {
    const unauth = await fetch(`${baseUrl}/api/pages`);
    assert.equal(unauth.status, 401);

    const auth = await fetch(`${baseUrl}/api/pages`, {
      headers: { Authorization: 'Bearer secret-token-123' },
    });
    assert.equal(auth.status, 200);
    const data = await auth.json();
    assert.equal(data.count, 3);
  });

  it('validates and serves POST /api/chat', async () => {
    const bad = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: '   ' }),
    });
    assert.equal(bad.status, 400);

    const ok = await fetch(`${baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Телефон офиса?', lang: 'auto' }),
    });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.ok(data.reply.includes('+994 12 555 01 02'));
    assert.equal(data.detectedLang, 'ru');
    assert.ok(Array.isArray(data.sources));
  });

  it('validates and serves POST /api/transcribe (JSON base64)', async () => {
    const bad = await fetch(`${baseUrl}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: '' }),
    });
    assert.equal(bad.status, 400);

    const fakeAudio = Buffer.alloc(512, 1).toString('base64');
    const ok = await fetch(`${baseUrl}/api/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: fakeAudio, mimeType: 'audio/webm;codecs=opus', lang: 'ru' }),
    });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.equal(data.text, 'Какие у вас контакты?');
    assert.equal(data.language, 'ru');
  });

  it('routes POST /api/tts by language (AZ Inflect, EN Kokoro, TR Piper, RU Silero) with LRU cache', async () => {
    assert.equal(stripMarkdownForSpeech('**Привет** [сайт](https://example.com) `ok`'), 'Привет сайт ok');

    const bad = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ', lang: 'az' }),
    });
    assert.equal(bad.status, 400);

    // AZ -> Inflect_Micro_v2_Azerbaijan
    const azRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Salam, necəsiniz?', lang: 'az' }),
    });
    assert.equal(azRes.status, 200);
    assert.equal(azRes.headers.get('content-type'), 'audio/wav');
    assert.equal(azRes.headers.get('x-tts-engine'), 'inflect-micro-v2-az');
    assert.equal(azRes.headers.get('x-tts-cache'), 'MISS');
    const azBytes = new Uint8Array(await azRes.arrayBuffer());
    assert.ok(azBytes.length > 44);

    // Repeat AZ -> cache HIT
    const azHit = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Salam, necəsiniz?', lang: 'az' }),
    });
    assert.equal(azHit.status, 200);
    assert.equal(azHit.headers.get('x-tts-cache'), 'HIT');

    // EN -> Kokoro-82M ONNX
    const enRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello from Flazer!', lang: 'en' }),
    });
    assert.equal(enRes.status, 200);
    assert.equal(enRes.headers.get('x-tts-engine'), 'kokoro-82m-en');

    // TR -> Piper ONNX
    const trRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Merhaba, nasıl yardımcı olabilirim?', lang: 'tr' }),
    });
    assert.equal(trRes.status, 200);
    assert.equal(trRes.headers.get('x-tts-engine'), 'piper-tr');

    // RU -> zxcq544/russian_text_to_speech GET /get_audio_file compatibility
    const ruRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Здравствуйте! Чем помочь?', lang: 'ru' }),
    });
    assert.equal(ruRes.status, 200);
    assert.equal(ruRes.headers.get('x-tts-engine'), 'silero-v3_1-ru');
  });
});
