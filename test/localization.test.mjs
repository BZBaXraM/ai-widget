import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickRequestLang, t } from '../messages.mjs';
import { loadConfig } from '../config.mjs';
import { createAssistantApp } from '../server.mjs';
import { VERIFIED_COMPANY_CONTACTS } from '../sales-knowledge.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AZ_LETTERS = /[əğıöüşç]/i;

describe('Язык ошибок для посетителя (CODE_REVIEW L3)', () => {
  it('pickRequestLang: явный язык, затем Accept-Language, затем по умолчанию', () => {
    assert.equal(pickRequestLang({ lang: 'az', acceptLanguage: 'ru' }), 'az');
    assert.equal(pickRequestLang({ lang: 'auto', acceptLanguage: 'tr-TR,tr;q=0.9,en;q=0.8' }), 'tr');
    assert.equal(pickRequestLang({ acceptLanguage: 'de-DE' }, 'az'), 'az');
  });

  it('у каждого нового текста есть все четыре языка', () => {
    for (const key of ['voice_disabled', 'tts_not_allowed', 'transcribe_failed', 'lead_token_invalid', 'lead_contact_invalid', 'service_timeout']) {
      for (const lang of ['ru', 'az', 'en', 'tr']) assert.notEqual(t(key, lang), key, `${key}.${lang}`);
    }
  });
});

describe('Маршруты голоса и заявок отвечают на языке посетителя и не выдают текст SDK', () => {
  let app;
  let baseUrl;
  before(async () => {
    const cfg = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: { PUBLIC_SITE_URL: 'https://flazer.az', TARGET_SITE_URL: 'https://flazer.az', DEFAULT_LANG: 'ru', RATE_LIMIT_CHAT_RPM: '100', RATE_LIMIT_LEADS_RPM: '100', VOICE_ENABLED: 'true' },
    });
    app = createAssistantApp({
      config: cfg,
      initialKnowledge: { pages: [] },
      leadsPath: path.join(os.tmpdir(), `flazer-l10n-${process.pid}-${Date.now()}.json`),
      publicDir: path.join(ROOT_DIR, 'public'),
      elevenlabsService: {
        hasApiKey: true,
        getEffectiveVoiceId: () => 'v',
        getEffectiveTtsModel: () => 'm',
        getEffectiveSttModel: () => 'scribe_v2',
        createSession: async () => {
          throw Object.assign(new Error('SDK: invalid_api_key sk_internal_detail'), { statusCode: 401 });
        },
        transcribeAudio: async () => {
          throw Object.assign(new Error('ElevenLabs speech-to-text did not respond in time'), { statusCode: 504, code: 'elevenlabs_timeout' });
        },
      },
    });
    await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  });
  after(() => new Promise((r) => app.server.close(r)));

  const post = (p, body, headers = {}) =>
    fetch(`${baseUrl}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

  it('озвучка без токена — текст на азербайджанском', async () => {
    const res = await post('/api/tts', { text: 'Salam', lang: 'az' });
    assert.equal(res.status, 403);
    const data = await res.json();
    assert.equal(data.code, 'tts_token_invalid');
    assert.match(data.error, AZ_LETTERS);
  });

  it('заявка без токена — язык из Accept-Language', async () => {
    const data = await (await post('/api/leads', { phone: '+994501234567' }, { 'Accept-Language': 'tr-TR,tr;q=0.9' })).json();
    assert.equal(data.code, 'lead_token_invalid');
    assert.equal(data.error, t('lead_token_invalid', 'tr', { phone: VERIFIED_COMPANY_CONTACTS.officePhone }));
  });

  it('ошибка SDK при запуске голоса: текст SDK не уходит в браузер', async () => {
    const res = await post('/api/session', { lang: 'az' });
    const data = await res.json();
    assert.equal(res.status, 401);
    assert.doesNotMatch(data.error, /sk_internal|invalid_api_key/);
    assert.equal(data.error, t('voice_session_failed', 'az'));
  });

  it('таймаут распознавания — 504 и понятный текст', async () => {
    const res = await post('/api/transcribe', { audioBase64: Buffer.alloc(400, 1).toString('base64'), lang: 'ru' });
    assert.equal(res.status, 504);
    assert.equal((await res.json()).error, t('service_timeout', 'ru'));
  });

  it('пустая запись — ошибка на языке запроса', async () => {
    const data = await (await post('/api/transcribe?lang=en', { audioBase64: 'AAAA' })).json();
    assert.equal(data.error, t('audio_too_short', 'en'));
  });
});

describe('Текущее сообщение не дублируется (CODE_REVIEW L1)', () => {
  it('в заявке из чата последнее сообщение посетителя одно', async () => {
    const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { PUBLIC_SITE_URL: 'https://flazer.az', RATE_LIMIT_CHAT_RPM: '100' } });
    const app = createAssistantApp({
      config: cfg,
      initialKnowledge: { pages: [] },
      leadsPath: path.join(os.tmpdir(), `flazer-l1-${process.pid}-${Date.now()}.json`),
      publicDir: path.join(ROOT_DIR, 'public'),
      elevenlabsService: { hasApiKey: false, getEffectiveVoiceId: () => 'v', getEffectiveTtsModel: () => 'm', getEffectiveSttModel: () => 's' },
    });
    await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    const chat = async (body) =>
      (await fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    try {
      const a = await chat({ message: 'Нужны коробки для яблок', lang: 'ru' });
      const msg = 'Анар, мой телефон +994 50 333 44 55';
      const b = await chat({ message: msg, lang: 'ru', conversation_id: a.conversationId, history: [{ role: 'user', content: msg }] });
      const occurrences = b.leadCard.transcript.filter((m) => m.content === msg).length;
      assert.equal(occurrences, 1);
      assert.equal(b.leadCard.summary.split(msg).length - 1, 1);
    } finally {
      await new Promise((r) => app.server.close(r));
    }
  });
});
