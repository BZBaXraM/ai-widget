import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { loadConfig, getPublicConfig } from '../config.mjs';
import { SiteKnowledgeBase, detectLanguage, tokenize } from '../rag.mjs';
import { decodeHtmlEntities, extractMainContent } from '../crawler.mjs';
import { createAssistantApp, SlidingWindowLimiter } from '../server.mjs';
import {
  DEFAULT_TTS_SETTINGS,
  EMOTION_PROFILES,
  getEmotionProfile,
  normalizeTextForTts,
  VOICE_DESIGN_TARGETS,
} from '../voice-profile.mjs';
import { buildSalesManagerSystemPrompt, buildSalesManagerKnowledgeDoc } from '../sales-knowledge.mjs';
import { generateSalesReply } from '../sales-dialogue.mjs';
import { LeadStore } from '../leads.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const SAMPLE_KNOWLEDGE = {
  version: 2,
  targetUrl: 'https://flazer.az',
  publicUrl: 'https://flazer.az',
  crawledAt: '2026-12-20T10:00:00.000Z',
  durationMs: 120,
  pageCount: 3,
  byLang: { ru: 2, en: 1 },
  totalChars: 600,
  errors: [],
  pages: [
    {
      url: 'https://flazer.az/ru/kontakty',
      path: '/ru/kontakty',
      lang: 'ru',
      title: 'Контакты',
      h1: 'Контакты офиса',
      description: 'Телефон и адрес фабрики FLAZER',
      breadcrumbs: ['Главная', 'Контакты'],
      text: 'Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12. Телефон: +994 50 209 11 87. График работы: Пн–Пт 09:00–18:00.',
      charCount: 120,
    },
    {
      url: 'https://flazer.az/ru/catalog/box-426',
      path: '/ru/catalog/box-426',
      lang: 'ru',
      title: 'Коробка FEFCO 426',
      h1: 'Коробка для пиццы FEFCO 426',
      description: 'Самосборная коробка из гофрокартона',
      breadcrumbs: ['Главная', 'Каталог', 'Коробки'],
      text: 'Коробка FEFCO 426 самосборная из трёхслойного гофрокартона.',
      charCount: 70,
    },
    {
      url: 'https://flazer.az/en/services',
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
  it('loads Flazer defaults and strips secrets in getPublicConfig', () => {
    const cfg = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: {
        ELEVENLABS_API_KEY: 'sk_secret_test_key',
        ADMIN_TOKEN: 'super_secret_admin',
        LEAD_WEBHOOK_URL: 'https://internal.secret/hook',
        WIDGET_BRAND_NAME: 'Flazer AI',
        WIDGET_ACCENT_COLOR: '#FFDD00',
      },
    });
    assert.equal(cfg.brandName, 'Flazer AI');
    assert.equal(cfg.headerBrand, 'Flazer Products');
    assert.equal(cfg.elevenlabsSpeed, 0.95);
    assert.equal(cfg.elevenlabsStability, 0.4);

    const pub = getPublicConfig(cfg);
    assert.equal(pub.headerBrand, 'Flazer Products');
    assert.equal(pub.features.serverStt, true);
    assert.equal(pub.features.serverTts, true);
    assert.equal('elevenlabsApiKey' in pub, false);
    assert.equal('adminToken' in pub, false);
    assert.equal('leadWebhookUrl' in pub, false);
    assert.equal(JSON.stringify(pub).includes('sk_secret'), false);
    assert.equal(JSON.stringify(pub).includes('super_secret_admin'), false);
    assert.equal(JSON.stringify(pub).includes('internal.secret'), false);
  });
});

describe('voice-profile.mjs', () => {
  it('enforces TZ V2.0 voice design targets and 5 emotion presets', () => {
    assert.equal(VOICE_DESIGN_TARGETS.energyEnthusiasm, 85);
    assert.equal(VOICE_DESIGN_TARGETS.speechSpeed, 0.95);
    assert.equal(DEFAULT_TTS_SETTINGS.speed, 0.95);
    assert.equal(DEFAULT_TTS_SETTINGS.stability, 0.4);
    assert.equal(DEFAULT_TTS_SETTINGS.similarityBoost, 0.8);
    assert.equal(Object.keys(EMOTION_PROFILES).length, 5);

    const emp = getEmotionProfile('empathetic');
    assert.equal(emp.stability, 0.55);
    assert.equal(emp.speed, 0.88);

    const exc = getEmotionProfile('excited');
    assert.equal(exc.stability, 0.3);
    assert.equal(exc.style, 0.45);
    assert.equal(exc.speed, 0.98);
  });

  it('normalizes FEFCO codes, units, currency, links, and emojis for TTS', () => {
    const out = normalizeTextForTts(
      'Коробка **FEFCO 0201** (300 г/м²) — цена 25 AZN! [Каталог](https://flazer.az/box) 📦',
      'ru',
      { modelId: 'eleven_multilingual_v2', emotion: 'excited' }
    );
    assert.ok(out.includes('ФЭФКО ноль два ноль один'));
    assert.ok(out.includes('300 граммов на квадратный метр'));
    assert.ok(out.includes('25 манатов'));
    assert.equal(out.includes('https://'), false);
    assert.equal(out.includes('📦'), false);
    assert.equal(out.includes('('), false);

    const v3 = normalizeTextForTts('Отличный выбор!', 'ru', { modelId: 'eleven_v3', emotion: 'excited' });
    assert.ok(v3.startsWith('[excited] '));
  });
});

describe('sales-knowledge.mjs & sales-dialogue.mjs', () => {
  it('builds complete system prompt and KB doc with confirmed facts & red guardrails', () => {
    const prompt = buildSalesManagerSystemPrompt();
    assert.ok(prompt.includes('20 000'));
    assert.ok(prompt.includes('SINajet'));
    assert.ok(prompt.includes('личный кабинет'));
    assert.ok(prompt.includes('не шути'));
    assert.ok(prompt.includes('open_page'));
    assert.ok(prompt.includes('<site_data>'));

    const kbDoc = buildSalesManagerKnowledgeDoc();
    assert.ok(kbDoc.includes('FLAZER Paper and Packaging'));
    assert.ok(kbDoc.includes('+994 50 209 11 87'));
  });

  it('handles TZ V2.0 emotional scenarios & Sales Manager business rules accurately', async () => {
    const kb = new SiteKnowledgeBase(SAMPLE_KNOWLEDGE, { companyName: 'FLAZER' });
    const tmpLeadPath = path.join(os.tmpdir(), `flazer-test-leads-${Date.now()}.json`);
    const leadStore = new LeadStore({ filePath: tmpLeadPath });

    // Complaint -> empathetic, zero jokes
    const complaint = await generateSalesReply({
      message: 'У нас проблема с заказом, пришел брак!',
      kb,
      leadStore,
    });
    assert.equal(complaint.emotion, 'empathetic');
    assert.equal(/ха-?ха/i.test(complaint.reply), false);

    // MOQ < 20,000 -> honest refusal + free SINajet sample
    const lowMoq = await generateSalesReply({
      message: 'Нам нужно 500 коробок для яблок',
      kb,
      leadStore,
    });
    assert.ok(lowMoq.reply.includes('20 000'));
    assert.ok(lowMoq.reply.includes('SINajet'));

    // Joke -> playful max once
    const joke1 = await generateSalesReply({ message: 'Ха-ха, а кот влезет в вашу коробку?', kb, leadStore });
    assert.equal(joke1.emotion, 'playful');
    const joke2 = await generateSalesReply({
      message: 'Ха-ха, ещё одна шутка про коробку!',
      history: [{ role: 'assistant', content: joke1.reply, emotion: 'playful' }],
      kb,
      leadStore,
    });
    assert.equal(joke2.emotion, 'warm');

    // Cake boxes -> not produced now
    const cake = await generateSalesReply({ message: 'Нужны коробки для тортов', kb, leadStore });
    assert.ok(/планах на будущее|не выпускаем/i.test(cake.reply));

    // Providing phone creates structured lead card FLZ-...
    const leadTurn = await generateSalesReply({
      message: 'Нужны коробки FEFCO 426, 300x300x40 мм, 30 000 штук, звоните +994 50 111 22 33',
      kb,
      leadStore,
    });
    assert.equal(leadTurn.emotion, 'excited');
    assert.ok(leadTurn.leadCard?.leadId?.startsWith('FLZ-'));
    assert.equal(leadTurn.leadCard.specification.quantity, 30000);

    // Azerbaijani language response
    const azTurn = await generateSalesReply({
      message: 'Salam, ixrac üçün alma qutuları lazımdır',
      kb,
      leadStore,
    });
    assert.equal(azTurn.detectedLang, 'az');
    assert.equal(azTurn.emotion, 'excited');

    await fs.rm(tmpLeadPath, { force: true });
  });
});

describe('rag.mjs & crawler.mjs', () => {
  it('detects ru, az, tr, en and retrieves relevant pages', () => {
    assert.equal(detectLanguage('Какие у вас контакты?'), 'ru');
    assert.equal(detectLanguage('Salam, məhsullar haqqında məlumat verin'), 'az');
    assert.equal(detectLanguage('Merhaba, ürün fiyatları nedir?'), 'tr');
    assert.equal(detectLanguage('What services do you provide?'), 'en');
    assert.ok(tokenize('Коробка FEFCO 426').includes('426'));

    const kb = new SiteKnowledgeBase(SAMPLE_KNOWLEDGE, { companyName: 'FLAZER' });
    const hits = kb.retrieve('Расскажите про 426 коробку', 'ru');
    assert.ok(hits.length > 0);
    assert.equal(hits[0].page.path, '/ru/catalog/box-426');

    assert.equal(decodeHtmlEntities('A &amp; B &laquo;Test&raquo;'), 'A & B «Test»');
    const text = extractMainContent('<html><body><main><h1>Hello</h1><p>World</p></main><script>x()</script></body></html>');
    assert.ok(text.includes('Hello'));
    assert.equal(text.includes('x()'), false);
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
  });
});

describe('server.mjs HTTP API (ElevenLabs mocked)', () => {
  let app;
  let baseUrl;
  let tmpLeadsFile;

  before(async () => {
    tmpLeadsFile = path.join(os.tmpdir(), `flazer-http-leads-${Date.now()}.json`);
    const testConfig = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: {
        ELEVENLABS_API_KEY: 'sk_mock_key',
        ADMIN_TOKEN: 'secret-token-123',
        WIDGET_BRAND_NAME: 'Flazer AI',
        COMPANY_NAME: 'FLAZER',
        RATE_LIMIT_CHAT_RPM: '20',
        RATE_LIMIT_STT_RPM: '20',
      },
    });

    const mockElevenLabs = {
      hasApiKey: true,
      getEffectiveVoiceId: () => '8A0lsaAyqqdOEdqG2HVj',
      getEffectiveTtsModel: () => 'eleven_multilingual_v2',
      getEffectiveSttModel: () => 'scribe_v2',
      listVoices: async () => [
        { voiceId: '8A0lsaAyqqdOEdqG2HVj', name: 'Vagif - Warm Azerbaijani Narrator', isDefault: true, labels: { language: 'az' } },
      ],
      createSession: async ({ lang }) => ({
        mode: 'pipeline',
        signedUrl: null,
        voiceId: '8A0lsaAyqqdOEdqG2HVj',
        ttsModel: 'eleven_multilingual_v2',
        sttModel: 'scribe_v2',
        lang,
        greeting: 'Здравствуйте! Добро пожаловать в FLAZER!',
      }),
      transcribeAudio: async () => ({ text: 'Нужны коробки для яблок', language: 'ru', model: 'scribe_v2' }),
      synthesizeSpeech: async ({ text, emotion }) => ({
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue(new Uint8Array([0xff, 0xfb, 0x90, 0x64]));
            controller.close();
          },
        }),
        contentType: 'audio/mpeg',
        voiceId: '8A0lsaAyqqdOEdqG2HVj',
        modelId: 'eleven_multilingual_v2',
        emotion,
        normalizedText: text,
        voiceSettings: { stability: 0.4, similarityBoost: 0.8, style: 0.3, speed: 1.08 },
      }),
      syncAgent: async () => ({ ok: true, mode: 'convai', agentId: 'agent_mock' }),
    };

    app = createAssistantApp({
      config: testConfig,
      leadsPath: tmpLeadsFile,
      publicDir: path.join(ROOT_DIR, 'public'),
      initialKnowledge: SAMPLE_KNOWLEDGE,
      elevenlabsService: mockElevenLabs,
    });

    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const addr = app.server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => app.server.close(resolve));
    await fs.rm(tmpLeadsFile, { force: true });
  });

  it('serves health, status, config, logo, session client, and voices', async () => {
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.provider, 'elevenlabs');

    const status = await (await fetch(`${baseUrl}/api/status`)).json();
    assert.equal(status.ready, true);
    assert.equal(status.voiceReady, true);
    assert.equal(status.headerBrand, 'Flazer Products');

    const cfg = await (await fetch(`${baseUrl}/api/config`)).json();
    assert.equal(cfg.headerBrand, 'Flazer Products');
    assert.equal(cfg.features.serverTts, true);

    const logoRes = await fetch(`${baseUrl}/assets/flazer-logo.svg`);
    assert.equal(logoRes.status, 200);
    assert.ok((await logoRes.text()).includes('<svg'));

    const sessionJs = await fetch(`${baseUrl}/elevenlabs-session.js`);
    assert.equal(sessionJs.status, 200);

    // Голоса аккаунта ElevenLabs — только администратору (CODE_REVIEW H1)
    assert.equal((await fetch(`${baseUrl}/api/voices`)).status, 401);
    const voices = await (
      await fetch(`${baseUrl}/api/voices`, { headers: { Authorization: 'Bearer secret-token-123' } })
    ).json();
    assert.equal(voices.count, 1);
  });

  it('serves POST /api/session, /api/chat, /api/transcribe, /api/tts, /api/catalog/search, and /api/leads', async () => {
    const sess = await (
      await fetch(`${baseUrl}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: 'ru' }),
      })
    ).json();
    assert.equal(sess.mode, 'pipeline');

    const chat = await (
      await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Нужны коробки для яблок на экспорт', lang: 'auto' }),
      })
    ).json();
    assert.equal(chat.emotion, 'excited');
    assert.equal(chat.detectedLang, 'ru');
    assert.ok(chat.ttsText.length > 0);

    const fakeAudio = Buffer.alloc(512, 1).toString('base64');
    const stt = await (
      await fetch(`${baseUrl}/api/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64: fakeAudio, mimeType: 'audio/webm', lang: 'ru' }),
      })
    ).json();
    assert.equal(stt.text, 'Нужны коробки для яблок');
    assert.equal(stt.model, 'scribe_v2');

    const ttsRes = await fetch(`${baseUrl}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: sess.greeting, ttsToken: sess.greetingTtsToken, emotion: 'warm', lang: 'ru' }),
    });
    assert.equal(ttsRes.status, 200);
    assert.equal(ttsRes.headers.get('content-type'), 'audio/mpeg');
    assert.equal(ttsRes.headers.get('x-flazer-emotion'), 'warm');

    const cat = await (await fetch(`${baseUrl}/api/catalog/search?q=FEFCO+426&lang=ru`)).json();
    assert.ok(cat.results.length > 0);

    const leadRes = await fetch(`${baseUrl}/api/leads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company: 'AgroExport',
        phone: '+994 50 123 45 67',
        purpose: 'Яблоки',
        quantity: 25000,
        leadToken: sess.leadToken,
      }),
    });
    assert.equal(leadRes.status, 201);
    const leadData = await leadRes.json();
    assert.ok(leadData.lead.leadId.startsWith('FLZ-'));

    // Admin auth protection on GET /api/leads & GET /api/pages & POST /api/agent/sync
    assert.equal((await fetch(`${baseUrl}/api/leads`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/pages`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/agent/sync`, { method: 'POST' })).status, 401);

    const authLeads = await (
      await fetch(`${baseUrl}/api/leads`, { headers: { Authorization: 'Bearer secret-token-123' } })
    ).json();
    assert.equal(authLeads.count, 1);
  });
});
