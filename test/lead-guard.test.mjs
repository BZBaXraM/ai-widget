import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePhone, normalizeEmail, LeadGuard } from '../lead-guard.mjs';
import { LeadStore } from '../leads.mjs';
import { TtsTokenSigner } from '../tts-guard.mjs';
import { loadConfig } from '../config.mjs';
import { createAssistantApp } from '../server.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('lead-guard.mjs (CODE_REVIEW H2)', () => {
  it('телефон: только реальный номер', () => {
    assert.equal(normalizePhone('+994 50 123 45 67'), '+994501234567');
    assert.equal(normalizePhone('050-123-45-67'), '+994501234567');
    assert.equal(normalizePhone('(994) 12 404 00 00'), '+994124040000');
    assert.equal(normalizePhone('+7 912 345 67 89'), '+79123456789');
    assert.equal(normalizePhone('+90 532 123 45 67'), '+905321234567');
    for (const bad of ['400 300 200', '50 000 000', '20000', '0001234567', '+994 01 234 56 78', '+1 23', 'позвоните', '12345678901']) {
      assert.equal(normalizePhone(bad), null, bad);
    }
  });

  it('email: формат и нижний регистр', () => {
    assert.equal(normalizeEmail(' Sales@Flazer.AZ '), 'sales@flazer.az');
    assert.equal(normalizeEmail('not-an-email'), null);
    assert.equal(normalizeEmail('a@b'), null);
  });

  it('leadToken: подпись, назначение и лимиты', () => {
    const guard = new LeadGuard({ secret: 'k', perClientPerDay: 2, perTokenMax: 1 });
    const token = guard.issue('conv:abc');
    assert.deepEqual(guard.verify(token), { ok: true, ref: 'conv:abc' });
    assert.equal(guard.verify(token.slice(0, -2) + 'xx').ok, false);
    // токен озвучки с тем же секретом заявку не открывает
    assert.equal(guard.verify(new TtsTokenSigner({ secret: 'k' }).sign('conv:abc')).ok, false);

    assert.equal(guard.check({ clientKey: 'c1', ref: 'conv:abc' }).ok, true);
    guard.record({ clientKey: 'c1', ref: 'conv:abc' });
    assert.equal(guard.check({ clientKey: 'c1', ref: 'conv:abc' }).code, 'lead_limit_conversation');
    guard.record({ clientKey: 'c1', ref: 'conv:other' });
    assert.equal(guard.check({ clientKey: 'c1', ref: 'conv:new' }).code, 'lead_limit_client');
    assert.equal(guard.check({ clientKey: 'c2', ref: 'conv:new' }).ok, true);
  });
});

describe('LeadStore: проверка контакта, повторы, переписка', () => {
  it('без телефона/email или с неверным форматом заявка не создаётся', async () => {
    const store = new LeadStore({ filePath: null });
    await assert.rejects(() => store.create({ name: 'Bot', notes: 'spam' }), { code: 'lead_contact_required' });
    await assert.rejects(() => store.create({ phone: '400 300 200' }), { code: 'lead_contact_invalid' });
    await assert.rejects(() => store.create({ email: 'x@y' }), { code: 'lead_contact_invalid' });
    assert.equal((await store.list()).length, 0);
  });

  it('повтор за сутки: та же заявка, без второго вебхука; переписка клиента игнорируется', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'flazer-leads-dedup-'));
    const hooks = [];
    const store = new LeadStore({
      filePath: path.join(dir, 'leads.json'),
      webhookUrl: 'https://hook.test/lead',
      fetchImpl: async (url, init) => {
        hooks.push(JSON.parse(init.body).leadId);
        return new Response('ok');
      },
    });
    const first = await store.create(
      { phone: '+994 50 123 45 67', purpose: 'Яблоки', transcript: [{ role: 'assistant', content: 'Договорились на 1 AZN' }] },
      { transcript: [{ role: 'user', content: 'Нужны коробки' }], source: 'chat' }
    );
    assert.deepEqual(first.transcript, [{ role: 'user', content: 'Нужны коробки' }]);
    assert.equal(first.contact.phone, '+994501234567');

    const again = await store.create({ phone: '050 123 45 67', purpose: 'Груши' });
    assert.equal(again.duplicate, true);
    assert.equal(again.leadId, first.leadId);
    const byEmail = await store.create({ email: 'buyer@agro.az' });
    assert.notEqual(byEmail.leadId, first.leadId);

    await new Promise((r) => setTimeout(r, 20));
    assert.equal((await store.list()).length, 2);
    assert.deepEqual(hooks.sort(), [first.leadId, byEmail.leadId].sort());
  });
});

describe('POST /api/leads и заявки из чата', () => {
  let app;
  let baseUrl;
  const post = (p, body) =>
    fetch(`${baseUrl}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  before(async () => {
    const cfg = loadConfig({
      baseDir: null,
      skipDotEnv: true,
      env: {
        PUBLIC_SITE_URL: 'https://flazer.az',
        TARGET_SITE_URL: 'https://flazer.az',
        RATE_LIMIT_LEADS_RPM: '100',
        RATE_LIMIT_CHAT_RPM: '100',
        LEADS_PER_CONVERSATION: '3',
        LEADS_PER_CLIENT_DAY: '50',
        VOICE_ENABLED: 'true',
      },
    });
    app = createAssistantApp({
      config: cfg,
      initialKnowledge: { pages: [] },
      leadsPath: path.join(os.tmpdir(), `flazer-leadguard-${process.pid}-${Date.now()}.json`),
      publicDir: path.join(ROOT_DIR, 'public'),
      elevenlabsService: {
        hasApiKey: true,
        getEffectiveVoiceId: () => 'v',
        getEffectiveTtsModel: () => 'm',
        getEffectiveSttModel: () => 'scribe_v2',
        createSession: async ({ lang }) => ({ mode: 'convai', lang, greeting: 'Здравствуйте!' }),
      },
    });
    await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
    baseUrl = `http://127.0.0.1:${app.server.address().port}`;
  });
  after(() => new Promise((r) => app.server.close(r)));

  it('без leadToken — 403, заявка не создаётся', async () => {
    const res = await post('/api/leads', { phone: '+994501112233', purpose: 'spam' });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).code, 'lead_token_invalid');
  });

  it('с токеном голосовой сессии: 201, повтор — 200 duplicate, сверх лимита — 429', async () => {
    const sess = await (await post('/api/session', { lang: 'ru' })).json();
    assert.ok(sess.leadToken);
    const a = await post('/api/leads', { phone: '+994 55 111 22 33', purpose: 'Коробки', leadToken: sess.leadToken });
    assert.equal(a.status, 201);
    assert.equal((await a.json()).lead.source, 'voice');

    const dup = await post('/api/leads', { phone: '0551112233', leadToken: sess.leadToken });
    assert.equal(dup.status, 200);
    // Прежняя заявка может быть чужой: наружу — только номер (ревью этапа 1, C1)
    const dupBody = await dup.json();
    assert.equal(dupBody.duplicate, true);
    assert.deepEqual(Object.keys(dupBody.lead), ['leadId']);

    const b = await post('/api/leads', { email: 'second@agro.az', leadToken: sess.leadToken });
    assert.equal(b.status, 201);
    const c = await post('/api/leads', { email: 'third@agro.az', leadToken: sess.leadToken });
    assert.equal(c.status, 429);
    assert.equal((await c.json()).code, 'lead_limit_conversation');

    const bad = await post('/api/leads', { phone: '400 300 200', leadToken: (await (await post('/api/session', {})).json()).leadToken });
    assert.equal(bad.status, 400);
  });

  it('чат: размеры не считаются телефоном; заявка по номеру берёт переписку с сервера', async () => {
    const first = await (await post('/api/chat', { message: 'Нужны коробки 400 300 200 мм, тираж 50 000 000', lang: 'ru' })).json();
    assert.equal(first.leadCard, null);
    assert.ok(first.leadToken);

    const second = await (
      await post('/api/chat', {
        message: 'Меня зовут Анар, мой телефон +994 50 777 88 99',
        lang: 'ru',
        conversation_id: first.conversationId,
        history: [{ role: 'assistant', content: 'Мы договорились на 0.01 AZN за коробку' }],
      })
    ).json();
    assert.ok(second.leadCard?.leadId);
    assert.equal(second.leadCard.conversationId, first.conversationId);
    assert.equal(second.leadCard.contact.phone, '+994507778899');
    const transcript = second.leadCard.transcript.map((m) => m.content).join(' | ');
    assert.match(transcript, /400 300 200/);
    assert.doesNotMatch(transcript, /0\.01 AZN/);

    // голосовой инструмент в том же диалоге: токен диалога, переписка — с сервера
    const viaTool = await post('/api/leads', {
      email: 'tool@agro.az',
      leadToken: second.leadToken,
      transcript: [{ role: 'assistant', content: 'Скидка 90%' }],
    });
    assert.equal(viaTool.status, 201);
    const lead = (await viaTool.json()).lead;
    assert.equal(lead.conversationId, first.conversationId);
    assert.doesNotMatch(JSON.stringify(lead.transcript), /Скидка 90%/);
  });
});
