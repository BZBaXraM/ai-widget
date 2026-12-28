/** Ошибки, найденные на живом чате 24.12.2026: смешанный язык, карточка без имени, единицы измерения, письма о заявках. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ChatService } from '../chat-service.mjs';
import { ReplyFilter, foreignWords } from '../chat-guard.mjs';
import { MemoryStore } from '../store.mjs';
import { LeadStore } from '../leads.mjs';
import { LlmClient } from '../llm.mjs';
import { formatLeadEmail } from '../email.mjs';
import { loadConfig, getPublicConfig } from '../config.mjs';
import { extractDimensions, extractName } from '../order-flow.mjs';
import { directReply, getOrderState } from '../sales-dialogue.mjs';

const OFF = { CHAT_MESSAGES_PER_DAY: '0', CONVERSATIONS_PER_DAY: '0', CHAT_MESSAGES_PER_DAY_SUBNET: '0', CONVERSATIONS_PER_DAY_SUBNET: '0' };
const LLM = { LLM_PROVIDER: 'openai-compatible', LLM_BASE_URL: 'https://llm.test/v1', LLM_API_KEY: 'sk-test-secret-key-123456', LLM_MODEL_FAST: 'fast', LLM_MODEL_STRONG: 'strong' };
const quiet = { error() {}, warn() {}, log() {} };
const enc = new TextEncoder();
const sse = (text) => {
  const chunks = [...(text.match(/.{1,7}/gs) || []).map((content) => ({ choices: [{ delta: { content } }] })), { choices: [{ delta: {}, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 100, completion_tokens: 20 } }];
  return new Response(`${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('')}data: [DONE]\n\n`, { status: 200 });
};
/** replies — ответы модели по очереди; без них работают шаблоны. */
function service({ replies = null, leadStore = new LeadStore({ filePath: null, logger: quiet }) } = {}) {
  const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { ...OFF, ...(replies ? LLM : {}) } });
  const calls = [];
  const llm = replies
    ? new LlmClient(cfg.llm, {
        fetchImpl: async (_url, init) => {
          calls.push(JSON.parse(init.body));
          return sse(replies[Math.min(calls.length, replies.length) - 1]);
        },
      })
    : { enabled: false };
  return { calls, svc: new ChatService({ cfg, store: new MemoryStore(), llm, getKb: () => null, leadStore, logger: quiet }) };
}
async function talk(svc, lang, ...turns) {
  let conversationId = null;
  const out = [];
  for (const message of turns) {
    const shown = [];
    const r = await svc.handle({ message, lang, conversationId, clientHash: 'v', emit: (event, data) => event === 'delta' && shown.push(data.text) });
    conversationId = r.conversationId;
    out.push({ ...r, shown: shown.join('') });
  }
  return out;
}

describe('Ответ на одном языке', () => {
  it('чужие слова: кириллица в AZ/EN/TR, азербайджанский в RU; ссылки и слова посетителя не считаются', () => {
    assert.deepEqual(foreignWords('Фамилия təsdiqlənməyib.', 'az'), ['Фамилия']);
    assert.deepEqual(foreignWords('Bax: [Контакты](https://flazer.az/ru/kontakty).', 'az'), []);
    assert.deepEqual(foreignWords('«Салям» sözü üçün qutu.', 'az', 'Салям markası üçün qutu'), []);
    assert.ok(foreignWords('Мы делаем qutuları sifarişlə, qiyməti hesablayırıq.', 'ru', 'коробки').length >= 2);
    assert.deepEqual(foreignWords('Офис в Bakı, звоните.', 'ru', 'адрес'), []);
    assert.deepEqual(foreignWords('Büküm çəkmə qutuları hazırlayırıq.', 'az'), []);
  });

  it('фильтр по кускам: хорошее начало показано, хвост с чужим языком придержан', () => {
    const out = [];
    const f = new ReplyFilter({ evidence: {}, fallback: '', resolveUrl: () => null, emit: (t) => out.push(t), lang: 'az', visitorText: 'direktor kimdi' });
    for (const c of 'Baş direktor Tərlan bəydir. Фамилия təsdiqlənməyib. Ofisə yazın.'.match(/.{1,4}/gs)) f.push(c);
    f.flush();
    assert.equal(out.join('').trim(), 'Baş direktor Tərlan bəydir.');
    assert.match(f.takeHeld(), /^\s*Фамилия təsdiqlənməyib\. Ofisə yazın\.$/);
  });

  it('модель переписывает хвост; посетитель не видит русских слов', async () => {
    const { svc, calls } = service({ replies: ['Bəli, hazırlayırıq. Фамилия təsdiqlənməyib.', 'Soyad təsdiqlənməyib.'] });
    const [r] = await talk(svc, 'az', 'Pivə üçün qutu hazırlayırsınız?');
    assert.equal(calls.length, 2);
    assert.equal(calls[1].tools, undefined);
    assert.equal(r.shown.replace(/\s+/g, ' ').trim(), 'Bəli, hazırlayırıq. Soyad təsdiqlənməyib.'.trim());
    assert.doesNotMatch(r.reply, /[а-яё]/iu);
  });

  it('переписать не вышло — предложение не показано; пустой ответ заменяет шаблон', async () => {
    const [kept] = await talk(service({ replies: ['Bəli, hazırlayırıq. Фамилия təsdiqlənməyib.', 'Фамилия yoxdur.'] }).svc, 'az', 'Pivə üçün qutu hazırlayırsınız?');
    assert.equal(kept.reply, 'Bəli, hazırlayırıq.');
    const [empty] = await talk(service({ replies: ['Мы делаем qutular.', 'Мы делаем qutular.'] }).svc, 'az', 'Pivə üçün qutu hazırlayırsınız?');
    assert.ok(empty.reply);
    assert.doesNotMatch(empty.reply + empty.shown, /[а-яё]/iu);
  });
});

describe('Вопрос о директоре', () => {
  it('одно предложение без телефона на четырёх языках, модель не вызывается', async () => {
    for (const [lang, q] of [['az', 'Direktor kimdi ?'], ['ru', 'Кто директор?'], ['en', 'Who is the director?'], ['tr', 'Müdür kim?']]) {
      const { svc, calls } = service({ replies: ['Лишнее.'] });
      const [r] = await talk(svc, lang, q);
      assert.match(r.reply, /Tərlan|Тарлан|Tarlan|Terlan/, `${lang}: ${r.reply}`);
      assert.doesNotMatch(r.reply, /\d{3}|@/, lang);
      assert.equal(r.reply.match(/[.!?](?=\s|$)/g).length, 1, r.reply);
      if (lang !== 'ru') assert.doesNotMatch(r.reply, /[а-яё]/iu);
      assert.equal(calls.length, 0, lang);
    }
  });
  it('фамилия — без телефона; составной вопрос — модели', async () => {
    const r = await talk(service().svc, 'az', 'Direktor kimdi?', 'soyadı nədir?');
    assert.match(r[1].reply, /Əlixanov/);
    assert.doesNotMatch(r[1].reply, /\d{3}|@/);
    assert.equal(directReply({ message: 'Кто у вас директор, какой минимальный тираж и сколько стоит доставка в Гянджу, если заказывать осенью?', lang: 'ru' }), '');
  });
});

describe('Имя и контакт до карточки', () => {
  it('имя', () => {
    const cases = {
      'Меня зовут Анна Иванова, телефон ниже': 'Анна Иванова',
      'меня зовут эльвин и мне нужны коробки': 'Эльвин',
      'mənim adım Nigardır': 'Nigar',
      'my name is John Smith': 'John Smith',
      'Rauf Məmmədov 050 123 45 67': 'Rauf Məmmədov',
      'Мой телефон +994 50 777 88 99': '',
      'Нужны коробки': '',
      'Мне нужны коробки': '',
    };
    for (const [s, want] of Object.entries(cases)) assert.equal(extractName(s), want, s);
    assert.equal(extractName('бахрам', { asked: true }), 'Бахрам');
    assert.equal(extractName('İlqar bəy', { asked: true }), 'İlqar');
    for (const s of ['да', 'bəli', 'а зачем?', '25 000 штук', 'Почему спрашиваете']) assert.equal(extractName(s, { asked: true }), '', s);
  });

  it('телефон без имени — вопрос об имени, карточка после ответа; в любом порядке', async () => {
    const a = await talk(service().svc, 'az', 'Alma üçün qutu lazımdır', '40x30x20 sm', '25 000 ədəd', '050 111 22 33', 'Elvin');
    assert.match(a[2].reply, /[Aa]dınızı/);
    assert.equal(a[3].leadCard, null);
    assert.match(a[3].reply, /adınızı/);
    assert.equal(a[4].leadCard.contact.name, 'Elvin');
    assert.equal(a[4].leadCard.contact.phone, '+994501112233');
    assert.equal(a[4].leadCard.specification.quantity, 25000);
    const b = await talk(service().svc, 'ru', 'Нужны коробки для яблок, 40x30x20 см, 25000 штук', 'Иван', 'ivan@mail.ru');
    assert.equal(b[1].leadCard, null);
    assert.equal(b[2].leadCard.contact.name, 'Иван');
    assert.equal(b[2].leadCard.contact.email, 'ivan@mail.ru');
  });

  it('с моделью ответ с именем тоже оформляет заявку, а вопрос вместо имени — отвечает модель', async () => {
    const { svc, calls } = service({ replies: ['Точную цену рассчитает менеджер. Как к вам обращаться?'] });
    const r = await talk(svc, 'ru', '+994 50 111 22 33', 'а сколько это стоит?', 'Анар');
    assert.equal(r[0].leadCard, null);
    assert.equal(calls.length, 1);
    assert.match(calls[0].messages.at(-1).content, /<order_state>[\s\S]*ваше имя/);
    assert.equal(r[2].leadCard.contact.name, 'Анар');
  });

  it('имя и «sm» не переключают язык разговора', async () => {
    const order = 'Alma üçün qutu lazımdır, 40x30x20, 25000 ədəd';
    const a = await talk(service().svc, 'az', order, 'sm', '050 111 22 33', 'Анар');
    assert.match(a[3].reply, /^Təşəkkürlər, Анар!/);
    const b = await talk(service().svc, 'ru', order, 'sm', 'Elvin, 050 111 22 33');
    assert.doesNotMatch(b[1].reply + b[2].reply, /[а-яё]/iu);
    const c = await talk(service().svc, 'az', 'Нужны коробки для яблок, 40x30x20 см, 25000 штук', '050 111 22 33', 'Anar');
    assert.match(c[2].reply, /^Спасибо, Anar!/);
  });

  it('отказ назвать имя не теряет клиента', async () => {
    const r = await talk(service().svc, 'ru', 'перезвоните мне, +994 50 111 22 33', 'не скажу');
    assert.match(r[1].leadCard.leadId, /^FLZ-/);
    assert.ok(r[1].leadCard.openQuestions.includes('имя не указано'));
  });

  it('звонок менеджера обещан, только если заявки куда-то отправляются', async () => {
    const turns = ['Нужны коробки для яблок, 40x30x20 см, 25000 штук', 'Анар, +994 50 111 22 33'];
    const off = await talk(service().svc, 'ru', ...turns);
    assert.doesNotMatch(off[1].reply, /[Мм]енеджер|отправ|передан/);
    const on = await talk(
      service({ leadStore: new LeadStore({ filePath: null, logger: quiet, email: { apiKey: 'k', from: 'a@b.c', to: ['d@e.f'] }, fetchImpl: async () => new Response('{}') }) }).svc,
      'ru',
      ...turns
    );
    assert.match(on[1].reply, /^Спасибо, Анар! Заявка \*\*FLZ-[^*]+\*\* оформлена\. Менеджер/);
  });
});

describe('Единицы измерения', () => {
  it('единица у каждого числа', () => {
    assert.equal(extractDimensions('50 см х 80 см'), '50×80 см');
    assert.equal(extractDimensions('400x300x250 mm'), '400×300×250 mm');
  });
  it('без единицы — вопрос; «mm və ya sm?» — прямой ответ; уточнения дополняют размеры', async () => {
    const r = await talk(service().svc, 'az', 'Yağ üçün qutu lazımdır', '50x80', 'bunu mm və ya sm ilə qəbul etdin?', 'sm, hündürlük 40', '25 000', 'Elvin, 050 111 22 33');
    assert.match(r[1].reply, /santimetrlədir, yoxsa millimetrlə[\s\S]*hündürlüyü[\s\S]*tiraj/);
    assert.match(r[2].reply, /vahidini yazmamısınız[\s\S]*50×80/);
    assert.match(r[3].reply, /50×80×40 sm/);
    assert.equal(r[5].leadCard.specification.dimensions, '50×80×40 sm');
    assert.equal(r[5].leadCard.specification.quantity, 25000);
  });
  it('единицу не назвали — пометка в заявке; модель получает тот же вопрос', async () => {
    const r = await talk(service().svc, 'ru', 'Нужны коробки для яблок', '40х30х20', '25000 штук', 'Анар, +994 50 111 22 33');
    assert.ok(r[3].leadCard.openQuestions.some((x) => /единица/.test(x)));
    const s = getOrderState({ message: '40х30х20', history: [{ role: 'user', content: 'Нужны коробки для яблок' }, { role: 'assistant', content: 'Какие размеры?' }], lang: 'ru' });
    assert.match(s.next, /сантиметрах или миллиметрах/);
  });
});

describe('Заявки на почту', () => {
  const KEY = 're_test-secret';
  const email = { apiKey: KEY, from: 'FLAZER <chat@example.com>', to: ['sales@example.com'], prefix: '[ТЕСТ]' };
  const settled = () => new Promise((r) => setTimeout(r, 60));

  it('письмо со всеми полями, повтор после сбоя с тем же ключом, ответ — клиенту', async () => {
    const calls = [];
    const s = new LeadStore({
      filePath: null,
      email,
      logger: quiet,
      webhookRetryDelaysMs: [5, 5],
      fetchImpl: async (url, init) => {
        calls.push({ url, headers: init.headers, raw: init.body, body: JSON.parse(init.body) });
        return new Response('{}', { status: calls.length === 1 ? 500 : 200 });
      },
    });
    const lead = await s.create({ contactName: 'Анар', email: 'anar@example.com', product: 'коробки для яблок', dimensions: '40×30×20 см', quantity: 25000, openQuestions: ['имя'], lang: 'ru' });
    await settled();
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'https://api.resend.com/emails');
    assert.equal(calls[0].raw, calls[1].raw);
    assert.equal(calls[0].headers['Idempotency-Key'], calls[1].headers['Idempotency-Key']);
    assert.match(calls[0].headers['Idempotency-Key'], new RegExp(lead.leadId));
    assert.deepEqual(calls[0].body.to, ['sales@example.com']);
    assert.equal(calls[0].body.reply_to, 'anar@example.com');
    assert.match(calls[0].body.subject, /^\[ТЕСТ\] Заявка FLZ-.*Анар/);
    assert.match(calls[0].body.text, /Анар[\s\S]*коробки для яблок[\s\S]*40×30×20 см/);
    assert.equal((await s.list())[0].email.status, 'delivered');
  });

  it('ключ не попадает в лог, статус и браузер; без ключа канал выключен', async () => {
    const errors = [];
    const s = new LeadStore({ filePath: null, email, webhookRetryDelaysMs: [1], logger: { ...quiet, error: (m) => errors.push(m) }, fetchImpl: async () => { throw new Error(`bad header ${KEY}`); } });
    await s.create({ phone: '+994501234567' });
    await settled();
    const saved = (await s.list())[0];
    assert.equal(saved.email.status, 'failed');
    assert.doesNotMatch(JSON.stringify(saved) + errors.join(), /test-secret/);
    const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { RESEND_API_KEY: KEY, LEAD_EMAIL_FROM: 'a@b.c', LEAD_EMAIL_TO: 'x@y.z, p@q.r' } });
    assert.deepEqual(cfg.leadEmail.to, ['x@y.z', 'p@q.r']);
    assert.doesNotMatch(JSON.stringify(getPublicConfig(cfg)), /test-secret|x@y\.z/);
    assert.deepEqual(new LeadStore({ filePath: null, email: { ...email, apiKey: '' } }).channels, []);
  });

  it('перевод строки из чата не попадает в тему письма', () => {
    const { subject } = formatLeadEmail({ leadId: 'FLZ-1', createdAt: '2026-12-24T08:00:00Z', lang: 'ru', contact: { name: 'А\r\nBcc: x@y.z', phone: '+994501234567' }, specification: {} });
    assert.doesNotMatch(subject, /[\r\n]/);
  });
});

describe('Промахи eval 24.12.2026', () => {
  it('мебель: серийно не выпускаем, размеры и тираж не спрашиваем', async () => {
    const r = await talk(service().svc, 'tr', 'mobilya için kutu lazım', '120x60x20 cm');
    for (const x of r) {
      assert.match(x.reply, /üretmiyoruz/);
      assert.doesNotMatch(x.reply, /Kaç adet/);
    }
    const { svc, calls } = service({ replies: ['Серийно не выпускаем.'] });
    await talk(svc, 'ru', 'Нужны коробки для мебели', '120x60x20 см');
    for (const c of calls) {
      assert.match(c.messages.at(-1).content, /<order_state>[\s\S]*серийно не выпускает/);
      assert.doesNotMatch(c.messages.at(-1).content, /Следующий вопрос/);
    }
  });
  it('другой товар после мебели и мебельная фурнитура — обычный заказ', async () => {
    const a = await talk(service().svc, 'ru', 'Нужны коробки для мебели', 'тогда коробки для мёда', '40x30x20 см');
    assert.match(a[2].reply, /тираж/);
    const b = await talk(service().svc, 'ru', 'Нужны коробки для мебельной фурнитуры', '40x30x20 см');
    assert.match(b[1].reply, /тираж/);
  });
  it('имени директора по производству нет: офис не обещает соединить', () => {
    for (const [lang, q] of [['ru', 'Кто директор по производству?'], ['az', 'İstehsal üzrə direktor kimdir?']]) {
      const reply = directReply({ message: q, lang });
      assert.match(reply, /250 07 78/);
      assert.match(reply, /начальник производства|istehsalat rəisi/);
      assert.doesNotMatch(reply, /соединит|əlaqələndir/);
    }
  });
});

it('форма чата перехвачена до загрузки скриптов, а заготовка страницы — без русского текста', () => {
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('window.__earlyChat = early') < html.indexOf("loadScript('/audio-engine.js')"));
  assert.doesNotMatch(html, /<script src=/, 'чат не ждёт файлов звука и голоса (второе ревью, M8)');
  assert.match(html, /id="welcomeTitle"><\/h2>/);
});
