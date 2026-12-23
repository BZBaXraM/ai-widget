/**
 * Память заказа для ответов без модели: товар → размеры → тираж → телефон.
 *
 * Состояние не хранится отдельно, а каждый раз собирается из реплик посетителя, поэтому переживает
 * перезапуск и не расходится с перепиской. Последнее названное значение главнее прежнего.
 */

import { SALES_FACTS } from './sales-knowledge.mjs';

const NL = '(?<![\\p{L}\\p{N}])';
const NR = '(?![\\p{L}\\p{N}])';
const re = (body, flags = 'iu') => new RegExp(body, flags);

// --- Опечатки и азербайджанский без диакритики --------------------------------

const TYPOS = [
  [/(?<!\p{L})к[ао]р[оа][бп]к/giu, 'коробк'],
  [/(?<!\p{L})к[ао]роб(?=\p{L}|(?!\p{L}))/giu, 'короб'],
  [/(?<!\p{L})п[ао]мид[оа]р/giu, 'помидор'],
  [/(?<!\p{L})г[ао]фр[оа](?=\p{L})/giu, 'гофро'],
  [/(?<!\p{L})уп[ао]к[ао]вк/giu, 'упаковк'],
  [/(?<!\p{L})д[ао]ставк/giu, 'доставк'],
  [/(?<!\p{L})ценн?[аы](?!\p{L})/giu, 'цена'],
  [/(?<!\p{L})менимальн/giu, 'минимальн'],
  [/(?<!\p{L})тиро?ж/giu, 'тираж'],
];

const AZ_LATIN = [
  [/(?<!\p{L})qiymet/giu, 'qiymət'],
  [/(?<!\p{L})neced[iı]r?(?!\p{L})/giu, 'neçədir'],
  [/(?<!\p{L})nece(?!\p{L})/giu, 'necə'],
  [/(?<!\p{L})laz[ıi]md[ıi]r?(?!\p{L})/giu, 'lazımdır'],
  [/(?<!\p{L})[uü]nvan/giu, 'ünvan'],
  [/(?<!\p{L})harada?d[ıi]r?(?!\p{L})/giu, 'haradadır'],
  [/(?<!\p{L})[cç]atd[ıi]r/giu, 'çatdır'],
  [/(?<!\p{L})[oö]l[cç][uü]/giu, 'ölçü'],
  [/(?<!\p{L})sifari[sş]/giu, 'sifariş'],
  [/(?<!\p{L})ucun(?!\p{L})/giu, 'üçün'],
  [/(?<!\p{L})numune/giu, 'nümunə'],
  [/(?<!\p{L})elaqe/giu, 'əlaqə'],
  [/(?<!\p{L})mehsul/giu, 'məhsul'],
  [/(?<!\p{L})odeni[sş]/giu, 'ödəniş'],
  [/(?<!\p{L})is\s+saat/giu, 'iş saat'],
  [/(?<!\p{L})isteyir/giu, 'istəyir'],
  [/(?<!\p{L})eded(?!\p{L})/giu, 'ədəd'],
];

// Русский, набранный латиницей («skolko stoit korobka»).
const RU_LATIN = [
  [/(?<!\p{L})skol'?ko/giu, 'сколько'],
  [/(?<!\p{L})stoi?[iy]?t(?!\p{L})/giu, 'стоит'],
  [/(?<!\p{L})korob?k?(?:a|i|u|y|ok|kа)?(?!\p{L})/giu, 'коробка'],
  [/(?<!\p{L})[tc]s?ena(?!\p{L})/giu, 'цена'],
  [/(?<!\p{L})dostavka(?!\p{L})/giu, 'доставка'],
  [/(?<!\p{L})nu[zj]h?n[yio](?!\p{L})/giu, 'нужны'],
];

/** Приводит опечатки и текст без диакритики к виду, который понимают правила. В заявку идёт исходный текст. */
export function normalizeInput(text, lang) {
  let s = String(text || '').replace(/İ/g, 'i');
  for (const [from, to] of TYPOS) s = s.replace(from, to);
  if (lang === 'az') for (const [from, to] of AZ_LATIN) s = s.replace(from, to);
  if (lang === 'ru') for (const [from, to] of RU_LATIN) s = s.replace(from, to);
  return s;
}

/** Русский латиницей: два узнаваемых слова. */
export function isTranslitRussian(text) {
  const s = String(text || '');
  if (/[а-яё]/iu.test(s)) return false;
  return RU_LATIN.filter(([from]) => new RegExp(from.source, 'iu').test(s)).length >= 2;
}

// --- Что назвал посетитель ----------------------------------------------------

const BOX = re('короб|упаков|тар[аыу](?!\\p{L})|лот[ок]|ящик|qutu|qablaşdırma|yeşik|box|packag|carton|kutu|ambalaj|koli');
// «для вас», «для перевозки», «для расчёта» — не товар.
const NOT_PRODUCT =
  /^(?:вас|нас|меня|него|них|чего|этого|того|начала|заявк|расч|заказ|печат|доставк|компани|фирм|бизнес|наш|ваш|как|склад|образ|чего-то|всего|sizin|bizim|mənim|nə|hansı|hesabla|sifariş|çap|şirkət|you|us|me|our|your|what|this|that|it|them|order|quote|delivery|company|export$|siz|biz|ben|ne|hangi|teklif|sipariş|baskı|şirket|qablaş|ambalaj)/iu;
const LEAD_IN = /^(?:перевозк|упаковк|хранени|экспорт|отправк|транспортировк|мо(?:ей|их|его)|наш(?:ей|их|его)|разн|packing|shipping|storing|transporting|exporting|the|our|my)\p{L}*\s+/iu;
const STOP_AFTER =
  /^(?:(?:что|какой|какая|какие|какую|есть|можете|можно|и|на|в|во|с|со|по|от|до|или|под|для|очень|срочно|лучше|примерно|qutu|kutu|var|with|from|and|in|of|that|which|to|please)(?!\p{L})|нужн|надо|делает|подойд|посовет|размер|тираж|пожалуйста|box|lazım|size|deliver|ship|\d)/iu;

// Одним словом ответили не о товаре: «много», «разное», «потом».
const NOT_A_PRODUCT_WORD = /^(?:много|мало|разн|любо|потом|позже|нет|никак|ничего|всё|все|подробн|дальше|ещё|еще|ну|çox|yox|heç|sonra|a?\s*lot|many|any|nothing|later|no|more|hayır|hiç|çok|daha)(?!\p{L}{4,})/iu;

// Глаголы и вопросы — это фраза, а не название товара.
const NOT_NOUN =
  /(?<!\p{L})(?:хо(?:чу|тим|тел)|могу|можем|буд(?:у|ет|ем)|когда|где|кто|что|как|почему|зачем|сколько|мой|моя|мы|я|не|дайте|скаж|покаж|расскаж|пришл|istəyir|mən|nə|kim|hara|necə|deyil|i|we|want|when|where|who|how|why|my|not|ben|istiyor|neden|nasıl|kim|değil)(?!\p{L}{5,})/iu;

const words = (s, n) => {
  const out = [];
  for (const w of String(s).trim().split(/\s+/)) {
    const clean = w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    if (!clean || STOP_AFTER.test(clean) || out.length >= n) break;
    out.push(clean);
    if (/[.,;:!?)]$/.test(w)) break;
  }
  return out.join(' ');
};

/** «для мёда», «под плитку», «alma üçün», «for tiles», «elma için» → { phrase, core } или null. */
export function extractProduct(text, { active = false } = {}) {
  const s = String(text || '');
  let core = '';
  let phrase = '';
  let m = s.match(re(`${NL}(для|под)\\s+(.+)`));
  if (m) {
    core = words(m[2].replace(LEAD_IN, ''), 2);
    // Второе слово оставляем, только если первое — прилагательное («стиральную машину», «детских игрушек»).
    const [a, b] = core.split(' ');
    if (b && !/(?:ую|ых|их|ой|ого|ие|ые|ий|ый)$/iu.test(a)) core = a;
    phrase = core && `${m[1].toLowerCase()} ${core}`;
  }
  if (!core && (m = s.match(re(`((?:\\p{L}+\\s+)?\\p{L}+)\\s+(üçün|için)${NR}`)))) {
    core = m[1].split(/\s+/).slice(-1)[0];
    phrase = `${core} ${m[2].toLowerCase()}`;
  }
  if (!core && (m = s.match(re(`${NL}for\\s+(.+)`)))) {
    core = words(m[1].replace(LEAD_IN, ''), 2);
    phrase = core && `for ${core}`;
  }
  // «Мы продаём свечи», «нужно упаковать мебель», «we sell candles».
  let verb = false;
  if (!core && (m = s.match(re(`${NL}(?:продаём|продаем|продаю|производим|выпускаем|упаков(?:ать|ываем|ывать|ываю)|фасуем|sell|produce|pack)\\s+(.+)`)))) {
    core = words(m[1].replace(LEAD_IN, ''), 2);
    phrase = core;
    verb = true;
  }
  if (!core || core.length < 3 || NOT_PRODUCT.test(core)) return null;
  // Без слова «коробка» фраза «для …» может быть о чём угодно: нужен подбор в начале реплики или начатый заказ.
  const choosing = /^\s*(?:а\s+)?(?:для|под)\s+\p{L}+(?:\s+\p{L}+)?\s*(?:$|[?.!,]|что|как|есть|подойд|нужн)|(?:подойд|подобрать|подберите|qablaş|uyğun|suitable|uygun)/iu.test(s) || /^\s*(?:\p{L}+\s+){1,2}(?:üçün|için)[\s.!]*$/iu.test(s) || verb;
  if (!BOX.test(s) && !choosing && !active) return null;
  return verb ? { core, free: true } : { phrase, core };
}

export function extractDimensions(text) {
  const n = '\\d{1,4}(?:[.,]\\d)?';
  const m = String(text || '').match(re(`(?<![\\p{N}.,])(${n}\\s*(?:[xх×*]|на)\\s*${n}(?:\\s*(?:[xх×*]|на)\\s*${n})?(?:\\s*(?:мм|см|mm|cm|sm)(?!\\p{L}))?)`));
  return m ? m[1].replace(/\s*(?:[xх×*]|на)\s*/giu, '×').trim() : '';
}

/** «2 кг», «500 г» — вес товара: если размеров нет, менеджеру пригодится и он. */
export function extractWeight(text) {
  const m = String(text || '').match(re(`${NL}(\\d+(?:[.,]\\d+)?\\s*(?:кг|килограмм\\p{L}*|грамм\\p{L}*|гр?|тонн\\p{L}*|kg|kilo\\p{L}*|qram|gr?))${NR}`));
  return m ? m[1] : '';
}

const THOUSAND = '(?:тыс\\.?|тысяч\\p{L}*|k|min|bin)';
/** Голое число в короткой реплике («А если 20000?», «50 тысяч», «30 min») — тираж, если это не размер, не вес и не год. */
export function extractBareQuantity(text, { asked = false } = {}) {
  const s = String(text || '')
    .replace(re(`${n4()}`, 'giu'), ' ')
    // «тысяч 25», «штук 20 тысяч»
    .replace(/(?<!\p{L})(тысяч\p{L}*)\s+(\d+(?:[.,]\d+)?)(?!\s*тыс|[\p{N}])/giu, '$2 тысяч');
  if (s.trim().split(/\s+/).length > 7) return null;
  if (/(?:мм|см|mm|cm|sm|кг|kg|грамм|azn|₼|манат|manat|%|°|минут|minut|fefco|год|\bil\b)/iu.test(s)) return null;
  const found = [...s.matchAll(re(`${NL}(\\d{1,3}(?:[\\s.,]\\d{3})+|\\d+(?:[.,]\\d+)?)\\s*(${THOUSAND}${NR})?`, 'giu'))];
  if (found.length !== 1) return null;
  const [, raw, k] = found[0];
  const value = k ? Number(raw.replace(',', '.')) * 1000 : Number(raw.replace(/[\s.,]/g, ''));
  return Number.isFinite(value) && value >= 500 && value <= 50_000_000 && (asked || !(value >= 1990 && value <= 2035 && !k)) ? Math.round(value) : null;
}
function n4() {
  // Размеры внутри реплики («600х600х100») числом тиража не считаются.
  return '\\d{1,4}(?:[.,]\\d)?(?:\\s*(?:[xх×*]|на)\\s*\\d{1,4}(?:[.,]\\d)?)+';
}

const AFFIRM = re(
  `^[\\s\\p{P}]*(?:(?:ну|да|ага|угу|хорошо|ок|окей|ладно|давайте|давай|конечно|согласен|согласна|подходит|можно|верно|yes|yeah|yep|sure|ok|okay|great|please|go\\s+ahead|bəli|beli|hə|he|olar|yaxşı|əlbəttə|razıyam|evet|tamam|olur|tabii|peki)[\\s\\p{P}]*)+$`
);
const REQUEST = re(
  'оформ\\p{L}*\\s+(?:\\p{L}+\\s+)?(?:заявк|заказ)|(?:остав\\p{L}*|подать|созда\\p{L}*|хочу)\\s+(?:\\p{L}+\\s+)?заявк|перезвон|свяж\\p{L}*\\s+со\\s+мн|(?:поговорить|связаться|соедините)\\p{L}*\\s+(?:меня\\s+)?с\\s+(?:\\p{L}+\\s+)?(?:менеджер|человек|оператор)|(?:позвони|наберит)\\p{L}*\\s+мн|пусть\\s+(?:\\p{L}+\\s+)?(?:позвон|свяж)|' +
    'müraciət\\s+(?:göndərmək|yarat|etmək)|mənə\\s+zəng|zəng\\s+edin|əlaqə\\s+saxlayın|' +
    'menecerlə\\s+(?:danış|əlaqə)|(?:talk|speak)\\s+to\\s+(?:a\\s+|your\\s+)?(?:manager|human|person)|yöneticiyle\\s+görüş|call\\s+me|call\\s+back|contact\\s+me|(?:submit|place|make)\\s+(?:an?\\s+|a\\s+\\p{L}+\\s+)?(?:quote|order|request)|beni\\s+arayın|talep\\s+oluştur|sipariş\\s+ver'
);
const DONT_KNOW = re('не\\s+(?:знаю|уверен|помню)|без\\s+понятия|bilmirəm|don.?t\\s+know|not\\s+sure|bilmiyorum');
const LEAD_DONE = /FLZ-\d{8}-/;

export const isAffirmation = (text) => AFFIRM.test(String(text || ''));
export const isLeadRequest = (text) => REQUEST.test(String(text || ''));

/** Бот только что спросил, что упаковываем (свой вопрос, приветствие или общий ответ). */
const ASKED_PRODUCT =
  /для\s+какого\s+товара|планируете\s+упаков|что\s+(?:вы\s+хотите|нужно|именно\s+нужно)\s+упаков|hansı\s+məhsul|nə\s+qablaşdırma|what\s+product|like\s+to\s+pack|planning\s+to\s+pack|need\s+to\s+pack|hangi\s+ürün|ne\s+paketle/iu;

/** Собирает заказ из реплик посетителя. history — прежние реплики обеих сторон, text — новая (уже нормализованная). */
export function readOrder({ history = [], text, lang, extractQuantity, classify, isExcluded = () => false, isFreeProduct = () => false }) {
  const order = { product: null, dimensions: '', weight: '', quantity: null, active: false, leadDone: false };
  let fresh = { product: false, dimensions: false, quantity: false };
  let previousQuantity = null;
  let lastReply = '';
  const turns = [...history, { role: 'user', content: text, last: true }];
  for (const m of turns) {
    if (m.role === 'assistant') {
      if (LEAD_DONE.test(m.content)) order.leadDone = true;
      lastReply = m.content;
      continue;
    }
    const s = m.last ? m.content : normalizeInput(m.content, lang);
    const asked = (slot) => lastReply.includes((T[lang] || T.ru)[slot]);
    let dimensions = extractDimensions(s);
    const weight = extractWeight(s);
    const quantity = extractQuantity(s) ?? extractBareQuantity(s, { asked: asked('quantity') });
    // На прямой вопрос о размерах подходит и «длина 30, ширина 20, высота 10».
    if (!dimensions && !weight && quantity === null && asked('dimensions') && /\d/.test(s) && !s.includes('?') && s.length <= 80 && !/\d{7,}/.test(s.replace(/[\s()+-]/g, ''))) dimensions = s.replace(/[.\s]+$/, '');
    let product = isExcluded(s) ? null : extractProduct(s, { active: order.active });
    // На вопрос «для какого товара?» отвечают одним словом: «мёд», «керамические кружки».
    if (!product && ASKED_PRODUCT.test(lastReply) && !s.includes('?') && !NOT_NOUN.test(s) && isFreeProduct(s) && !BOX.test(s) && !REQUEST.test(s) && !AFFIRM.test(s) && !DONT_KNOW.test(s)) {
      const raw = s.replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '');
      if (!NOT_A_PRODUCT_WORD.test(raw) && /^\p{L}{3,}(?:[\s,-]+\p{L}+){0,3}$/u.test(raw)) product = classify(s) ? { group: classify(s) } : { core: raw, free: true };
    }
    if (!product) {
      const group = classify(s);
      if (group && !isExcluded(s) && (BOX.test(s) || order.active)) product = { group };
    }
    fresh = { product: Boolean(product), dimensions: Boolean(dimensions || weight), quantity: quantity !== null };
    if (m.last) previousQuantity = order.quantity;
    if (product) order.product = product;
    if (dimensions) order.dimensions = dimensions;
    if (weight) order.weight = weight;
    if (DONT_KNOW.test(s) && asked('dimensions')) order.sizeUnknown = true;
    if (quantity !== null) order.quantity = quantity;
    if (product || dimensions || (weight && order.active) || quantity !== null || REQUEST.test(s)) order.active = true;
  }
  return { ...order, fresh, previousQuantity };
}

// --- Ответы -------------------------------------------------------------------

const GROUPS = {
  fruit: { ru: 'фрукты и овощи', az: 'meyvə-tərəvəz', en: 'fruit and vegetables', tr: 'meyve-sebze' },
  thermo: { ru: 'мясо, рыба, заморозка', az: 'ət, balıq, dondurulmuş məhsul', en: 'meat, fish, frozen food', tr: 'et, balık, donmuş ürün' },
  bottle: { ru: 'бутылки', az: 'şüşələr', en: 'bottles', tr: 'şişeler' },
  shoe: { ru: 'обувь и текстиль', az: 'ayaqqabı və tekstil', en: 'shoes and textiles', tr: 'ayakkabı ve tekstil' },
  tile: { ru: 'техника, плитка', az: 'texnika, kafel', en: 'appliances, tiles', tr: 'beyaz eşya, seramik' },
  pizza: { ru: 'пицца', az: 'pizza', en: 'pizza', tr: 'pizza' },
};
const FOOD = /м[её]д|ча[йяю]|кофе|ед[аыу](?!\p{L})|пищ|продукт|орех|сахар|мук[аиу]|сыр|хлеб|(?<!\p{L})bal(?!\p{L})|çay|qida|ərzaq|pendir|food|honey|(?<!\p{L})tea|coffee|gıda|yemek|peynir/iu;

const num = (n, lang) => n.toLocaleString(lang === 'en' ? 'en-US' : 'ru-RU').replace(/[\u00a0\u202f]/g, ' ');

const T = {
  ru: {
    box: (p) => `коробки ${p}`,
    noted: (x) => `Записал: ${x}`,
    pcs: (n) => `${n} шт.`,
    moqOk: (n) => `${n} — подходит: минимальный тираж 20 000.`,
    moqLow: 'Минимальный тираж — 20 000 коробок.',
    hello: 'Делаем 3- и 5-слойные коробки по вашим размерам.',
    food: 'Если еда касается картона напрямую, допуски подтвердит технолог.',
    product: 'Для какого товара нужна упаковка?',
    dimensions: 'Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара.',
    quantity: 'Какой нужен тираж (от 20 000 коробок)?',
    callback: 'Оставьте телефон или e-mail: менеджер свяжется с вами.',
    phone: 'Оставьте телефон или e-mail: менеджер рассчитает цену до 3 рабочих дней и свяжется с вами.',
    phoneAgain: (c) => `Чтобы оформить заявку, мне нужен ваш телефон или e-mail. Если удобнее позвонить самим: ${c}.`,
    price: 'Цена зависит от размеров, слоёв, печати и тиража. Точный расчёт делает менеджер, примерных цифр я не называю.',
    done: (c) => `Ваша заявка уже у менеджера, он свяжется с вами. Новые детали можно сообщить по телефону ${c}.`,
    nudge: 'Напишите, что нужно упаковать, размеры и тираж — подготовлю заявку. Или спросите об оплате, сроках, печати, образце.',
  },
  az: {
    box: (p) => `${p} qutu`,
    noted: (x) => `Qeyd etdim: ${x}`,
    pcs: (n) => `${n} ədəd`,
    moqOk: (n) => `${n} uyğundur: minimum tiraj 20 000-dir.`,
    moqLow: 'Minimum tiraj 20 000 qutudur.',
    hello: 'Sizin ölçülərə uyğun 3 və 5 qatlı qutular hazırlayırıq.',
    food: 'Qida kartona birbaşa toxunursa, uyğunluğu texnoloq təsdiqləməlidir.',
    product: 'Qablaşdırma hansı məhsul üçündür?',
    dimensions: 'Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəkisini yazın.',
    quantity: 'Hansı tiraj lazımdır (20 000 qutudan)?',
    callback: 'Telefon və ya e-mail yazın: menecer sizinlə əlaqə saxlayacaq.',
    phone: 'Telefon və ya e-mail yazın: menecer qiyməti 3 iş gününə qədər hesablayıb sizinlə əlaqə saxlayacaq.',
    phoneAgain: (c) => `Müraciəti qeydə almaq üçün telefon nömrəniz və ya e-mail lazımdır. Özünüz zəng etmək istəsəniz: ${c}.`,
    price: 'Qiymət ölçüdən, qat sayından, çapdan və tirajdan asılıdır. Dəqiq hesablamanı menecer edir, təxmini rəqəm demirəm.',
    done: (c) => `Müraciətiniz artıq menecerdədir, sizinlə əlaqə saxlayacaq. Yeni detalları ${c} nömrəsi ilə bildirə bilərsiniz.`,
    nudge: 'Nə qablaşdıracağınızı, ölçüləri və tirajı yazın — müraciəti hazırlayım. Ödəniş, müddət, çap və ya nümunə haqqında da soruşa bilərsiniz.',
  },
  en: {
    box: (p) => `boxes ${p}`,
    noted: (x) => `Noted: ${x}`,
    pcs: (n) => `${n} pcs`,
    moqOk: (n) => `${n} works: our minimum order is 20,000.`,
    moqLow: 'Our minimum order is 20,000 boxes.',
    hello: 'We make 3- and 5-ply boxes to your dimensions.',
    food: 'If food touches the board directly, our technologist has to confirm compliance.',
    product: 'What product is the packaging for?',
    dimensions: "What are the inner box dimensions? If you don't know, tell me the size and weight of the product.",
    quantity: 'What quantity do you need (from 20,000 boxes)?',
    callback: 'Leave your phone number or email and our manager will contact you.',
    phone: 'Leave your phone number or email: our manager will prepare a quote within 3 business days and contact you.',
    phoneAgain: (c) => `To register the request I need your phone number or email. If you prefer to call us: ${c}.`,
    price: 'The price depends on dimensions, plies, printing and quantity. Our manager prepares the exact quote; I do not give rough figures.',
    done: (c) => `Your request is already with our manager, who will contact you. You can add details by phone: ${c}.`,
    nudge: 'Tell me what you need to pack, the dimensions and the quantity, and I will prepare a request. You can also ask about payment, lead time, printing or samples.',
  },
  tr: {
    box: (p) => `${p} kutu`,
    noted: (x) => `Not aldım: ${x}`,
    pcs: (n) => `${n} adet`,
    moqOk: (n) => `${n} uygun: minimum siparişimiz 20.000.`,
    moqLow: 'Minimum siparişimiz 20.000 kutudur.',
    hello: 'Ölçülerinize göre 3 ve 5 katlı kutu üretiyoruz.',
    food: 'Gıda doğrudan kartona temas edecekse uygunluğu teknoloğumuzun onaylaması gerekir.',
    product: 'Ambalaj hangi ürün için?',
    dimensions: 'Kutunun iç ölçüleri nedir? Bilmiyorsanız ürünün ölçüsünü ve ağırlığını yazın.',
    quantity: 'Kaç adet gerekiyor (20.000 kutudan itibaren)?',
    callback: 'Telefon veya e-posta bırakın: yöneticimiz sizinle iletişime geçer.',
    phone: 'Telefon veya e-posta bırakın: yöneticimiz teklifi 3 iş günü içinde hazırlayıp sizinle iletişime geçer.',
    phoneAgain: (c) => `Talebi kaydetmek için telefon numaranız veya e-postanız gerekiyor. Siz aramak isterseniz: ${c}.`,
    price: 'Fiyat ölçülere, kat sayısına, baskıya ve adede bağlıdır. Kesin teklifi yöneticimiz hazırlar, tahmini rakam vermiyorum.',
    done: (c) => `Talebiniz yöneticimizde, sizinle iletişime geçecek. Yeni ayrıntıları telefonla bildirebilirsiniz: ${c}.`,
    nudge: 'Neyi paketleyeceğinizi, ölçüleri ve adedi yazın, talebi hazırlayayım. Ödeme, süre, baskı veya numune hakkında da sorabilirsiniz.',
  },
};

export function describeProduct(order, lang) {
  const t = T[lang] || T.ru;
  if (!order.product) return '';
  if (order.product.group) return GROUPS[order.product.group]?.[lang] || GROUPS[order.product.group]?.ru || '';
  if (order.product.free) return order.product.core.charAt(0).toLowerCase() + order.product.core.slice(1);
  return t.box(order.product.phrase.charAt(0).toLowerCase() + order.product.phrase.slice(1));
}

const dot = (s) => (s.endsWith('.') ? s : `${s}.`);
const enough = (order) => order.quantity !== null && order.quantity >= SALES_FACTS.minOrderQuantity;

function summary(order, lang, only = null) {
  const t = T[lang] || T.ru;
  return [
    (!only || only.product) && describeProduct(order, lang),
    (!only || only.dimensions) && [order.dimensions, order.weight].filter(Boolean).join(', '),
    (!only || only.quantity) && enough(order) && t.pcs(num(order.quantity, lang)),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Следующий вопрос: только то, чего ещё нет и о чём ещё не спрашивали впустую. */
function nextQuestion(order, history, lang, text) {
  const t = T[lang] || T.ru;
  const lastReply = [...history].reverse().find((m) => m.role === 'assistant')?.content || '';
  const missing = [!order.product && 'product', !order.dimensions && !order.weight && !order.sizeUnknown && 'dimensions', !enough(order) && 'quantity'].filter(Boolean);
  // Спросили только что, а посетитель ответил «да» или «не знаю» — не повторяем тот же вопрос.
  const skip = (slot) => lastReply.includes(t[slot]) && !order.fresh[slot] && (isAffirmation(text) || DONT_KNOW.test(text));
  const slot = missing.find((x) => !skip(x) && !(history.filter((m) => m.role === 'assistant' && m.content.includes(t[x])).length >= 2));
  return slot ? { slot, text: t[slot] } : { slot: 'phone', text: t.phone };
}

/** Ответ о заказе: что записано и что ещё нужно. kind: 'details' | 'request' | 'price'. */
export function orderReply({ order, history, lang, text, kind, phone, intro = true }) {
  const t = T[lang] || T.ru;
  if (order.leadDone) return kind === 'price' ? `${t.price} ${t.done(phone)}` : t.done(phone);
  const askedPhone = history.some((m) => m.role === 'assistant' && (m.content.includes(t.phone) || m.content.includes(t.phoneAgain(phone))));
  const parts = [];

  if (kind === 'price') parts.push(t.price);
  if (kind === 'request') {
    const all = summary(order, lang);
    if (all) parts.push(dot(t.noted(all)));
    parts.push(askedPhone ? t.phoneAgain(phone) : t.phone);
    return parts.join(' ');
  }

  const low = order.fresh.quantity && !enough(order);
  const recovered = order.fresh.quantity && enough(order) && order.previousQuantity !== null && order.previousQuantity < SALES_FACTS.minOrderQuantity;
  if (recovered) parts.push(t.moqOk(num(order.quantity, lang)));
  const next = nextQuestion(order, history, lang, text);
  const anyFresh = order.fresh.product || order.fresh.dimensions || (order.fresh.quantity && !recovered);
  // Перед просьбой о телефоне повторяем заказ целиком, иначе — только новое.
  const repeated = next.slot === 'phone' && !anyFresh && !recovered && history.some((m) => m.role === 'assistant' && m.content.includes(t.phoneAgain(phone)));
  const noted = repeated ? '' : next.slot === 'phone' ? summary(order, lang) : anyFresh ? summary(order, lang, order.fresh) : '';
  if (noted) parts.push(dot(t.noted(noted)));
  if (kind === 'details' && intro && order.fresh.product && !order.dimensions && !history.some((m) => m.role === 'assistant' && m.content.includes(t.hello))) parts.push(t.hello);
  if (order.fresh.product && order.product.core && FOOD.test(order.product.core)) parts.push(t.food);
  if (low) parts.push(t.moqLow);
  parts.push(next.slot === 'phone' && askedPhone ? t.phoneAgain(phone) : next.text);
  return parts.join(' ');
}

/** Состояние заказа для модели: что известно и какой вопрос следующий. О малом тираже напоминаем, только когда его назвали. */
export function orderState({ order, history, lang, text, wantsLead = false }) {
  const t = T[lang] || T.ru;
  if (order.leadDone) return { known: summary(order, lang), next: '', leadDone: true, low: false };
  const next = wantsLead ? { slot: 'phone', text: order.product || order.dimensions || order.weight || order.quantity !== null ? t.phone : t.callback } : nextQuestion(order, history, lang, text);
  return { known: summary(order, lang), next: next.text, leadDone: false, low: Boolean(order.fresh.quantity) && !enough(order) };
}

export const nudge = (lang) => (T[lang] || T.ru).nudge;
