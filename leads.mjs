/**
 * FLAZER AI — Структурированные карточки заявок (Order Lead Card, раздел 12C ТЗ Sales Manager).
 * Сохраняет заявки в data/leads.json с уникальным номером FLZ-YYYYMMDD-XXXX
 * и опционально отправляет уведомление на LEAD_WEBHOOK_URL, в Telegram и на почту (Resend).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { SALES_FACTS, VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { normalizePhone, normalizeEmail } from './lead-guard.mjs';
import { emailRequest } from './email.mjs';
import { formatLeadMessage, telegramRequest } from './telegram.mjs';

function leadError(message, statusCode, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function cleanStr(val, maxLen = 500) {
  if (val === undefined || val === null) return '';
  // Перевод строки в поле подделал бы лишнюю строку («Телефон: …») в письме или Telegram.
  return String(val).replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ').trim().slice(0, maxLen);
}

function parseQuantity(val) {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.floor(val));
  const digits = String(val).replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) ? n : null;
}

export function generateLeadId(now = new Date()) {
  // Дата в номере — по Баку: ночью по UTC ещё вчера.
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baku', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now).replace(/\D/g, '');
  const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `FLZ-${day}-${rnd}`;
}

/**
 * @param {object} raw Поля заявки от посетителя или модели.
 * @param {object} [trusted] Данные, которые знает только сервер (CODE_REVIEW H2):
 *   transcript — переписка из базы, conversationId, source.
 */
export function normalizeLeadPayload(raw = {}, trusted = {}) {
  const quantity = parseQuantity(raw.quantity);
  const warnings = [];
  if (quantity !== null && quantity > 0 && quantity < SALES_FACTS.minOrderQuantity) {
    warnings.push(
      `Указанный тираж (${quantity.toLocaleString('ru-RU')}) ниже минимального тиража производства (${SALES_FACTS.minOrderQuantity.toLocaleString('ru-RU')} коробок). Возможен бесплатный пробный образец на SINajet.`
    );
  }

  const now = new Date();
  const openQuestions = Array.isArray(raw.openQuestions)
    ? raw.openQuestions.map((q) => cleanStr(q, 240)).filter(Boolean).slice(0, 12)
    : cleanStr(raw.openQuestions, 500)
      ? [cleanStr(raw.openQuestions, 500)]
      : [];

  return {
    leadId: generateLeadId(now),
    createdAt: now.toISOString(),
    status: 'new',
    lang: ['az', 'ru', 'en', 'tr'].includes(String(raw.lang || '').toLowerCase())
      ? String(raw.lang).toLowerCase()
      : 'ru',
    contact: {
      company: cleanStr(raw.company, 160),
      name: cleanStr(raw.contactName || raw.name, 160),
      phone: normalizePhone(raw.phone) || '',
      email: normalizeEmail(raw.email) || '',
    },
    source: cleanStr(trusted.source, 20) || 'api',
    conversationId: cleanStr(trusted.conversationId, 64) || null,
    specification: {
      product: cleanStr(raw.product, 160),
      purpose: cleanStr(raw.purpose || raw.product, 300),
      construction: cleanStr(raw.construction || raw.boxType || raw.fefcoCode, 200),
      dimensions: cleanStr(raw.dimensions, 160),
      layers: cleanStr(raw.layers, 60),
      flute: cleanStr(raw.flute || raw.profile, 60),
      color: cleanStr(raw.color, 60),
      quantity,
      printing: cleanStr(raw.printing, 200),
      artworkRef: cleanStr(raw.artworkRef || raw.fileUrl, 300),
      usageConditions: cleanStr(raw.usageConditions, 300),
      desiredDeadline: cleanStr(raw.desiredDeadline || raw.deadline, 160),
      pickupNote: cleanStr(raw.pickupNote, 200) || 'Самовывоз с фабрики (Баку, пос. Бакиханов)',
    },
    openQuestions,
    warnings,
    summary: cleanStr(raw.summary || raw.notes, 1500),
    // Переписка — только из базы сервера: присланную клиентом историю менеджер не увидит.
    transcript: Array.isArray(trusted.transcript)
      ? trusted.transcript
          .slice(-20)
          .map((t) => ({
            role: t?.role === 'assistant' ? 'assistant' : 'user',
            content: cleanStr(t?.content, 1000),
          }))
          .filter((t) => t.content)
      : [],
    managerContacts: {
      phone: VERIFIED_COMPANY_CONTACTS.salesPhone,
      email: VERIFIED_COMPANY_CONTACTS.salesEmail,
      officeEmail: VERIFIED_COMPANY_CONTACTS.email,
      quoteTurnaround: `до ${SALES_FACTS.customQuoteBusinessDays} рабочих дней`,
    },
  };
}

/** Тот же контакт, но назван другой товар, размер или тираж: это новый заказ, менеджер должен о нём узнать. */
function isAnotherOrder(previous, lead) {
  const norm = (v) => String(v ?? '').toLowerCase().replace(/[\s.,]+/g, ' ').trim();
  return ['product', 'dimensions', 'quantity'].some((key) => {
    const next = norm(lead.specification?.[key]);
    return next && next !== norm(previous.specification?.[key]);
  });
}

/** Сколько заявок держать в leads.json; более старые переносятся в архив (leads-archive.jsonl), не удаляются. */
export const LEADS_FILE_LIMIT = 1000;

/**
 * Хранилище заявок в data/leads.json.
 *
 * Записи идут строго по очереди (CODE_REVIEW C2): раньше параллельные POST /api/leads читали
 * один и тот же файл и перезаписывали друг друга — из 20 одновременных заявок сохранялась одна.
 * Файл пишется атомарно (временный файл + rename), поэтому сбой посреди записи не портит его.
 * Повреждённый файл не затирается: он сохраняется рядом как leads.json.corrupt-<время>.
 * Очередь работает в пределах одного процесса — сервис запускается одним процессом.
 */
export class LeadStore {
  #queue = Promise.resolve();

  constructor({
    filePath,
    webhookUrl = '',
    webhookSecret = '',
    webhookRetryDelaysMs = [2_000, 15_000, 60_000],
    webhookTimeoutMs = 8_000,
    telegramBotToken = '',
    telegramChatId = '',
    email = null,
    fetchImpl = fetch,
    fileLimit = LEADS_FILE_LIMIT,
    dedupHours = 24,
    logger = console,
  } = {}) {
    this.filePath = filePath;
    this.dedupMs = dedupHours * 3600_000;
    this.memory = [];
    this.webhookUrl = String(webhookUrl || '').trim();
    this.webhookSecret = String(webhookSecret || '');
    this.webhookRetryDelaysMs = webhookRetryDelaysMs;
    this.webhookTimeoutMs = webhookTimeoutMs;
    this.telegramBotToken = String(telegramBotToken || '').trim();
    this.telegramChatId = String(telegramChatId || '').trim();
    // { apiKey, from, to: [адреса], prefix } — письма через Resend
    this.email = email?.apiKey && email.from && email.to?.length ? email : null;
    this.inFlight = new Set();
    this.fetchImpl = fetchImpl;
    this.fileLimit = fileLimit;
    this.logger = logger;
  }

  get archivePath() {
    return this.filePath ? this.filePath.replace(/\.json$/i, '') + '-archive.jsonl' : null;
  }

  /** Настроенные каналы доставки. Имя канала — поле заявки, где хранится статус. */
  get channels() {
    return [this.webhookUrl && 'webhook', this.telegramBotToken && this.telegramChatId && 'telegram', this.email && 'email'].filter(Boolean);
  }

  /** Список заявок. Если файл повреждён — ошибка, а не пустой список. */
  async list() {
    if (!this.filePath) return [...this.memory];
    await this.#queue; // не читать файл посреди записи
    return this.#read();
  }

  async #read() {
    let raw;
    try {
      raw = await fs.readFile(this.filePath, 'utf8');
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error(`${this.filePath}: ожидался массив заявок`);
    return parsed;
  }

  /**
   * Создаёт заявку. Нужен телефон или email в правильном формате.
   * Повтор с тем же телефоном или email за dedupHours не создаёт новую заявку и не вызывает вебхук:
   * возвращается прежняя с duplicate: true.
   * @param {object} rawPayload
   * @param {object} [trusted] см. normalizeLeadPayload
   */
  async create(rawPayload, trusted = {}) {
    const hasPhone = cleanStr(rawPayload?.phone) !== '';
    const hasEmail = cleanStr(rawPayload?.email) !== '';
    if (!hasPhone && !hasEmail) {
      throw leadError('Укажите телефон или email для связи', 400, 'lead_contact_required');
    }
    const lead = normalizeLeadPayload(rawPayload, trusted);
    for (const channel of this.channels) lead[channel] = { status: 'pending', attempts: 0 };
    if (!lead.contact.phone && !lead.contact.email) {
      throw leadError(
        'Телефон или email указан в неверном формате (пример: +994 50 123 45 67 или name@company.az)',
        400,
        'lead_contact_invalid'
      );
    }

    const run = this.#queue.then(() => this.#append(lead));
    this.#queue = run.catch(() => {});
    const saved = await run;
    if (saved.duplicate) return saved;

    for (const channel of this.channels) this.#deliverInBackground(channel, lead);

    return lead;
  }

  #findDuplicate(current, lead) {
    const since = Date.parse(lead.createdAt) - this.dedupMs;
    return current.find(
      (l) =>
        l &&
        Date.parse(l.createdAt) >= since &&
        !isAnotherOrder(l, lead) &&
        ((lead.contact.phone && l.contact?.phone === lead.contact.phone) ||
          (lead.contact.email && l.contact?.email === lead.contact.email))
    );
  }

  async #append(lead) {
    if (!this.filePath) {
      const dup = this.#findDuplicate(this.memory, lead);
      if (dup) return { ...dup, duplicate: true };
      this.memory.unshift(lead);
      this.memory.length = Math.min(this.memory.length, this.fileLimit);
      return lead;
    }
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    let current;
    try {
      current = await this.#read();
    } catch (err) {
      // Не теряем то, что было в файле: откладываем его в сторону и начинаем новый.
      const backup = `${this.filePath}.corrupt-${Date.now()}`;
      await fs.rename(this.filePath, backup);
      this.logger.error(`leads: ${this.filePath} не читается (${err.message}); сохранён как ${backup}`);
      current = [];
    }
    const dup = this.#findDuplicate(current, lead);
    if (dup) return { ...dup, duplicate: true };
    while (current.some((l) => l?.leadId === lead.leadId)) lead.leadId = generateLeadId();
    current.unshift(lead);

    if (current.length > this.fileLimit) {
      const overflow = current.slice(this.fileLimit);
      // Архив пишется до сокращения основного файла: при сбое заявка окажется в двух местах, но не пропадёт.
      await fs.appendFile(this.archivePath, overflow.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
      current = current.slice(0, this.fileLimit);
    }

    await this.#write(current);
    return lead;
  }

  async #write(current) {
    const tmp = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(current, null, 2), 'utf8');
      await fs.rename(tmp, this.filePath);
    } catch (err) {
      await fs.rm(tmp, { force: true });
      throw err;
    }
  }

  /**
   * Срок хранения: переписка внутри заявки удаляется через transcriptDays, сама заявка (и в архиве) — через leadDays.
   * 0 — хранить всегда. Заявка с нечитаемой датой не трогается.
   * @returns {Promise<{leads: number, transcripts: number}>}
   */
  purgeOld({ leadDays = 365, transcriptDays = 90, now = Date.now() } = {}) {
    const removed = { leads: 0, transcripts: 0 };
    const older = (l, days) => days > 0 && now - Date.parse(l?.createdAt) > days * 24 * 3600_000;
    const sweep = (leads) =>
      leads.filter((l) => {
        if (older(l, leadDays)) {
          removed.leads += 1;
          return false;
        }
        if (l?.transcript?.length && older(l, transcriptDays)) {
          l.transcript = [];
          removed.transcripts += 1;
        }
        return true;
      });
    const run = this.#queue.then(async () => {
      if (!this.filePath) {
        this.memory = sweep(this.memory);
        return removed;
      }
      const kept = sweep(await this.#read());
      if (removed.leads || removed.transcripts) await this.#write(kept);
      const before = removed.leads + removed.transcripts;
      const raw = await fs.readFile(this.archivePath, 'utf8').catch((err) => (err.code === 'ENOENT' ? '' : Promise.reject(err)));
      if (raw) {
        const lines = raw.split('\n').filter(Boolean).flatMap((line) => {
          try {
            return sweep([JSON.parse(line)]).map((l) => JSON.stringify(l));
          } catch {
            return [line]; // повреждённую строку не теряем
          }
        });
        if (removed.leads + removed.transcripts > before) {
          const tmp = `${this.archivePath}.${process.pid}.tmp`;
          await fs.writeFile(tmp, lines.length ? `${lines.join('\n')}\n` : '', 'utf8');
          await fs.rename(tmp, this.archivePath);
        }
      }
      return removed;
    });
    this.#queue = run.catch(() => {});
    return run;
  }

  /** Обновляет статус доставки у заявки (через ту же очередь записи). */
  #setStatus(leadId, channel, status) {
    const run = this.#queue.then(async () => {
      if (!this.filePath) {
        const l = this.memory.find((x) => x.leadId === leadId);
        if (l) l[channel] = status;
        return;
      }
      const current = await this.#read();
      const l = current.find((x) => x?.leadId === leadId);
      if (!l) return; // уже в архиве — статус не обновляем
      l[channel] = status;
      await this.#write(current);
    });
    this.#queue = run.catch(() => {});
    return run;
  }

  /**
   * Доставка заявки на LEAD_WEBHOOK_URL, в Telegram или на почту (CODE_REVIEW M7).
   * Успех — только HTTP 2xx. Сбой сети, таймаут, 408/429/5xx — повтор через webhookRetryDelaysMs;
   * прочие 4xx — без повторов (адрес или формат не принимает заявку). Итог пишется в lead.webhook / lead.telegram / lead.email
   * (pending → delivered / failed) и виден в GET /api/leads; провал — в лог сервера как ошибка.
   * Тело подписывается: X-Flazer-Signature: sha256=HMAC(LEAD_WEBHOOK_SECRET, "<timestamp>.<body>").
   * @returns {Promise<object>} итоговый статус
   */
  deliverWebhook(lead) {
    return this.#deliver('webhook', lead);
  }

  #deliverInBackground(channel, lead) {
    this.#deliver(channel, lead).catch((err) => this.logger.error(`Lead ${channel} delivery crashed (${lead?.leadId}): ${err.message}`));
  }

  async #deliver(channel, lead) {
    const flight = `${channel}:${lead.leadId}`;
    if (!this.channels.includes(channel) || this.inFlight.has(flight)) return lead[channel] || null;
    this.inFlight.add(flight);
    const { webhook: _webhook, telegram: _telegram, email: _email, ...payload } = lead;
    const body = JSON.stringify(payload);
    const maxAttempts = this.webhookRetryDelaysMs.length + 1;
    let attempts = Number(lead[channel]?.attempts) || 0;
    let status;
    try {
      for (let i = 0; i < maxAttempts; i += 1) {
        if (i > 0) await new Promise((r) => setTimeout(r, this.webhookRetryDelaysMs[i - 1]).unref?.());
        attempts += 1;
        const send = async () => (channel === 'telegram' ? this.#postTelegram(payload) : channel === 'email' ? this.#postEmail(payload) : this.#postWebhook(lead.leadId, body, attempts));
        const result = await send().catch((err) => ({ ok: false, error: err.message, retryable: false }));
        const at = new Date().toISOString();
        if (result.ok) {
          status = { status: 'delivered', attempts, deliveredAt: at };
          break;
        }
        status = { status: 'failed', attempts, lastAttemptAt: at, lastError: result.error, retryable: result.retryable };
        if (!result.retryable) break;
        if (i < maxAttempts - 1) await this.#setStatus(lead.leadId, channel, { ...status, status: 'pending' }).catch(() => {});
      }
      if (status.status === 'failed') {
        this.logger.error(`Lead ${channel} delivery failed (${lead.leadId}) after ${status.attempts} attempt(s): ${status.lastError}`);
      }
      lead[channel] = status;
      await this.#setStatus(lead.leadId, channel, status).catch((err) => {
        this.logger.error(`leads: could not save ${channel} status for ${lead.leadId}: ${err.message}`);
      });
      return status;
    } finally {
      this.inFlight.delete(flight);
    }
  }

  async #postWebhook(leadId, body, attempt) {
    const ts = String(Math.floor(Date.now() / 1000));
    const headers = {
      'Content-Type': 'application/json',
      'X-Flazer-Lead-Id': leadId,
      'X-Flazer-Delivery-Attempt': String(attempt),
      'X-Flazer-Timestamp': ts,
    };
    if (this.webhookSecret) {
      headers['X-Flazer-Signature'] = `sha256=${crypto.createHmac('sha256', this.webhookSecret).update(`${ts}.${body}`).digest('hex')}`;
    }
    return this.#post(this.webhookUrl, { method: 'POST', headers, body });
  }

  async #postTelegram(lead) {
    const { url, init } = telegramRequest({ token: this.telegramBotToken, chatId: this.telegramChatId, text: formatLeadMessage(lead) });
    const result = await this.#post(url, init);
    // Токен — часть адреса: в лог и в заявку он попасть не должен.
    return result.error ? { ...result, error: result.error.replaceAll(this.telegramBotToken, '***') } : result;
  }

  async #postEmail(lead) {
    const { url, init } = emailRequest({ ...this.email, lead });
    const result = await this.#post(url, init);
    return result.error ? { ...result, error: result.error.replaceAll(this.email.apiKey, '***') } : result;
  }

  async #post(url, init) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.webhookTimeoutMs);
    try {
      const res = await this.fetchImpl(url, { ...init, signal: ctrl.signal });
      if (res.ok) return { ok: true };
      return { ok: false, error: `HTTP ${res.status}`, retryable: res.status === 408 || res.status === 429 || res.status >= 500 };
    } catch (err) {
      return { ok: false, error: err.name === 'AbortError' ? `timeout ${this.webhookTimeoutMs} ms` : err.message, retryable: true };
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * После перезапуска: дослать заявки, доставка которых прервалась (pending) или упала с временной ошибкой.
   * @returns {Promise<number>} сколько заявок поставлено в доставку
   */
  async retryPendingWebhooks({ maxAgeHours = 72 } = {}) {
    if (!this.channels.length) return 0;
    const since = Date.now() - maxAgeHours * 3600_000;
    const leads = await this.list();
    let count = 0;
    for (const l of leads) {
      if (!l || Date.parse(l.createdAt) < since) continue;
      for (const channel of this.channels) {
        const s = l[channel];
        if (s?.status !== 'pending' && !(s?.status === 'failed' && s.retryable)) continue;
        this.#deliverInBackground(channel, l);
        count += 1;
      }
    }
    return count;
  }
}
