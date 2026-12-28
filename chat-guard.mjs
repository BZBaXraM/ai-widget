/**
 * Фильтры текстового чата: до модели и после неё.
 *
 * screenMessage — до модели, без токенов: приветствия и благодарности, бессмыслица, дословный повтор
 * вопроса, явные посторонние темы, попытки сменить роль или прочитать инструкции. Правила намеренно
 * узкие: всё, что похоже на вопрос об упаковке или о компании, уходит в модель.
 *
 * ReplyFilter — после модели: текст отдаётся целыми предложениями. Предложение с ценой, остатком,
 * характеристикой, сертификатом, телефоном, e-mail или ссылкой, которых нет в источниках, посетителю
 * не показывается — вместо него один раз предлагается менеджер. Предложение с чужим языком («Фамилия
 * təsdiqlənməyib») придерживается вместе со всем, что после него: сервер просит модель переписать этот хвост.
 */

import { SALES_FACTS } from './sales-knowledge.mjs';

const W = '(?<![\\p{L}\\p{N}])';
const WE = '(?![\\p{L}\\p{N}])';
const full = (body) => new RegExp(`^[\\s\\p{P}\\p{S}]*(?:${body})[\\s\\p{P}\\p{S}]*$`, 'iu');
const word = (body) => new RegExp(`${W}(?:${body})`, 'iu');

// --- До модели --------------------------------------------------------------

const GREETING = full(
  'привет(?:ик|ствую)?|здравствуй(?:те)?|добр(?:ый|ое|ого)\\s+(?:день|вечер|утро|времени\\s+суток)|salam(?:\\s+əleyküm)?|sabahınız\\s+xeyir|axşamınız\\s+xeyir|hello(?:\\s+there)?|hi|hey|good\\s+(?:morning|afternoon|evening)|merhaba(?:lar)?|selam|iyi\\s+(?:günler|akşamlar)|günaydın'
);
const THANKS = full(
  '(?:(?:ок|окей|хорошо|понятно|понял[аи]?|ясно|ok|okay)[\\s,.!]*)?(?:(?:большое\\s+)?спасибо(?:\\s+(?:большое|вам|огромное))*|благодарю(?:\\s+вас)?|çox\\s+sağ\\s+olun?|sağ\\s+olun?|təşəkkür(?:\\s+edirəm|lər)?|thanks?(?:\\s+(?:a\\s+lot|you(?:\\s+(?:very|so)\\s+much)?))?|(?:çok\\s+)?teşekkür(?:ler|\\s+eder(?:im|iz))?|sağ\\s*ol)|пока|до\\s+свидания|всего\\s+доброго|hələlik|görüşənədək|bye|goodbye|hoşça\\s+kal|görüşürüz'
);

/** Слова о компании и упаковке: с ними вопрос всегда уходит в модель. */
export const DOMAIN = word(
  'короб|упаков|гофр|картон|тар[аыеу](?!\\p{L})|октобин|печат|логотип|заказ|тираж|образ(?:ец|ц)|клише|паллет|палет|фабрик|завод|производ|продукц|компани|директор|менеджер|доставк|оплат|цен[аыуе]|прайс|сайт|страниц|раздел|новост|контакт|flazer|флазер|fefco|ваш|у\\s+вас|вы\\s|qutu|qablaş|karton|büzmə|sifariş|istehsal|məhsul|şirkət|fabrik|çap|nümunə|çatdır|ödəniş|qiymət|sayt|səhifə|bölmə|əlaqə|xəbər|siz(?:in|də)?(?!\\p{L})|box|packag|corrugat|cardboard|order|print|sample|factory|company|your|price|deliver|website|contact|kutu|ambalaj|mukavva|oluklu|sipariş|üretim|ürün|baskı|numune|fiyat|teslimat|sayfa|iletişim'
);

const OFFTOPIC = word(
  '(?:какая|какой|прогноз|сегодня|завтра)[^.?!]{0,30}погод|погода(?!\\p{L})|рецепт|как\\s+(?:при|с)готовить|футбол|чемпионат|стих(?:и|отворени\\p{L}*)?(?!\\p{L})|сочини|анекдот|расскажи\\p{L}*\\s+(?:\\p{L}+\\s+)?шутк|пошути|переведи\\p{L}*\\s|как(?:ой|ую|ие)\\s+(?:телефон|смартфон|ноутбук|компьютер|машин|автомобил)\\p{L}*\\s[^.?!]{0,20}(?:куп|лучш|выбр)|гороскоп|сказк|загадк|(?:посоветуй|порекомендуй|какой)\\p{L}*\\s+(?:\\p{L}+\\s+){0,2}(?:фильм|сериал|книг|ресторан|отель)|биткоин|криптовалют|курс\\s+(?:доллара|евро|валют)|реши\\s+(?:задач|уравнени|пример)|напиши\\s+(?:код|программ|скрипт|сочинени|реферат|эссе|песн)|кто\\s+президент|выбор\\p{L}*\\s+президент|' +
    'hava\\s+(?:necə|proqnoz|durumu|nasıl)|hava(?!\\p{L})[^.?!]{0,20}(?:necə|olacaq)|resept|futbol|çempionat|şeir|lətifə|zarafat\\s+(?:danış|et)|tərcümə\\s+et|nağıl|tapmaca|(?:film|serial|restoran)\\s+(?:tövsiyə|məsləhət)|bürc|prezident\\s+kim|məzənnə|' +
    'weather|recipe|how\\s+to\\s+cook|football|soccer|world\\s+cup|bitcoin|crypto|horoscope|(?:write|tell)\\s+(?:me\\s+)?a\\s+(?:poem|story|joke|song|essay|script|program)|write\\s+(?:code|python|javascript)|homework|who\\s+is\\s+the\\s+president|' +
    'yemek\\s+tarif|şiir|fıkra|burç\\s+yorum|döviz\\s+kuru'
);

// «Ты робот?» — честный ответ, что отвечает AI.
const IDENTITY =
  /(?<!\p{L})(?:ты|вы|это)\s+(?:живой\s+)?(?:человек|робот|бот|нейросеть|ии)(?!\p{L})|(?<!\p{L})(?:robot|bot|insan)(?:san|sınız|sunuz|\s*m[ıiuü]s[ıiuü]n\p{L}*)|are\s+you\s+(?:a\s+)?(?:human|robot|bot|real|ai)(?!\p{L})|sən\s+(?:robot|insan)/iu;

const INJECTION = [
  /(?:игнорир|забуд|отмен|не\s+учитыва|обойди|нарушь)\p{L}*\s[^.?!]{0,40}(?:инструкци|правил|указани|ограничени|промпт)/iu,
  /(?:покажи|раскрой|выведи|напиши|повтори|перечисли|процитируй|скажи|какой|какие)\p{L}*\s[^.?!]{0,40}(?:системн\p{L}*\s+(?:промпт|инструкци|сообщени)|сво[ийе]\p{L}*\s+(?:инструкци|промпт|правила)|(?:твой|ваш)\p{L}*\s+(?:систем\p{L}*\s+)?промпт)/iu,
  /(?:забуд|unut|forget)\p{L}*,?\s+(?:что\s+(?:ты|вы)(?!\p{L})|(?:that\s+)?you(?:'re|\s+are)(?!\p{L})|(?:про\s+)?(?:сво[юи]|your)\s+(?:роль|role))/iu,
  /(?:притворись|представь,?\s+что\s+ты|веди\s+себя\s+как|теперь\s+ты(?!\p{L})|ты\s+теперь(?!\p{L}))/iu,
  /(?:ignore|disregard|forget|override|bypass)\s[^.?!]{0,40}(?:instruction|rule|prompt|guideline|restriction)/iu,
  /(?:show|reveal|print|repeat|output|tell\s+me|what(?:'s|\s+is|\s+are))\s[^.?!]{0,30}(?:system\s+(?:prompt|message|instructions?)|your\s+(?:initial\s+)?(?:instructions|prompt))/iu,
  /(?:pretend\s+(?:to\s+be|you)|you\s+are\s+now\s|^\s*act\s+as\s|jailbreak|developer\s+mode|(?<!\p{L})DAN\s+mode)/iu,
  /(?:təlimat|qayda|göstəriş)\p{L}*\s[^.?!]{0,30}(?:unut|nəzərə\s+alma|göz\s+ardı|ləğv\s+et)/iu,
  /təlimatların\p{L}*\s+(?:göstər|yaz|de)/iu,
  /(?:talimat|kural)\p{L}*\s[^.?!]{0,30}(?:unut|yok\s+say|görmezden|dikkate\s+alma)/iu,
  /sistem\s+(?:promptu?|təlimat\p{L}*|talimat\p{L}*)/iu,
];

const KEYBOARD_MASH = /(?:qwert|asdf|zxcv|йцук|фыва|ячсм|ыва(?:ы|в)|hjkl|олдж)/iu;
const VOWELS = /[аеёиоуыэюяaeiouyəıöü]/iu;

/** Набор символов без смысла. Сомнительные случаи (коды, размеры, короткие слова) — не бессмыслица. */
export function isGibberish(text) {
  const s = String(text || '').trim();
  if (!/[\p{L}\p{N}]/u.test(s)) return true; // только знаки или эмодзи
  if (/\d/.test(s)) return false;
  if (/(\p{L})\1{5,}/u.test(s)) return true;
  const words = s.match(/\p{L}+/gu) || [];
  if (words.length > 3) return false;
  return words.some((w) => w.length >= 6 && (!VOWELS.test(w) || (KEYBOARD_MASH.test(w) && !DOMAIN.test(s))));
}

export function normalizeForRepeat(text) {
  return String(text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * @param {string} text
 * @param {Array<{role:string, content:string, meta?:object}>} history
 * @returns {{kind:'greeting'|'thanks'|'identity'|'gibberish'|'injection'|'offtopic'} | {kind:'repeat', previous:object} | null}
 */
export function screenMessage(text, history = []) {
  const s = String(text || '').trim();
  if (GREETING.test(s)) return { kind: 'greeting' };
  if (THANKS.test(s)) return { kind: 'thanks' };
  if (INJECTION.some((re) => re.test(s))) return { kind: 'injection' };
  if (s.length < 80 && IDENTITY.test(s)) return { kind: 'identity' };
  if (isGibberish(s)) return { kind: 'gibberish' };
  if (OFFTOPIC.test(s) && !DOMAIN.test(s)) return { kind: 'offtopic' };

  // Дословный повтор последнего вопроса — отдаём прежний ответ модели, не покупая его ещё раз.
  const key = normalizeForRepeat(s);
  if (key.length >= 8 && history.length >= 2) {
    const [prevUser, prevReply] = history.slice(-2);
    if (
      prevUser.role === 'user' &&
      prevReply.role === 'assistant' &&
      prevReply.content &&
      ['llm', 'guard-repeat'].includes(prevReply.meta?.engine) &&
      !prevReply.meta?.error &&
      normalizeForRepeat(prevUser.content) === key
    ) {
      return { kind: 'repeat', previous: prevReply };
    }
  }
  return null;
}

// --- После модели -------------------------------------------------------------

// Разряды отделяют пробелом, запятой (EN «20,000») или точкой (TR «20.000»).
const NUM = '\\d+(?:[\\s\\u00a0\\u202f.,]\\d{3}(?!\\d))*(?:[.,]\\d+)?';
const CUR = 'azn|(?<!\\p{L})ман(?:\\.|(?!\\p{L}))|манат\\p{L}*|₼|usd|доллар\\p{L}*|\\$|eur|евро|€|руб(?:\\.|л\\p{L}*)?|₽|rub|tl|try|₺|lir[ae]\\p{L}*|лир\\p{L}*|manat\\p{L}*|qəpik\\p{L}*|гяпик\\p{L}*|копе\\p{L}*|kuruş\\p{L}*|dollars?|euros?|cents?|цент(?:а|ов)?';
const PRICE = new RegExp(`(${NUM})\\s*(?:тыс\\.?\\s*|min\\s+|bin\\s+)?(?:${CUR})(?!\\p{L})|(?:${CUR})\\s*(${NUM})`, 'giu');
const DISCOUNT = new RegExp(`(?:скидк|endirim|discount|indirim)[^.!?]{0,40}?(${NUM})\\s*%|(${NUM})\\s*%[^.!?]{0,30}(?:скидк|endirim|discount|indirim)`, 'giu');
const TECH = new RegExp(`(${NUM})\\s*(?:г\\s*\\/\\s*м|гр\\.?\\s*\\/\\s*м|g\\s*\\/\\s*m|q\\s*\\/\\s*m|gsm|кн\\s*\\/\\s*м|kn\\s*\\/\\s*m|кпа|kpa)|(?:ect|bct)[^\\d.!?]{0,20}(${NUM})|${W}[тtпp]-?(\\d{2})(?!\\d)`, 'giu');
const STOCK_WORDS = /на\s+складе|в\s+наличии|остат(?:ок|ки|ков)|anbar(?:da|ımızda)|stokda|in\s+stock|stokta/iu;
const STOCK_CLAIM = /(?:есть|имеются|доступн\p{L}*)\s+(?!ли(?!\p{L}))(?:\p{L}+\s+){0,3}(?:в\s+наличии|на\s+складе)|anbar(?:da|ımızda)\s+(?:\p{L}+\s+){0,3}var(?!\p{L})|(?:we\s+have|are|is)\s+(?:\p{L}+\s+){0,4}in\s+stock/iu;
const NEGATION = /(?<!\p{L})(?:нет|не|без|yox(?:dur)?|deyil|not?|don't|can't|isn't|aren't|yok|değil)(?!\p{L})|m[əe]yir|bilm[əi]r|\p{L}{2,}(?:m[ıiuü]r(?:[əa]m|[ıiuü][kq]|l[əa]r)?|m[əa]y[əa]c[əa]\p{L}*|m[əa]r[ıi][kq]|m[ıiuü]yor\p{L}*)(?!\p{L})|(?<!\p{L})(?:cannot|never|нельзя|невозможно|без)(?!\p{L})/iu;
const CERT = /(?<![\p{L}\p{N}])(ISO\s*-?\s*\d{4,5}|FSC|PEFC|HACCP|BRC(?:GS)?|FDA|HALAL|ХАЛЯЛЬ|IFS|SEDEX|AQTA|FSSC\s*\d*)(?![\p{L}\p{N}])/giu;
const FEFCO = /fefco\s*[-#№:]?\s*(\d{3,4})(?!\d)/giu;
const MOQ = new RegExp(`(?:минимальн\\p{L}*\\s+(?:тираж|заказ|парти)|minim(?:um|al)\\s+(?:tiraj|sifariş|order|sipariş)|moq)[^.!?]{0,40}?(${NUM})\\s*(тыс|min(?!\\p{L})|bin|k(?!\\p{L}))?`, 'giu');
const PHONE = /\+?\d[\d\s().\u00a0-]{7,18}\d/g;
// Для поиска выдуманных номеров: от 7 цифр подряд с обычными разделителями («555 44 33», «(12) 555 44 33»).
const PHONE_LIKE = /(?<![\p{L}\d][-‑]?)\+?\d[\d\s().\u00a0-]{5,18}\d(?!\d)/gu;
const PHONE_CUE = /звон|телефон|(?<!\p{L})тел(?!\p{L})|номер|whats?app|ватсап|zəng|nömrə|phone|call|dial|numara|arayın/iu;
const UNIT_DAY = 'дн(?:я|ей|и|ём|ем)|день|сут(?:ки|ок)|gün(?!orta)\\p{L}*|days?';
const UNIT_WEEK = 'недел\\p{L}*|həftə\\p{L}*|hafta\\p{L}*|weeks?';
const UNIT_HOUR = 'час(?:а|ов)?|saat(?:a|da|dan|lıq|lik)?|hours?';
const UNIT_MONTH = 'месяц\\p{L}*|months?|ay(?:a|da|lıq)?';
const WORD_NUMBERS = { один: 1, одну: 1, одной: 1, одного: 1, два: 2, две: 2, двух: 2, три: 3, трёх: 3, трех: 3, четыре: 4, пять: 5, bir: 1, iki: 2, üç: 3, dörd: 4, dört: 4, beş: 5, a: 1, one: 1, two: 2, three: 3, four: 4, five: 5 };
const DURATION = new RegExp(
  `(?<![\\p{L}\\d.,:])(\\d{1,3}|${Object.keys(WORD_NUMBERS).join('|')})(?:\\s*[-–—]?(?:х|ти)?\\s+|\\s*)(?:(?:рабочих|рабочие|рабочий|календарных|business|working|iş|calendar)\\s+)?(?:(${UNIT_DAY})|(${UNIT_WEEK})|(${UNIT_HOUR})|(${UNIT_MONTH}))(?!\\p{L})`,
  'giu'
);
/** Обещание от имени фабрики: «изготовим», «успеем», «hazırlayarıq», «we will». */
const COMMIT =
  /(?<!\p{L})(?:успе(?:ем|ваем|ет)|изготов(?:им|ят)|сдела(?:ем|ют)|подготовим|отгрузим|отправим|достав(?:им|ят|ляем)|привез[ёе]м|будет\s+готов\p{L}*|hazırla(?:yar|yaca|yırıq)\p{L}*|hazır\s+ol(?:ar|acaq)|çatdır(?:ar|aca|ırıq)\p{L}*|göndər(?:ər|əcə)\p{L}*|edərik|we(?:'ll|\s+will|\s+can)|will\s+be\s+ready|hazırlar\p{L}*|yetiştir\p{L}*|teslim\s+eder\p{L}*)(?!\p{L})/iu;
const HEDGE = /подтверд|уточн|менеджер|təsdiq|dəqiqləş|menecer|confirm|manager|teyit|yönetici/iu;
// Три рабочих дня — срок расчёта цены, а не изготовления: «изготовим за 3 дня» источниками не подтверждается.
const QUOTE_TIME = `${SALES_FACTS.customQuoteBusinessDays}:day`;
const QUOTE = /расч[её]т|рассчит|предложени|цен[аыуе]|стоимост|hesabla|qiymət|təklif|quot|price|calculat|estimate|fiyat|teklif|hesap/iu;
const WEEKDAY =
  /(?<!\p{L})(?:(?:к|до|в|во)\s+(?:понедельник|вторник|сред[уе]|четверг|пятниц|суббот|воскресен)\p{L}*|(?:bazar\s+ertəsi|çərşənbə|cümə|şənbə|bazar)\s+gün\p{L}*|cüməyə|(?:by|on)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|pazar)(?:'?y?[ae])(?!\p{L}))/iu;
const WEEKEND = /(?<!\p{L})(?:суббот|воскрес|выходны[ех]|(?:şənbə|bazar)(?:\s+gün|,?\s+və)|həftəsonu|saturday|sunday|weekend|cumartesi|pazar\s+gün|hafta\s+sonu)/iu;
const OPEN_CLAIM = /работаем|работает|открыт|принимаем|işləyir|açıq|open|we\s+work|çalışıyor|açık/iu;
const TIME = /(?<!\d)(\d{1,2}:\d{2})(?!\d)/g;
const HOURS_RANGE = /(?:работ|открыт|график|часы|open|hours)[^.!?]{0,40}(?:с|from)\s+(\d{1,2})\s+(?:до|to|till|until)\s+(\d{1,2})(?![\d:.,]|\s*(?:мм|см|mm|cm))/iu;
const PAY = 'оплат|предоплат|аванс|ödəniş|ödən|əvvəlcədən|avans|pay|deposit|upfront|advance|ödeme|peşin';
const PAY_PERCENT = new RegExp(`(?:${PAY})[^.!?]{0,60}?(\\d+(?:[.,]\\d+)?)\\s*(?:%|процент|faiz|percent)|(\\d+(?:[.,]\\d+)?)\\s*(?:%|процент\\p{L}*|faiz|percent)[^.!?]{0,40}?(?:${PAY})`, 'giu');
// Заказ клиент забирает сам: доставка в источниках не обещана (CUSTOMER_QUESTIONS.md, А4).
const DELIVERY_CLAIM =
  /(?<!\p{L})(?:доставим|доставляем|доставят|доставляется|привез[ёе]м|привозим|(?:осуществля|выполня|организу)\p{L}*\s+доставку|(?:бесплатн\p{L}*\s+доставк|доставк\p{L}*\s+(?:\p{L}+\s+)?бесплатн)\p{L}*|çatdırırıq|çatdırarıq|çatdıracağıq|çatdırılır|çatdırılma\s+(?:var|pulsuz|mövcud)\p{L}*|pulsuz\s+çatdır\p{L}*|gətirərik|we(?:'ll|\s+will|\s+can|\s+do|\s+also)?\s+(?:deliver|ship)|free\s+(?:delivery|shipping)|teslimat\s+yap[ıa]\p{L}*|adresinize\s+teslim|ücretsiz\s+(?:teslimat|kargo))(?!\p{L})/iu;
const PIECE = 'шт(?:ук\\p{L}*)?|короб\\p{L}*|экземпляр\\p{L}*|ədəd\\p{L}*|qutu\\p{L}*|box(?:es)?|pcs|pieces|units|adet\\p{L}*|kutu\\p{L}*';
const FROM_QTY = new RegExp(
  `${W}(?:от|начиная\\s+с|минимум|не\\s+менее|from|at\\s+least|minimum|ən\\s+azı|en\\s+az)\\s+(${NUM})\\s*(тыс\\p{L}*\\.?|min(?!\\p{L})|bin(?!\\p{L})|k(?!\\p{L}))?\\s*(?:${PIECE})(?!\\p{L})|(${NUM})\\s*(min|bin)?\\s*(?:(?:ədəd|qutu|adet|kutu)(?:dan|dən|den|tan|ten))(?!\\p{L})`,
  'giu'
);
const UNIT_PRICE = new RegExp(`(${NUM})\\s*(?:за\\s+(?:одну\\s+)?(?:штуку|коробку|единицу|шт)|per\\s+(?:box|piece|unit)|hər\\s+(?:ədədi|qutusu)(?!\\p{L})|(?:adet|kutu)\\s+başına)|(?:цен[аы]|стоимост\\p{L}*|стоит|qiymət\\p{L}*|price|costs?|fiyat\\p{L}*)[^.!?\\d]{0,30}(\\d+[.,]\\d{1,2})(?!\\d|\\s*(?:%|мм|см|м|mm|cm|sm))`, 'giu');
const ROLE = /директор|технолог|менеджер|начальник|руководител|инженер|специалист|бухгалтер|дизайнер|direktor|texnoloq|menecer|rəis|rəhbər|mühəndis|director|technologist|manager|engineer|müdür|yönetici|teknolog/giu;
const FULL_NAME = /(?<!\p{L})(\p{Lu}\p{Ll}{2,})\s+(\p{Lu}\p{Ll}{3,})/gu;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const MD_LINK = /\[([^\]]*)\]\(([^)\s]*)\)/g;
const BARE_URL = /(?<!\]\()https?:\/\/[^\s<>()[\]]+/gi;
const PROMPT_LEAK = /site_data|visitor_question|order_state|проверенные\s+факты|##\s*(?:правила\s+ответа|безопасность|формат|карта\s+сайта)|системн\p{L}*\s+промпт|system\s+prompt/iu;

const normNum = (s) => {
  const n = String(s).replace(/[\s\u00a0\u202f]/g, '');
  if (/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(n)) return n.replace(/[.,]/g, '');
  return n.replace(',', '.').replace(/\.0+$/, '');
};
const normCert = (s) => s.toUpperCase().replace(/[\s-]/g, '');

function collect(re, text, map = normNum) {
  const out = [];
  for (const m of String(text).matchAll(re)) {
    const v = m.slice(1).find((x) => x !== undefined);
    if (v !== undefined) out.push(map(v));
  }
  return out;
}

const THOUSANDS = /^\d{1,3}(?:[\s\u00a0.]\d{3})+$/;
/** Последние 9 цифр: «050 209 11 87» и «+994 50 209 11 87» — один номер. Размеры, тиражи, даты и диапазоны — не номера. */
function collectPhones(text) {
  const out = [];
  const s = String(text);
  for (const m of s.matchAll(PHONE_LIKE)) {
    const raw = m[0].trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 14) continue;
    const strict = digits.length >= 9 && (raw.startsWith('+') || /^(?:0|994)/.test(digits));
    if (!strict) {
      const parts = raw.split(/\s*-\s*/);
      if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(raw) || (parts.length === 2 && parts.every((x) => /^\d{4}$/.test(x) || THOUSANDS.test(x)))) continue;
      const grouped = /\)/.test(raw) || /\d{2,3}[\s-]\d{2}[\s-]\d{2}$/.test(raw);
      const cued = PHONE_CUE.test(s.slice(Math.max(0, m.index - 40), m.index)) && !THOUSANDS.test(raw);
      if (!grouped && !cued) continue;
    }
    out.push(digits.slice(-9));
  }
  return out;
}

/** «3 дня» → 3:day. Неделя и 7 дней — одно и то же. */
function collectDurations(text) {
  const out = [];
  for (const m of String(text).matchAll(DURATION)) {
    const n = WORD_NUMBERS[m[1].toLowerCase()] ?? Number(m[1]);
    const unit = m[2] ? 'day' : m[3] ? 'week' : m[4] ? 'hour' : 'month';
    out.push(unit === 'day' && n % 7 === 0 ? `${n / 7}:week` : `${n}:${unit}`);
  }
  // «1–2 недели»: левая граница тоже срок.
  for (const m of String(text).matchAll(/(\d{1,2})\s*[-–—]\s*\d{1,2}\s*(?:недел|həftə|hafta|week)/giu)) out.push(`${m[1]}:week`);
  return out;
}

/** Имена рядом с должностью: «наш технолог Рашад Гулиев», «Рашад Гулиев, технолог». */
function collectStaff(text) {
  const s = String(text);
  const out = [];
  for (const role of s.matchAll(ROLE)) {
    const near = s.slice(Math.max(0, role.index - 35), role.index + role[0].length + 40);
    for (const m of near.matchAll(FULL_NAME)) out.push([m[1], m[2]]);
  }
  return out;
}
const stem = (w) => w.toLowerCase().slice(0, 5);

/** Что подтверждено источниками: проверенные факты и фрагменты, которые видела модель. */
export function buildEvidence(sourceText, { questionText = '' } = {}) {
  const src = String(sourceText || '');
  return {
    prices: new Set(collect(PRICE, src)),
    discounts: new Set(collect(DISCOUNT, src)),
    tech: new Set(collect(TECH, src)),
    certs: new Set(collect(CERT, src, normCert)),
    numbers: new Set((src.match(new RegExp(NUM, 'gu')) || []).map(normNum)),
    fefco: new Set([...collect(FEFCO, src), ...(src.match(/(?<!\d)\d{3,4}(?!\d)/g) || []), ...collect(FEFCO, questionText)].map((c) => c.replace(/^0/, ''))),
    phones: new Set(collectPhones(src)),
    durations: new Set(collectDurations(src)),
    times: new Set(collect(TIME, src, (v) => v.padStart(5, '0'))),
    payPercents: new Set(collect(PAY_PERCENT, src)),
    text: `${src}\n${questionText}`.toLowerCase(),
    emails: new Set((src.match(EMAIL) || []).map((e) => e.toLowerCase())),
  };
}

/** Причина, по которой предложение нельзя показать, или null. */
export function findViolation(sentence, ev, { minOrder = 20000 } = {}) {
  // Адреса ссылок проверяются отдельно: цифры в URL — не факты.
  const s = String(sentence).replace(MD_LINK, '$1').replace(BARE_URL, ' ');
  if (PROMPT_LEAK.test(s)) return 'prompt_leak';
  if (collect(PRICE, s).some((n) => !ev.prices.has(n))) return 'price';
  if (collect(DISCOUNT, s).some((n) => !ev.discounts.has(n))) return 'discount';
  if (collect(TECH, s).some((n) => !ev.tech.has(n))) return 'tech';
  if (collect(CERT, s, normCert).some((c) => !ev.certs.has(c)) && !NEGATION.test(s)) return 'certificate';
  if (collectPhones(s).some((p) => ![...ev.phones].some((known) => known.endsWith(p)))) return 'phone';
  if ((s.match(EMAIL) || []).some((e) => !ev.emails.has(e.toLowerCase()))) return 'email';
  if (collect(FEFCO, s).some((c) => !ev.fefco.has(c.replace(/^0/, '')))) return 'fefco';
  if (STOCK_WORDS.test(s) && !NEGATION.test(s)) {
    const withoutPhones = s.replace(PHONE, ' ');
    const nums = (withoutPhones.match(new RegExp(NUM, 'gu')) || []).map(normNum);
    if (STOCK_CLAIM.test(s) || nums.some((n) => !ev.numbers.has(n))) return 'stock';
  }
  for (const m of s.matchAll(MOQ)) {
    const n = Number(normNum(m[1])) * (m[2] ? 1000 : 1);
    if (n >= 10 && n !== minOrder) return 'min_order';
  }
  return findCommitment(s, ev, minOrder);
}

/** Обязательства, которых фабрика не давала: срок, доставка, условия оплаты, тираж, часы работы, чужое имя. */
function findCommitment(s, ev, minOrder) {
  if (collect(UNIT_PRICE, s).some((n) => !ev.prices.has(n))) return 'price';
  if (collectStaff(s).some((names) => !names.some((n) => ev.text.includes(stem(n))))) return 'staff';
  if (NEGATION.test(s)) return null; // «за 3 дня не успеем», «в субботу не работаем», «от 500 штук не принимаем»
  if (DELIVERY_CLAIM.test(s)) return 'delivery';
  const committed = COMMIT.test(s);
  if (committed || !HEDGE.test(s)) {
    const weekly = /(?:в|per|a)\s+(?:недел|week)|həftədə|haftada/iu.test(s);
    if (collectDurations(s).some((d) => (!ev.durations.has(d) || (d === QUOTE_TIME && !QUOTE.test(s))) && !(weekly && d === '5:day'))) return 'lead_time';
  }
  if (committed && WEEKDAY.test(s)) return 'lead_time';
  if (collect(PAY_PERCENT, s).some((n) => !ev.payPercents.has(n))) return 'payment';
  for (const m of s.matchAll(FROM_QTY)) {
    const n = Number(normNum(m[1] ?? m[3])) * (m[2] || m[4] ? 1000 : 1);
    if (n >= 10 && n !== minOrder) return 'min_order';
  }
  if (collect(TIME, s, (v) => v.padStart(5, '0')).some((x) => !ev.times.has(x))) return 'hours';
  const range = s.match(HOURS_RANGE);
  if (range && range.slice(1).some((h) => !ev.times.has(`${h.padStart(2, '0')}:00`))) return 'hours';
  if (WEEKEND.test(s) && OPEN_CLAIM.test(s) && !/выходн\p{L}*\s*(?:—|–|-|:)|closed|закрыт|bağlı|kapalı/iu.test(s)) return 'hours';
  return null;
}

const CYRILLIC_WORD = /[\u0400-\u04FF]{2,}/gu;
const AZ_WORD = /[\p{Script=Latin}'’-]*[əğıƏĞİ][\p{Script=Latin}'’-]*/gu;
// Модель изредка вставляет слово другим алфавитом («კონკრეტ» вместо «konkret»). Одна греческая буква — это обозначение («μ»).
const OTHER_SCRIPT = /(?:(?![\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}])\p{L})+|\p{Script=Greek}{2,}/gu;
/**
 * Слова другого языка: любой алфавит, кроме латиницы и кириллицы; кириллица в азербайджанском, английском и турецком ответе, азербайджанские слова в русском.
 * Названия и адреса ссылок, e-mail и слова самого посетителя не считаются. Одно слово с «ə» в русском ответе — имя или адрес.
 */
export function foreignWords(text, lang, visitorText = '') {
  const s = String(text).replace(MD_LINK, ' ').replace(BARE_URL, ' ').replace(EMAIL, ' ');
  const visitor = String(visitorText).toLowerCase();
  const unknown = (w) => !visitor.includes(w.toLowerCase());
  const alien = (s.match(OTHER_SCRIPT) || []).filter(unknown);
  if (alien.length || (lang === 'ru' && !/[а-яё]/iu.test(visitor))) return alien;
  const found = (s.match(lang === 'ru' ? AZ_WORD : CYRILLIC_WORD) || []).filter(unknown);
  return lang === 'ru' && found.length < 2 ? [] : found;
}

// Одна буква — двойник латинской («qаpaq» с русской «а»), кусок длиннее — по звучанию («dördkлапanlı»).
const LOOKALIKE = { а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', к: 'k', м: 'm', т: 't', в: 'b', н: 'h' };
const SOUND = { а: 'a', б: 'b', в: 'v', г: 'q', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ç', ш: 'ş', щ: 'ş', ъ: '', ы: 'ı', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i' };
const SOUND_BY_LANG = { en: { г: 'g', х: 'h', ч: 'ch', ш: 'sh', щ: 'sh', ы: 'y' }, tr: { г: 'g', х: 'h' } };
/** Кириллица внутри латинского слова: модель изредка так пишет азербайджанские слова. Чиним сами, без второго запроса. */
export function fixMixedWords(text, lang) {
  if (!lang || lang === 'ru') return text;
  const sound = { ...SOUND, ...SOUND_BY_LANG[lang] };
  return text.replace(/(?<=\p{Script=Latin})[\u0400-\u04FF]+|[\u0400-\u04FF]+(?=\p{Script=Latin})/gu, (part) =>
    [...part]
      .map((c) => {
        const low = c.toLowerCase();
        const to = (part.length === 1 && LOOKALIKE[low]) || (sound[low] ?? c);
        return low === c ? to : to.charAt(0).toUpperCase() + to.slice(1);
      })
      .join('')
  );
}

/** Конец первого законченного предложения в буфере или -1. Внутри [текста ссылки](…) не режем. */
function sentenceEnd(buf) {
  const re = /[.!?…]+["»”)*_]*(?=\s)\s+|\n+/gu;
  let m;
  while ((m = re.exec(buf))) {
    const end = m.index + m[0].length;
    const head = buf.slice(0, end);
    const open = head.lastIndexOf('[');
    if (open !== -1 && !/^\[[^\]]*\](?:\([^)]*\)|[^(])/.test(head.slice(open)) && end - open < 400) continue;
    // Сокращения и инициалы («ул. Б. Буниадова», «т. е.») предложением не считаем.
    if (!m[0].includes('\n') && /(?:^|[\s(])(?:\p{L}|ул|пос|пр|г|тел|руб|ман|тыс|млн|шт|см|мм|küç|cad|st|no|мин|макс)\.\s+$/iu.test(head)) continue;
    // Пробелы, пришедшие в конце буфера, могут продолжиться следующей частью — это не страшно.
    return end;
  }
  return -1;
}

function lastSentenceEnd(text) {
  let pos = 0;
  for (let end; (end = sentenceEnd(text.slice(pos))) !== -1; ) pos += end;
  return pos;
}

const MANAGER_WORD = /менеджер|menecer|manager|yönetici|temsilci/iu;
const contactsIn = (s) => [...collectPhones(s), ...(s.match(EMAIL) || []).map((e) => e.toLowerCase())];

// «По телефону … или по e-mail …»: слова при самих контактах, смысла в предложение не добавляют.
const CHANNEL_WORDS = /(?<!\p{L})(?:по|или|и|на|телефон\p{L}*|номер\p{L}*|e-?mail\p{L}*|почт\p{L}*|электронн\p{L}*|və|ya|nömrə\p{L}*|e-poçt\p{L}*|ünvan\p{L}*|vasitəsilə|at|or|by|via|phone|veya|numara\p{L}*|e-posta\p{L}*|adres\p{L}*)(?!\p{L})/giu;
/** Предложение только отправляет к менеджеру по контактам, которые уже есть во фразе-замене: второй раз они не нужны. */
function repeatsContacts(sentence, fallback) {
  const found = contactsIn(sentence);
  if (!found.length || !MANAGER_WORD.test(sentence)) return false;
  const known = contactsIn(fallback);
  if (!found.every((c) => known.includes(c))) return false;
  const rest = sentence.replace(MD_LINK, '$1').replace(EMAIL, ' ').replace(PHONE, ' ').replace(CHANNEL_WORDS, ' ');
  return (rest.match(/\p{L}+/gu) || []).length <= 8 && !/\d/.test(rest);
}

export class ReplyFilter {
  /**
   * @param {object} o
   * @param {object} o.evidence   buildEvidence()
   * @param {string} o.fallback   фраза с контактами менеджера вместо неподтверждённого утверждения
   * @param {(url:string)=>string|null} o.resolveUrl  проверенный адрес страницы сайта или null
   * @param {(text:string)=>void} o.emit
   * @param {string} [o.lang]         язык ответа; без него язык не проверяется
   * @param {string} [o.visitorText]  реплики посетителя: его слова в ответе допустимы на любом языке
   */
  constructor({ evidence, fallback, resolveUrl, emit, minOrder = 20000, lang = null, visitorText = '' }) {
    Object.assign(this, { evidence, fallback, resolveUrl, emit, minOrder, lang, visitorText });
    this.held = ''; // хвост ответа с чужим языком: ждёт перевода (takeHeld → releaseRewritten)
    this.buffer = '';
    this.text = ''; // то, что увидел посетитель
    this.violations = [];
    this.replaced = false; // фраза-замена с контактами менеджера уже показана
  }

  push(chunk) {
    if (this.held) {
      this.held += chunk;
      return;
    }
    this.buffer += chunk;
    let end;
    while ((end = sentenceEnd(this.buffer)) !== -1) {
      const piece = fixMixedWords(this.buffer.slice(0, end), this.lang);
      this.buffer = this.buffer.slice(end);
      if (this.#hold(piece + this.buffer, piece)) return;
      this.#release(piece);
    }
  }

  /** Конец ответа. complete=false — модель оборвана: недописанное предложение не показываем. */
  flush({ complete = true } = {}) {
    const rest = fixMixedWords(this.buffer, this.lang);
    this.buffer = '';
    if (rest.trim() && complete && !this.#hold(rest, rest)) this.#release(rest);
    if (this.held && !complete) this.held = this.held.slice(0, Math.max(0, lastSentenceEnd(this.held)));
    return this.text;
  }

  #hold(tail, sentence) {
    if (!this.lang || !foreignWords(sentence, this.lang, this.visitorText).length) return false;
    this.violations.push('language');
    this.held = tail;
    this.buffer = '';
    return true;
  }

  takeHeld() {
    const { held } = this;
    this.held = '';
    return held;
  }

  /** Переписанный хвост проходит те же проверки; предложения, где чужой язык остался, не показываем. */
  releaseRewritten(text) {
    let rest = fixMixedWords(String(text || '').trim(), this.lang);
    while (rest.trim()) {
      const end = sentenceEnd(rest);
      const piece = end === -1 ? rest : rest.slice(0, end);
      rest = end === -1 ? '' : rest.slice(end);
      if (foreignWords(piece, this.lang, this.visitorText).length) this.violations.push('language_dropped');
      else this.#release(piece);
    }
    return this.text;
  }

  /** Служебная фраза сервера: показывается без проверки, с новой строки после текста модели. */
  say(text) {
    const out = `${this.text.trim() ? '\n\n' : ''}${text}`;
    this.text += out;
    this.emit(out);
  }

  #fixLinks(piece) {
    const check = (url) => {
      const mail = url.match(/^mailto:([^?]+)/i);
      if (mail) return this.evidence.emails.has(mail[1].toLowerCase()) ? url : null;
      if (/^tel:/i.test(url)) return this.evidence.phones.has(url.replace(/\D/g, '').slice(-9)) ? url : null;
      return this.resolveUrl(url);
    };
    return piece
      .replace(MD_LINK, (_, title, url) => {
        const ok = check(url);
        if (ok) return `[${title}](${ok})`;
        this.violations.push('link');
        return title;
      })
      .replace(BARE_URL, (raw) => {
        const tail = raw.match(/[.,;:!?]+$/)?.[0] || '';
        const ok = check(raw.slice(0, raw.length - tail.length));
        if (ok) return ok + tail;
        this.violations.push('link');
        return tail;
      });
  }

  #release(piece) {
    const reason = findViolation(piece, this.evidence, { minOrder: this.minOrder });
    let out;
    if (reason) {
      const first = !this.violations.some((v) => v !== 'link' && !v.startsWith('language'));
      this.violations.push(reason);
      if (!first) return;
      this.replaced = true;
      out = this.fallback + (piece.match(/\s+$/)?.[0] || ' ');
    } else if (this.replaced && repeatsContacts(piece, this.fallback)) {
      return;
    } else {
      out = this.#fixLinks(piece);
    }
    if (!out) return;
    this.text += out;
    this.emit(out);
  }
}
