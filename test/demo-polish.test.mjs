import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SiteKnowledgeBase } from '../rag.mjs';
import { generateSalesReply, getOrderState } from '../sales-dialogue.mjs';
import { orderStateBlock, verifiedFactsBlock } from '../prompt.mjs';
import { LeadStore, generateLeadId } from '../leads.mjs';

const page = (path, h1, text) => ({ url: `https://flazer.az${path}`, path, lang: 'ru', title: h1, h1, text, breadcrumbs: [], description: '' });
const kb = new SiteKnowledgeBase({
  pages: [
    page('/ru/qapaqli-qutu-fefco-427', 'Коробка с крышкой (FEFCO 427)', 'Коробка с крышкой для доставки. Коробка из гофрокартона.'),
    page('/ru/qapaqli-qutu-fefco-471', 'Коробка с крышкой (FEFCO 471)', 'Коробка с крышкой и замком. Коробка из гофрокартона.'),
    page('/ru/pizza-qutusu-fefco-426', 'Коробка для пиццы (FEFCO 426)', 'Коробка для пиццы.'),
    page('/ru/oktobin', 'Октобин', 'Октобин — тара для тяжёлых и сыпучих грузов.'),
    page('/ru/klientam', 'Клиентам', 'Условия работы, договоры и отгрузка с фабрики.'),
  ],
});
const titles = (text) => kb.sourcesFor(text, 'ru').map((s) => s.title);

describe('Мелочи, найденные на репетиции показа', () => {
  it('слово «коробка» само по себе не выводит кнопки товаров', () => {
    for (const q of ['Мне нужно всего 500 коробок, сделаете?', 'Сколько рядов коробок можно ставить друг на друга?', 'Если коробки придут с браком, вернёте деньги?']) {
      assert.deepEqual(titles(q), [], q);
    }
  });

  it('вопрос о конкретном товаре выводит его страницу', () => {
    assert.deepEqual(titles('Есть коробка для пиццы?'), ['Коробка для пиццы (FEFCO 426)']);
    assert.equal(titles('Расскажите про октобин')[0], 'Октобин');
    assert.equal(titles('Что такое FEFCO 427?')[0], 'Коробка с крышкой (FEFCO 427)');
  });

  it('о малом тираже модели напоминают один раз — когда его назвали', () => {
    const first = 'Мне нужно всего 500 коробок, сделаете?';
    assert.equal(getOrderState({ message: first, history: [], lang: 'ru' }).low, true);
    const history = [{ role: 'user', content: first }, { role: 'assistant', content: 'Минимальный тираж — 20 000 коробок.' }];
    const later = getOrderState({ message: 'Можно оплатить в долларах и без предоплаты?', history, lang: 'ru' });
    assert.equal(Boolean(later?.low), false);
    assert.equal(getOrderState({ message: 'А 1000 штук?', history, lang: 'ru' }).low, true);
  });

  it('после ответа об оплате, браке и доставке о тираже не спрашиваем, а о цене — можно', () => {
    const history = [{ role: 'user', content: 'Нужны коробки 40×30×20' }, { role: 'assistant', content: 'Какой нужен тираж?' }];
    const block = (message) => orderStateBlock(getOrderState({ message, history, lang: 'ru' }));
    for (const q of ['Можно оплатить в долларах и без предоплаты?', 'Если коробки придут с браком, вернёте деньги?', 'Привезёте заказ в Гянджу?', 'Какой срок изготовления?']) {
      assert.match(block(q), /Только ответь на вопрос/, q);
      assert.doesNotMatch(block(q), /можно уточнить/, q);
    }
    assert.match(block('Сколько стоит одна коробка?'), /можно уточнить/);
    assert.doesNotMatch(block('30 000 штук, доставка нужна'), /Только ответь/);
  });

  it('текстовый чат знает, из какого сырья делают картон', () => {
    assert.match(verifiedFactsBlock(), /Сырьё: первичная целлюлоза[^\n]*Kraftliner/);
  });

  it('под карточкой заявки нет кнопок страниц', async () => {
    const r = await generateSalesReply({ message: 'Коробка для пиццы 40x30x20 см, 25000 штук, Анар, +994501234567', history: [], preferredLang: 'ru', kb, leadStore: new LeadStore({ filePath: null }) });
    assert.match(r.leadCard.leadId, /^FLZ-/);
    assert.deepEqual(r.sources, []);
  });

  it('дата в номере заявки — по Баку', () => {
    assert.match(generateLeadId(new Date('2026-12-23T21:23:00Z')), /^FLZ-20261224-/);
    assert.match(generateLeadId(new Date('2026-12-23T19:59:00Z')), /^FLZ-20261223-/);
  });
});
