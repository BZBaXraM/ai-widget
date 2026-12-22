/**
 * FLAZER AI — защита платного синтеза речи (CODE_REVIEW H1).
 *
 * /api/tts озвучивает только то, что сервер сам сказал посетителю: к каждому ответу чата
 * и к приветствию голосовой сессии прикладывается ttsToken — HMAC от хеша текста и срока действия.
 * Произвольный текст без токена не синтезируется. Голос и модель — только из белого списка,
 * расход ограничен дневными лимитами символов (usage-limits.mjs), повторное прослушивание берётся из кэша.
 */

import crypto from 'node:crypto';

const b64url = (str) => Buffer.from(str, 'utf8').toString('base64url');
const textHash = (text) => crypto.createHash('sha256').update(String(text), 'utf8').digest('base64url').slice(0, 32);

/**
 * Подписанный токен с полями (HMAC-SHA256). purpose входит в подпись: токен озвучки
 * нельзя выдать за токен заявки и наоборот, даже при общем секрете.
 */
export class ClaimsSigner {
  constructor({ secret = '', purpose = 'generic', now = () => Date.now() } = {}) {
    this.key = secret ? Buffer.from(String(secret), 'utf8') : crypto.randomBytes(32);
    this.purpose = purpose;
    this.now = now;
  }

  #mac(payload) {
    return crypto.createHmac('sha256', this.key).update(`${this.purpose}.${payload}`).digest('base64url');
  }

  sign(claims, ttlSec) {
    const payload = b64url(JSON.stringify({ ...claims, e: Math.floor(this.now() / 1000) + ttlSec }));
    return `${payload}.${this.#mac(payload)}`;
  }

  /** @returns {{ok: true, claims: object} | {ok: false, reason: string}} */
  verify(token) {
    if (typeof token !== 'string' || !token || token.length > 600) return { ok: false, reason: 'missing' };
    const dot = token.indexOf('.');
    if (dot <= 0) return { ok: false, reason: 'malformed' };
    const payload = token.slice(0, dot);
    const given = Buffer.from(token.slice(dot + 1));
    const expected = Buffer.from(this.#mac(payload));
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      return { ok: false, reason: 'signature' };
    }
    let claims;
    try {
      claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    } catch {
      return { ok: false, reason: 'malformed' };
    }
    if (!claims || typeof claims.e !== 'number' || claims.e * 1000 < this.now()) return { ok: false, reason: 'expired' };
    return { ok: true, claims };
  }
}

export class TtsTokenSigner {
  /**
   * @param {object} opts
   * @param {string} [opts.secret] Секрет HMAC. Пустой — случайный на время жизни процесса
   *   (после перезапуска старые ответы озвучить нельзя, новые — можно).
   * @param {number} [opts.ttlSec] Срок действия токена.
   */
  constructor({ secret = '', ttlSec = 2 * 3600, now = () => Date.now() } = {}) {
    this.signer = new ClaimsSigner({ secret, purpose: 'tts', now });
    this.ttlSec = ttlSec;
  }

  /** Токен для конкретного текста. skipNormalization — текст уже подготовлен к озвучке сервером. */
  sign(text, { skipNormalization = false } = {}) {
    const clean = String(text || '').trim();
    if (!clean) return null;
    return this.signer.sign({ h: textHash(clean), n: skipNormalization ? 1 : 0 }, this.ttlSec);
  }

  /** @returns {{ok: true, skipNormalization: boolean} | {ok: false, reason: string}} */
  verify(token, text) {
    const r = this.signer.verify(token);
    if (!r.ok) return r;
    if (r.claims.h !== textHash(String(text || '').trim())) return { ok: false, reason: 'text' };
    return { ok: true, skipNormalization: r.claims.n === 1 };
  }
}

/** Кэш готовой озвучки в памяти (LRU по суммарному размеру). */
export class AudioCache {
  constructor({ maxBytes = 32 * 1024 * 1024 } = {}) {
    this.maxBytes = maxBytes;
    this.bytes = 0;
    this.items = new Map();
  }
  key(params) {
    return crypto.createHash('sha256').update(JSON.stringify(params)).digest('base64url');
  }
  get(key) {
    const item = this.items.get(key);
    if (!item) return null;
    this.items.delete(key);
    this.items.set(key, item);
    return item;
  }
  set(key, item) {
    if (item.audio.length > this.maxBytes / 4) return;
    if (this.items.has(key)) this.bytes -= this.items.get(key).audio.length;
    this.items.delete(key);
    this.items.set(key, item);
    this.bytes += item.audio.length;
    for (const [k, v] of this.items) {
      if (this.bytes <= this.maxBytes) break;
      this.items.delete(k);
      this.bytes -= v.audio.length;
    }
  }
}

/** Возвращает значение из белого списка или fallback (запрошенное посетителем вне списка игнорируется). */
export function pickAllowed(requested, allowed, fallback) {
  const value = String(requested || '').trim();
  return value && allowed.has(value) ? value : fallback;
}
