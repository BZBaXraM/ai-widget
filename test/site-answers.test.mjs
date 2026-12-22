import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SiteKnowledgeBase } from '../rag.mjs';
import { findNavigationPage, findSiteAnswer } from '../site-answers.mjs';
import { generateSalesReply, classifyIntent } from '../sales-dialogue.mjs';
import { isNavigationRequest } from '../chat-service.mjs';

const page = (path, h1, text, lang = 'ru') => ({ url: `https://flazer.az${path}`, path, lang, title: h1, h1, text: `${h1}\n${text}` });
const kb = new SiteKnowledgeBase({
  pages: [
    page('/ru/', 'ГОФРОУПАКОВКА для вашей продукции', 'Расскажите, что упаковать.'),
    page('/ru/kontakty', 'Контакты', 'Свяжитесь с нашей командой'),
    page('/ru/novosti/', 'Новости', 'Завершено строительство завода.'),
    page('/ru/gofroupakovka/', 'Гофроупаковка', 'Каталог упаковки из гофрокартона.'),
    page('/ru/pizza-qutusu-fefco-426', 'Коробка для пиццы (FEFCO 426)', 'Прямоугольная коробка с крышкой.'),
    page('/ru/oktobin', 'Октобин', 'Прочная транспортная упаковка для тяжёлых грузов.\nЗапросить предложение'),
    page(
      '/ru/kompaniya',
      'О компании FLAZER',
      'Ключевые сотрудники компании\nГенеральный директор — Иванов Иван\nРуководитель отдела продаж — Петров Пётр\nМасштаб производства\nОбщая производственная площадь — 9000 м².\nКонтроль\nОсновные показатели качества:\nВлажность;\nМасса.'
    ),
    page('/ru/klientam', 'Клиентам', 'Как оформить заказ\n1. Отправьте заявку\nЗаполните форму на сайте.\nОплата\nПо счёту.'),
  ],
});

describe('Ответы без модели (site-answers.mjs)', () => {
  it('открывает раздел по названию, а не по общему слову «компания»', () => {
    const go = (t) => findNavigationPage(t, kb, 'ru')?.path;
    assert.equal(go('Откройте страницу с контактами'), '/ru/kontakty');
    assert.equal(go('Покажи новости компании'), '/ru/novosti/');
    assert.equal(go('Покажите каталог гофроупаковки'), '/ru/gofroupakovka/');
    assert.equal(go('Перейдите на страницу коробки для пиццы'), '/ru/pizza-qutusu-fefco-426');
    assert.equal(go('Откройте раздел о компании'), '/ru/kompaniya');
    assert.equal(go('Откройте личный кабинет'), undefined);
  });

  it('отвечает дословно с сайта', () => {
    const say = (t) => findSiteAnswer(t, kb, 'ru')?.reply || '';
    assert.match(say('Кто руководит отделом продаж?'), /Руководитель отдела продаж — Петров/);
    assert.match(say('Какая производственная площадь фабрики?'), /9000 м²/);
    assert.match(say('Что такое октобин?'), /Прочная транспортная упаковка для тяжёлых грузов\. Подробнее: \[Октобин\]/);
    assert.match(say('Как оформить заказ?'), /Отправьте заявку\. Заполните форму/);
    assert.match(say('Какие показатели качества?'), /Влажность, Масса/);
  });

  it('не отвечает невпопад: «сколько» требует числа, «кто» — имени', () => {
    assert.equal(findSiteAnswer('Сколько у вас сотрудников?', kb, 'ru'), null);
    assert.equal(findSiteAnswer('Кто построил фабрику?', kb, 'ru'), null);
    assert.equal(findSiteAnswer('Есть ли у вас вакансии?', kb, 'ru'), null);
  });

  it('неизвестный вопрос — честный ответ и менеджер, покупатель — обычный подбор', async () => {
    const say = async (message) => (await generateSalesReply({ message, preferredLang: 'ru', kb })).reply;
    assert.match(await say('Есть ли у вас вакансии?'), /нет, а гадать не буду.*209 11 87/s);
    assert.doesNotMatch(await say('Хочу купить коробки'), /гадать/);
    assert.match(await say('Есть ли скидка на 100 000 коробок?'), /209 11 87/);
    const year = await say('В каком году заработало производство?');
    assert.match(year, /2018.*2022/s);
  });

  it('азербайджанская İ и «göstərici» распознаются верно', () => {
    assert.equal(classifyIntent('İş saatlarınız necədir?').intent, 'contacts');
    assert.equal(isNavigationRequest('ECT göstəricisi nə qədərdir?'), false);
    assert.equal(isNavigationRequest('Oktobin səhifəsini göstərin'), true);
  });
});
