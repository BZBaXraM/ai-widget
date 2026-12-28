/**
 * Защита расходов: дневные лимиты посетителя, подсети и всего сервиса.
 *
 * Счётчики лежат в базе (usage_counters), поэтому перезапуск их не обнуляет. Посетитель — это
 * IPv4-адрес или сеть /64 для IPv6 (провайдер выдаёт её одному клиенту целиком), подсеть — /24 или /48:
 * смена адреса внутри сети провайдера и новые диалоги лимит не обходят. Сами адреса не хранятся, только хэш.
 */
import crypto from 'node:crypto';
import net from 'node:net';
import { dayRange } from './store.mjs';

function expandIpv6(ip) {
  const [head, tail = ''] = ip.split('%')[0].split('::');
  const h = head ? head.split(':') : [];
  const rest = ip.includes('::') ? (tail ? tail.split(':') : []) : [];
  const fill = ip.includes('::') ? Array(Math.max(0, 8 - h.length - rest.length)).fill('0') : [];
  return [...h, ...fill, ...rest].map((x) => parseInt(x || '0', 16).toString(16));
}

/** @returns {{client: string, subnet: string}} */
export function clientNetwork(rawIp) {
  let ip = String(rawIp || '').trim().replace(/^\[|\]$/g, '');
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) ip = mapped[1];
  if (net.isIPv4(ip)) return { client: ip, subnet: `${ip.split('.').slice(0, 3).join('.')}.0/24` };
  if (net.isIPv6(ip)) {
    const g = expandIpv6(ip);
    return { client: `${g.slice(0, 4).join(':')}::/64`, subnet: `${g.slice(0, 3).join(':')}::/48` };
  }
  return { client: ip || 'unknown', subnet: ip || 'unknown' };
}

/** Хэш посетителя: сам IP в базу не попадает. */
export function hashClient(ip, salt = '') {
  return crypto.createHash('sha256').update(`${salt}:${clientNetwork(ip).client}`).digest('hex').slice(0, 24);
}
export function hashSubnet(ip, salt = '') {
  return crypto.createHash('sha256').update(`net:${salt}:${clientNetwork(ip).subnet}`).digest('hex').slice(0, 24);
}

/**
 * Подпись IP посетителя от нашего PHP-прокси: X-Visitor-IP, X-Visitor-Time, X-Visitor-Signature =
 * HMAC-SHA256(секрет, "<время>.<ip>"). Без верной подписи заголовок игнорируется (ревью этапа 1, M7).
 */
export function signVisitorIp(ip, ts, secret) {
  return crypto.createHmac('sha256', secret).update(`${ts}.${ip}`).digest('hex');
}
export function verifiedVisitorIp(headers, secret, { now = Date.now(), maxAgeSec = 300 } = {}) {
  if (!secret) return null;
  const ip = String(headers['x-visitor-ip'] || '').trim();
  const ts = String(headers['x-visitor-time'] || '');
  const given = Buffer.from(String(headers['x-visitor-signature'] || ''));
  if (!net.isIP(ip) || !/^\d{9,11}$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > maxAgeSec) return null;
  const expected = Buffer.from(signVisitorIp(ip, ts, secret));
  return given.length === expected.length && crypto.timingSafeEqual(given, expected) ? ip : null;
}

export class UsageLimits {
  constructor({ store, cfg, now = () => Date.now() }) {
    this.store = store;
    this.cfg = cfg;
    this.now = now;
  }

  #day() {
    const { day, end } = dayRange(new Date(this.now()), this.cfg.usageUtcOffsetHours ?? 4);
    return { day, expiresAt: new Date(end) };
  }

  /** Списывает все счётчики сразу или ни одного. limit 0 — без лимита. */
  async #take(items) {
    const active = items.filter((i) => i.limit > 0 && i.key);
    if (active.length === 0) return { ok: true };
    const r = await this.store.consumeCounters(active);
    return r.ok ? r : { ok: false, code: active.find((i) => i.key === r.key)?.code || 'limit' };
  }

  /** Сообщение чата и, если нужно, новый диалог. */
  admitMessage({ client, subnet, newConversation = false }) {
    const { day, expiresAt } = this.#day();
    const c = this.cfg;
    const items = [
      { key: `msg:${day}:c:${client}`, limit: c.chatMessagesPerDay, code: 'daily_limit' },
      { key: `msg:${day}:n:${subnet}`, limit: c.chatMessagesPerDaySubnet, code: 'daily_limit' },
    ];
    if (newConversation) {
      items.push(
        { key: `conv:${day}:c:${client}`, limit: c.conversationsPerDay, code: 'daily_limit' },
        { key: `conv:${day}:n:${subnet}`, limit: c.conversationsPerDaySubnet, code: 'daily_limit' }
      );
    }
    return this.#take(items.map((i) => ({ ...i, amount: 1, expiresAt })));
  }

  /** Сообщение с контактом для заявки, жалоба или имя: модель не вызывается, предел отдельный. */
  admitContact({ client, subnet }) {
    const { day, expiresAt } = this.#day();
    const limit = this.cfg.contactMessagesPerDay ?? 0;
    return this.#take([
      { key: `lead-msg:${day}:c:${client}`, limit, amount: 1, expiresAt, code: 'daily_limit' },
      { key: `lead-msg:${day}:n:${subnet}`, limit: limit * 10, amount: 1, expiresAt, code: 'daily_limit' },
    ]);
  }

  /** Запрос к модели: общий потолок в минуту и час и дневные токены посетителя (резерв до запроса). */
  admitModel({ client = null, tokens = 0 }) {
    const { day, expiresAt } = this.#day();
    const now = this.now();
    const minute = Math.floor(now / 60_000);
    const hour = Math.floor(now / 3_600_000);
    return this.#take([
      { key: `llm:m:${minute}`, amount: 1, limit: this.cfg.llmRequestsPerMinute, expiresAt: new Date((minute + 1) * 60_000), code: 'llm_busy' },
      { key: `llm:h:${hour}`, amount: 1, limit: this.cfg.llmRequestsPerHour, expiresAt: new Date((hour + 1) * 3_600_000), code: 'llm_busy' },
      { key: client && `tok:${day}:c:${client}`, amount: tokens, limit: this.cfg.chatTokensPerDay, expiresAt, code: 'visitor_tokens' },
    ]);
  }

  /** После запроса: заменить резерв посетителя фактическим расходом. */
  async settleModel({ client, reserved, actual }) {
    if (!client || !(this.cfg.chatTokensPerDay > 0) || reserved === actual) return;
    const { day, expiresAt } = this.#day();
    await this.store.adjustCounter({ key: `tok:${day}:c:${client}`, delta: actual - reserved, expiresAt });
  }

  #voice(kind, { client, amount = 1, perClient, total }) {
    const { day, expiresAt } = this.#day();
    return [
      { key: `${kind}:${day}:c:${client}`, amount, limit: perClient, expiresAt, code: `${kind}_client` },
      { key: `${kind}:${day}:all`, amount, limit: total, expiresAt, code: `${kind}_total` },
    ];
  }
  #voiceItems(kind, client, amount) {
    const c = this.cfg;
    const limits = {
      session: { perClient: c.voiceSessionsPerDay, total: c.voiceSessionsPerDayTotal },
      stt: { perClient: c.sttRequestsPerDay, total: c.sttRequestsPerDayTotal },
      tts: { perClient: c.ttsCharsPerDay, total: c.dailyTtsCharLimit },
    }[kind];
    return this.#voice(kind, { client, amount, ...limits });
  }
  /** @param {'session'|'stt'|'tts'} kind */
  admitVoice(kind, client, amount = 1) {
    return this.#take(this.#voiceItems(kind, client, amount));
  }
  /** Вернуть списанное, если платный вызов не состоялся. */
  async refundVoice(kind, client, amount = 1) {
    for (const i of this.#voiceItems(kind, client, amount)) {
      if (i.limit > 0) await this.store.adjustCounter({ key: i.key, delta: -amount, expiresAt: i.expiresAt });
    }
  }
}

/** Дневной бюджет модели: журнал llm_requests + резерв запросов, которые ещё выполняются. */
export class ModelBudget {
  constructor({ store, cfg, onAlert = () => {} }) {
    this.store = store;
    this.cfg = cfg;
    this.onAlert = onAlert;
    this.inflightTokens = 0;
    this.inflightUsd = 0;
    this.alerted = new Set();
  }

  async reserve({ tokens, usd }) {
    const limitTokens = this.cfg.dailyTokenLimit || 0;
    const limitUsd = this.cfg.dailyBudgetUsd || 0;
    if (limitTokens || limitUsd) {
      const u = await this.store.usageForDay();
      this.#alert(u);
      if (
        (limitTokens && u.totalTokens + this.inflightTokens + tokens > limitTokens) ||
        (limitUsd && u.costUsd + this.inflightUsd + usd > limitUsd)
      ) {
        this.#alert(u, true);
        return { ok: false };
      }
    }
    this.inflightTokens += tokens;
    this.inflightUsd += usd;
    let open = true;
    return {
      ok: true,
      release: () => {
        if (!open) return;
        open = false;
        this.inflightTokens -= tokens;
        this.inflightUsd -= usd;
      },
    };
  }

  /** Предупреждения на 50, 80 и 100 % — по одному в сутки. */
  #alert(u, exhausted = false) {
    const ratio = Math.max(
      this.cfg.dailyTokenLimit ? u.totalTokens / this.cfg.dailyTokenLimit : 0,
      this.cfg.dailyBudgetUsd ? u.costUsd / this.cfg.dailyBudgetUsd : 0
    );
    const level = exhausted ? 100 : ratio >= 0.8 ? 80 : ratio >= 0.5 ? 50 : 0;
    const key = `${u.day}:${level}`;
    if (!level || this.alerted.has(key)) return;
    if (this.alerted.size > 100) this.alerted.clear();
    this.alerted.add(key);
    this.onAlert({
      type: 'llm_budget',
      level,
      day: u.day,
      totalTokens: u.totalTokens,
      costUsd: u.costUsd,
      dailyTokenLimit: this.cfg.dailyTokenLimit || null,
      dailyBudgetUsd: this.cfg.dailyBudgetUsd || null,
    });
  }
}
