/**
 * FLAZER AI — защита заявок от спама и подделок (CODE_REVIEW H2).
 *
 * - Контакт обязателен и проверяется по формату: телефон (Азербайджан или международный E.164) или email.
 * - POST /api/leads принимает только leadToken, выданный сервером вместе с ответом чата
 *   (привязан к диалогу) или с голосовой сессией. Без токена заявку не создать скриптом «в лоб».
 * - Лимиты: заявок с одного посетителя в сутки и заявок на один токен (диалог/сессию).
 * Счётчики хранятся в памяти процесса — сервис запускается одним процессом.
 */

import crypto from 'node:crypto';
import { ClaimsSigner } from './tts-guard.mjs';
import { dayRange } from './store.mjs';

/**
 * Телефон в едином виде +<цифры> или null.
 * Азербайджан: +994XXXXXXXXX, 994XXXXXXXXX, 0XXXXXXXXX (код оператора/города не с нуля).
 * Другие страны: только с «+» и 8–15 цифр (E.164).
 */
export function normalizePhone(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 40 || /[^\d\s()+.-]/.test(s)) return null;
  const digits = s.replace(/\D/g, '');
  const plus = s.startsWith('+');
  let local = null;
  if (/^994\d{9}$/.test(digits)) local = digits.slice(3);
  else if (!plus && /^0\d{9}$/.test(digits)) local = digits.slice(1);
  if (local !== null) return /^[1-9]\d{8}$/.test(local) ? `+994${local}` : null;
  if (plus && /^[1-9]\d{7,14}$/.test(digits)) return `+${digits}`;
  return null;
}

/** Email в нижнем регистре или null. */
export function normalizeEmail(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s || s.length > 160) return null;
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(s) ? s : null;
}

export class LeadGuard {
  /**
   * @param {object} opts
   * @param {string} [opts.secret] Секрет подписи (пусто — случайный на время жизни процесса).
   * @param {number} [opts.ttlSec] Срок действия leadToken.
   * @param {number} [opts.perClientPerDay] Новых заявок с одного посетителя в сутки (0 — без лимита).
   * @param {number} [opts.perTokenMax] Новых заявок на один диалог или голосовую сессию (0 — без лимита).
   */
  constructor({
    secret = '',
    ttlSec = 24 * 3600,
    perClientPerDay = 5,
    perTokenMax = 3,
    utcOffsetHours = 4,
    now = () => Date.now(),
  } = {}) {
    this.signer = new ClaimsSigner({ secret, purpose: 'lead', now });
    this.ttlSec = ttlSec;
    this.perClientPerDay = perClientPerDay;
    this.perTokenMax = perTokenMax;
    this.utcOffsetHours = utcOffsetHours;
    this.now = now;
    this.day = null;
    this.byClient = new Map();
    this.byRef = new Map();
  }

  /** Токен для диалога чата (conv:<uuid>) или голосовой сессии (sess:<случайное>). */
  issue(ref) {
    return this.signer.sign({ r: String(ref) }, this.ttlSec);
  }

  issueForSession() {
    return this.issue(`sess:${crypto.randomBytes(9).toString('base64url')}`);
  }

  /** @returns {{ok: true, ref: string} | {ok: false, reason: string}} */
  verify(token) {
    const r = this.signer.verify(token);
    if (!r.ok) return r;
    if (typeof r.claims.r !== 'string' || !r.claims.r) return { ok: false, reason: 'malformed' };
    return { ok: true, ref: r.claims.r };
  }

  #roll() {
    const day = dayRange(new Date(this.now()), this.utcOffsetHours).day;
    if (day !== this.day) {
      this.day = day;
      this.byClient.clear();
    }
    if (this.byRef.size > 50_000) this.byRef.clear();
  }

  /** Можно ли создать ещё одну заявку. Ничего не списывает. */
  check({ clientKey = '', ref = '' } = {}) {
    this.#roll();
    if (this.perClientPerDay > 0 && clientKey && (this.byClient.get(clientKey) || 0) >= this.perClientPerDay) {
      return { ok: false, code: 'lead_limit_client' };
    }
    if (this.perTokenMax > 0 && ref && (this.byRef.get(ref) || 0) >= this.perTokenMax) {
      return { ok: false, code: 'lead_limit_conversation' };
    }
    return { ok: true };
  }

  /** Учитывает созданную (не повторную) заявку. */
  record({ clientKey = '', ref = '' } = {}) {
    this.#roll();
    if (clientKey) this.byClient.set(clientKey, (this.byClient.get(clientKey) || 0) + 1);
    if (ref) this.byRef.set(ref, (this.byRef.get(ref) || 0) + 1);
  }
}
