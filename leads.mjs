/**
 * FLAZER AI — Структурированные карточки заявок (Order Lead Card, раздел 12C ТЗ Sales Manager).
 * Сохраняет заявки в data/leads.json с уникальным номером FLZ-YYYYMMDD-XXXX
 * и опционально отправляет уведомление на LEAD_WEBHOOK_URL.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { SALES_FACTS, VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';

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

export function normalizeLeadPayload(raw = {}) {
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
      phone: cleanStr(raw.phone, 60),
      email: cleanStr(raw.email, 160),
    },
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
    transcript: Array.isArray(raw.transcript)
      ? raw.transcript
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

export class LeadStore {
  constructor({ filePath, webhookUrl = '', fetchImpl = fetch } = {}) {
    this.filePath = filePath;
    this.webhookUrl = String(webhookUrl || '').trim();
    this.fetchImpl = fetchImpl;
  }

  async list() {
    if (!this.filePath) return [];
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  async create(rawPayload) {
    const hasContact = Boolean(
      cleanStr(rawPayload?.phone) || cleanStr(rawPayload?.email) || cleanStr(rawPayload?.contactName || rawPayload?.name)
    );
    const hasNeed = Boolean(
      cleanStr(rawPayload?.purpose || rawPayload?.product) ||
        cleanStr(rawPayload?.construction || rawPayload?.boxType || rawPayload?.fefcoCode) ||
        cleanStr(rawPayload?.summary || rawPayload?.notes)
    );
    if (!hasContact && !hasNeed) {
      const err = new Error('Укажите контактные данные или параметры упаковки для создания заявки');
      err.statusCode = 400;
      throw err;
    }

    const lead = normalizeLeadPayload(rawPayload);

    if (this.filePath) {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const current = await this.list();
      current.unshift(lead);
      const bounded = current.slice(0, 1000);
      await fs.writeFile(this.filePath, JSON.stringify(bounded, null, 2), 'utf8');
    }

    if (this.webhookUrl) {
      this._notifyWebhook(lead).catch((err) => {
        console.warn(`Lead webhook delivery failed (${lead.leadId}): ${err.message}`);
      });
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
