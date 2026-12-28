/** Ошибки из прохода по живому чату 29.12.2026: переходы без просьбы, обзор и части, лишний вопрос о размерах, чужой алфавит. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ChatService, mayOpenPage } from '../chat-service.mjs';
import { ReplyFilter, buildEvidence, fixMixedWords, foreignWords } from '../chat-guard.mjs';
import { MemoryStore } from '../store.mjs';
import { LlmClient } from '../llm.mjs';
import { SiteKnowledgeBase } from '../rag.mjs';
import { loadConfig } from '../config.mjs';
import { generateSalesReply, getOrderState } from '../sales-dialogue.mjs';
import { buildAssistantSystemPrompt, nowLine } from '../prompt.mjs';
import { isOverviewRequest, overviewStep, PARTS } from '../overview.mjs';

const quiet = { error() {}, warn() {}, log() {} };
const user = (content) => ({ role: 'user', content });
const bot = (content, meta) => ({ role: 'assistant', content, meta });
const PAGE = { url: 'https://flazer.az/kontakty', path: '/kontakty', lang: 'az', title: 'Əlaqə', h1: 'Əlaqə', text: 'Ofis' };
const TEXT = [{ choices: [{ delta: { content: 'Bəli, iş saatlarında gələ bilərsiniz.' } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }];
const CALL = [{ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c', function: { name: 'open_page', arguments: JSON.stringify({ url: PAGE.url }) } }] } }] }, { choices: [{ delta: {}, finish_reason: 'tool_calls' }] }];

/** Модель, которая открывает страницу при каждой возможности. */
function service() {
  const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { LLM_PROVIDER: 'openai-compatible', LLM_BASE_URL: 'https://llm.test/v1', LLM_API_KEY: 'sk-test-secret-key-123456', LLM_MODEL_FAST: 'fast', CHAT_MESSAGES_PER_DAY: '0', CONVERSATIONS_PER_DAY: '0' } });
  const calls = [];
  const llm = new LlmClient(cfg.llm, {
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body);
      const chunks = body.tool_choice === 'auto' ? CALL : TEXT;
      return new Response(`${[...chunks, { choices: [], usage: { prompt_tokens: 10, completion_tokens: 5 } }].map((c) => `data: ${JSON.stringify(c)}\n\n`).join('')}data: [DONE]\n\n`, { status: 200 });
    },
  });
  const kb = new SiteKnowledgeBase({ targetUrl: 'https://flazer.az', publicUrl: 'https://flazer.az', pages: [PAGE] });
  const svc = new ChatService({ cfg, store: new MemoryStore(), llm, getKb: () => kb, logger: quiet });
  let conversationId = null;
  return {
    calls,
    say: async (message) => {
      const r = await svc.handle({ message, conversationId, lang: 'az' });
      conversationId = r.conversationId;
      return r;
    },
  };
}

describe('Страница открывается только по просьбе', () => {
  it('вопрос получает ответ, просьба — переход', async () => {
    const { say, calls } = service();
    const visit = await say('sabah gələ bilərəm?');
    assert.equal(visit.action, null);
    assert.match(visit.reply, /gələ bilərsiniz/);
    assert.equal(calls[0].tool_choice, 'none');
    assert.equal(calls[0].tools.length, 1, 'список инструментов не меняется: он в кэше промпта');
    assert.equal((await say('Əlaqə səhifəsini açın')).action.url, PAGE.url);
  });
  it('что считается просьбой', () => {
    for (const q of ['Откройте контакты', 'Хочу посмотреть каталог', 'Kataloqa baxmaq istəyirəm', 'Open the services page', 'İletişim sayfasını göster']) assert.equal(mayOpenPage(q), true, q);
    for (const q of ['sabah gələ bilərəm?', 'Bütün nə bildiyin var', 'Bəli', 'Какой адрес фабрики?', 'Do you deliver?']) assert.equal(mayOpenPage(q), false, q);
    assert.equal(mayOpenPage('да', { history: [bot('Открыть страницу «Контакты»?')] }), true, 'согласие на предложенную страницу');
    assert.equal(mayOpenPage('да', { history: [bot('Продолжить?')] }), false);
  });
});

describe('Обзор и рассказ по частям', () => {
  const run = (...said) => said.map((message, i) => overviewStep({ message, history: said.slice(0, i).map(user) })).map((s) => (s ? (s.kind === 'part' ? s.index + 1 : s.kind) : null));

  it('первые вопросы тестировщика', () => {
    assert.deepEqual(
      run('Bütün bildiyin məlumatı ver', 'Cavabları hissə-hissə ver', 'Bütün nə bildiyin var', 'Bəli', 'Bəli', 'Bəli', 'Hə', 'Aha', 'bütün məlumatları.'),
      ['overview', 1, 2, 3, 4, 'done', 'done', 'done', 'overview']
    );
  });
  it('другие языки; посторонняя реплика прерывает рассказ', () => {
    assert.deepEqual(run('Расскажите всё, что знаете', 'да', 'дальше', 'Какой минимальный тираж?', 'да'), ['overview', 1, 2, null, null]);
    assert.deepEqual(run('Tell me everything you know', 'yes', 'continue'), ['overview', 1, 2]);
    assert.deepEqual(run('Bildiğin her şeyi anlat', 'evet', 'devam'), ['overview', 1, 2]);
    assert.equal(PARTS.length, 4);
  });
  it('обычные вопросы сюда не попадают', () => {
    for (const q of ['Расскажите всё, что знаете о FEFCO 330', 'Можно оплатить по частям?', 'Partiyanı hissə-hissə götürmək olar?', 'Bütün ölçülər hansıdır?', 'Bəli', 'All boxes are printed?', 'Расскажите о компании'])
      assert.deepEqual(run(q), [null], q);
    assert.equal(isOverviewRequest('Дай всю информацию о компании'), true);
  });
  it('обзор одинаковый и без модели; каждая часть — отдельное задание модели', async () => {
    const { say, calls } = service();
    const first = await say('Bütün bildiyin məlumatı ver');
    assert.equal(first.engine, 'guard');
    assert.match(first.reply, /20 000/);
    assert.match(first.reply, /\?$/);
    assert.equal(calls.length, 0);
    await say('davam edin');
    await say('davam edin');
    const asked = calls.map((c) => c.messages.at(-1).content);
    assert.match(asked[0], /Сейчас часть 1 из 4[^]*1-ci hissə — məhsullar/);
    assert.match(asked[1], /Сейчас часть 2 из 4[^]*2-ci hissə — sifariş şərtləri/, 'повтор «davam edin» — следующая часть');
    assert.ok(calls.every((c) => c.tool_choice === 'none'));
  });
});

describe('Справка о товаре не начинает заказ', () => {
  it('код, документы, логотип и контакты: размеры и товар не спрашивает', () => {
    const cases = [
      ['Pizza qutusu hansı FEFCO koduna uyğundur?', 'az'],
      ['У коробки под пиццу в каталоге какой номер?', 'ru'],
      ['Pizzanı birbaşa qutuya qoymaq üçün sənədiniz var?', 'az'],
      ['Под логотип сможете цвет точно по Pantone подобрать?', 'ru'],
      ['Как связаться с менеджером по продажам?', 'ru'],
    ];
    for (const [message, lang] of cases) assert.equal(getOrderState({ message, history: [], lang }), null, message);
  });
  it('подбор упаковки и просьба перезвонить работают как раньше', () => {
    assert.match(getOrderState({ message: 'Suvenir üçün hansı qutu uyğundur?', history: [], lang: 'az' }).next, /ölçüləri/);
    assert.match(getOrderState({ message: 'Нужны коробки под плитку', history: [], lang: 'ru' }).next, /размеры/);
    assert.equal(getOrderState({ message: 'Перезвоните мне', history: [], lang: 'ru' }).dictating, true);
    assert.match(getOrderState({ message: '40x40x5 sm', history: [user('Pizza qutusu hansı FEFCO koduna uyğundur?')], lang: 'az' }).known, /pizza/i, 'товар из справки помнит');
  });
});

describe('Чужой алфавит', () => {
  it('ловит любой алфавит в ответе на любом языке', () => {
    assert.deepEqual(foreignWords('Sıxlıq 90–200 q/m². კონკრეტ sifariş üçün', 'az'), ['კონკრეტ']);
    for (const lang of ['ru', 'en', 'tr']) assert.equal(foreignWords('Box 纸箱 40×30', lang, lang === 'ru' ? 'коробка' : '').length, 1, lang);
    assert.deepEqual(foreignWords('Qalınlıq 120 μm, 25 °C, №5 — «Oktobin» ✓', 'az'), []);
    assert.deepEqual(foreignWords('«კონკრეტ» sözü', 'az', 'კონკრეტ nədir?'), [], 'слово самого посетителя');
  });
  it('кириллица внутри латинского слова чинится, и предложение не пропадает', () => {
    const f = new ReplyFilter({ evidence: { times: new Set() }, fallback: '', resolveUrl: () => null, emit() {}, lang: 'az' });
    for (const c of ['**1-ci hissə — məhsullar:** dördkла', 'пanlı və özüyığılan qutular. ', 'Davam edim?']) f.push(c);
    assert.equal(f.flush(), '**1-ci hissə — məhsullar:** dördklapanlı və özüyığılan qutular. Davam edim?');
    assert.equal(f.takeHeld(), '');
    assert.deepEqual(f.violations, []);
    assert.equal(fixMixedWords('qаpaq', 'az'), 'qapaq');
    assert.equal(fixMixedWords('T21 və Т21, коробка, QR-код', 'az'), 'T21 və Т21, коробка, QR-код', 'отдельные слова не трогаем');
    assert.equal(fixMixedWords('WPDшный станок', 'ru'), 'WPDшный станок');
  });
  it('такое предложение посетитель не видит до перевода', () => {
    const f = new ReplyFilter({ evidence: { times: new Set() }, fallback: '', resolveUrl: () => null, emit() {}, lang: 'az' });
    f.push('კონკრეტ sifariş üçün yazın. ');
    assert.equal(f.text, '');
    assert.match(f.takeHeld(), /კონკრეტ/);
  });
});

describe('Незабранный заказ и менеджер', () => {
  const say = async (message, lang) => (await generateSalesReply({ message, lang, history: [user('?')] })).reply;
  it('запасной ответ извиняется, если заказ не приехал, и не извиняется за вопрос о статусе', async () => {
    for (const [q, lang, want] of [
      ['Мой заказ не приехал', 'ru', /^Извините/],
      ['Sifarişim hələ gəlməyib', 'az', /^Narahatlığa görə üzr istəyirik/],
      ["My order hasn't arrived", 'en', /^We are sorry/],
      ['Siparişim gelmedi', 'tr', /^Yaşadığınız aksaklık/],
    ]) assert.match(await say(q, lang), want, q);
    assert.match(await say('Где мой заказ?', 'ru'), /^Статус заказа/);
  });
  it('на вопрос, как связаться с менеджером, называет имя', async () => {
    for (const [q, lang, want] of [
      ['Как связаться с менеджером по продажам?', 'ru', /Гурбан Мамедов.*250 07 78.*flazermmc/s],
      ['Menecerlə necə əlaqə saxlaya bilərəm?', 'az', /Qurban Məmmədov.*250 07 78/s],
      ['How can I contact the sales manager?', 'en', /Gurban Mammadov/],
      ['Satış yöneticisine nasıl ulaşabilirim?', 'tr', /Gurban Memmedov.*250 07 78/s],
    ]) assert.match(await say(q, lang), want, q);
    assert.doesNotMatch(await say('Перезвоните мне', 'ru'), /Гурбан/);
  });
  it('правила есть в текстовом чате', () => {
    const p = buildAssistantSystemPrompt({ channel: 'text' });
    assert.match(p, /не приехал[^\n]*«Извините за неудобства»/);
    assert.doesNotMatch(p, /üzr istəyirik|sorry for|özür dileriz/, 'в русском промпте нет извинений на других языках');
    assert.match(buildAssistantSystemPrompt({ channel: 'text', lang: 'az' }), /не приехал[^\n]*«Narahatlığa görə üzr istəyirik»/);
    assert.match(p, /связаться с менеджером: назови его имя/);
  });
});

describe('Ответы, оценённые «частично»', () => {
  it('рабочий день остаётся рабочим и ночью', () => {
    const at = (iso) => nowLine(new Date(iso));
    assert.match(at('2026-12-28T22:01:00Z'), /вторник[^]*Сегодня рабочий день \(09:00–18:00\), в эту минуту фабрика ещё не открылась/);
    assert.match(at('2026-12-29T08:00:00Z'), /фабрика открыта/);
    assert.match(at('2026-12-29T14:00:00Z'), /уже закрылась/, '18:00 по Баку');
    assert.match(at('2026-12-27T08:00:00Z'), /Сегодня выходной/);
  });
  it('контакты менеджера после фразы-замены не повторяются', () => {
    const fallback = 'Точных данных об этом у меня нет — их подтвердит менеджер: +994 10 250 07 78, flazermmc@gmail.com.';
    const evidence = buildEvidence('+994 10 250 07 78, flazermmc@gmail.com');
    const f = new ReplyFilter({ evidence, fallback, resolveUrl: () => null, emit() {}, lang: 'ru' });
    f.push('Цена 0,20 AZN за коробку. Уточните её у менеджера по телефону +994 10 250 07 78 или по e-mail flazermmc@gmail.com.');
    assert.equal(f.flush().trim(), fallback);
  });
  it('правила о контактах и заказе есть в текстовом чате', () => {
    const p = buildAssistantSystemPrompt({ channel: 'text' });
    assert.match(p, /контакты компании: назови телефон офиса, менеджера/);
    assert.match(p, /как сделать заказ: первым предложением[^\n]*прямо сюда, в чат/);
  });
});
