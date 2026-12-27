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
const CUR = 'azn|манат\\p{L}*|₼|usd|доллар\\p{L}*|\\$|eur|евро|€|руб(?:\\.|л\\p{L}*)?|₽|rub|tl|try|₺|lir[ae]\\p{L}*|лир\\p{L}*|manat\\p{L}*|qəpik\\p{L}*|гяпик\\p{L}*|копе\\p{L}*|kuruş\\p{L}*|dollars?|euros?|cents?|цент(?:а|ов)?';
const PRICE = new RegExp(`(${NUM})\\s*(?:тыс\\.?\\s*|min\\s+|bin\\s+)?(?:${CUR})(?!\\p{L})|(?:${CUR})\\s*(${NUM})`, 'giu');
const DISCOUNT = new RegExp(`(?:скидк|endirim|discount|indirim)[^.!?]{0,40}?(${NUM})\\s*%|(${NUM})\\s*%[^.!?]{0,30}(?:скидк|endirim|discount|indirim)`, 'giu');
const TECH = new RegExp(`(${NUM})\\s*(?:г\\s*\\/\\s*м|гр\\.?\\s*\\/\\s*м|g\\s*\\/\\s*m|q\\s*\\/\\s*m|gsm|кн\\s*\\/\\s*м|kn\\s*\\/\\s*m|кпа|kpa)|(?:ect|bct)[^\\d.!?]{0,20}(${NUM})|${W}[тtпp]-?(\\d{2})(?!\\d)`, 'giu');
const STOCK_WORDS = /на\s+складе|в\s+наличии|остат(?:ок|ки|ков)|anbar(?:da|ımızda)|stokda|in\s+stock|stokta/iu;
const STOCK_CLAIM = /(?:есть|имеются|доступн\p{L}*)\s+(?!ли(?!\p{L}))(?:\p{L}+\s+){0,3}(?:в\s+наличии|на\s+складе)|anbar(?:da|ımızda)\s+(?:\p{L}+\s+){0,3}var(?!\p{L})|(?:we\s+have|are|is)\s+(?:\p{L}+\s+){0,4}in\s+stock/iu;
const NEGATION = /(?<!\p{L})(?:нет|не|без|yox(?:dur)?|deyil|not?|don't|can't|isn't|aren't|yok|değil)(?!\p{L})|m[əe]yir|bilm[əi]r/iu;
const CERT = /(?<![\p{L}\p{N}])(ISO\s*-?\s*\d{4,5}|FSC|PEFC|HACCP|BRC(?:GS)?|FDA|HALAL|ХАЛЯЛЬ|IFS|SEDEX|AQTA|FSSC\s*\d*)(?![\p{L}\p{N}])/giu;
const FEFCO = /fefco\s*[-#№:]?\s*(\d{3,4})(?!\d)/giu;
const MOQ = new RegExp(`(?:минимальн\\p{L}*\\s+(?:тираж|заказ|парти)|minim(?:um|al)\\s+(?:tiraj|sifariş|order|sipariş)|moq)[^.!?]{0,40}?(${NUM})\\s*(тыс|min(?!\\p{L})|bin|k(?!\\p{L}))?`, 'giu');
const PHONE = /\+?\d[\d\s().\u00a0-]{7,18}\d/g;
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

/** Последние 9 цифр: «050 209 11 87» и «+994 50 209 11 87» — один номер. Размеры и тиражи — не номера. */
function collectPhones(text) {
  const out = [];
  for (const raw of String(text).match(PHONE) || []) {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 14) continue;
    if (raw.trim().startsWith('+') || /^(?:0|994)/.test(digits)) out.push(digits.slice(-9));
  }
  return out;
}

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
  if (collectPhones(s).some((p) => !ev.phones.has(p))) return 'phone';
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
  return null;
}

const CYRILLIC_WORD = /[\u0400-\u04FF]{2,}/gu;
const AZ_WORD = /[\p{Script=Latin}'’-]*[əğıƏĞİ][\p{Script=Latin}'’-]*/gu;
/**
 * Слова другого языка: кириллица в азербайджанском, английском и турецком ответе, азербайджанские слова в русском.
 * Названия и адреса ссылок, e-mail и слова самого посетителя не считаются. Одно слово с «ə» в русском ответе — имя или адрес.
 */
export function foreignWords(text, lang, visitorText = '') {
  const s = String(text).replace(MD_LINK, ' ').replace(BARE_URL, ' ').replace(EMAIL, ' ');
  const visitor = String(visitorText).toLowerCase();
  if (lang === 'ru' && !/[а-яё]/iu.test(visitor)) return [];
  const found = (s.match(lang === 'ru' ? AZ_WORD : CYRILLIC_WORD) || []).filter((w) => !visitor.includes(w.toLowerCase()));
  return lang === 'ru' && found.length < 2 ? [] : found;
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
    if (!m[0].includes('\n') && /(?:^|[\s(])(?:\p{L}|ул|пос|пр|г|тел|руб|тыс|млн|шт|см|мм|küç|cad|st|no|мин|макс)\.\s+$/iu.test(head)) continue;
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
  }

  push(chunk) {
    if (this.held) {
      this.held += chunk;
      return;
    }
    this.buffer += chunk;
    let end;
    while ((end = sentenceEnd(this.buffer)) !== -1) {
      const piece = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end);
      if (this.#hold(piece + this.buffer, piece)) return;
      this.#release(piece);
    }
  }

  /** Конец ответа. complete=false — модель оборвана: недописанное предложение не показываем. */
  flush({ complete = true } = {}) {
    const rest = this.buffer;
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
    let rest = String(text || '').trim();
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
      out = this.fallback + (piece.match(/\s+$/)?.[0] || ' ');
    } else {
      out = this.#fixLinks(piece);
    }
    if (!out) return;
    this.text += out;
    this.emit(out);
  }
}
