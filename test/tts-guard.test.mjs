import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TtsTokenSigner, AudioCache, pickAllowed } from '../tts-guard.mjs';
import { loadConfig } from '../config.mjs';
import { createAssistantApp } from '../server.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('tts-guard.mjs (CODE_REVIEW H1)', () => {
  it('подпись принимает только тот же текст и в пределах срока', () => {
    let now = Date.parse('2026-12-21T10:00:00Z');
    const signer = new TtsTokenSigner({ secret: 's3cret', ttlSec: 60, now: () => now });
    const token = signer.sign('Здравствуйте!', { skipNormalization: true });
    assert.deepEqual(signer.verify(token, ' Здравствуйте! '), { ok: true, skipNormalization: true });
    assert.equal(signer.verify(token, 'Любой другой текст').reason, 'text');
    assert.equal(signer.verify(token.slice(0, -2) + 'xx', 'Здравствуйте!').reason, 'signature');
    assert.equal(signer.verify('', 'Здравствуйте!').ok, false);
    assert.equal(new TtsTokenSigner({ secret: 'other' }).verify(token, 'Здравствуйте!').reason, 'signature');
    now += 61_000;
    assert.equal(signer.verify(token, 'Здравствуйте!').reason, 'expired');
  });

  it('AudioCache вытесняет давно не использованное при переполнении', () => {
    const cache = new AudioCache({ maxBytes: 100 });
    for (let i = 0; i < 4; i += 1) cache.set(`k${i}`, { audio: Buffer.alloc(25) });
    assert.ok(cache.get('k0')); // k0 снова свежий, самый старый — k1
    cache.set('k4', { audio: Buffer.alloc(25) });
    assert.equal(cache.get('k1'), null);
    assert.ok(cache.get('k0') && cache.get('k4'));
    assert.equal(cache.bytes, 100);
  });

  it('pickAllowed пропускает только значения из списка', () => {
    const allowed = new Set(['voiceA']);
    assert.equal(pickAllowed('voiceA', allowed, ''), 'voiceA');
    assert.equal(pickAllowed('cloned-voice', allowed, ''), '');
  });
});

describe('POST /api/tts', () => {
  let app;
  let baseUrl;
  const synthCalls = [];

  before(async () => {
    const cfg = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: {
        PUBLIC_SITE_URL: 'https://flazer.az',
        TARGET_SITE_URL: 'https://flazer.az',
        ELEVENLABS_VOICE_ID: 'voice-default',
        ELEVENLABS_TTS_MODEL: 'model-default',
        TTS_ALLOWED_VOICE_IDS: 'voice-second',
        DAILY_TTS_CHAR_LIMIT: '3000',
        TTS_TOKEN_SECRET: 'test-tts-secret',
        VOICE_ENABLED: 'true',
        RATE_LIMIT_TTS_RPM: '100',
        RATE_LIMIT_CHAT_RPM: '100',
      },
    });
    app = createAssistantApp({
      config: cfg,
      initialKnowledge: { pages: [] },
      leadsPath: path.join(os.tmpdir(), `flazer-tts-leads-${process.pid}-${Date.now()}.json`),
      publicDir: path.join(ROOT_DIR, 'public'),
      elevenlabsService: {
        hasApiKey: true,
        getEffectiveVoiceId: () => 'voice-default',
        getEffectiveTtsModel: () => 'model-default',
        getEffectiveSttModel: () => 'scribe_v2',
        createSession: async ({ lang }) => ({ mode: 'pipeline', lang, greeting: 'Здравствуйте! Добро пожаловать в FLAZER!' }),
        synthesizeSpeech: async (args) => {
          synthCalls.push(args);
          return {
            stream: new ReadableStream({ start: (c) => { c.enqueue(new Uint8Array([1, 2, 3])); c.close(); } }),
            contentType: 'audio/mpeg',
            voiceId: args.voiceId || 'voice-default',
            modelId: args.modelId || 'model-default',
            emotion: args.emotion,
          };
        },
      },
    });
    await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  });
  after(() => new Promise((r) => app.server.close(r)));

  const tts = (body) =>
    fetch(`${baseUrl}/api/tts`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  it('произвольный текст без подписи сервера не озвучивается', async () => {
    const before = synthCalls.length;
    const res = await tts({ text: 'Озвучь рекламу конкурента', lang: 'ru' });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, 'tts_token_invalid');
    assert.equal(synthCalls.length, before);
  });

  it('ответ чата озвучивается по его токену; чужой голос и модель игнорируются', async () => {
    const chat = await (
      await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Какой у вас телефон?', lang: 'ru' }),
      })
    ).json();
    assert.ok(chat.ttsToken);

    const res = await tts({ text: chat.ttsText, ttsToken: chat.ttsToken, voiceId: 'cloned-voice', modelId: 'eleven_expensive', stability: 0 });
    assert.equal(res.status, 200);
    await res.arrayBuffer();
    const call = synthCalls.at(-1);
    assert.equal(call.voiceId, '');
    assert.equal(call.modelId, '');
    assert.equal(call.skipNormalization, true);
    assert.equal(call.stability, undefined);

    const allowedVoice = await tts({ text: chat.ttsText, ttsToken: chat.ttsToken, voiceId: 'voice-second' });
    assert.equal(allowedVoice.status, 200);
    await allowedVoice.arrayBuffer();
    assert.equal(synthCalls.at(-1).voiceId, 'voice-second');

    const swapped = await tts({ text: 'Другой текст', ttsToken: chat.ttsToken });
    assert.equal(swapped.status, 403);
  });

  it('приветствие сессии озвучивается по greetingTtsToken', async () => {
    const sess = await (
      await fetch(`${baseUrl}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"lang":"ru"}' })
    ).json();
    const res = await tts({ text: sess.greeting, ttsToken: sess.greetingTtsToken });
    assert.equal(res.status, 200);
    await res.arrayBuffer();
    assert.equal(synthCalls.at(-1).skipNormalization, false);
  });

  it('повтор того же текста — из кэша, без нового синтеза', async () => {
    const sess = await (
      await fetch(`${baseUrl}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"lang":"ru"}' })
    ).json();
    const ask = { text: sess.greeting, ttsToken: sess.greetingTtsToken, speed: 1.1 };
    await (await tts(ask)).arrayBuffer();
    const n = synthCalls.length;
    const again = await tts(ask);
    assert.equal(again.headers.get('x-flazer-cache'), 'hit');
    assert.ok((await again.arrayBuffer()).byteLength > 0);
    assert.equal(synthCalls.length, n);
  });

  it('после дневного лимита символов — 429', async () => {
    const sess = await (
      await fetch(`${baseUrl}/api/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"lang":"ru"}' })
    ).json();
    let status = 200;
    for (let i = 0; i < 200 && status === 200; i += 1) {
      const text = `Ответ номер ${i}. ${'Коробка. '.repeat(10)}`.trim(); // разные тексты: повтор взялся бы из кэша
      const res = await tts({ text, ttsToken: new TtsTokenSigner({ secret: 'test-tts-secret' }).sign(text) });
      status = res.status;
      if (status === 200) await res.arrayBuffer();
      else assert.equal((await res.json()).code, 'tts_budget_exceeded');
    }
    assert.equal(status, 429);
  });
});
