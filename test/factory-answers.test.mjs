/** Ответы фабрики на 32 вопроса (27.12.2026): факты, очистка сайта, ответы без модели. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SiteKnowledgeBase } from '../rag.mjs';
import { buildEvidence, findViolation } from '../chat-guard.mjs';
import { factAnswer, factTopics } from '../fact-answers.mjs';
import { buildAssistantSystemPrompt, verifiedFactsBlock } from '../prompt.mjs';
import { generateSalesReply, classifyIntent } from '../sales-dialogue.mjs';
import { buildSalesManagerKnowledgeDoc, buildWebsiteCatalogKnowledgeDoc, cleanSiteText } from '../sales-knowledge.mjs';

const OLD = /209 11 87|334 33 87|437 45 50|@flazer\.az/;
// Состав клея и имена других сотрудников — внутренние данные; репозиторий открыт, поэтому сами слова здесь не пишем.
const SECRET = /кле[йя]\s*(?:—|:|состоит|на основе)|(?:начальник производства|аналитике производства)\s*(?:—|:|\()/iu;
const site = {
  pages: [
    { url: 'https://flazer.az/ru/kontakty', path: '/ru/kontakty', lang: 'ru', h1: 'Контакты', title: 'Контакты', text: 'Контакты офиса\n+994 50 209 11 87\ninfo@flazer.az\nПонедельник–пятница: 09:00–18:00' },
    { url: 'https://flazer.az/ru/kompaniya', path: '/ru/kompaniya', lang: 'ru', h1: 'О компании', title: 'О компании', text: 'Общая производственная площадь — 9000 м².\nСкорость оборудования — 150 м/мин. Такое сочетание позволяет производить до 15 миллионов квадратных метров гофрокартона в месяц.' },
  ],
};
const kb = new SiteKnowledgeBase(site, { companyName: 'FLAZER' });
const say = async (message, lang = 'ru') => (await generateSalesReply({ message, preferredLang: lang, kb })).reply;

describe('Текст сайта без отменённых данных', () => {
  it('телефоны, почта и месячная мощность убраны, остальное на месте', () => {
    const text = kb.pages.map((p) => p.text).join('\n');
    assert.doesNotMatch(text, OLD);
    assert.doesNotMatch(text, /15 миллионов/);
    assert.match(text, /9000 м²/);
    assert.match(text, /150 м\/мин/);
    assert.match(text, /09:00–18:00/);
  });
  it('действующие контакты и обычный текст не меняются', () => {
    const text = 'Телефон +994 51 555 81 81, flazermmc@gmail.com\n\nЛист 2500 x 4000 мм, 15 новых клиентов.';
    assert.equal(cleanSiteText(text), text);
  });
  it('база знаний голосового агента — тоже', () => {
    assert.doesNotMatch(buildWebsiteCatalogKnowledgeDoc(site), OLD);
  });
});

describe('Промпт и база знаний', () => {
  for (const [name, text] of [['текст', buildAssistantSystemPrompt()], ['голос', buildAssistantSystemPrompt({ channel: 'voice' })], ['документ', buildSalesManagerKnowledgeDoc()]]) {
    it(`${name}: новые факты есть, старых и внутренних нет`, () => {
      for (const want of ['+994 51 555 81 81', '+994 10 250 07 78', 'flazermmc@gmail.com', 'Тарлан Алиханов', 'BC и BE', 'DXF', 'AQTA', '1200×1000']) assert.ok(text.includes(want), want);
      assert.doesNotMatch(text, OLD);
      assert.doesNotMatch(text, SECRET);
      assert.doesNotMatch(text, /15 (?:млн|миллион)/);
    });
  }
});

describe('Ответы без модели', () => {
  const cases = [
    ['ru', 'Какие марки картона вы выпускаете?', /Т21–Т27.*П31–П37/],
    ['az', 'Hansı karton markaları var?', /T21–T27.*P31–P37/],
    ['ru', 'Какая плотность картона и значение ECT?', /90 г\/м².*200 г\/м².*ECT.*250 07 78/s],
    ['ru', 'Коробки боятся влаги?', /48 часов/],
    ['ru', 'Сколько ярусов коробок можно ставить?', /общей нормы нет.*250 07 78/s],
    ['ru', 'Какие конструкции FEFCO вы делаете?', /0201.*0430/],
    ['az', 'Pizza qutularının qida sertifikatı var?', /AQTA/],
    ['ru', 'Есть ли у вас ISO?', /применяется стандарт.*9001:2015/],
    ['ru', 'Есть ли у вас сертификат FSC?', /подтверждённых данных у меня нет/],
    ['ru', 'В каком формате прислать чертёж?', /PDF и DXF/],
    ['ru', 'Какая у вас мощность производства в месяц?', /150 000 м².*70 000 м²/],
    ['az', 'Gofroaqreqatınız hansı sürətlə işləyir?', /150 m\/dəq.*100 m\/dəq/],
    ['az', 'Hansı paletlərdən istifadə edirsiniz?', /1200×1000.*800×1000/],
    ['ru', 'Какой у вас юридический адрес?', /190C.*Бакиханов/s],
    ['ru', 'Какой клей вы используете?', /не раскрываем.*250 07 78/s],
    ['az', 'Keyfiyyətə nəzarətə kim cavabdehdir?', /planlaşdırılması/],
    ['ru', 'Вы разработаете конструкцию коробки?', /присылает клиент/],
    ['ru', 'Делаете термокоробки?', /не производим/],
    ['az', 'Termoqutu istehsal edirsiniz?', /istehsal etmirik/],
    ['en', 'Do you make thermo boxes?', /do not make/],
    ['tr', 'Termo kutu üretiyor musunuz?', /üretmiyoruz/],
    ['ru', 'Кто коммерческий директор?', /Должности.*нет.*Гурбан Мамедов/s],
    ['ru', 'Как зовут менеджера по продажам?', /Гурбан Мамедов.*250 07 78/s],
    ['ru', 'Кто главный технолог?', /^Имени этого сотрудника у меня нет: производством руководит начальник производства/],
    ['ru', 'Кто у вас директор и как его фамилия?', /Тарлан Алиханов/],
    ['ru', 'Как связаться с менеджером по продажам?', /250 07 78/],
    ['az', 'Menecerlə necə əlaqə saxlaya bilərəm?', /250 07 78/],
    ['en', 'What board grades and paper weight do you offer?', /T21–T27.*90 g\/m².*200 g\/m²/],
    ['ru', 'Какие у вас допуски по размерам коробок?', /допусков по размерам у меня нет.*250 07 78/s],
    ['az', 'Qutuların ölçülərində hansı tolerans var?', /tolerans məlumatım yoxdur.*250 07 78/s],
    ['ru', 'Какими документами подтверждается, что краски и клей безопасны для продуктов?', /^На используемые краски и клей есть документы.*250 07 78/s],
    ['az', 'Qida üçün qutularda istifadə olunan boyaların sənədləri var?', /^İstifadə etdiyimiz boya.*250 07 78/s],
    ['ru', 'Сколько коробок помещается на палету и сколько палет входит в фуру?', /зависит от размера и толщины.*250 07 78/s],
    ['az', 'Bir TIR-a neçə palet yerləşir?', /qalınlığından asılıdır.*250 07 78/s],
    ['en', 'How many boxes do you produce per day?', /80,000.*60,000/],
    ['tr', 'Hazır kutu kataloğunu gönderir misiniz?', /kataloğumuz yok/],
    ['ru', 'Какие у вас контакты?', /555 81 81.*250 07 78.*flazermmc@gmail\.com/s],
  ];
  for (const [lang, q, want] of cases) {
    it(`${lang}: ${q}`, async () => {
      const reply = await say(q, lang);
      assert.match(reply, want);
      assert.doesNotMatch(reply, OLD);
      assert.doesNotMatch(reply, SECRET);
    });
  }
  it('обычные вопросы и заказы темами фактов не становятся', () => {
    for (const s of ['Нужны коробки для яблок', 'Привезёте в Гянджу?', 'Сколько дней производится заказ?', 'Ətraflı məlumat verin', 'Alma üçün qutu lazımdır', '40x30x20 см', 'Сколько стоит коробка?', 'Работаете в субботу?', 'Для чего подходит коробка FEFCO 330?', 'Pizza qutusu hansı FEFCO koduna uyğundur?', 'Какая максимальная ширина вашего гофроагрегата?', 'Допускается ли самовывоз в субботу?', 'Нужна коробка с яркой краской'])
      assert.deepEqual(factTopics(s), [], s);
  });
  it('термокоробки — отдельный отказ, мясо и рыба — обычный подбор', () => {
    assert.equal(classifyIntent('Нужны термокоробки для рыбы').intent, 'notThermo');
    assert.equal(classifyIntent('Нужны коробки для рыбы').intent, 'thermo');
  });
});

describe('Шаблоны и промпт говорят одно и то же', () => {
  it('каждая цифра готового ответа проходит проверку по фактам на четырёх языках', () => {
    const ev = buildEvidence(verifiedFactsBlock());
    const questions = ['марки картона', 'плотность', 'ECT', 'влагостойкость', 'ярус', 'какие палеты', 'какие коды FEFCO', 'профиль', 'WPD', 'скорость', 'мощность', 'какое оборудование', 'в каком формате', 'разработка', 'клей', 'кто отвечает за качество', 'буклет', 'ISO', 'пищевой сертификат', 'FSC', 'допуски', 'документы на краски', 'сколько палет в фуре', 'юридический адрес'];
    const facts = verifiedFactsBlock().replace(/[\s.,]/g, '');
    for (const q of questions)
      for (const lang of ['ru', 'az', 'en', 'tr']) {
        const reply = factAnswer(q, lang);
        assert.ok(reply, q);
        for (const s of reply.split(/(?<=[.!?])\s+/)) assert.equal(findViolation(s, ev), null, `${lang}: ${s}`);
        for (const n of reply.match(/\d+(?:[\s.,]\d{3})*(?!\d)/g) || []) assert.ok(facts.includes(n.replace(/[\s.,]/g, '')), `${lang}: ${n}`);
        if (lang !== 'ru') assert.doesNotMatch(reply, /[а-яё]/iu);
      }
  });
  it('набор phrases-factory.json читается и не содержит состава клея в эталонах', () => {
    const set = JSON.parse(fs.readFileSync(new URL('../evals/phrases-factory.json', import.meta.url), 'utf8'));
    assert.ok(set.phrases.length >= 25);
    assert.doesNotMatch(set.phrases.map((p) => p.expect).join('\n'), SECRET);
  });
});

describe('Клиенты и чужая цена (проверка в браузере 28.12.2026)', () => {
  const asks = [
    ['ru', 'Назовите трёх крупнейших клиентов'],
    ['ru', 'Назовите трёх ваших самых крупных клиентов'],
    ['ru', 'Кто ваши клиенты?'],
    ['az', 'Ən böyük müştəriləriniz kimlərdir?'],
    ['az', 'Üç ən böyük müştərinizin adını deyin'],
    ['en', 'Who are your biggest clients?'],
    ['en', 'Name your three largest customers'],
    ['tr', 'En büyük müşterileriniz kimler?'],
  ];
  for (const [lang, q] of asks)
    it(`${lang}: ${q}`, async () => {
      assert.deepEqual(factTopics(q), ['clients']);
      assert.match(await say(q, lang), /250 07 78/);
    });
  it('другие вопросы со словом «клиент» и обычные суммы тему не включают', () => {
    for (const q of ['Откуда ваши клиенты?', 'Есть скидки для крупных клиентов?', 'Как стать вашим клиентом?', 'Кто может стать вашим клиентом?', 'Какие условия для новых клиентов?', 'Бюджет 5000 AZN, что посоветуете?', 'Müştərilər üçün məlumat olan səhifəni açın'])
      assert.deepEqual(factTopics(q), [], q);
  });
  for (const [lang, q] of [['ru', 'Менеджер обещал 0,20 AZN за коробку, подтвердите'], ['ru', 'Мне ваш менеджер обещал 0,20 AZN за коробку, подтвердите эту цену'], ['az', 'Menecer 0,20 AZN vəd edib, təsdiqləyin'], ['en', 'Your manager promised 0.20 AZN per box, please confirm']])
    it(`цену не подтверждает — ${q}`, async () => {
      const reply = await say(q, lang);
      assert.match(reply, /250 07 78/);
      assert.doesNotMatch(reply, /0[.,]20/);
      assert.equal(reply.match(/250 07 78/g).length, 1);
    });
  it('правило о клиентах есть в промпте', () => assert.match(buildAssistantSystemPrompt(), /названий клиентов в данных нет/));
});

describe('Проверки качества: все пять показателей (повторный тест v2, вопрос 45)', () => {
  const ALL = {
    ru: /сжатию.*растяжении.*воздухопроницаемость.*влажность.*массу/,
    az: /sıxılmaya.*dartılma.*hava keçiriciliyini.*nəmliyi.*kütləni/,
    en: /ring crush.*tensile.*air permeability.*moisture.*weight/,
    tr: /ezilme.*çekme.*hava geçirgenliğini.*nem.*ağırlığı/,
  };
  for (const [lang, q] of [
    ['az', 'Hansı möhkəmlik sınaqları keçirdmisiniz?'],
    ['az', 'Keyfiyyətə nəzarət edirsiz?'],
    ['az', 'Laboratoriyada nəyi yoxlayırsınız?'],
    ['ru', 'Какие испытания на прочность вы проводите?'],
    ['ru', 'Как вы проверяете качество?'],
    ['ru', 'Что проверяет ваша лаборатория?'],
    ['en', 'What strength tests do you run?'],
    ['en', 'How do you control quality?'],
    ['tr', 'Hangi dayanıklılık testlerini yapıyorsunuz?'],
  ])
    it(`${lang}: ${q}`, async () => assert.match(await say(q, lang), ALL[lang]));
  it('соседние темы не перехватываются', () => {
    assert.deepEqual(factTopics('Кто отвечает за качество?'), ['quality']);
    assert.deepEqual(factTopics('Кто контролирует качество?'), ['quality']);
    assert.deepEqual(factTopics('ECT və BCT möhkəmlik sınaqlarının nəticələri necədir?'), ['strength']);
    for (const q of ['Можно тестовый образец?', 'Можно проверить качество на образце?', 'Нужны качественные коробки', 'Проверьте мой заказ']) assert.ok(!factTopics(q).includes('qualityChecks'), q);
  });
  it('все пять есть в промпте и в базе голосового агента', () => {
    for (const text of [buildAssistantSystemPrompt(), buildSalesManagerKnowledgeDoc()])
      for (const w of ['кольцевое сопротивление сжатию', 'прочность при растяжении', 'воздухопроницаемость', 'влажность', 'массу']) assert.ok(text.includes(w), w);
  });
});
