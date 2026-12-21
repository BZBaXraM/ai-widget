/**
 * FLAZER AI — Структурированные карточки заявок (Order Lead Card, раздел 12C ТЗ Sales Manager).
 * Сохраняет заявки в data/leads.json с уникальным номером FLZ-YYYYMMDD-XXXX
 * и опционально отправляет уведомление на LEAD_WEBHOOK_URL.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { SALES_FACTS, VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { normalizePhone, normalizeEmail } from './lead-guard.mjs';

function leadError(message, statusCode, code) {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function cleanStr(val, maxLen = 500) {
  if (val === undefined || val === null) return '';
  return String(val).trim().slice(0, maxLen);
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
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `FLZ-${y}${m}${d}-${rnd}`;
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
      phone: VERIFIED_COMPANY_CONTACTS.officePhone,
      email: VERIFIED_COMPANY_CONTACTS.salesEmail,
      officeEmail: VERIFIED_COMPANY_CONTACTS.email,
      quoteTurnaround: `до ${SALES_FACTS.customQuoteBusinessDays} рабочих дней`,
    },
  };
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
    fetchImpl = fetch,
    fileLimit = LEADS_FILE_LIMIT,
    dedupHours = 24,
    logger = console,
  } = {}) {
    this.filePath = filePath;
    this.dedupMs = dedupHours * 3600_000;
    this.memory = [];
    this.webhookUrl = String(webhookUrl || '').trim();
    this.fetchImpl = fetchImpl;
    this.fileLimit = fileLimit;
    this.logger = logger;
  }

  get archivePath() {
    return this.filePath ? this.filePath.replace(/\.json$/i, '') + '-archive.jsonl' : null;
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

    if (this.webhookUrl) {
      this._notifyWebhook(lead).catch((err) => {
        console.warn(`Lead webhook delivery failed (${lead.leadId}): ${err.message}`);
      });
    }

    return lead;
  }

  #findDuplicate(current, lead) {
    const since = Date.parse(lead.createdAt) - this.dedupMs;
    return current.find(
      (l) =>
        l &&
        Date.parse(l.createdAt) >= since &&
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

    const tmp = `${this.filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try {
      await fs.writeFile(tmp, JSON.stringify(current, null, 2), 'utf8');
      await fs.rename(tmp, this.filePath);
    } catch (err) {
      await fs.rm(tmp, { force: true });
      throw err;
    }
    return lead;
  }

  async _notifyWebhook(lead) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      await this.fetchImpl(this.webhookUrl, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lead),
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
