import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { ChatService } from '../chat-service.mjs';
import { MemoryStore } from '../store.mjs';
import { LeadStore } from '../leads.mjs';
import { loadConfig } from '../config.mjs';
import { extractBareQuantity, extractDimensions, extractProduct, extractWeight, isAffirmation, isLeadRequest } from '../order-flow.mjs';

const OFF = { CHAT_MESSAGES_PER_DAY: '0', CONVERSATIONS_PER_DAY: '0', CHAT_MESSAGES_PER_DAY_SUBNET: '0', CONVERSATIONS_PER_DAY_SUBNET: '0' };
const service = (leadStore = new LeadStore({ filePath: null })) =>
  new ChatService({ cfg: loadConfig({ baseDir: null, skipDotEnv: true, env: OFF }), store: new MemoryStore(), llm: { enabled: false }, getKb: () => null, leadStore });

async function talk(svc, lang, ...turns) {
  let conversationId = null;
  const out = [];
  for (const message of turns) {
    const r = await svc.handle({ message, lang, conversationId, clientHash: 'v' });
    conversationId = r.conversationId;
    out.push(r);
  }
  return out;
}

describe('order-flow: что назвал посетитель', () => {
  test('товар', () => {
    assert.equal(extractProduct('Коробка для телефонов').core, 'телефонов');
    assert.equal(extractProduct('Сделаете коробку под стиральную машину?').core, 'стиральную машину');
    assert.equal(extractProduct('упаковка для помидоров и огурцов').core, 'помидоров');
    assert.equal(extractProduct('Bal üçün qutu varmı?').core, 'Bal');
    assert.equal(extractProduct('boxes for tiles').core, 'tiles');
    assert.equal(extractProduct('Нужна упаковка для компании'), null);
    assert.equal(extractProduct('Что нужно для расчёта?'), null);
  });
  test('размеры, вес, тираж', () => {
    assert.equal(extractDimensions('40х30х20 см'), '40×30×20 см');
    assert.equal(extractDimensions('20 на 30 на 10 см'), '20×30×10 см');
    assert.equal(extractWeight('около 60 кг'), '60 кг');
    assert.equal(extractBareQuantity('А если 20000?'), 20000);
    assert.equal(extractBareQuantity('30 min'), 30000);
    assert.equal(extractBareQuantity('30.000'), 30000);
    assert.equal(extractBareQuantity('600х600х100'), null);
    assert.equal(extractBareQuantity('в 2022 году'), null);
    assert.equal(extractBareQuantity('1000 кг'), null);
  });
  test('согласие и просьба оформить', () => {
    for (const s of ['да', 'Хорошо!', 'ну давайте', 'bəli', 'ok', 'evet']) assert.ok(isAffirmation(s), s);
    assert.ok(!isAffirmation('да, а сколько стоит'));
    for (const s of ['Перезвоните мне', 'оформите заявку', 'Mənə zəng edin', 'call me back']) assert.ok(isLeadRequest(s), s);
  });
});

describe('Диалог: заказ собирается по шагам', () => {
  test('товар, размеры, тираж из разных реплик попадают в поля заявки', async () => {
    const r = await talk(service(), 'ru', 'Нужны коробки для яблок', '40х30х20', '25 000 штук', 'да', 'какой адрес?', 'спасибо', '+994 50 111 22 33', 'Анар');
    assert.equal(r.at(-2).leadCard, null);
    assert.match(r.at(-2).reply, /ваше имя/);
    assert.match(r[1].reply, /тираж/);
    assert.match(r[2].reply, /яблок.*40×30×20.*25 000/);
    assert.match(r[3].reply, /телефон/);
    const lead = r.at(-1).leadCard;
    assert.match(lead.leadId, /^FLZ-\d{8}-/);
    assert.equal(lead.specification.purpose, 'коробки для яблок');
    assert.equal(lead.specification.dimensions, '40×30×20');
    assert.equal(lead.specification.quantity, 25000);
  });
  test('ответ одним словом на вопрос о товаре и длинный разговор', async () => {
    const r = await talk(service(), 'ru', 'Здравствуйте', 'мёд', '20х20х15 см', '30 тыс', 'да', 'А оплата как?', 'Какой адрес?', 'А печать есть?', 'да');
    assert.match(r[1].reply, /мёд/);
    assert.match(r.at(-1).reply, /телефон/);
    assert.doesNotMatch(r.at(-1).reply, /для какого товара/i);
  });
  test('то, что не выпускаем, в заказ не записываем', async () => {
    const r = await talk(service(), 'ru', 'Коробки для торта делаете?', 'да');
    assert.match(r[1].reply, /какого товара/);
  });
  test('последний тираж главнее прежнего', async () => {
    const r = await talk(service(), 'ru', 'Мне нужно 5000 коробок', 'А если 20000?');
    assert.match(r[1].reply, /20 000 — подходит/);
  });
  test('после жалобы «да» не превращается в продажу', async () => {
    const r = await talk(service(), 'ru', 'Коробки порвались, брак', 'да');
    assert.match(r[1].reply, /номер заказа/);
  });
  test('язык текста без диакритики', async () => {
    const [r] = await talk(service(), 'ru', 'qiymet necedi');
    assert.equal(r.detectedLang ?? r.lang, 'az');
  });
});

test('Заявка из чата доходит до вебхука после сбоя, один раз и со всеми полями', async (t) => {
  const got = [];
  let calls = 0;
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      calls++;
      if (calls === 1) return res.writeHead(503).end();
      got.push(JSON.parse(body));
      res.writeHead(200).end('ok');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const leads = new LeadStore({ filePath: null, webhookUrl: `http://127.0.0.1:${srv.address().port}/`, webhookRetryDelaysMs: [20, 20], logger: { error() {}, warn() {}, log() {} } });
  const r = await talk(service(leads), 'ru', 'Нужны коробки для игрушек', '30х20х10 см', '40000', 'Анар, +994 50 111 22 33');
  for (let i = 0; i < 100 && !got.length; i++) await new Promise((x) => setTimeout(x, 20));
  assert.equal(calls, 2);
  assert.equal(got.length, 1);
  const lead = got[0].lead || got[0];
  assert.equal(lead.leadId, r.at(-1).leadCard.leadId);
  assert.equal(lead.contact.phone, '+994501112233');
  assert.equal(lead.contact.name, 'Анар');
  assert.deepEqual([lead.specification.purpose, lead.specification.dimensions, lead.specification.quantity], ['коробки для игрушек', '30×20×10 см', 40000]);
});
