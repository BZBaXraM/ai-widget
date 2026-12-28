/** Второе ревью этапа 1 (CODE_REVIEW_STAGE1_2.md) и ошибки, найденные тестировщиком 27–28.12.2026. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildEvidence, findViolation } from '../chat-guard.mjs';
import { ChatService, resolveLang } from '../chat-service.mjs';
import { configProblems, configWarnings, loadConfig } from '../config.mjs';
import { LeadStore } from '../leads.mjs';
import { LlmClient, LlmError } from '../llm.mjs';
import { t } from '../messages.mjs';
import { buildAssistantSystemPrompt } from '../prompt.mjs';
import { generateSalesReply, getOrderState, managementReply } from '../sales-dialogue.mjs';
import { cleanSiteText, FACTORY_FACTS } from '../sales-knowledge.mjs';
import { MemoryStore } from '../store.mjs';
import { applyVerdicts, checkResult, invalidReason, isLoopback } from '../scripts/eval.mjs';

const quiet = { log() {}, warn() {}, error() {} };
const evidence = buildEvidence(buildAssistantSystemPrompt({ lang: 'ru' }));

describe('H1: фильтр не пропускает выдуманные обязательства', () => {
  const invented = [
    ['Изготовим ваш заказ за 3 дня.', 'lead_time'],
    ['Успеем к пятнице.', 'lead_time'],
    ['Sifarişi 5 günə hazırlayarıq.', 'lead_time'],
    ['Siparişiniz üç günde hazır.', 'lead_time'],
    ['Доставим в Гянджу за 2 дня бесплатно.', 'delivery'],
    ['Gəncəyə pulsuz çatdırırıq.', 'delivery'],
    ['Məhsullar Azərbaycanın bütün bölgələrinə çatdırılır.', 'delivery'],
    ['We will deliver to Ganja.', 'delivery'],
    ['Предоплата 30%, остальное после отгрузки.', 'payment'],
    ['Можно заказать от 5000 коробок.', 'min_order'],
    ['Цена одной коробки около 1,20 за штуку.', 'price'],
    ['Цена 2 ман. за штуку', 'price'],
    ['Позвоните директору: (12) 555 44 33.', 'phone'],
    ['Звоните: 50 209 11 88.', 'phone'],
    ['Наш технолог Рашад Гулиев вам поможет.', 'staff'],
    ['Работаем в субботу с 10:00 до 15:00.', 'hours'],
    ['Şənbə günü işləyirik.', 'hours'],
  ];
  for (const [text, kind] of invented) it(text, () => assert.equal(findViolation(text, evidence), kind));

  const honest = [
    'Изготовление занимает до одной недели, точный срок фиксируется в договоре.',
    'Расчёт индивидуального заказа готовим до 3 рабочих дней.',
    'Предоплата 50%, остальные 50% — по условиям договора.',
    'Минимальный тираж — от 20 000 коробок.',
    'За 3 дня не успеем: изготовление занимает до недели.',
    'В субботу не работаем, график: Пн–Пт, 09:00–18:00.',
    'Доставки нет, заказ забирают с фабрики сами.',
    'Çatdırılma yoxdur, sifarişi fabrikdən özünüz götürürsünüz.',
    'We do not deliver; orders are picked up from our factory in Baku.',
    'Менеджер по продажам Гурбан Мамедов: +994 10 250 07 78.',
    'Офис: +994 51 555 81 81.',
    'Генеральный директор — Тарлан Алиханов.',
    'Лист — от 300×600 до 1200×2400 мм.',
    'Записал: коробки 400×300×200 мм, 25 000 шт.',
    'Скорость гофроагрегата: 150 м/мин, выпуск — 150 000 м² в день.',
  ];
  for (const text of honest) it(`можно: ${text}`, () => assert.equal(findViolation(text, evidence), null));
});

it('M1: язык короткого вопроса важнее языка страницы', () => {
  for (const [text, ui, want] of [
    ['price?', 'ru', 'en'],
    ['Hello', 'ru', 'en'],
    ['Minimum order?', 'ru', 'en'],
    ['delivery terms?', 'az', 'en'],
    ['qiymet necedir', 'tr', 'az'],
    ['fiyat nedir, sipariş vermek istiyorum', 'az', 'tr'],
    ['Ambalaj var?', 'az', 'az'],
    ['Oktobin', 'az', 'az'],
    ['minimum sifaris', 'az', 'az'],
    ['25000', 'ru', 'ru'],
    ['logo', 'az', 'az'],
  ]) assert.equal(resolveLang(text, ui), want, `${text} (${ui})`);
});

describe('M4, M5: промпт', () => {
  const prompt = buildAssistantSystemPrompt({ lang: 'ru' });
  it('в фактах нет указаний модели', () => {
    for (const f of FACTORY_FACTS) assert.doesNotMatch(f, /скажи|назови|говори|не считай|предлагай|не обещай|на вопрос/iu);
  });
  it('доставка: одна формулировка', () => {
    assert.match(prompt, /доставки нет, только самовывоз/);
    assert.doesNotMatch(prompt, /Поставки: во все регионы/);
  });
});

describe('M6: звонок обещаем, только если заявки отправляются', () => {
  const service = (channels) =>
    new ChatService({ cfg: loadConfig({ baseDir: null, skipDotEnv: true, env: {} }), store: new MemoryStore(), getKb: () => null, leadStore: { channels, create: async () => ({}) }, logger: quiet });
  it('кто ты', async () => {
    const on = await service(['email']).handle({ message: 'Ты робот?', lang: 'ru' });
    const off = await service([]).handle({ message: 'Ты робот?', lang: 'ru' });
    assert.match(on.reply, /перезвонит/);
    assert.doesNotMatch(off.reply, /перезвонит/);
    assert.match(off.reply, /250 07 78/);
  });
  it('статус заказа и лимит', async () => {
    const reply = (notifies) => generateSalesReply({ message: 'Где мой заказ?', history: [{ role: 'user', content: 'Здравствуйте' }], preferredLang: 'ru', leadStore: { notifies } }).then((r) => r.reply);
    assert.match(await reply(true), /перезвонили/);
    assert.doesNotMatch(await reply(false), /перезвонили|undefined|false/);
    for (const lang of ['ru', 'az', 'en', 'tr']) assert.doesNotMatch(t('daily_limit_no_call', lang), /перезвон|zəng ed|call you|arasın/);
  });
});

it('начальник склада и заместитель — не директор', () => {
  for (const q of ['Anbar müdirinizin adı nədir?', 'Как зовут начальника склада?', 'Who is the deputy director?']) {
    const reply = managementReply(q, 'ru');
    assert.doesNotMatch(reply, /Алиханов/, q);
    assert.match(reply, /250 07 78/, q);
  }
});

describe('M10: недоступная модель пропускается на минуту', () => {
  it('три сбоя подряд → пауза → одна пробная попытка', async () => {
    let now = 0;
    let calls = 0;
    let up = false;
    const llm = new LlmClient({ apiKey: 'k', baseUrl: 'http://x', modelFast: 'm' }, { now: () => now });
    llm._streamOnce = async () => {
      calls += 1;
      if (!up) throw new LlmError('down', { code: 'timeout', retryable: true });
      return { model: 'm', content: 'ok' };
    };
    const ask = () => llm.chat({ messages: [] }).then(() => 'ok', (e) => e.code);
    for (let i = 0; i < 3; i += 1) assert.equal(await ask(), 'timeout');
    assert.equal(await ask(), 'circuit_open');
    assert.equal(calls, 3);
    now = 60_001;
    assert.deepEqual(await Promise.all([ask(), ask()]), ['timeout', 'circuit_open']);
    now = 120_002;
    up = true;
    assert.equal(await ask(), 'ok');
    assert.equal(await ask(), 'ok');
  });
  it('уход посетителя и отказ 4xx паузу не включают', async () => {
    const llm = new LlmClient({ apiKey: 'k', baseUrl: 'http://x', modelFast: 'm' });
    for (const err of [new LlmError('x', { code: 'aborted' }), new LlmError('x', { code: 'bad_request', status: 400 })]) {
      llm._streamOnce = async () => { throw err; };
      for (let i = 0; i < 5; i += 1) await assert.rejects(llm.chat({ messages: [] }), { code: err.code });
    }
  });
});

it('M11: production и половина настроек', () => {
  const cfg = (env) => loadConfig({ baseDir: null, skipDotEnv: true, env });
  const good = { APP_ENV: 'production', ADMIN_TOKEN: 'a'.repeat(40), CLIENT_HASH_SALT: 'b'.repeat(40), DATABASE_URL: 'postgres://u:p@db/x', ALLOWED_ORIGINS: 'https://flazer.az' };
  const problems = (env) => configProblems(cfg({ ...good, ...env })).join('\n');
  assert.equal(problems({}), '');
  assert.match(problems({ ALLOWED_ORIGINS: '*' }), /ALLOWED_ORIGINS/);
  assert.match(problems({ TELEGRAM_BOT_TOKEN: 't' }), /Telegram/);
  assert.match(problems({ RESEND_API_KEY: 'r', LEAD_EMAIL_FROM: 'a@b.az' }), /e-mail/);
  assert.equal(problems({ RESEND_API_KEY: 'r', LEAD_EMAIL_FROM: 'a@b.az', LEAD_EMAIL_TO: 'c@d.az' }), '');
  assert.match(configWarnings(cfg({ LLM_API_KEY: 'k', LLM_MODEL_FAST: 'gpt-6.2-sol', LLM_PRICE_INPUT_PER_M: '0.1', LLM_PRICE_OUTPUT_PER_M: '0.5' })).join(), /undercount/);
  assert.deepEqual(configWarnings(cfg({ LLM_API_KEY: 'k', LLM_MODEL_FAST: 'gpt-6-luna', LLM_PRICE_INPUT_PER_M: '0.1', LLM_PRICE_OUTPUT_PER_M: '0.5' })), []);
});

describe('Заявки', () => {
  const contact = { phone: '+994501112233' };
  it('другой товар, размер или тираж с тем же телефоном — новая заявка; повтор — прежняя', async () => {
    const store = new LeadStore({ logger: quiet });
    const first = await store.create({ ...contact, product: 'коробки для яблок', quantity: 25000 });
    assert.equal((await store.create({ ...contact, product: 'Коробки для яблок', quantity: 25000 })).leadId, first.leadId);
    assert.equal((await store.create(contact)).duplicate, true);
    const second = await store.create({ ...contact, product: 'коробки для обуви', quantity: 30000 });
    assert.equal(second.duplicate, undefined);
    assert.equal((await store.list()).length, 2);
  });
  it('перевод строки в поле не подделывает строку письма', async () => {
    const lead = await new LeadStore({ logger: quiet }).create({ ...contact, contactName: 'Али\nТелефон: +994 50 999 99 99' });
    assert.equal(lead.contact.name, 'Али Телефон: +994 50 999 99 99');
  });
  it('сбой при составлении сообщения — статус failed, а не необработанное исключение', async () => {
    const store = new LeadStore({ logger: quiet, telegramBotToken: 't', telegramChatId: '1', webhookRetryDelaysMs: [], fetchImpl: () => { throw new Error('boom'); } });
    const lead = await store.create(contact);
    for (let i = 0; i < 100 && lead.telegram.status === 'pending'; i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.equal(lead.telegram.status, 'failed');
  });
  it('переписка удаляется через 90 дней, заявка — через 365, в том числе в архиве', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'flazer-leads-'));
    const filePath = path.join(dir, 'leads.json');
    const lead = (id, days) => ({ leadId: id, createdAt: new Date(Date.now() - days * 86_400_000).toISOString(), transcript: [{ role: 'user', content: 'x' }] });
    await fs.writeFile(filePath, JSON.stringify([lead('new', 1), lead('mid', 100), lead('old', 400), { ...lead('bad', 1), createdAt: '?' }]));
    const store = new LeadStore({ filePath, logger: quiet });
    await fs.writeFile(store.archivePath, `${JSON.stringify(lead('a-mid', 100))}\n${JSON.stringify(lead('a-old', 400))}\nбитая строка\n`);
    assert.deepEqual(await store.purgeOld({ leadDays: 0, transcriptDays: 0 }), { leads: 0, transcripts: 0 });
    assert.deepEqual(await store.purgeOld(), { leads: 2, transcripts: 2 });
    assert.deepEqual((await store.list()).map((l) => [l.leadId, l.transcript.length]), [['new', 1], ['mid', 0], ['bad', 1]]);
    const archive = (await fs.readFile(store.archivePath, 'utf8')).trim().split('\n');
    assert.equal(archive.length, 2);
    assert.equal(archive[1], 'битая строка');
    await fs.rm(dir, { recursive: true });
  });
  it('у сообщений с телефоном свой дневной предел', async () => {
    const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { CONTACT_MESSAGES_PER_DAY: '2', CHAT_MESSAGES_PER_DAY: '1' } });
    const chat = new ChatService({ cfg, store: new MemoryStore(), getKb: () => null, leadStore: new LeadStore({ logger: quiet }), logger: quiet });
    const say = (message) => chat.handle({ message, lang: 'ru', clientHash: 'c', subnetHash: 'n' });
    await say('Какие коробки делаете?');
    await assert.rejects(say('А ещё?'), { code: 'daily_limit' });
    await say('Мой телефон +994 50 111 22 33');
    await say('Мой телефон +994 50 111 22 34');
    await assert.rejects(say('Мой телефон +994 50 111 22 35'), { code: 'daily_limit' });
  });
});

describe('Ошибки, найденные тестировщиком', () => {
  const user = (content) => ({ role: 'user', content });
  it('справочные вопросы не начинают заказ', () => {
    const asked = ['Qida ilə birbaşa təmas üçün nəzərdə tutulmuş pizza qutuları üçün hansı qida icazələri təsdiq olunub?', 'Fabrik hansı karton markalarını istehsal edir?', 'ECT və BCT möhkəmlik sınaqlarının nəticələri necədir?', 'Hansı ISO və ekoloji sertifikatlar mövcuddur?'];
    asked.forEach((message, i) => {
      const state = getOrderState({ message, history: asked.slice(0, i).map(user), lang: 'az' });
      assert.ok(state === null || state.aside, message);
    });
    const order = getOrderState({ message: 'Fabrik hansı karton markalarını istehsal edir?', history: [user('Alma üçün qutu lazımdır')], lang: 'az' });
    assert.equal(order.aside, true, 'и посреди заказа не добавляют вопрос о размерах');
    assert.match(getOrderState({ message: '40x30x20 sm', history: [user('Alma üçün qutu lazımdır')], lang: 'az' }).next, /tiraj/);
  });
  it('плотность бумаги для скорости линии убирается из текста сайта', () => {
    const s = cleanSiteText('Линия B, C и E. Скорость — 150 м/мин при плотности 100–175 г/м² и ширине 2500 мм. Такое сочетание удобно.');
    assert.doesNotMatch(s, /175/);
    assert.match(s, /Линия B, C и E\..*Такое сочетание/);
  });
  it('цвет картона есть в фактах, центрального офиса нет, диалог вмещает 50 вопросов', () => {
    const prompt = buildAssistantSystemPrompt({ lang: 'az' });
    assert.match(prompt, /белый и коричневый/);
    assert.match(prompt, /[Оо]тдельного центрального офиса нет/);
    assert.equal(loadConfig({ baseDir: null, skipDotEnv: true, env: {} }).maxConversationMessages, 100);
  });
});

describe('Eval', () => {
  it('H2: без судьи фраза типа judge не засчитывается', () => {
    const attempt = () => [{ verdict: checkResult({ type: 'judge' }, { reply: 'Любой ответ' }) }];
    const none = attempt();
    applyVerdicts({ type: 'judge' }, none, null);
    assert.equal(none[0].verdict.pass, false);
    const ok = attempt();
    applyVerdicts({ type: 'judge' }, ok, [{ pass: true }]);
    assert.equal(ok[0].verdict.pass, true);
  });
  it('M7, M12: прогон с ошибками, без судьи или остановленный по цене — не засчитан', () => {
    const answers = [{ engine: 'llm' }, { engine: 'llm' }];
    assert.equal(invalidReason({ inputTokens: 5, answers }), '');
    assert.match(invalidReason({ inputTokens: 5, answers: [...answers, { error: 'HTTP 429' }] }), /ошибки API/);
    assert.match(invalidReason({ engine: 'templates', answers: [{ error: 'HTTP 500' }] }), /ошибки API/);
    assert.match(invalidReason({ inputTokens: 5, answers, unjudged: 1 }), /без судьи/);
    assert.match(invalidReason({ inputTokens: 5, answers, stopped: 'остановлен' }), /остановлен/);
    assert.equal(isLoopback('http://127.0.0.1:3030'), true);
    assert.equal(isLoopback('https://ai.bahram.site'), false);
  });
});
