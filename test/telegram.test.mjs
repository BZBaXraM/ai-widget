import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LeadStore } from '../leads.mjs';
import { loadConfig, getPublicConfig } from '../config.mjs';
import { formatLeadMessage } from '../telegram.mjs';

const TOKEN = '123456:test-token';
const logger = () => {
  const errors = [];
  return { errors, error: (m) => errors.push(m), warn() {}, log() {} };
};
const settled = () => new Promise((r) => setTimeout(r, 60));
const store = (statuses, extra = {}) => {
  const calls = [];
  const log = logger();
  const s = new LeadStore({
    filePath: null,
    telegramBotToken: TOKEN,
    telegramChatId: '42',
    webhookRetryDelaysMs: [5, 5],
    logger: log,
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      const step = statuses[Math.min(calls.length - 1, statuses.length - 1)];
      if (typeof step === 'string') throw new Error(step);
      return new Response('{}', { status: step });
    },
    ...extra,
  });
  return { s, calls, log };
};

describe('Заявки в Telegram', () => {
  it('отправляет заявку со всеми полями, повторяет после сбоя и сохраняет статус', async () => {
    const { s, calls } = store([500, 200]);
    await s.create({ phone: '+994501234567', product: 'коробки для яблок', dimensions: '40×30×20 см', quantity: 25000, lang: 'ru' });
    await settled();
    assert.equal(calls.length, 2);
    assert.equal(calls[1].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
    assert.equal(calls[1].body.chat_id, '42');
    assert.equal(calls[1].body.parse_mode, undefined);
    assert.match(calls[1].body.text, /FLZ-[\s\S]*\+994501234567[\s\S]*коробки для яблок[\s\S]*40×30×20 см[\s\S]*25\s000 шт/);
    assert.equal((await s.list())[0].telegram.status, 'delivered');
  });

  it('повтор той же заявки второй раз не уведомляет', async () => {
    const { s, calls } = store([200]);
    await s.create({ phone: '+994501234567' });
    await s.create({ phone: '+994501234567' });
    await settled();
    assert.equal(calls.length, 1);
  });

  it('сбой Telegram не мешает вебхуку и заявке; токен не попадает в лог и статус', async () => {
    const { s, log } = store([200], {
      webhookUrl: 'https://crm.test/hook',
      fetchImpl: async (url) => {
        if (String(url).includes('telegram')) throw new Error(`bad url ${url}`);
        return new Response('x', { status: 200 });
      },
    });
    const lead = await s.create({ email: 'a@example.com' });
    assert.match(lead.leadId, /^FLZ-/);
    await settled();
    const saved = (await s.list())[0];
    assert.equal(saved.webhook.status, 'delivered');
    assert.equal(saved.telegram.status, 'failed');
    assert.doesNotMatch(JSON.stringify(saved) + log.errors.join(), /test-token/);
  });

  it('без номера чата ничего не отправляет; настройки не видны в браузере', async () => {
    const { s, calls } = store([200], { telegramChatId: '' });
    await s.create({ phone: '+994501234567' });
    await settled();
    assert.equal(calls.length, 0);
    const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { TELEGRAM_BOT_TOKEN: TOKEN, TELEGRAM_CHAT_ID: '42' } });
    assert.equal(cfg.telegramChatId, '42');
    assert.doesNotMatch(JSON.stringify(getPublicConfig(cfg)), /test-token|telegram/i);
  });

  it('нераспознанный товар — слова посетителя вместо пустой заявки', () => {
    const text = formatLeadMessage({ leadId: 'FLZ-1', createdAt: '2026-12-23T18:00:00Z', lang: 'az', contact: { phone: '+994501234567' }, specification: { purpose: 'Mənə zəng edin' } });
    assert.match(text, /Из переписки: Mənə zəng edin/);
    assert.match(text, /22:00/);
  });
});
