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
  [/(?<!\p{L})[cç]atd[ıi]r[ıi]l/giu, 'çatdırıl'],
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
  /^(?:вас|нас|меня|него|них|чего|этого|того|начала|заявк|расч|заказ|печат|доставк|компани|фирм|бизнес|наш|ваш|как|склад|образ|чего-то|всего|sizin|bizim|mənim|nə|hansı|hesabla|sifariş|çap|şirkət|you|us|me|our|your|what|this|that|it|them|order|quote|delivery|company|export$|siz|biz|ben|ne|hangi|teklif|sipariş|baskı|şirket|qablaş|ambalaj|qutu|kutu|короб|box|təmas|temas|əlaqə|контакт|contact|yapışqan|boya|logo|loqo|логотип|karton|kağız|картон|бумаг|sertifikat|сертификат)/iu;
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

const UNIT = '(?:мм|см|mm|cm|sm|миллиметр\\p{L}*|сантиметр\\p{L}*|millimet\\p{L}*|milimet\\p{L}*|santimet\\p{L}*|centimet\\p{L}*|santim)';
const NUMBER = '\\d{1,4}(?:[.,]\\d)?';
const TIMES = '\\s*(?:[xх×*]|на)\\s*';

export function extractDimensions(text) {
  const n = `${NUMBER}(?:\\s*${UNIT}(?!\\p{L}))?`;
  const m = String(text || '').match(re(`(?<![\\p{N}.,])(${n}${TIMES}${n}(?:${TIMES}${n})?)`));
  if (!m) return '';
  // «50 см х 80 см» → «50×80 см»
  const inner = re(`\\s*${UNIT}(?=${TIMES}\\d)`, 'giu');
  return m[1].replace(inner, '').replace(re(TIMES, 'giu'), '×').trim();
}

const UNIT_LABEL = { mm: { ru: 'мм', az: 'mm', en: 'mm', tr: 'mm' }, cm: { ru: 'см', az: 'sm', en: 'cm', tr: 'cm' } };
/** Единицы, названные в реплике: [], ['cm'], ['mm', 'cm']. */
function unitsIn(text) {
  const found = String(text || '').match(re(`(?<!\\p{L})${UNIT}(?!\\p{L})`, 'giu')) || [];
  return [...new Set(found.map((u) => (/^(?:мм|mm|мил|mil)/iu.test(u) ? 'mm' : 'cm')))];
}
const HEIGHT = re(`(?:высот\\p{L}*|hündürlü\\p{L}*|hundurlu\\p{L}*|height|yükseklik\\p{L}*)[^\\d.!?]{0,12}(${NUMBER})(?!\\d)`);
const NUMBER_WITH_UNIT = re(`(?<![\\d.,])(${NUMBER})\\s*${UNIT}(?!\\p{L})`);
const SHEET = /(?<!\p{L})(?:гофро)?лист(?:ы|ов|а|ами)?(?!\p{L})|vərəq|təbəqə|(?<!\p{L})sheets?(?!\p{L})|levha|plaka/iu;
/** Чего не хватает в размерах: единицы измерения и высоты («50×80»). */
function sizeGaps(order) {
  const count = (order.dimensions.match(/\d+(?:[.,]\d+)?/g) || []).length;
  return { unit: Boolean(order.dimensions) && !unitsIn(order.dimensions).length, height: order.dimensions.includes('×') && count === 2 && !order.sheet };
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
  `^[\\s\\p{P}]*(?:(?:ну|да|ага|угу|хорошо|ок|окей|ладно|давайте|давай|конечно|согласен|согласна|подходит|можно|верно|yes|yeah|yep|sure|ok|okay|great|please|go\\s+ahead|bəli|beli|hə|he|aha|olar|yaxşı|əlbəttə|razıyam|evet|tamam|olur|tabii|peki)[\\s\\p{P}]*)+$`
);
const REQUEST = re(
  'оформ\\p{L}*\\s+(?:\\p{L}+\\s+)?(?:заявк|заказ)|(?:остав\\p{L}*|подать|созда\\p{L}*|хочу)\\s+(?:\\p{L}+\\s+)?заявк|перезвон|свяж\\p{L}*\\s+со\\s+мн|(?:поговорить|связаться|соедините)\\p{L}*\\s+(?:меня\\s+)?с\\s+(?:\\p{L}+\\s+)?(?:менеджер|человек|оператор)|(?:позвони|наберит)\\p{L}*\\s+мн|пусть\\s+(?:\\p{L}+\\s+)?(?:позвон|свяж)|' +
    'müraciət\\s+(?:göndərmək|yarat|etmək)|mənə\\s+zəng|zəng\\s+edin|əlaqə\\s+saxlayın|' +
    'menecerlə\\s+(?:danış|əlaqə)|(?:talk|speak)\\s+to\\s+(?:a\\s+|your\\s+)?(?:manager|human|person)|yöneticiyle\\s+görüş|call\\s+me|call\\s+back|contact\\s+me|(?:submit|place|make)\\s+(?:an?\\s+|a\\s+\\p{L}+\\s+)?(?:quote|order|request)|beni\\s+arayın|talep\\s+oluştur|sipariş\\s+ver'
);
const DONT_KNOW = re('не\\s+(?:знаю|уверен|помню)|без\\s+понятия|bilmirəm|don.?t\\s+know|not\\s+sure|bilmiyorum');
const LEAD_DONE = /FLZ-\d{8}-/;

// --- Имя и контакт ------------------------------------------------------------

const NAME_WORD = "\\p{L}[\\p{L}'’-]{1,24}";
const CAP_WORD = "\\p{Lu}[\\p{L}'’-]{1,24}";
const NAME_INTRO = [
  re(`(?<!\\p{L})(?:меня\\s+зовут|мо[её]\\s+имя|зовут\\s+меня|mənim\\s+adım|benim\\s+adım|adım|ismim|my\\s+name\\s+is|(?:имя|ad|name|isim)(?=\\s*[:—-]))\\s*[:—-]?\\s*(${NAME_WORD}(?:\\s+${NAME_WORD}){0,2})`),
  re(`(?<!\\p{L})(?:[Яя]|[Mm]ən|[Bb]en|I\\s+am|I['’]m|[Ээ]то)\\s+(${CAP_WORD}(?:\\s+${CAP_WORD}){0,2})`, 'u'),
];
// Слова рядом с номером, которые не имя: «мой телефон …», «звоните …».
const CONTACT_LABEL =
  /(?<!\p{L})(?:мо[йяеё]|вот|номер\p{L}*|тел(?:ефон\p{L}*)?|моб(?:ильн\p{L}*)?|почт\p{L}*|e-?mail|mail|whats\s?app|ватсап\p{L}*|и|или|это|мне|можно|пожалуйста|по|на|(?:по|пере)?звон\p{L}*|набер\p{L}*|пиш\p{L}*|напиш\p{L}*|mənim|nömrə\p{L}*|nomre\p{L}*|telefon\p{L}*|budur|bu|və|ve|ya|zəng|zeng|edin|elə\p{L}*|yazın|poçt\p{L}*|my|phone|number|is|and|or|call|me|at|it|here|benim|numara\p{L}*|arayın|beni|e-?posta\p{L}*)(?!\p{L})/giu;
const NOT_NAME = re(
  `${NL}(?:нет|не|ни|да|ок|окей|хорошо|ладно|зачем|почему|потом|позже|неважно|спасибо|привет|здравствуйте|добрый|день|хочу|нуж\\p{L}*|есть|срочно|жду|цен\\p{L}*|сколько|размер\\p{L}*|тираж\\p{L}*|шт|штук\\p{L}*|заказ\\p{L}*|заявк\\p{L}*|менеджер\\p{L}*|yox|bəli|hə|olar|yaxşı|niyə|sonra|sağ|salam|lazım\\p{L}*|istə\\p{L}*|qiymət\\p{L}*|neçə|ölçü\\p{L}*|ədəd|sifariş\\p{L}*|müraciət\\p{L}*|menecer\\p{L}*|təcili|no|not|yes|ok|okay|why|later|thanks?|hello|hi|need|want|price|size|order|request|please|problem|manager|hayır|evet|neden|teşekkür\\p{L}*|merhaba|fiyat|sipariş|adet|sm|см|мм|mm|cm)${NR}`
);
const NO_NAME = re(
  'не\\s+(?:скажу|хочу|буду|важно)|неважно|без\\s+имени|аноним|istəmirəm|vacib\\s+deyil|lazım\\s+deyil|deməyəcəyəm|anonim|rather\\s+not|don.?t\\s+want|no\\s+name|not\\s+important|anonymous|istemiyorum|gerek\\s+yok|önemli\\s+değil|^[\\s\\p{P}]*(?:нет|yox|no|hayır)[\\s\\p{P}]*$'
);
const AZ_NAMES_IN_DIR = /^(?:bahadır|bahadir|baxadır|nadir|qədir|qadir|kadir)$/iu;

const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const cleanName = (raw) => {
  const words = raw.trim().replace(/(\p{L})\s+(?:bəy|xanım|müəllim|bey|hanım)$/iu, '$1').split(/\s+/).slice(0, 3);
  const last = words.length - 1;
  // «adım Elvindir», «mən Elvinəm»
  if (!AZ_NAMES_IN_DIR.test(words[last])) words[last] = words[last].replace(/(?<=\p{L}{3,})(?:d[ıiuü]r|əm)$/iu, '');
  return words.map(cap).join(' ');
};

/** Имя посетителя. asked — его только что спросили, и короткий ответ из одних слов считается именем. */
export function extractName(text, { asked = false } = {}) {
  const s = String(text || '').trim();
  for (const intro of NAME_INTRO) {
    const m = s.match(intro);
    if (!m) continue;
    // «меня зовут эльвин и мне нужны…»: фамилию берём, только если она с большой буквы.
    const [first, ...rest] = m[1].split(/\s+/);
    const end = rest.findIndex((w) => !/^\p{Lu}/u.test(w));
    const name = [first, ...(end === -1 ? rest : rest.slice(0, end))].join(' ');
    if (!NOT_NAME.test(name) && !BOX.test(name) && !NOT_PRODUCT.test(name)) return cleanName(name);
  }
  const withoutContacts = s.replace(/[^\s@,;]+@[^\s@,;]+/g, ' , ').replace(/\+?\d[\d\s().-]{7,18}\d/g, ' , ');
  const hasContact = withoutContacts !== s;
  if ((!asked && !hasContact) || s.includes('?')) return '';
  const parts = withoutContacts
    .replace(CONTACT_LABEL, ' ')
    .split(/[,;:.!\n]+/)
    .map((x) => x.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .filter(Boolean);
  // Без вопроса об имени верим только словам с большой буквы: «Эльвин, +994 …».
  const shape = new RegExp(asked ? `^${NAME_WORD}(?:\\s+${NAME_WORD}){0,2}$` : `^${CAP_WORD}(?:\\s+${CAP_WORD}){0,2}$`, 'u');
  const name = parts.find((x) => shape.test(x) && !NOT_NAME.test(x) && !BOX.test(x) && !AFFIRM.test(x) && !REQUEST.test(x) && !DONT_KNOW.test(x) && !NOT_NOUN.test(x));
  return name && parts.length <= 3 ? cleanName(name) : '';
}

const ASKED_NAME = /ваше\s+имя|как\s+к\s+вам\s+обращаться|adınızı|your\s+name|adınız/iu;

/** Имя в ответ на вопрос («Elvin», «Анар, 050 …») или единица измерения («sm»): язык разговора такой ответ не меняет. */
export function isBareAnswer(text, lastReply) {
  const s = String(text || '').replace(/[^\s@]+@[^\s@]+/g, ' ');
  const words = s.match(/\p{L}[\p{L}'’-]*/gu) || [];
  if (words.length && words.every((w) => re(`^${UNIT}$`).test(w))) return true;
  return words.length <= 3 && ASKED_NAME.test(lastReply) && Boolean(extractName(text, { asked: true })) && !NAME_INTRO[0].test(s);
}

/**
 * Контакт и имя из переписки. Контакты до оформленной заявки (FLZ-…) уже использованы, имя помним весь диалог.
 * findPhone / findEmail возвращают проверенный контакт или ''.
 * @returns {{phone:string, email:string, name:string, given:boolean, named:boolean, declined:boolean, answered:boolean}}
 *   given / named — контакт / имя названы в последней реплике; answered — последняя реплика отвечает на вопрос об имени.
 */
export function readContact({ history = [], text, findPhone, findEmail }) {
  const c = { phone: '', email: '', name: '', given: false, named: false, declined: false, answered: false };
  let lastReply = '';
  let asks = 0;
  for (const m of [...history, { role: 'user', content: text, last: true }]) {
    if (m.role === 'assistant') {
      lastReply = m.content;
      if (LEAD_DONE.test(m.content)) c.phone = c.email = '';
      continue;
    }
    const s = String(m.content || '');
    const asked = ASKED_NAME.test(lastReply);
    const phone = findPhone(s);
    const email = findEmail(s);
    const name = extractName(s, { asked });
    // Просьба «имя и телефон» — ещё не отказ от имени: считаем только вопросы после названного контакта.
    const waiting = asked && Boolean(c.phone || c.email) && !c.name;
    if (waiting) asks += 1;
    if (waiting && !s.includes('?') && (NO_NAME.test(s) || (asks >= 3 && !name))) c.declined = true;
    if (phone) c.phone = phone;
    if (email) c.email = email;
    if (name) c.name = name;
    if (m.last) {
      c.given = Boolean(phone || email);
      c.answered = waiting && !s.includes('?') && Boolean(name || c.declined);
      c.named = Boolean(name);
    }
  }
  return c;
}

export const isAffirmation = (text) => AFFIRM.test(String(text || ''));
// «Как связаться с менеджером?» — вопрос о контактах, а не просьба перезвонить: в ответе нужны телефон и почта.
const HOW_TO_CONTACT =
  /как\s+(?:\p{L}+\s+){0,2}(?:связаться|дозвониться)|necə\s+(?:əlaqə|zəng)|(?:menecer\p{L}*|sizinlə)\s+necə\s+(?:əlaqə|danış)|how\s+(?:can|do|could)\s+(?:i|we)\s+(?:contact|reach|call)|nasıl\s+(?:ulaş|iletişim)/iu;
export const isLeadRequest = (text) => REQUEST.test(String(text || '')) && !HOW_TO_CONTACT.test(String(text || ''));

/** Бот только что спросил, что упаковываем (свой вопрос, приветствие или общий ответ). */
const ASKED_PRODUCT =
  /для\s+какого\s+товара|планируете\s+упаков|что\s+(?:вы\s+хотите|нужно|именно\s+нужно)\s+упаков|hansı\s+məhsul|nə\s+qablaşdırma|what\s+product|like\s+to\s+pack|planning\s+to\s+pack|need\s+to\s+pack|hangi\s+ürün|ne\s+paketle/iu;

const ASKED_HEIGHT = /высота\s+коробки|hündürlüyü|box\s+height|yüksekliği/iu;
const addToSize = (size, height, unit) => {
  const m = size.match(re(`^(.*?)(\\s*${UNIT})?$`));
  return `${m[1]}${height ? `×${height}` : ''}${m[2] || (unit ? ` ${unit}` : '')}`;
};

/** Собирает заказ из реплик посетителя. history — прежние реплики обеих сторон, text — новая (уже нормализованная). */
export function readOrder({ history = [], text, lang, extractQuantity, classify, isExcluded = () => false, isFreeProduct = () => false, isReference = () => false }) {
  const order = { product: null, dimensions: '', weight: '', quantity: null, active: false, leadDone: false, sheet: false, unitQuestion: false };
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
    if (SHEET.test(s)) order.sheet = true;
    let dimensions = extractDimensions(s);
    const units = unitsIn(s);
    const weight = extractWeight(s);
    // «sm, 25000»: единица и высота — это о размерах, остальное может быть тиражом.
    const withoutSizes = s
      .replace(re(`${NUMBER}(?:\\s*${UNIT})?(?:${TIMES}${NUMBER}(?:\\s*${UNIT}(?!\\p{L}))?)+`, 'giu'), ' ')
      .replace(re(`(?<![\\d.,])(?:${NUMBER}\\s*)?(?<!\\p{L})${UNIT}(?!\\p{L})`, 'giu'), ' ');
    const quantity = extractQuantity(s) ?? extractBareQuantity(withoutSizes, { asked: asked('quantity') });
    // На прямой вопрос о размерах подходит и «длина 30, ширина 20, высота 10».
    if (!dimensions && !weight && quantity === null && asked('dimensions') && /\d/.test(s) && !s.includes('?') && s.length <= 80 && !/\d{7,}/.test(s.replace(/[\s()+-]/g, ''))) dimensions = s.replace(/[.\s]+$/, '');
    // Уточнение к уже названным размерам: «sm», «в миллиметрах», «hündürlük 40».
    if (!dimensions && order.dimensions && !s.includes('?')) {
      const gaps = sizeGaps(order);
      const bare = s.replace(re(`(?<!\\p{L})${UNIT}(?!\\p{L})`, 'giu'), ' ').replace(/[\s\p{P}]+/gu, ' ').trim();
      const height = gaps.height && (s.match(HEIGHT)?.[1] || (ASKED_HEIGHT.test(lastReply) && (s.match(NUMBER_WITH_UNIT)?.[1] || (/^\d{1,3}$/.test(bare) && bare))));
      const unit = gaps.unit && units.length === 1 ? UNIT_LABEL[units[0]][lang] || UNIT_LABEL[units[0]].ru : '';
      if (height || unit) dimensions = addToSize(order.dimensions, height, unit);
    }
    if (m.last) order.unitQuestion = !dimensions && Boolean(order.dimensions) && units.length > 0 && quantity === null && (s.includes('?') || units.length > 1);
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
    // «Какой сертификат у коробок для пиццы?» — вопрос о фабрике, а не заказ: заказ он не начинает.
    const reference = isReference(s);
    if (reference && (order.product || !product?.group)) product = null;
    fresh = { product: Boolean(product) && !reference, dimensions: Boolean(dimensions || weight), quantity: quantity !== null };
    if (m.last) previousQuantity = order.quantity;
    if (product) order.product = product;
    if (dimensions) order.dimensions = dimensions;
    if (weight) order.weight = weight;
    if (DONT_KNOW.test(s) && asked('dimensions')) order.sizeUnknown = true;
    if (quantity !== null) order.quantity = quantity;
    if (!reference && (product || dimensions || (weight && order.active) || quantity !== null || isLeadRequest(s))) order.active = true;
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
    food: 'Если еда касается картона напрямую, документы о допуске даст менеджер.',
    product: 'Для какого товара нужна упаковка?',
    dimensions: 'Какие внутренние размеры коробки? Если не знаете, напишите размеры и вес товара.',
    quantity: 'Какой нужен тираж (от 20 000 коробок)?',
    callback: 'Напишите ваше имя и телефон или e-mail, и я оформлю заявку.',
    phoneOnly: 'Напишите телефон или e-mail, и я оформлю заявку на расчёт цены.',
    phone: 'Напишите ваше имя и телефон или e-mail, и я оформлю заявку на расчёт цены.',
    phoneAgain: (c) => `Чтобы оформить заявку, мне нужны ваше имя и телефон или e-mail. Если удобнее позвонить самим: ${c}.`,
    price: 'Цена зависит от размеров, слоёв, печати и тиража. Точный расчёт делает менеджер, примерных цифр я не называю.',
    done: (c) => `Ваша заявка уже оформлена. Новые детали можно сообщить по телефону ${c}.`,
    nudge: 'Напишите, что нужно упаковать, размеры и тираж — подготовлю заявку. Или спросите об оплате, сроках, печати, образце.',
    contactNoted: 'Контакт записал.',
    askName: 'Как к вам обращаться? Напишите, пожалуйста, ваше имя.',
    created: (id, name) => `Спасибо${name ? `, ${name}` : ''}! Заявка **${id}** оформлена.`,
    willContact: 'Менеджер свяжется с вами.',
    willQuote: 'Менеджер подготовит расчёт до 3 рабочих дней и свяжется с вами.',
    callUs: (c) => `Если вопрос срочный, позвоните: ${c}.`,
    unit: 'Размеры в сантиметрах или миллиметрах?',
    unitHeight: 'Размеры в сантиметрах или миллиметрах? И какая высота коробки?',
    height: 'Какая высота коробки?',
    unitUnknown: (d) => `Единицу измерения вы не указали, поэтому я записал просто ${d}.`,
    unitKnown: (d) => `Записал так: ${d}.`,
  },
  az: {
    box: (p) => `${p} qutu`,
    noted: (x) => `Qeyd etdim: ${x}`,
    pcs: (n) => `${n} ədəd`,
    moqOk: (n) => `${n} uyğundur: minimum tiraj 20 000-dir.`,
    moqLow: 'Minimum tiraj 20 000 qutudur.',
    hello: 'Sizin ölçülərə uyğun 3 və 5 qatlı qutular hazırlayırıq.',
    food: 'Qida kartona birbaşa toxunursa, uyğunluq sənədlərini menecer təqdim edir.',
    product: 'Qablaşdırma hansı məhsul üçündür?',
    dimensions: 'Qutunun daxili ölçüləri necədir? Bilmirsinizsə, məhsulun ölçüsünü və çəkisini yazın.',
    quantity: 'Hansı tiraj lazımdır (20 000 qutudan)?',
    callback: 'Adınızı və telefon nömrənizi (və ya e-mail) yazın, müraciətinizi qeydə alım.',
    phoneOnly: 'Telefon və ya e-mail yazın, qiymət hesablaması üçün müraciətinizi qeydə alım.',
    phone: 'Adınızı və telefon nömrənizi (və ya e-mail) yazın, qiymət hesablaması üçün müraciətinizi qeydə alım.',
    phoneAgain: (c) => `Müraciəti qeydə almaq üçün adınızı və telefon nömrənizi və ya e-mail yazın. Özünüz zəng etmək istəsəniz: ${c}.`,
    price: 'Qiymət ölçüdən, qat sayından, çapdan və tirajdan asılıdır. Dəqiq hesablamanı menecer edir, təxmini rəqəm demirəm.',
    done: (c) => `Müraciətiniz artıq qeydə alınıb. Yeni detalları ${c} nömrəsi ilə bildirə bilərsiniz.`,
    nudge: 'Nə qablaşdıracağınızı, ölçüləri və tirajı yazın — müraciəti hazırlayım. Ödəniş, müddət, çap və ya nümunə haqqında da soruşa bilərsiniz.',
    contactNoted: 'Əlaqə məlumatınızı qeyd etdim.',
    askName: 'Sizə necə müraciət edək? Zəhmət olmasa, adınızı yazın.',
    created: (id, name) => `Təşəkkürlər${name ? `, ${name}` : ''}! Müraciətiniz qeydə alındı: **${id}**.`,
    willContact: 'Menecer sizinlə əlaqə saxlayacaq.',
    willQuote: 'Menecer hesablamanı 3 iş gününə qədər hazırlayıb sizinlə əlaqə saxlayacaq.',
    callUs: (c) => `Təcili sualınız varsa, zəng edin: ${c}.`,
    unit: 'Ölçülər santimetrlədir, yoxsa millimetrlə?',
    unitHeight: 'Ölçülər santimetrlədir, yoxsa millimetrlə? Qutunun hündürlüyü nə qədərdir?',
    height: 'Qutunun hündürlüyü nə qədərdir?',
    unitUnknown: (d) => `Ölçü vahidini yazmamısınız, ona görə sadəcə ${d} qeyd etmişəm.`,
    unitKnown: (d) => `Belə qeyd etmişəm: ${d}.`,
  },
  en: {
    box: (p) => `boxes ${p}`,
    noted: (x) => `Noted: ${x}`,
    pcs: (n) => `${n} pcs`,
    moqOk: (n) => `${n} works: our minimum order is 20,000.`,
    moqLow: 'Our minimum order is 20,000 boxes.',
    hello: 'We make 3- and 5-ply boxes to your dimensions.',
    food: 'If food touches the board directly, our manager will provide the compliance documents.',
    product: 'What product is the packaging for?',
    dimensions: "What are the inner box dimensions? If you don't know, tell me the size and weight of the product.",
    quantity: 'What quantity do you need (from 20,000 boxes)?',
    callback: 'Leave your name and phone number or email and I will register your request.',
    phoneOnly: 'Leave your phone number or email and I will register your quote request.',
    phone: 'Leave your name and phone number or email and I will register your quote request.',
    phoneAgain: (c) => `To register the request I need your name and phone number or email. If you prefer to call us: ${c}.`,
    price: 'The price depends on dimensions, plies, printing and quantity. Our manager prepares the exact quote; I do not give rough figures.',
    done: (c) => `Your request is already registered. You can add details by phone: ${c}.`,
    nudge: 'Tell me what you need to pack, the dimensions and the quantity, and I will prepare a request. You can also ask about payment, lead time, printing or samples.',
    contactNoted: 'I have noted your contact details.',
    askName: 'May I have your name, please?',
    created: (id, name) => `Thank you${name ? `, ${name}` : ''}! Your request **${id}** is registered.`,
    willContact: 'Our manager will contact you.',
    willQuote: 'Our manager will prepare a quote within 3 business days and contact you.',
    callUs: (c) => `If it is urgent, please call ${c}.`,
    unit: 'Are the dimensions in centimetres or millimetres?',
    unitHeight: 'Are the dimensions in centimetres or millimetres? And what is the box height?',
    height: 'What is the box height?',
    unitUnknown: (d) => `You did not name the unit, so I noted just ${d}.`,
    unitKnown: (d) => `I noted it as ${d}.`,
  },
  tr: {
    box: (p) => `${p} kutu`,
    noted: (x) => `Not aldım: ${x}`,
    pcs: (n) => `${n} adet`,
    moqOk: (n) => `${n} uygun: minimum siparişimiz 20.000.`,
    moqLow: 'Minimum siparişimiz 20.000 kutudur.',
    hello: 'Ölçülerinize göre 3 ve 5 katlı kutu üretiyoruz.',
    food: 'Gıda doğrudan kartona temas edecekse uygunluk belgelerini yöneticimiz sağlar.',
    product: 'Ambalaj hangi ürün için?',
    dimensions: 'Kutunun iç ölçüleri nedir? Bilmiyorsanız ürünün ölçüsünü ve ağırlığını yazın.',
    quantity: 'Kaç adet gerekiyor (20.000 kutudan itibaren)?',
    callback: 'Adınızı ve telefon veya e-posta bırakın, talebinizi kaydedeyim.',
    phoneOnly: 'Telefon veya e-posta bırakın, fiyat teklifi talebinizi kaydedeyim.',
    phone: 'Adınızı ve telefon veya e-posta bırakın, fiyat teklifi talebinizi kaydedeyim.',
    phoneAgain: (c) => `Talebi kaydetmek için adınızı ve telefon numaranızı veya e-postanızı yazın. Siz aramak isterseniz: ${c}.`,
    price: 'Fiyat ölçülere, kat sayısına, baskıya ve adede bağlıdır. Kesin teklifi yöneticimiz hazırlar, tahmini rakam vermiyorum.',
    done: (c) => `Talebiniz zaten kayıtlı. Yeni ayrıntıları telefonla bildirebilirsiniz: ${c}.`,
    nudge: 'Neyi paketleyeceğinizi, ölçüleri ve adedi yazın, talebi hazırlayayım. Ödeme, süre, baskı veya numune hakkında da sorabilirsiniz.',
    contactNoted: 'İletişim bilginizi not aldım.',
    askName: 'Size nasıl hitap edelim? Lütfen adınızı yazın.',
    created: (id, name) => `Teşekkürler${name ? `, ${name}` : ''}! Talebiniz kaydedildi: **${id}**.`,
    willContact: 'Yöneticimiz sizinle iletişime geçecek.',
    willQuote: 'Yöneticimiz teklifi 3 iş günü içinde hazırlayıp sizinle iletişime geçecek.',
    callUs: (c) => `Acil bir sorunuz varsa arayın: ${c}.`,
    unit: 'Ölçüler santimetre mi, milimetre mi?',
    unitHeight: 'Ölçüler santimetre mi, milimetre mi? Kutunun yüksekliği nedir?',
    height: 'Kutunun yüksekliği nedir?',
    unitUnknown: (d) => `Ölçü birimini yazmadınız, bu yüzden yalnızca ${d} olarak not aldım.`,
    unitKnown: (d) => `Şöyle not aldım: ${d}.`,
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
  // Контакт уже есть: до заявки не хватает только имени.
  if (order.contactGiven) return { slot: 'phone', text: t.askName };
  const lastReply = [...history].reverse().find((m) => m.role === 'assistant')?.content || '';
  const missing = [!order.product && 'product', !order.dimensions && !order.weight && !order.sizeUnknown && 'dimensions', !enough(order) && 'quantity'].filter(Boolean);
  // Спросили только что, а посетитель ответил «да» или «не знаю» — не повторяем тот же вопрос.
  const skip = (slot) => lastReply.includes(t[slot]) && !order.fresh[slot] && (isAffirmation(text) || DONT_KNOW.test(text));
  const slot = missing.find((x) => !skip(x) && !(history.filter((m) => m.role === 'assistant' && m.content.includes(t[x])).length >= 2));
  const next = slot ? { slot, text: t[slot] } : { slot: 'phone', text: order.name ? t.phoneOnly : t.phone };
  // «50×80»: единицу и высоту спрашиваем один раз и вместе со следующим вопросом, чтобы не удлинять разговор.
  const size = sizeQuestion(order, history, lang);
  return size && slot !== 'dimensions' ? { ...next, text: `${size} ${next.text}` } : next;
}

function sizeQuestion(order, history, lang, { again = false } = {}) {
  const t = T[lang] || T.ru;
  const said = (x) => !again && history.some((m) => m.role === 'assistant' && m.content.includes(x));
  const gaps = sizeGaps(order);
  const unit = gaps.unit && !said(t.unit);
  const height = gaps.height && !said(t.height) && !said(t.unitHeight);
  return unit && height ? t.unitHeight : unit ? t.unit : height ? t.height : '';
}

/** «Это в мм или в см?» — прямой ответ, что записано, и уточнение, если единица не названа. */
export function unitReply({ order, history, lang, text }) {
  const t = T[lang] || T.ru;
  if (!sizeGaps(order).unit) return [t.unitKnown(order.dimensions), order.leadDone ? '' : nextQuestion(order, history, lang, text).text].filter(Boolean).join(' ');
  return `${t.unitUnknown(order.dimensions)} ${sizeQuestion(order, history, lang, { again: true })}`;
}

/** Чего менеджеру не хватает в заявке — по-русски, для письма и списка заявок. */
export function missingDetails(order, { name }) {
  const gaps = sizeGaps(order);
  return [
    !name && 'имя не указано',
    !order.product && 'товар не указан',
    !order.dimensions && !order.weight && 'размеры не указаны',
    gaps.unit && 'единица измерения размеров не указана (см или мм)',
    gaps.height && 'высота коробки не указана',
    order.quantity === null && 'тираж не указан',
  ].filter(Boolean);
}

export const askName = (lang) => (T[lang] || T.ru).askName;
export const askNameReply = (lang) => `${(T[lang] || T.ru).contactNoted} ${askName(lang)}`;
/** Заявка оформлена. notifies — заявки кому-то отправляются: без этого звонок менеджера не обещаем. */
export function leadCreatedReply({ lang, leadId, name, order, notifies, phone, note = '' }) {
  const t = T[lang] || T.ru;
  const next = !notifies ? t.callUs(phone) : order.product || order.dimensions || order.quantity !== null ? t.willQuote : t.willContact;
  return `${t.created(leadId, name)}${note} ${next}`;
}

/** Ответ о заказе: что записано и что ещё нужно. kind: 'details' | 'request' | 'price'. */
export function orderReply({ order, history, lang, text, kind, phone, intro = true }) {
  const t = T[lang] || T.ru;
  if (order.leadDone) return kind === 'price' ? `${t.price} ${t.done(phone)}` : t.done(phone);
  const askedPhone = history.some((m) => m.role === 'assistant' && [t.phone, t.phoneOnly, t.callback, t.phoneAgain(phone)].some((x) => m.content.includes(x)));
  const parts = [];

  if (kind === 'price') parts.push(t.price);
  if (kind === 'request') {
    const all = summary(order, lang);
    if (all) parts.push(dot(t.noted(all)));
    parts.push(order.contactGiven ? t.askName : askedPhone && !order.name ? t.phoneAgain(phone) : order.name ? t.phoneOnly : all ? t.phone : t.callback);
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
  parts.push(next.slot === 'phone' && askedPhone && !order.contactGiven && !order.name ? t.phoneAgain(phone) : next.text);
  return parts.join(' ');
}

/** Состояние заказа для модели: что известно и какой вопрос следующий. О малом тираже напоминаем, только когда его назвали. */
export function orderState({ order, history, lang, text, wantsLead = false }) {
  const t = T[lang] || T.ru;
  if (order.leadDone) return { known: summary(order, lang), next: '', leadDone: true, low: false };
  const next = wantsLead && !order.contactGiven ? { slot: 'phone', text: order.product || order.dimensions || order.weight || order.quantity !== null ? (order.name ? t.phoneOnly : t.phone) : t.callback } : nextQuestion(order, history, lang, text);
  return { known: summary(order, lang), next: next.text, leadDone: false, low: Boolean(order.fresh.quantity) && !enough(order) };
}

export const nudge = (lang) => (T[lang] || T.ru).nudge;
