/**
 * FLAZER Paper and Packaging — Структурированная база знаний AI Sales Manager
 * Источник: FLAZER_AI_Sales_Manager_RU.pdf (20.12.2026) + подтверждённые контакты с сайта flazer.az.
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
  officePhone: '+994 50 209 11 87',
  email: 'info@flazer.az',
  salesEmail: 'sales@flazer.az',
  workingHours: {
    ru: 'Пн–Пт, 09:00–18:00',
    az: 'Bazar ertəsi – Cümə, 09:00–18:00',
    en: 'Mon–Fri, 09:00–18:00',
    tr: 'Pzt–Cum, 09:00–18:00',
  },
  team: Object.freeze([
    { name: 'Эльдар Пашаев', role: 'Финансовый директор', phone: '+994 50 334 33 87' },
    { name: 'Роман Елтышев', role: 'Руководитель ВЭД / экспорт', phone: '+7 982 239 13 39' },
    { name: 'Джамиля Михайлова', role: 'Секретарь', phone: '+994 50 437 45 50' },
  ]),
});

export const SALES_FACTS = Object.freeze({
  minOrderQuantity: 20000,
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
  ],
  notLaunchedYet: ['личный кабинет клиента', 'видеоотслеживание производства и отгрузки'],
  redUnconfirmedTopics: [
    'точные цены готовых позиций без утверждённого прайса',
    'актуальные остатки на складе без интеграции с 1С/ERP',
    'точные марки картона, плотность в г/м², значения ECT/BCT',
    'сертификаты пищевого контакта (включая пиццу) и влагостойкости',
    'допустимое число ярусов штабелирования и нормы загрузки палет/фур (22–24 тыс. не считать нормой)',
    'точные номера и копии сертификатов ISO',
    'внутренняя себестоимость',
  ],
});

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
    `- Телефон офиса: ${VERIFIED_COMPANY_CONTACTS.officePhone}, e-mail: ${VERIFIED_COMPANY_CONTACTS.email}, отдел продаж: ${VERIFIED_COMPANY_CONTACTS.salesEmail}.`,
    '- Рынки: Азербайджан, Грузия, страны СНГ, включая Россию.',
    '',
    '## Ассортимент и отрасли',
    '- 3-слойный и 5-слойный гофрокартон и листы (профили B, C, E; цвета: белый и коричневый/бурый).',
    '- Виды упаковки: четырёхклапанные, самосборные коробки, сложные конструкции, 5-слойные телескопические термокоробки «крышка-дно» (для бройлеров и заморозки), картонные перегородки.',
    '- Отрасли: яблоки, помидоры и другие фрукты/овощи на экспорт; мясо, бройлеры, рыба, заморозка; бутылки и вино; бытовая техника, сантехника, кафель, плитка; транспортная упаковка для фармацевтики и косметики; обувные коробки и крупная тара для текстиля; e-commerce и экспорт.',
    '- Сырьё: первичная целлюлоза и переработанное сырьё (Kraftliner, Testliner, Fluting; Европа, Финляндия, Россия).',
    '- Печать и разработка: печать 4+1 и 3+1 (логотип, QR-код, штрихкод), дизайнер, собственная лаборатория. Бесплатный пробный образец на SINajet (10–15 минут на месте). Клише и ножи оплачиваются один раз.',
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
    const excerpt = String(p.text || '').replace(/\s+/g, ' ').trim().slice(0, 650);
    lines.push(`## [${String(p.lang || '').toUpperCase()}] ${title}`);
    lines.push(`URL: ${p.url}`);
    if (p.description) lines.push(`Описание: ${p.description}`);
    if (excerpt) lines.push(excerpt);
    lines.push('');
  }

  return lines.join('\n');
}
