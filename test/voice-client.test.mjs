// Голосовой клиент страницы ассистента (public/elevenlabs-session.js) в подставном браузере:
// CODE_REVIEW M5 (микрофон не остаётся включённым, голос перезапускается после ошибки)
// и M6 (аудио прерванного ответа агента не доигрывается).
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SRC = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/elevenlabs-session.js'), 'utf8');
const tick = () => new Promise((r) => setImmediate(r));
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((a, b) => ((resolve = a), (reject = b)));
  return { promise, resolve, reject };
};

function makeBrowser() {
  const env = { streams: [], sockets: [], played: [], gum: null, fetchImpl: null };
  const makeStream = () => {
    const track = { readyState: 'live', stop() { this.readyState = 'ended'; } };
    const s = { getTracks: () => [track], track };
    env.streams.push(s);
    return s;
  };
  class FakeCtx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 16000; this.destination = {}; }
    async resume() {}
    close() { this.state = 'closed'; }
    createMediaStreamSource() { return { connect() {} }; }
    createAnalyser() { return { fftSize: 64, frequencyBinCount: 32, connect() {}, getByteFrequencyData() {}, getByteTimeDomainData() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    createScriptProcessor() { return { connect() {}, disconnect() {} }; }
    createBuffer(_c, len, rate) { return { duration: len / rate, getChannelData: () => new Float32Array(len) }; }
    createBufferSource() {
      return { connect() {}, stop() {}, start() { env.played.push(Math.round(this.buffer.duration * 1000)); } };
    }
  }
  class FakeWS {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; env.sockets.push(this); }
    send(d) { this.sent.push(JSON.parse(d)); }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; this.onopen?.(); }
    emit(msg) { return this.onmessage?.({ data: JSON.stringify(msg) }); }
  }
  const window = {
    isSecureContext: true,
    AudioContext: FakeCtx,
    WebSocket: FakeWS,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    console,
  };
  const context = vm.createContext({
    window,
    navigator: { mediaDevices: { getUserMedia: (c) => (env.gum ? env.gum(c) : Promise.resolve(makeStream())) } },
    fetch: (...a) => env.fetchImpl(...a),
    atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    AbortController,
    WebSocket: FakeWS,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    console,
    setTimeout,
    clearTimeout,
  });
  vm.runInContext(SRC, context);
  env.makeStream = makeStream;
  env.liveTracks = () => env.streams.filter((s) => s.track.readyState === 'live').length;
  env.client = (opts = {}) => new window.FlazerVoiceClient({ apiBase: '', getLang: () => 'ru', onError: () => {}, ...opts });
  env.sessionResponse = () =>
    Promise.resolve({ ok: true, json: async () => ({ ok: true, mode: 'convai', signedUrl: 'wss://agent', lang: 'ru', leadToken: 't' }) });
  return env;
}

const pcm = (ms) => Buffer.alloc(16 * ms * 2).toString('base64');
const audio = (id, ms = 100) => ({ type: 'audio', audio_event: { audio_base_64: pcm(ms), event_id: id } });

describe('Голосовой клиент: микрофон не остаётся включённым (CODE_REVIEW M5)', () => {
  it('«стоп», пока ждём ответ /api/session: микрофон даже не запрашивается', async () => {
    const env = makeBrowser();
    const session = deferred();
    env.fetchImpl = () => session.promise;
    let gumCalls = 0;
    env.gum = () => { gumCalls++; return Promise.resolve(env.makeStream()); };
    const c = env.client();
    const started = c.start();
    c.stop();
    session.resolve(await env.sessionResponse());
    await started;
    assert.equal(gumCalls, 0);
    assert.equal(env.sockets.length, 0);
    assert.equal(c.active, false);
    assert.equal(c.state, 'idle');
  });

  it('«стоп», пока браузер спрашивает разрешение: полученный поток сразу гасится', async () => {
    const env = makeBrowser();
    env.fetchImpl = env.sessionResponse;
    const gum = deferred();
    env.gum = () => gum.promise;
    const c = env.client();
    const started = c.start();
    await tick();
    c.stop();
    gum.resolve(env.makeStream());
    await started;
    assert.equal(env.liveTracks(), 0);
    assert.equal(env.sockets.length, 0);
  });

  it('отказ в микрофоне: start() бросает ошибку, а следующий запуск работает', async () => {
    const env = makeBrowser();
    env.fetchImpl = env.sessionResponse;
    env.gum = () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' }));
    const c = env.client();
    await assert.rejects(c.start(), { name: 'NotAllowedError' });
    assert.equal(c.active, false);
    assert.equal(c.state, 'idle');

    env.gum = null;
    await c.start();
    assert.equal(c.active, true);
    assert.equal(env.sockets.length, 1);
    assert.equal(env.liveTracks(), 1);
    c.stop();
    assert.equal(env.liveTracks(), 0);
  });

  it('события старого сокета после остановки ничего не делают', async () => {
    const env = makeBrowser();
    env.fetchImpl = env.sessionResponse;
    const errors = [];
    const c = env.client({ onError: (m) => errors.push(m) });
    await c.start();
    const old = env.sockets[0];
    c.stop();
    old.onerror?.();
    old.onclose?.({ code: 1006, reason: 'x' });
    await old.emit(audio(1));
    assert.deepEqual(errors, []);
    assert.deepEqual(env.played, []);
  });
});

describe('Голосовой клиент: прерванный ответ агента не доигрывается (CODE_REVIEW M6)', () => {
  it('аудио с event_id меньше прерывания отбрасывается', async () => {
    const env = makeBrowser();
    env.fetchImpl = env.sessionResponse;
    const c = env.client();
    await c.start();
    const ws = env.sockets[0];
    ws.open();
    await ws.emit(audio(1, 100));
    await ws.emit(audio(2, 100));
    await ws.emit({ type: 'interruption', interruption_event: { event_id: 3 } });
    await ws.emit(audio(2, 100)); // хвост прерванного ответа
    await ws.emit(audio(4, 200)); // новый ответ
    assert.deepEqual(env.played, [100, 100, 200]);
    c.stop();
  });

  it('посетитель перебил текстом: остаток текущего ответа не играет, следующий играет', async () => {
    const env = makeBrowser();
    env.fetchImpl = env.sessionResponse;
    const c = env.client();
    await c.start();
    const ws = env.sockets[0];
    ws.open();
    await ws.emit(audio(4, 100));
    assert.equal(c.sendUserMessage('другой вопрос'), true);
    await ws.emit(audio(4, 150)); // остаток прерванного ответа
    await ws.emit(audio(5, 200));
    assert.deepEqual(env.played, [100, 200]);
    assert.equal(ws.sent.at(-1).type, 'user_message');
    c.stop();
  });

  it('аудио без event_id по-прежнему играет', async () => {
    const env = makeBrowser();
    env.fetchImpl = env.sessionResponse;
    const c = env.client();
    await c.start();
    const ws = env.sockets[0];
    ws.open();
    await ws.emit({ type: 'audio', audio_event: { audio_base_64: pcm(100) } });
    assert.deepEqual(env.played, [100]);
    c.stop();
  });
});
