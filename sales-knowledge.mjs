/**
 * FLAZER Paper and Packaging — Структурированная база знаний AI Sales Manager
 * Источники: FLAZER_AI_Sales_Manager_RU.pdf (20.12.2026) и ответы фабрики на 32 открытых вопроса
 * (FLAZER_Cavabsiz_Suallar_AZ.pdf, 27.12.2026). Ответы фабрики новее и важнее сайта и опросника.
 * Состав клея и имена остальных сотрудников фабрика дала для внутреннего пользования: сюда их не вносить.
 *
 * ВАЖНО: Все «красные» (неподтверждённые) пункты строго отделены и помечены как ЗАПРЕЩЁННЫЕ к выдумыванию.
 */

export const VERIFIED_COMPANY_CONTACTS = Object.freeze({
  companyName: 'FLAZER Paper and Packaging',
  address: {
    ru: 'Азербайджан, Баку, посёлок Бакиханов, ул. Б. Буниадова, 12, AZ1040',
    az: 'Azərbaycan, Bakı, Bakıxanov qəsəbəsi, B. Bünyadov küçəsi, 12, AZ1040',
    en: '12 B. Bunyadov St., Bakikhanov settlement, Baku, Azerbaijan, AZ1040',
    tr: 'Azerbaycan, Bakü, Bakıhanov kasabası, B. Bünyadov cad., 12, AZ1040',
  },
  // Только для вопросов о реквизитах: приезжать и забирать заказ нужно по адресу фабрики.
  legalAddress: {
    ru: 'AZ1122, г. Баку, Ясамальский район, пр. Гасан-бека Зардаби, д. 190C, кв. 2',
    az: 'AZ1122, Bakı şəhəri, Yasamal rayonu, Həsən bəy Zərdabi prospekti, ev 190C, m. 2',
    en: '190C Hasan bey Zardabi Ave., apt. 2, Yasamal district, Baku, AZ1122',
    tr: 'AZ1122, Bakü, Yasamal ilçesi, Hasan bey Zerdabi Cad., No: 190C, Daire 2',
  },
  officePhone: '+994 51 555 81 81',
  salesPhone: '+994 10 250 07 78',
  // У фабрики одна почта: email и salesEmail совпадают, вместе их не выводить.
  email: 'flazermmc@gmail.com',
  salesEmail: 'flazermmc@gmail.com',
  workingHours: {
    ru: 'Пн–Пт, 09:00–18:00',
    az: 'Bazar ertəsi – Cümə, 09:00–18:00',
    en: 'Mon–Fri, 09:00–18:00',
    tr: 'Pzt–Cum, 09:00–18:00',
  },
});

/**
 * Руководство — по ответам фабрики (п. 3–9), они важнее сайта: на сайте указан прежний состав.
 * Владелец разрешил называть клиентам только директора и менеджера по продажам, остальных — по должности.
 */
export const MANAGEMENT = Object.freeze({
  generalDirector: Object.freeze({ ru: 'Тарлан Алиханов', az: 'Tərlan Əlixanov', en: 'Tarlan Alikhanov', tr: 'Tarlan Alihanov' }),
  salesManager: Object.freeze({ ru: 'Гурбан Мамедов', az: 'Qurban Məmmədov', en: 'Gurban Mammadov', tr: 'Gurban Memmedov' }),
});

const STAFF_ROLE =
  /директор|руководител|представител|секретар|direkt[oö]r|rəhbər|nümayəndə|katib|director|head\s+of|representative|manager|secretary|müdür|temsilci|sekreter/iu;
const PATRONYMIC =
  /(?<!\p{L})(?:оглы|кызы|o[ğg]lu|q[ıi]z[ıi])(?!\p{L})|\p{L}{3,}(?:ович|евич|овна|евна|ovich|evich|oviç|eviç|ovna|evna)(?!\p{L})/iu;
const PHONE_LINE = /^\+?[\d\s()-]{9,20}$/;

/** Убирает из текста страницы строки «должность — ФИО» и личный телефон под ними: фабрика этот состав не подтвердила. */
export function stripUnconfirmedStaff(text) {
  const out = [];
  let removed = false;
  for (const line of String(text || '').split('\n')) {
    const s = line.trim();
    if (s.length <= 160 && STAFF_ROLE.test(s) && PATRONYMIC.test(s)) {
      removed = true;
      continue;
    }
    if (removed && PHONE_LINE.test(s)) {
      removed = false;
      continue;
    }
    removed = false;
    out.push(line);
  }
  return out.join('\n');
}

const SITE_PHONE = /\+\d[\d\s()-]{8,18}\d/g;
const SITE_EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\[email\s+protected\]/gi;
// «До 15 миллионов м² в месяц» на сайте расходится с выпуском в день из ответов фабрики (п. 28).
const SITE_CAPACITY = /[^.!?\n]*(?<!\d)15\s*(?:млн|миллион|million|milyon)[^.!?\n]*[.!?]?/giu;
const digits = (s) => String(s).replace(/\D/g, '');

/** Текст страницы без того, что фабрика отменила: прежних сотрудников, телефонов, почты и месячной мощности. */
export function cleanSiteText(text) {
  const c = VERIFIED_COMPANY_CONTACTS;
  const phones = [c.officePhone, c.salesPhone].map(digits);
  const emails = [c.email, c.salesEmail];
  return stripUnconfirmedStaff(text)
    .split('\n')
    .map((line) => {
      const out = line
        .replace(SITE_PHONE, (m) => (phones.includes(digits(m)) ? m : ''))
        .replace(SITE_EMAIL, (m) => (emails.includes(m.toLowerCase()) ? m : ''))
        .replace(SITE_CAPACITY, '');
      return out === line ? line : out.trim() || null;
    })
    .filter((line) => line !== null)
    .join('\n');
}

export const SALES_FACTS = Object.freeze({
  minOrderQuantity: 20000,
  rawMaterials: 'первичная целлюлоза и переработанное сырьё (Kraftliner, Testliner, Fluting; Европа, Финляндия, Россия)',
  customQuoteBusinessDays: 3,
  sampleMinutesRange: '10–15',
  leadTimeNote: 'до одной недели (уточняется по загрузке линии и фиксируется в договоре)',
  paymentTerms: '50% предоплата, 50% по условиям договора; банковский перевод, только AZN, цены с НДС',
  deliveryTerms: 'Самовывоз с фабрики на палетах; заказ забирается целиком, хранение частями не предусмотрено',
  complaintsPolicy:
    'При подтверждённом производственном браке товар возвращается на фабрику для проверки и заменяется новым (денежный возврат коммерческим правилом компании не предусмотрен; ориентировочный срок претензии 1–2 недели, окончательные условия по договору)',
  notProducedNow: [
    'коробки для тортов и кондитерских изделий (планы на будущее)',
    'тонкие однослойные розничные коробочки',
    'картонные палеты',
    'продажа бумаги в рулонах (фабрика не производит собственную бумагу)',
    'серийная упаковка для мебели (возможны только экспериментальные картонные изделия в лаборатории)',
    'термокоробки (для мяса, рыбы, бройлеров и заморозки — обычные 3- и 5-слойные гофрокоробки)',
  ],
  notLaunchedYet: ['личный кабинет клиента', 'видеоотслеживание производства и отгрузки'],
  redUnconfirmedTopics: [
    'цены и скидки',
    'остатки на складе',
    'значения ECT/BCT (зависят от изделия)',
    'допустимое число ярусов штабелирования, количество коробок на палете и загрузку фуры (зависят от коробки)',
    'допуски по размерам',
    'номера, сроки действия и копии сертификатов, а также сертификаты, которых нет в «Проверенных фактах»',
    'состав клея и красок',
    'внутренняя себестоимость',
  ],
});

/** Ответы фабрики на 32 вопроса (27.12.2026): общие для текстового промпта и базы знаний голосового агента. */
// Марки перечислены поштучно, а у обеих границ плотности стоит единица: chat-guard.mjs сверяет каждое число с этим текстом.
export const FACTORY_FACTS = Object.freeze([
  'Марки картона: трёхслойный — Т21, Т22, Т23, Т24, Т25, Т26, Т27; пятислойный — П31, П32, П33, П34, П35, П36, П37 (на латинице T21–T27 и P31–P37).',
  'Плотность бумаги зависит от состава: от 90 г/м² до 200 г/м².',
  'Профили гофры: B, C и E; у пятислойного картона сочетания BC и BE.',
  'ECT и BCT зависят от изделия, общих цифр нет — их подтвердит менеджер.',
  'Влагостойкость зависит от состава картона, лучшая — у крафт-бумаги. Коробки для фруктов и овощей рассчитаны максимум на 48 часов.',
  'Ярусы штабелирования (в том числе для яблок, томатов и бройлеров) зависят от вида и состава коробки, общей нормы нет. На такой вопрос всегда дай телефон менеджера, даже если уточняешь размеры.',
  'Конструкции FEFCO: 0200, 0201, 0203, 0215, 0300, 0320, 0321, 0421, 0422, 0430. В каталоге сайта есть также 330, 406, 426, 427 и 471: их тоже предлагай.',
  'Оборудование: четырёхклапанные коробки — WPD 12/24 и ZYM 12/25, есть также линия WHB 12/24; образцы — SINajet.',
  'Размеры ЛИСТА (заготовки), а не готовой коробки: WPD 12/24 — от 300×600 до 1200×2400 мм; WHB 12/24 — от 350×800 до 1600×2400 мм; ZYM — до 1200×2500 мм; гофроагрегат — от 320×600 до 2500×4000 мм. Предельного размера готовой коробки в данных нет: так и скажи, назови размер листа и предложи менеджера.',
  'Скорость гофроагрегата: трёхслойный картон — 150 м/мин, пятислойный — до 100 м/мин.',
  'Выпуск картона: трёхслойный — 150 000 м² в день, пятислойный — 70 000 м² в день. Выпуск коробок в среднем: 80 000 трёхслойных и 60 000 пятислойных в день. На вопрос о месяце назови выпуск в день и скажи, что месячной цифры нет: не считай её и не объясняй причину.',
  'Чертежи принимаем в PDF и DXF; по ним на SINajet вырезают образец, клиент его утверждает. Другие форматы — уточнить у менеджера.',
  'Конструкцию коробки присылает клиент; фабрика может внести в неё изменения. Разработку с нуля и бесплатную разработку не обещай.',
  'Палеты стандартные: 1200×1000 мм и 800×1000 мм. Число коробок на палете и загрузка фуры зависят от размера и толщины изделия.',
  'Качество: на фабрике применяется стандарт ISO 9001:2015. Говори именно «применяется стандарт»; номер, срок и копию даёт менеджер.',
  'Пищевой контакт: для коробок для пиццы есть подтверждающий сертификат AQTA (Агентство пищевой безопасности Азербайджана). Для другой упаковки, красок и клея документы даёт менеджер.',
  'Вся продукция изготавливается под заказ. Каталога готовых коробок нет, общая информация о фабрике — в буклетах.',
]);

/**
 * Системный промпт голосового агента. Собирается в prompt.mjs из тех же правил, что и текстовый чат.
 */
export { buildSalesManagerSystemPrompt } from './prompt.mjs';

/**
 * Формирует чистый Markdown-документ базы знаний для загрузки в ElevenLabs Knowledge Base.
 */
export function buildSalesManagerKnowledgeDoc() {
  return [
    '# FLAZER Paper and Packaging — Проверенная база знаний AI Sales Manager',
    '',
    '## О компании и контактах',
    `- Компания: ${VERIFIED_COMPANY_CONTACTS.companyName}`,
    '- Строительство началось в 2018 году, производство запущено в 2022 году, территория 2 гектара.',
    `- Адрес фабрики: ${VERIFIED_COMPANY_CONTACTS.address.ru} (отдельного центрального офиса нет).`,
    `- График работы: ${VERIFIED_COMPANY_CONTACTS.workingHours.ru}.`,
    `- Телефон офиса: ${VERIFIED_COMPANY_CONTACTS.officePhone}; менеджер по продажам ${MANAGEMENT.salesManager.ru}: ${VERIFIED_COMPANY_CONTACTS.salesPhone}; e-mail: ${VERIFIED_COMPANY_CONTACTS.email}.`,
    `- Генеральный директор: ${MANAGEMENT.generalDirector.ru}. Должностей коммерческого директора и директора по производству нет.`,
    '- Рынки: Азербайджан, Грузия, страны СНГ, включая Россию.',
    '',
    '## Ассортимент и отрасли',
    '- 3-слойный и 5-слойный гофрокартон и листы (профили B, C, E; цвета: белый и коричневый/бурый).',
    '- Виды упаковки: четырёхклапанные, самосборные коробки, сложные конструкции, телескопические коробки «крышка-дно», картонные перегородки.',
    '- Отрасли: яблоки, помидоры и другие фрукты/овощи на экспорт; мясо, бройлеры, рыба, заморозка; бутылки и вино; бытовая техника, сантехника, кафель, плитка; транспортная упаковка для фармацевтики и косметики; обувные коробки и крупная тара для текстиля; e-commerce и экспорт.',
    `- Сырьё: ${SALES_FACTS.rawMaterials}.`,
    '- Печать и разработка: печать 4+1 и 3+1 (логотип, QR-код, штрихкод), собственная лаборатория. Бесплатный пробный образец на SINajet (10–15 минут на месте). Клише и ножи оплачиваются один раз.',
    '',
    '## Технические данные и производство',
    ...FACTORY_FACTS.map((f) => `- ${f}`),
    '',
    '## Условия заказа, оплаты, отгрузки и рекламаций',
    `- Минимальный тираж: ${SALES_FACTS.minOrderQuantity} коробок (мелкие заказы 1/100/200/1000 шт. не принимаются; бесплатный образец — исключение).`,
    `- Срок изготовления: ${SALES_FACTS.leadTimeNote}.`,
    `- Срок расчёта индивидуального заказа: до ${SALES_FACTS.customQuoteBusinessDays} рабочих дней.`,
    `- Оплата: ${SALES_FACTS.paymentTerms}. При регулярных ежемесячных закупках возможен годовой договор.`,
    `- Отгрузка: ${SALES_FACTS.deliveryTerms}. Предоставляются документы для внутренних поставок и экспорта.`,
    `- Рекламации: ${SALES_FACTS.complaintsPolicy}.`,
    '',
    '## Ограничения и неподтверждённые темы',
    `- Не производится сейчас: ${SALES_FACTS.notProducedNow.join('; ')}.`,
    `- В разработке (не называть действующим): ${SALES_FACTS.notLaunchedYet.join('; ')}.`,
    `- Нельзя выдумывать без подтверждённого источника: ${SALES_FACTS.redUnconfirmedTopics.join('; ')}.`,
  ].join('\n');
}

/**
 * Формирует компактный Markdown-каталог из проиндексированных страниц сайта (`data/knowledge.json`)
 * для синхронизации с ElevenLabs Knowledge Base.
 */
export function buildWebsiteCatalogKnowledgeDoc(crawledKnowledge) {
  const pages = Array.isArray(crawledKnowledge?.pages) ? crawledKnowledge.pages : [];
  if (pages.length === 0) {
    return '# FLAZER Website Catalog\nКаталог сайта ещё не проиндексирован.';
  }

  const lines = [
    '# FLAZER — Каталог и страницы официального сайта',
    `Проиндексировано страниц: ${pages.length} (${crawledKnowledge.crawledAt || 'n/a'})`,
    '',
  ];

  // Prioritize RU & AZ pages first, then EN & TR
  const langOrder = { ru: 0, az: 1, en: 2, tr: 3 };
  const sorted = [...pages].sort((a, b) => (langOrder[a.lang] ?? 9) - (langOrder[b.lang] ?? 9));

  for (const p of sorted) {
    const title = p.h1 || p.title || p.path;
    const excerpt = cleanSiteText(p.text).replace(/\s+/g, ' ').trim().slice(0, 650);
    lines.push(`## [${String(p.lang || '').toUpperCase()}] ${title}`);
    lines.push(`URL: ${p.url}`);
    if (p.description) lines.push(`Описание: ${p.description}`);
    if (excerpt) lines.push(excerpt);
    lines.push('');
  }

  return lines.join('\n');
}
