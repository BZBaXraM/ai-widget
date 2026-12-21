import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ElevenLabsTimeoutError } from '@elevenlabs/elevenlabs-js';
import { LeadStore } from '../leads.mjs';
import { ElevenLabsService, ELEVENLABS_REQUEST_OPTIONS } from '../elevenlabs-service.mjs';
import { loadConfig } from '../config.mjs';

const quiet = () => {
  const errors = [];
  return { errors, error: (m) => errors.push(m), warn() {}, log() {} };
};
const tmpFile = async () => path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'flazer-hook-')), 'leads.json');

/** Подменный fetch: отвечает по очереди заданными статусами (число) или бросает ошибку (строка). */
function scriptedFetch(script) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push(init);
    const step = script[Math.min(calls.length - 1, script.length - 1)];
    if (typeof step === 'string') throw new Error(step);
    return new Response('x', { status: step });
  };
  return { fn, calls };
}

describe('Вебхук заявок (CODE_REVIEW M7)', () => {
  it('5xx — повтор; успех только на 2xx; тело подписано; статус сохраняется в заявке', async () => {
    const file = await tmpFile();
    const { fn, calls } = scriptedFetch([500, 503, 200]);
    const store = new LeadStore({
      filePath: file,
      webhookUrl: 'https://crm.test/hook',
      webhookSecret: 'hook-secret',
      webhookRetryDelaysMs: [5, 5, 5],
      fetchImpl: fn,
      logger: quiet(),
    });
    const lead = await store.create({ phone: '+994501234567', purpose: 'Коробки' });
    assert.equal(lead.webhook.status, 'pending');
    await store.deliverWebhook(lead); // доставка уже идёт — повторный вызов не отправляет второй раз
    await new Promise((r) => setTimeout(r, 100));

    assert.equal(calls.length, 3);
    const last = calls.at(-1);
    const ts = last.headers['X-Flazer-Timestamp'];
    const expected = `sha256=${crypto.createHmac('sha256', 'hook-secret').update(`${ts}.${last.body}`).digest('hex')}`;
    assert.equal(last.headers['X-Flazer-Signature'], expected);
    assert.equal(last.headers['X-Flazer-Delivery-Attempt'], '3');
    assert.equal('webhook' in JSON.parse(last.body), false);

    const saved = (await store.list())[0];
    assert.equal(saved.webhook.status, 'delivered');
    assert.equal(saved.webhook.attempts, 3);
  });

  it('4xx — без повторов, ошибка в логе и в заявке', async () => {
    const logger = quiet();
    const { fn, calls } = scriptedFetch([404]);
    const store = new LeadStore({ filePath: await tmpFile(), webhookUrl: 'https://crm.test/hook', webhookRetryDelaysMs: [5, 5], fetchImpl: fn, logger });
    await store.create({ email: 'buyer@agro.az' });
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(calls.length, 1);
    const saved = (await store.list())[0];
    assert.deepEqual([saved.webhook.status, saved.webhook.lastError, saved.webhook.retryable], ['failed', 'HTTP 404', false]);
    assert.match(logger.errors.join('\n'), /Lead webhook delivery failed/);
  });

  it('недоступный адрес: после всех попыток failed, после перезапуска досылается', async () => {
    const file = await tmpFile();
    const down = scriptedFetch(['ECONNREFUSED']);
    const first = new LeadStore({ filePath: file, webhookUrl: 'https://crm.test/hook', webhookRetryDelaysMs: [5], fetchImpl: down.fn, logger: quiet() });
    await first.create({ phone: '0501234567' });
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(down.calls.length, 2);
    assert.equal((await first.list())[0].webhook.status, 'failed');

    const up = scriptedFetch([200]);
    const restarted = new LeadStore({ filePath: file, webhookUrl: 'https://crm.test/hook', webhookRetryDelaysMs: [5], fetchImpl: up.fn, logger: quiet() });
    assert.equal(await restarted.retryPendingWebhooks(), 1);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(up.calls.length, 1);
    const saved = (await restarted.list())[0];
    assert.equal(saved.webhook.status, 'delivered');
    assert.equal(saved.webhook.attempts, 3);
  });
});

describe('Таймауты ElevenLabs (CODE_REVIEW M8)', () => {
  const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { ELEVENLABS_API_KEY: 'test-key-not-real' } });

  it('у каждого вызова свой таймаут и число повторов', async () => {
    const seen = {};
    const client = {
      speechToText: { convert: async (req, opts) => ((seen.stt = opts), { text: 'Salam', languageCode: 'aze' }) },
      textToSpeech: { stream: async (voice, req, opts) => ((seen.tts = opts), new ReadableStream()) },
      voices: { search: async (req, opts) => ((seen.voices = opts), { voices: [] }) },
    };
    const svc = new ElevenLabsService({ config: cfg, client });
    await svc.transcribeAudio(Buffer.from([1, 2, 3]), 'audio/webm', 'az');
    await svc.synthesizeSpeech({ text: 'Salam', lang: 'az' });
    await svc.listVoices();
    assert.deepEqual(seen.stt, ELEVENLABS_REQUEST_OPTIONS.stt);
    assert.deepEqual(seen.tts, ELEVENLABS_REQUEST_OPTIONS.tts);
    assert.deepEqual(seen.voices, ELEVENLABS_REQUEST_OPTIONS.voices);
    assert.ok(ELEVENLABS_REQUEST_OPTIONS.stt.timeoutInSeconds <= 60);
    assert.equal(ELEVENLABS_REQUEST_OPTIONS.stt.maxRetries, 0);
  });

  it('таймаут превращается в понятную ошибку 504', async () => {
    const client = {
      speechToText: {
        convert: async () => {
          throw new ElevenLabsTimeoutError('Timeout exceeded when calling POST /v1/speech-to-text.');
        },
      },
    };
    const svc = new ElevenLabsService({ config: cfg, client });
    await assert.rejects(() => svc.transcribeAudio(Buffer.from([1]), 'audio/webm', 'ru'), { statusCode: 504, code: 'elevenlabs_timeout' });
  });
});
