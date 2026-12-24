import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectLanguage } from '../rag.mjs';
import { classifyIntent, extractFefco, generateSalesReply } from '../sales-dialogue.mjs';
import { LeadStore } from '../leads.mjs';

// CODE_REVIEW H3: фразы из таблицы ревью — фикстуры.
describe('Шаблоны: частые фразы AZ/TR/RU идут в нужную ветку (CODE_REVIEW H3)', () => {
  const reply = (message) => generateSalesReply({ message, leadStore: new LeadStore({ filePath: null }) });

  it('«Qutu almaq istəyirəm» (купить коробки) — уточняющий вопрос, не экспорт фруктов', async () => {
    const r = await reply('Qutu almaq istəyirəm');
    assert.equal(classifyIntent('Qutu almaq istəyirəm').intent, null);
    assert.equal(r.detectedLang, 'az');
    assert.doesNotMatch(r.reply, /ixrac|meyvə/i);
  });

  it('«Kutu almak istiyorum» (tr) — уточняющий вопрос на турецком', async () => {
    const r = await reply('Kutu almak istiyorum');
    assert.equal(r.detectedLang, 'tr');
    assert.equal(classifyIntent('Kutu almak istiyorum').intent, null);
    assert.doesNotMatch(r.reply, /ihracat|meyve/i);
  });

  it('«Ətraflı məlumat verin» (подробности) — не мясо и не термокоробки', async () => {
    const r = await reply('Ətraflı məlumat verin');
    assert.equal(r.detectedLang, 'az');
    assert.notEqual(classifyIntent('Ətraflı məlumat verin').intent, 'thermo');
    assert.doesNotMatch(r.reply, /broyler|termoqutu/i);
  });

  it('«Высота коробки 250 мм, какая цена?» — цена, а не «FEFCO 250»', async () => {
    const r = await reply('Высота коробки 250 мм, какая цена?');
    assert.equal(extractFefco('Высота коробки 250 мм, какая цена?'), '');
    assert.equal(classifyIntent('Высота коробки 250 мм, какая цена?').intent, 'price');
    assert.doesNotMatch(r.reply, /FEFCO 250/);
  });

  it('«Можно образец за 15 min?» — про образец, не отказ «партия на 15 000»', async () => {
    const r = await reply('Можно образец за 15 min?');
    assert.equal(classifyIntent('Можно образец за 15 min?').intent, 'moqSample');
    assert.doesNotMatch(r.reply, /15 000/);
  });

  it('«No problem, my number is …» — контакт для заявки, а не ответ на жалобу', async () => {
    const r = await reply('No problem, my number is +994 50 123 45 67');
    assert.match(r.reply, /your name/, 'имя не спросили');
    assert.notEqual(r.emotion, 'empathetic');
  });

  it('«Gülümsəyirəm, qiymət neçəyədir?» — цена, а не шутка', async () => {
    const r = await reply('Gülümsəyirəm, qiymət neçəyədir?');
    assert.equal(classifyIntent('Gülümsəyirəm, qiymət neçəyədir?').intent, 'price');
    assert.notEqual(r.emotion, 'playful');
  });

  it('прежние сценарии не сломались', () => {
    const cases = {
      'Нужны коробки для яблок на экспорт': 'fruit',
      'İxrac üçün alma qutuları lazımdır': 'fruit',
      'Broyler əti üçün qutu lazımdır': 'thermo',
      'Сколько стоят коробки для яблок?': 'price',
      'FEFCO 0201 цена': 'fefco',
      'Коробки для торта делаете?': 'notCake',
      'Есть личный кабинет с видео производства?': 'cabinet',
      'Какая погода в Баку?': 'offtopic',
      'ха-ха, смешно': 'joke',
      'Gülməli idi, haha': 'joke',
      'Доставляете в Гянджу?': 'delivery',
      'Делаете печать логотипа?': 'print',
      'Где вы находитесь?': 'contacts',
      'Как до вас добраться?': 'contacts',
      'Haradasınız?': 'contacts',
    };
    for (const [text, intent] of Object.entries(cases)) assert.equal(classifyIntent(text, { fefco: extractFefco(text) }).intent, intent, text);
    assert.equal(classifyIntent('Хочу 500 коробок', { quantity: 500 }).intent, 'moqQty');
  });

  it('min/bin — «тысяча» только рядом со словом про коробки', async () => {
    const r = await reply('Bizə 5 min qutu lazımdır');
    assert.match(r.reply, /5\s000/u);
  });
});

describe('Определение языка: азербайджанский без «ə» не становится турецким (CODE_REVIEW H3)', () => {
  const cases = {
    'Qutu almaq istəyirəm': 'az',
    'Qutu almaq isteyirem': 'az',
    'Etrafli melumat verin': 'az',
    'Qiymet necedir?': 'az',
    'Salam, qutular lazimdir': 'az',
    'Ünvanınız haradır?': 'az',
    'Çatdırılma var?': 'az',
    'Kutu almak istiyorum': 'tr',
    'Fiyat ne kadar?': 'tr',
    'Merhaba, kutu fiyatları nedir?': 'tr',
    'Teslimat yapıyor musunuz?': 'tr',
    'Adresiniz nerede?': 'tr',
    'How much are boxes?': 'en',
    'We need a quote for boxes': 'en',
    'Нужны коробки': 'ru',
  };
  for (const [text, lang] of Object.entries(cases)) {
    it(`${text} → ${lang}`, () => assert.equal(detectLanguage(text), lang));
  }
});
