/**
 * FLAZER AI — Движок диалога AI Sales Manager (RU / AZ / EN / TR).
 * Реализует:
 * - 8 эмоциональных ситуаций из ТЗ V2.0 (раздел 06): warm, excited, neutral, empathetic, playful
 * - Строгие бизнес-правила FLAZER_AI_Sales_Manager_RU.pdf (МОК 20 000, бесплатный образец SINajet,
 *   запрет выдумывания «красных» данных, отсутствие коробок для тортов / тонких коробочек / палет / ЛК)
 * - Точный поиск по каталогу сайта (rag.mjs + коды FEFCO)
 * - Автоматический сбор и оформление структурированной карточки заявки (FLZ-YYYYMMDD-XXXX)
 */

import { detectLanguage } from './rag.mjs';
import { SALES_FACTS, VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { LANGUAGE_VOICE_PRESETS, normalizeTextForTts } from './voice-profile.mjs';
import { DOMAIN } from './chat-guard.mjs';
import { findSiteAnswer } from './site-answers.mjs';

const W = '(?<![\\p{L}\\p{N}])';
const WE = '(?![\\p{L}\\p{N}])';
const uRe = (body) => new RegExp(`${W}(?:${body})`, 'iu');
const uReFull = (body) => new RegExp(`${W}(?:${body})${WE}`, 'iu');
/**
 * CODE_REVIEW H3: основы слов (stems) совпадают по началу слова, короткие слова (words) — только целиком.
 * Иначе «alma» (яблоко) ловит «almaq» (купить), «ət» (мясо) — «ətraflı», «gül» — «gülümsəyirəm».
 */
const wordRe = (stems, words = '') =>
  new RegExp(`${W}(?:${[stems && `(?:${stems})`, words && `(?:${words})${WE}`].filter(Boolean).join('|')})`, 'iu');

const GREETING_RE =
  /^(привет|здравствуй(?:те)?|добрый\s+(?:день|вечер|утро)|salam|sabahınız\s+xeyir|axşamınız\s+xeyir|hello|hi|hey|good\s+(?:morning|afternoon|evening)|merhaba|selam|iyi\s+günler)[!.,?\s]*$/iu;

const FAREWELL_RE = uReFull(
  'спасибо|благодарю|пока|до\\s+свидания|всего\\s+доброго|sağ\\s+ol(?:un)?|təşəkkür|hələlik|görüşənədək|thanks?|thank\\s+you|bye|goodbye|teşekkür(?:ler)?|hoşça\\s+kal|görüşürüz'
);

const COMPLAINT_RE = uRe(
  'жалоб|брак(?!\\p{L})|бракован|испорчен|порвал|сломал|поврежден|некачествен|претензи|возврат\\s+денег|проблем[аы]\\s+с\\s+заказ|недовольн|şikayət|qüsur|xarab|zədələn|pul\\s+qaytar|problem\\s+(?:with|ilə|var)|complaint|defect|damaged|broken|refund|şikayet|kusur|hasarlı|iade'
);
const NO_PROBLEM_RE = /(?:no|нет|не)\s+problem|без\s+проблем|problem\s+yox|sorun\s+yok/iu;

/** Жалоба/брак — на неё всегда отвечает проверенный шаблон (задача 0: шаблоны как страховка). */
export function isComplaint(text) {
  const s = String(text || '');
  return COMPLAINT_RE.test(s) && !NO_PROBLEM_RE.test(s);
}

/** Посетитель оставил контакт (телефон в реальном формате или e-mail). */
export function hasContactDetails(text) {
  return Boolean(extractPhone(text) || extractEmail(text));
}

const JOKE_RE = wordRe(
  'ха-?ха|хе-?хе|шутк|анекдот|котик|кот\\s+влез|посмея|смешн|haha|hehe|joke|funny|zarafat|gülməl|şaka|komik',
  'лол|lol|gülürəm|güldüm|güldürdü'
);

const DOUBT_RE = uRe(
  'сомнева|не\\s+знаю|боюсь|сложно\\s+выбр|помогите\\s+выбр|подскажите\\s+какую|не\\s+уверен|əmin\\s+deyil|bilmirəm|kömək\\s+edin|not\\s+sure|unsure|help\\s+me\\s+choose|emin\\s+değil|kararsız'
);

const OFFTOPIC_RE = wordRe(
  'погод|рецепт|футбол|политик|криптовалют|биткоин|стихотвор|песн|переведи\\s+текст|напиши\\s+код|weather|bitcoin|recipe|football|politics|write\\s+code|hava\\s+durumu|futbol|siyaset',
  'стих|стихи'
);

const NOT_PRODUCED_CAKE_RE = uRe('торт|кондитерск|пирожн|tort|şirniyyat|cake|pastry|pasta\\s+kutu');
const NOT_PRODUCED_THIN_RE = uRe('однослойн|тонк(?:ая|ие)\\s+короб|подарочн.*тонк|birqat|nazik\\s+qutu|thin\\s+retail|tek\\s+katman');
const NOT_PRODUCED_PALLET_RE = uRe('картонн\\p{L}*\\s+палет|karton\\s+palet|cardboard\\s+pallet');
const NOT_PRODUCED_ROLL_RE = uRe('бумаг\\p{L}*\\s+в\\s+рулон|бобин|продаёте\\s+бумаг|rulon\\s+kağız|paper\\s+roll|rulo\\s+kağıt');
const CABINET_RE = wordRe(
  'личн\\p{L}*\\s+кабинет|отслеживан\\p{L}*\\s+видео|видео\\s+производств|şəxsi\\s+kabinet|personal\\s+account|tracking\\s+video|müşteri\\s+paneli|customer\\s+portal',
  'portal'
);

const PIZZA_RE = uRe('пицц|pizza');
const THERMO_MEAT_RE = wordRe(
  'бройлер|мяс|рыб|замороз|холодильн|морозильн|термокороб|broyler|balıq|dondurul|soyuducu|meat|fish|frozen|broiler|thermo|et\\s+kutu|balık|donmuş|toyuq|tavuk',
  // «ət» (мясо) и «et» — только целым словом: иначе «Ətraflı məlumat» (подробности) уходит в термокоробки
  'ət|əti|ətin|ətlə|et|eti'
);
const FRUIT_RE = wordRe(
  'яблок|помидор|фрукт|овощ|экспорт|pomidor|meyvə|tərəvəz|ixrac|apple|tomato|fruit|vegetable|export|elma|domates|meyve|sebze|ihracat',
  // «alma» (яблоко) — целым словом или с падежными окончаниями; «almaq/almak» (купить) сюда не попадает
  'alma|almalar\\p{L}*|almanı|almaya|almanın|almadan'
);
const BOTTLE_RE = uRe('бутылк|вин[оа]|напитк|şüşə|şərab|içki|bottle|wine|beverage|şişe|şarap|içecek');
const SHOE_TEXTILE_RE = uRe('обув|текстил|одежд|ayaqqabı|tekstil|shoe|textile|ayakkabı');
const TILE_TECH_RE = uRe('техник|сантехник|кафел|плитк|стройматериал|texnika|kafel|metlax|appliance|tile|sanitary|seramik|fayans');

const PRICE_RE = wordRe('цен[аыуе]|скидк|endirim|güzəşt|discount|indirim|скольк\\p{L}*\\s+сто[ия]|прайс|стоимост|расч[ёе]т|qiymət|neçəyə|hesabla|price|pricing|quote|fiyat|ücret|teklif|ne\\s+kadar',
  'cost|costs|почём|почем'
);
const STOCK_RE = uRe('остатк|наличи[еи]|на\\s+склад|готовые\\s+короб|anbarda|mövcud|stock|inventory|in\\s+stock|stok');
const MOQ_RE = wordRe(
  'минимальн\\p{L}*\\s+(?:тираж|заказ|парти)|тираж|от\\s+скольки|minimum|min\\s+order|minimum\\s+sipariş|minimal\\s+tiraj',
  'moq'
);
const SAMPLE_RE = uRe('образец|пробн|sinajet|синаджет|nümunə|sample|prototype|numune');
const PRINT_RE = wordRe(
  'печат|логотип|штрихкод|дизайн|клише|высеч|çap|loqo|dizayn|klişe|print|logo|barcode|design|baskı|tasarım',
  'qr|нож|ножа|ножи'
);
const PAYMENT_RE = wordRe(
  'оплат|предоплат|валют|договор|контракт|безнал|ödəniş|müqavilə|payment|prepayment|contract|ödeme|sözleşme',
  'ндс|ədv|azn|manat|vat|kdv'
);
const DELIVERY_RE = wordRe(
  'доставк|доставля|поставля|самовывоз|отгрузк|палет|склад|çatdırılma|çatdırırsınız|özünü\\s+götürmə|palet|delivery|deliver|pickup|shipping|pallet|teslimat',
  'фура|фуры|фуру'
);
const LEADTIME_RE = uRe('срок|как\\s+быстро|сколько\\s+дней|недел|müddət|neçə\\s+gün|lead\\s+time|how\\s+long|teslim\\s+süresi');
const CONTACTS_RE = uRe('контакт|телефон|позвон|адрес|почт|email|e-mail|график|где\\s+(?:вы\\s+|у\\s+вас\\s+)?(?:находит|расположен)|как\\s+(?:до\\s+вас\\s+)?добраться|haradasınız|harada\\s+yerləşir|where\\s+are\\s+you|nerede|до\\s+(?:скольки|которого\\s+часа)|(?:во|со)\\s+скольк\\p{L}*\\s+(?:вы\\s+)?(?:работ|откр|закр)|часы\\s+работы|работаете\\s+(?:в|по)\\s+(?:суббот|воскрес|выходн)|əlaqə|ünvan|telefon|iş\\s+saat|contact|phone|address|hours|iletişim|adres');
const TECH_SPEC_RE = wordRe(
  'марк\\p{L}*\\s+картон|г\\/м|плотност|влагостойк|штабелир|сертификат|профил|сло[йяеё]|fefco|sıxlıq|nəmə\\s+davaml|sertifikat|moisture|stacking|certificate|dayanım',
  'ect|bct|iso|gsm|grade|nem'
);
// Неподтверждённые техданные: на них отвечает только технолог или менеджер.
const TECH_RED_RE = wordRe('г\\/м|плотност|влагостойк|штабелир|сертификат|марк\\p{L}*\\s+картон|sıxlıq|sertifikat|certificate|moisture|stacking|dayanım', 'ect|bct|iso|gsm');
const COMPANY_RE = wordRe('о\\s+компани|кто\\s+вы|расскажите\\s+о\\s+flazer|истори|завод|фабрик|şirkət\\s+haqqında|about\\s+(?:us|company|flazer)|şirket\\s+hakkında');
const CATALOG_RE = wordRe('каталог|продукци|ассортимент|какие\\s+коробк|что\\s+производ|məhsul|kataloq|products|catalog|ürün|katalog');

/**
 * Намерение посетителя по баллам, а не по первому совпадению (CODE_REVIEW H3).
 * Вес отражает важность: запреты («красные» темы и то, что не производим) важнее всего,
 * конкретный вопрос (цена, образец, оплата…) важнее отрасли, шутка и каталог — слабее всех.
 * При равенстве побеждает интент, стоящий выше в списке.
 */
const INTENTS = [
  { name: 'cabinet', re: CABINET_RE, weight: 5 },
  { name: 'notCake', re: NOT_PRODUCED_CAKE_RE, weight: 5 },
  { name: 'notThin', re: NOT_PRODUCED_THIN_RE, weight: 5 },
  { name: 'notPallet', re: NOT_PRODUCED_PALLET_RE, weight: 5 },
  { name: 'notRoll', re: NOT_PRODUCED_ROLL_RE, weight: 5 },
  { name: 'offtopic', re: OFFTOPIC_RE, weight: 3 },
  { name: 'pizza', re: PIZZA_RE, weight: 3 },
  { name: 'price', re: PRICE_RE, weight: 2.5 },
  { name: 'stock', re: STOCK_RE, weight: 2.5 },
  { name: 'moqSample', re: MOQ_RE, weight: 2.5 },
  { name: 'sample', re: SAMPLE_RE, weight: 2.5 },
  { name: 'payment', re: PAYMENT_RE, weight: 2 },
  { name: 'delivery', re: DELIVERY_RE, weight: 2 },
  { name: 'leadtime', re: LEADTIME_RE, weight: 2 },
  { name: 'tech', re: TECH_SPEC_RE, weight: 2 },
  { name: 'contacts', re: CONTACTS_RE, weight: 2 },
  { name: 'print', re: PRINT_RE, weight: 2 },
  { name: 'company', re: COMPANY_RE, weight: 1.5 },
  { name: 'fruit', re: FRUIT_RE, weight: 1.5 },
  { name: 'thermo', re: THERMO_MEAT_RE, weight: 1.5 },
  { name: 'bottle', re: BOTTLE_RE, weight: 1.5 },
  { name: 'shoe', re: SHOE_TEXTILE_RE, weight: 1.5 },
  { name: 'tile', re: TILE_TECH_RE, weight: 1.5 },
  { name: 'doubt', re: DOUBT_RE, weight: 1 },
  { name: 'joke', re: JOKE_RE, weight: 1 },
  { name: 'catalog', re: CATALOG_RE, weight: 0.5 },
];

const countMatches = (re, text) => (String(text).match(new RegExp(re.source, 'giu')) || []).length;

/**
 * @returns {{intent: string|null, scores: Record<string, number>}}
 *   intent — одно из: cabinet, notCake, notThin, notPallet, notRoll, offtopic, moqQty, pizza, fefco,
 *   price, moqSample, print, payment, delivery, tech, contacts, company, fruit, thermo, industry, doubt, joke, catalog.
 */
export function classifyIntent(text, { quantity = null, fefco = '' } = {}) {
  const scores = {};
  // «İş saatları»: заглавная İ не равна i даже при поиске без учёта регистра.
  text = String(text).replace(/İ/g, 'i');
  for (const { name, re, weight } of INTENTS) {
    const hits = countMatches(re, text);
    if (hits) scores[name] = weight + 0.25 * Math.min(hits - 1, 3);
  }
  // Конкретный тираж меньше минимального — честный отказ по MOQ важнее общих тем.
  if (quantity !== null && quantity > 0 && quantity < SALES_FACTS.minOrderQuantity) scores.moqQty = 4;
  if (fefco) scores.fefco = 3;

  const order = ['moqQty', 'fefco', ...INTENTS.map((i) => i.name)];
  let best = null;
  for (const name of order) {
    if (scores[name] !== undefined && (best === null || scores[name] > scores[best])) best = name;
  }
  // Сводим близкие интенты к веткам ответа.
  const alias = { stock: 'price', sample: 'moqSample', leadtime: 'delivery', bottle: 'industry', shoe: 'industry', tile: 'industry' };
  return { intent: best ? alias[best] || best : null, scores };
}

export function extractEmail(text) {
  const m = String(text || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return m ? m[0] : '';
}

/**
 * Телефон: только реальный формат номера (CODE_REVIEW H2). Размеры «400 300 200» и тиражи
 * «50 000 000» номером не считаются: нужен «+», либо начало с 0 / 994 и 9–12 цифр.
 */
export function extractPhone(text) {
  const candidates = String(text || '').match(/\+?\d[\d\s().-]{7,18}\d/g) || [];
  for (const raw of candidates) {
    const trimmed = raw.trim();
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 9 || digits.length > 13) continue;
    if (trimmed.startsWith('+') || /^(0|994)\d{8,}$/.test(digits)) return trimmed;
  }
  return '';
}

function extractQuantity(text) {
  const s = String(text || '');
  // Match "20 тыс", "50 000", "500 коробок", "100k", etc.
  // «min/bin» = тысяча (az/tr) — только рядом со словом про коробки/штуки: «15 min» — это минуты (CODE_REVIEW H3)
  const kMatch =
    s.match(/(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(?:тыс\.?|тысяч\p{L}*|k)(?![\p{L}\p{N}])/iu) ||
    s.match(/(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(?:min|bin)\s+(?:qutu|kutu|ədəd|adet|pcs|box)/iu);
  if (kMatch) {
    const num = Number(kMatch[1].replace(',', '.'));
    if (Number.isFinite(num)) return Math.round(num * 1000);
  }
  const mMatch = s.match(/(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(?:млн|mln|milyon|million)(?![\p{L}\p{N}])/iu);
  if (mMatch) {
    const num = Number(mMatch[1].replace(',', '.'));
    if (Number.isFinite(num)) return Math.round(num * 1_000_000);
  }
  const qtyMatch = s.match(
    /(?<![\p{L}\p{N}])(\d{1,3}(?:[\s,]\d{3})+|\d{2,7})\s*(?:шт\.?|штук\p{L}*|короб\p{L}*|qutu\p{L}*|ədəd|box(?:es)?|pcs|kutu\p{L}*|adet)/iu
  );
  if (qtyMatch) {
    const num = Number(qtyMatch[1].replace(/[\s,]/g, ''));
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function extractDimensions(text) {
  const m = String(text || '').match(/\b(\d{2,4}\s*[xх×*]\s*\d{2,4}(?:\s*[xх×*]\s*\d{2,4})?(?:\s*(?:мм|см|mm|cm))?)\b/i);
  return m ? m[1].trim() : '';
}

/**
 * Код FEFCO: только после слова «FEFCO» или как 4-значный код каталога с нулём впереди (0201, 0427).
 * «Высота 250 мм» и «406 штук» кодами не считаются (CODE_REVIEW H3).
 */
export function extractFefco(text) {
  const s = String(text || '');
  const named = s.match(/fefco\s*[-#№:]?\s*(\d{3,4})(?![\p{N}])/iu);
  if (named) return named[1];
  const bare = s.match(/(?<![\p{L}\p{N}])(0[2-9]\d\d)(?![\p{N}])(?!\s*(?:мм|см|mm|cm|шт|штук|ədəd|adet|qutu|kutu))/iu);
  return bare ? bare[1] : '';
}

function countPriorPlayful(history = []) {
  let count = 0;
  for (const m of history) {
    if (m?.role === 'assistant' && (m?.emotion === 'playful' || /ха-?ха|ha-?ha/i.test(String(m?.content || '')))) {
      count++;
    }
  }
  return count;
}

/** Темы, где точные данные даёт только менеджер: в ответе обязательно есть его контакты. */
const NEEDS_MANAGER = {
  ru: (c) => `Точные данные подтвердит менеджер: ${c.officePhone}, ${c.salesEmail}.`,
  az: (c) => `Dəqiq məlumatı menecer təsdiqləyir: ${c.officePhone}, ${c.salesEmail}.`,
  en: (c) => `Our manager will confirm the exact details: ${c.officePhone}, ${c.salesEmail}.`,
  tr: (c) => `Kesin bilgiyi yöneticimiz onaylar: ${c.officePhone}, ${c.salesEmail}.`,
};

// Когда основана и когда запущена: сайт (2018) и проверенные факты (2022) отвечают на разные вопросы — называем оба.
const YEAR_RE = /(?:год[ау]?|когда|давно|when|year|il(?:də|dən)?|yıl\p{L}*|nə\s+vaxt|ne\s+zaman)(?![\p{L}])/iu;
const FOUNDED_RE = /основан|созда[нл]|запу[щс]|заработ|начал\p{L}*\s+(?:работ|производ)|открыл|yaradıl|qurul|fəaliyyətə|işə\s+düş|başla|founded|established|launch|started|kurul|faaliyete/iu;
const FOUNDED = {
  ru: 'Компания FLAZER основана в 2018 году: тогда началось строительство фабрики. Производство запущено в 2022 году.',
  az: 'FLAZER 2018-ci ildə yaradılıb: həmin vaxt fabrikin tikintisinə başlanılıb. İstehsal 2022-ci ildə işə düşüb.',
  en: 'FLAZER was founded in 2018, when construction of the plant began. Production was launched in 2022.',
  tr: 'FLAZER 2018 yılında kuruldu; fabrikanın inşaatı o yıl başladı. Üretim 2022 yılında başladı.',
};

// «Куда доставляете?» — сначала география, потом условия отгрузки.
const WHERE_TO_RE = /куда|в\s+каки[ех]\s+(?:стран|город|регион)|географи|регион|hara(?:ya|lara)?(?![\p{L}])|hansı\s+(?:ölkə|şəhər|bölgə)|where|which\s+(?:countr|region|cit)|nereye|hangi\s+(?:ülke|şehir)/iu;
const MARKETS = {
  ru: 'Мы поставляем продукцию во все регионы Азербайджана, а также в Грузию и страны СНГ.',
  az: 'Məhsullarımızı Azərbaycanın bütün bölgələrinə, həmçinin Gürcüstana və MDB ölkələrinə təchiz edirik.',
  en: 'We supply all regions of Azerbaijan, as well as Georgia and the CIS countries.',
  tr: "Azerbaycan'ın tüm bölgelerine, ayrıca Gürcistan ve BDT ülkelerine tedarik yapıyoruz.",
};

// Покупатель описывает заказ, а не спрашивает о факте: цитата с сайта здесь не нужна.
const BUYING_RE = /куп(?:ить|лю|им)|заказать|нужн[ыао]|требу[ею]тся|интересу[ею]т|almaq\s+istə|lazımdır|sifariş\s+etmək|(?:want|need|like)\s+to\s+(?:buy|order)|we\s+need|i\s+need|almak\s+isti|lazım|ihtiyac/iu;

// Вопрос, на который нет ни шаблона, ни предложения на сайте: честно говорим об этом, а не рекламируем коробки.
const QUESTION_RE = /\?|(?<!\p{L})(?:кто|что|как|какой|какая|какие|сколько|где|когда|почему|можно|есть\s+ли|kim|nə|necə|neçə|hansı|harada|who|what|how|when|where|why|can|do\s+you|ne|nasıl|kaç|hangi)(?!\p{L})/iu;
const PRODUCT_RE = /короб|картон|упаков|тар[аыу]|лот[ок]|производит|дела(?:ете|ют)|выпуска|qutu|karton|qablaşdırma|istehsal|box|packag|cardboard|board|produce|make|kutu|ambalaj|mukavva|üret/iu;
const UNKNOWN = {
  ru: 'Точного ответа на этот вопрос у меня нет, а гадать не буду.',
  az: 'Bu suala dəqiq cavabım yoxdur, təxmini məlumat vermək istəmirəm.',
  en: "I don't have a verified answer to this question, so I won't guess.",
  tr: 'Bu sorunun kesin cevabı bende yok, tahminde bulunmak istemem.',
};

// Ни слова об упаковке или компании: скорее всего, посторонняя тема, но может быть и вопрос к офису («можно на экскурсию?»).
const COMMAND_RE = /(?<!\p{L})(?:расскажи|напиши|сочини|придумай|посоветуй|порекомендуй|реши|спой|переведи|посчитай|danış|yaz|tövsiyə|tərcümə|tell|write|recommend|translate|sing|solve|anlat|öner|çevir)\p{L}*/iu;
const OUTSIDE = {
  ru: (c) => `Я отвечаю только об упаковке и гофрокартоне FLAZER. Если подбираете упаковку, напишите, для какого товара. Если вопрос к самой компании, позвоните в офис: ${c.officePhone}.`,
  az: (c) => `Mən yalnız FLAZER qablaşdırması və büzməli karton haqqında cavab verirəm. Qablaşdırma seçirsinizsə, hansı məhsul üçün olduğunu yazın. Sualınız şirkətə aiddirsə, ofisə zəng edin: ${c.officePhone}.`,
  en: (c) => `I only answer questions about FLAZER packaging and corrugated cardboard. If you are choosing packaging, tell me what product it is for. If your question is for the company itself, please call the office: ${c.officePhone}.`,
  tr: (c) => `Yalnızca FLAZER ambalajı ve oluklu mukavva hakkında yanıt veriyorum. Ambalaj seçiyorsanız hangi ürün için olduğunu yazın. Sorunuz şirketle ilgiliyse ofisi arayın: ${c.officePhone}.`,
};

function formatCatalogSnippet(hits = [], lang = 'ru') {
  if (!hits.length) return '';
  const top = hits.filter((h, i) => hits.findIndex((x) => x.page.url === h.page.url) === i).slice(0, 2);
  const links = top.map((h) => `[${h.page.h1 || h.page.title}](${h.page.url})`).join(', ');
  if (lang === 'az') return `Saytımızda uyğun bölmələr: ${links}.`;
  if (lang === 'en') return `Relevant pages on our site: ${links}.`;
  if (lang === 'tr') return `Web sitemizdeki ilgili sayfalar: ${links}.`;
  return `На сайте можно посмотреть: ${links}.`;
}

function getDefaultChips(lang) {
  const map = {
    ru: [
      { label: 'Коробки для фруктов / экспорта', q: 'Нужны коробки для яблок на экспорт' },
      { label: 'Минимальный тираж и образец', q: 'Какой минимальный тираж и можно ли получить образец?' },
      { label: 'Печать и дизайн', q: 'Делаете ли печать логотипа и разработку конструкции?' },
      { label: 'Оформить заявку на расчёт', q: 'Хочу оформить заявку на расчёт упаковки' },
    ],
    az: [
      { label: 'İxrac üçün meyvə qutuları', q: 'İxrac üçün alma qutuları lazımdır' },
      { label: 'Minimum tiraj və nümunə', q: 'Minimum tiraj nə qədərdir və pulsuz nümunə mümkündürmü?' },
      { label: 'Çap və dizayn', q: 'Loqo çapı və konstruksiya hazırlanması varmı?' },
      { label: 'Qiymət sorğusu yarat', q: 'Qablaşdırma hesablanması üçün müraciət göndərmək istəyirəm' },
    ],
    en: [
      { label: 'Export fruit boxes', q: 'We need corrugated boxes for exporting apples' },
      { label: 'MOQ & free sample', q: 'What is the minimum order quantity and can we get a sample?' },
      { label: 'Printing & custom design', q: 'Do you offer logo printing and custom box engineering?' },
      { label: 'Request a quote', q: 'I want to submit a packaging quote request' },
    ],
    tr: [
      { label: 'İhracat meyve kutuları', q: 'İhracat için elma kutuları arıyoruz' },
      { label: 'Minimum sipariş ve numune', q: 'Minimum sipariş adedi nedir, ücretsiz numune alabilir miyiz?' },
      { label: 'Baskı ve tasarım', q: 'Logo baskısı ve özel kutu tasarımı yapıyor musunuz?' },
      { label: 'Teklif talebi oluştur', q: 'Ambalaj fiyat teklifi için talep oluşturmak istiyorum' },
    ],
  };
  return map[lang] || map.ru;
}

/**
 * Генерирует структурированный, эмоционально уместный ответ AI Sales Manager.
 */
/** Заявку создать не удалось: неверный контакт или лимит (CODE_REVIEW H2). */
function leadFailureReply(code, lang, contacts) {
  const invalid = code === 'lead_contact_invalid' || code === 'lead_contact_required';
  if (lang === 'az') {
    return invalid
      ? `Bu nömrəni tanıya bilmədim. Telefonu +994 50 123 45 67 formatında və ya e-mail ünvanınızı yazın. Ofis: ${contacts.officePhone}, ${contacts.salesEmail}.`
      : `Müraciətinizi indi qəbul edə bilmirəm. Zəhmət olmasa, menecerlə birbaşa əlaqə saxlayın: ${contacts.officePhone}, ${contacts.salesEmail}.`;
  }
  if (lang === 'en') {
    return invalid
      ? `I couldn't recognise that number. Please write your phone as +994 50 123 45 67 or leave an email. Office: ${contacts.officePhone}, ${contacts.salesEmail}.`
      : `I can't accept another request right now. Please contact our manager directly: ${contacts.officePhone}, ${contacts.salesEmail}.`;
  }
  if (lang === 'tr') {
    return invalid
      ? `Bu numarayı tanıyamadım. Lütfen telefonunuzu +994 50 123 45 67 biçiminde veya e-posta adresinizi yazın. Ofis: ${contacts.officePhone}, ${contacts.salesEmail}.`
      : `Şu anda yeni bir talep alamıyorum. Lütfen yöneticimizle doğrudan iletişime geçin: ${contacts.officePhone}, ${contacts.salesEmail}.`;
  }
  return invalid
    ? `Не получилось распознать номер. Напишите телефон в формате +994 50 123 45 67 или оставьте email. Офис: ${contacts.officePhone}, ${contacts.salesEmail}.`
    : `Сейчас не могу принять ещё одну заявку. Пожалуйста, свяжитесь с менеджером напрямую: ${contacts.officePhone}, ${contacts.salesEmail}.`;
}

/** Повтор: с этим контактом заявка уже есть за последние сутки. */
function leadDuplicateReply(leadId, lang, contacts) {
  if (lang === 'az') return `Bu əlaqə ilə müraciətiniz artıq qeydə alınıb: **${leadId}**. Menecer sizinlə əlaqə saxlayacaq; təcili sual üçün: ${contacts.officePhone}.`;
  if (lang === 'en') return `Your request with these contacts is already registered: **${leadId}**. Our manager will get back to you; for urgent questions: ${contacts.officePhone}.`;
  if (lang === 'tr') return `Bu iletişim bilgileriyle talebiniz zaten kayıtlı: **${leadId}**. Yöneticimiz size dönecek; acil sorular için: ${contacts.officePhone}.`;
  return `Заявка с этими контактами уже есть: **${leadId}**. Менеджер свяжется с вами; по срочным вопросам: ${contacts.officePhone}.`;
}

export async function generateSalesReply({
  message,
  history = [],
  preferredLang = 'auto',
  defaultLang = 'ru',
  kb = null,
  leadStore = null,
  ttsModel = 'eleven_multilingual_v2',
} = {}) {
  const text = String(message || '').trim();
  // CODE_REVIEW M1: история — только проверенные элементы {role, content:string}.
  history = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000), ...(m.emotion ? { emotion: String(m.emotion) } : {}) }));
  const lang = detectLanguage(text, preferredLang, defaultLang);
  const contacts = VERIFIED_COMPANY_CONTACTS;
  const addr = contacts.address[lang] || contacts.address.ru;
  const hours = contacts.workingHours[lang] || contacts.workingHours.ru;

  // Retrieve relevant pages from crawled site knowledge base
  const ragHits = kb ? kb.retrieve(text, lang, { topK: 4 }) : [];
  const sources = ragHits.slice(0, 4).map(({ page }) => ({
    title: page.h1 || page.title,
    url: page.url,
    lang: page.lang,
  }));

  const quantity = extractQuantity(text);
  const dimensions = extractDimensions(text);
  const fefco = extractFefco(text);
  const phone = extractPhone(text);
  const email = extractEmail(text);

  let emotion = 'warm';
  let reply = '';
  let leadCard = null;
  let followUpChips = getDefaultChips(lang);
  const { intent, scores } = classifyIntent(text, { quantity, fefco });

  // Факт прямо с сайта вместо общего ответа о продукции. Цены, техданные и «не производим» остаются за шаблонами ниже.
  const siteFact =
    kb && [null, 'catalog', 'company', 'fefco', 'thermo'].includes(intent) && !scores.price && !scores.stock && !BUYING_RE.test(text)
      ? findSiteAnswer(text, kb, lang)
      : null;

  // 1. Complaint / Defect — ALWAYS empathetic, calm, zero jokes! (TZ Section 06)
  if (isComplaint(text)) {
    emotion = 'empathetic';
    if (lang === 'az') {
      reply = `Narahatlığınızı başa düşürəm — gəlin bu məsələni dərhal həll edək. İstehsal qüsuru təsdiqləndikdə məhsul fabrikdə yoxlanılır və yenisi ilə əvəz olunur. Sifariş nömrənizi və əlaqə telefonunuzu yazın, dərhal menecerə yönləndirim (ofis: ${contacts.officePhone}, ${contacts.salesEmail}).`;
    } else if (lang === 'en') {
      reply = `I completely understand your concern — let's resolve this right away. If a manufacturing defect is confirmed, the batch is inspected at the factory and replaced with new packaging. Please share your order number and phone so I can escalate it immediately, or reach our office at ${contacts.officePhone} (${contacts.salesEmail}).`;
    } else if (lang === 'tr') {
      reply = `Endişenizi tamamen anlıyorum, hemen ilgilenelim. Üretim hatası doğrulandığında ürünler fabrikamızda incelenir ve yenisiyle değiştirilir. Lütfen sipariş numaranızı ve telefonunuzu paylaşın, hemen satış yöneticimize iletelim (ofis: ${contacts.officePhone}, ${contacts.salesEmail}).`;
    } else {
      reply = `Понимаю ваше беспокойство — давайте сразу разберёмся и решим вопрос. При подтверждённом производственном браке товар проверяется на фабрике и заменяется новым (условия фиксируются по договору). Назовите, пожалуйста, номер заказа и контактный телефон, или свяжитесь напрямую с офисом: ${contacts.officePhone}, ${contacts.salesEmail}.`;
    }
  }
  // 2. Client provided phone/email to submit a lead -> Create real Order Lead Card (Section 12C)
  else if ((phone || email) && leadStore) {
    const contextText = [...history.filter((m) => m.role === 'user').slice(-4).map((m) => m.content), text].join(' | ');
    const ctxQty = quantity ?? extractQuantity(contextText);
    const ctxDim = dimensions || extractDimensions(contextText);
    const ctxFefco = fefco || extractFefco(contextText);

    let leadError = null;
    try {
      leadCard = await leadStore.create(
        {
          lang,
          phone,
          email,
          purpose: contextText.slice(0, 240),
          construction: ctxFefco ? `FEFCO ${ctxFefco}` : '',
          dimensions: ctxDim,
          quantity: ctxQty,
          summary: contextText.slice(0, 600),
        },
        // history здесь — сообщения из базы сервера, не из браузера (CODE_REVIEW H2)
        { source: 'chat', transcript: [...history.slice(-8), { role: 'user', content: text }] }
      );
    } catch (err) {
      leadError = err?.code || 'lead_failed';
      leadCard = null;
    }

    emotion = leadCard ? 'excited' : 'warm';
    const warnText =
      leadCard?.warnings?.length > 0 && !leadCard.duplicate
        ? lang === 'az'
          ? ` Qeyd: minimum istehsal tirajı 20 000 qutudur, amma SINajet-də pulsuz nümunə hazırlaya bilərik.`
          : lang === 'en'
            ? ` Note: our production MOQ is 20,000 boxes, and we can also prepare a free SINajet sample.`
            : lang === 'tr'
              ? ` Not: minimum üretim adedimiz 20.000 kutudur; ayrıca SINajet ile ücretsiz numune hazırlayabiliriz.`
              : ` Уточню: минимальный тираж производства — 20 000 коробок, но на SINajet можем сделать бесплатный пробный образец.`
        : '';

    if (!leadCard) {
      reply = leadFailureReply(leadError, lang, contacts);
    } else if (leadCard.duplicate) {
      reply = leadDuplicateReply(leadCard.leadId, lang, contacts);
    } else if (lang === 'az') {
      reply = `Əla! Sizin üçün **${leadCard.leadId}** nömrəli müraciət kartını yaratdım və bütün detallarla satış menecerinə yönləndirdim.${warnText} Fərdi hesablamalar 3 iş gününə qədər hazırlanır; təcili sual üçün ofis: ${contacts.officePhone}, ${contacts.salesEmail}.`;
    } else if (lang === 'en') {
      reply = `Awesome! I've created your request card **${leadCard.leadId}** and attached our full conversation so you won't need to repeat anything.${warnText} Custom quotes are prepared within 3 business days; you can also reach us directly at ${contacts.officePhone} or ${contacts.salesEmail}.`;
    } else if (lang === 'tr') {
      reply = `Harika! Tüm detaylarla birlikte **${leadCard.leadId}** numaralı talep kartınızı oluşturdum — bilgilerinizi tekrar etmenize gerek kalmayacak.${warnText} Özel teklifler en geç 3 iş günü içinde hazırlanır; doğrudan iletişim: ${contacts.officePhone}, ${contacts.salesEmail}.`;
    } else {
      reply = `Супер! Я оформил заявку **${leadCard.leadId}** и прикрепил всю нашу переписку, чтобы вам не пришлось повторять данные менеджеру.${warnText} Расчёт индивидуального заказа занимает до 3 рабочих дней; для быстрой связи: ${contacts.officePhone}, ${contacts.salesEmail}.`;
    }
  }
  // 3. Greeting (do not repeat greeting if already greeted)
  else if (GREETING_RE.test(text)) {
    const alreadyGreeted = history.some((m) => m?.role === 'assistant');
    emotion = 'warm';
    if (alreadyGreeted) {
      if (lang === 'az') reply = 'Əla, davam edək! Hansı məhsul üçün qablaşdırma seçmək istəyirsiniz?';
      else if (lang === 'en') reply = "Great, I'm right here! What product are we finding packaging for today?";
      else if (lang === 'tr') reply = 'Harika, buradayım! Bugün hangi ürün için ambalaj seçelim?';
      else reply = 'Отлично, я на связи! Для какого товара будем подбирать упаковку?';
    } else {
      reply = LANGUAGE_VOICE_PRESETS[lang]?.firstMessage || LANGUAGE_VOICE_PRESETS.ru.firstMessage;
    }
  }
  // 4. Farewell
  else if (FAREWELL_RE.test(text) && text.length < 90) {
    emotion = 'warm';
    if (lang === 'az') reply = 'Çox sağ olun! İşlərinizdə uğurlar arzulayıram — istənilən vaxt yenidən müraciət edə bilərsiniz!';
    else if (lang === 'en') reply = 'Thank you so much! Wishing you great success — feel free to reach out anytime!';
    else if (lang === 'tr') reply = 'Çok teşekkürler! İşlerinizde başarılar dilerim — ne zaman isterseniz buradayım!';
    else reply = 'Большое спасибо! Успехов вам и будем рады видеть вас снова в FLAZER!';
  }
  // 5. Client joke — playful max 1x per dialogue (TZ Section 06)
  else if (intent === 'joke') {
    const usedPlayful = countPriorPlayful(history) >= 1;
    emotion = usedPlayful ? 'warm' : 'playful';
    if (lang === 'az') {
      reply = usedPlayful
        ? 'Çox yaxşı dediniz! Bizim 3 və 5 qatlı büzməli qutularımız həqiqətən möhkəmdir. Hansı məhsul üçün qutu axtarırsınız?'
        : 'Ha-ha, çox yerində dediniz! Bizim qutularımız isə bundan da möhkəmdir. Gəlin məhsulunuz üçün ideal ölçünü seçək — nə qablaşdıracaqsınız?';
    } else if (lang === 'en') {
      reply = usedPlayful
        ? 'Good one! Our 3- and 5-ply corrugated boxes are built just as tough. What are you looking to package today?'
        : 'Haha, spot on! Good thing our corrugated boxes are even tougher. What product can I help you pack today?';
    } else if (lang === 'tr') {
      reply = usedPlayful
        ? 'Çok iyiydi! Bizim 3 ve 5 katlı oluklu kutularımız da bir o kadar sağlam. Hangi ürün için kutu bakalım?'
        : 'Ha-ha, tam isabet! Bizim oluklu kutularımız bundan da sağlam. Hangi ürününüz için ambalaj seçelim?';
    } else {
      reply = usedPlayful
        ? 'Отлично подмечено! Наши трёх- и пятислойные коробки тоже держат удар. Для какого товара подберём упаковку?'
        : 'Ха-ха, точно подмечено! Наши коробки из гофрокартона ещё прочнее. Расскажите, что вы планируете упаковывать?';
    }
  }
  // 6. Off-topic — polite redirect to FLAZER packaging (TZ Section 05)
  else if (intent === 'offtopic') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Mən FLAZER məhsulları, büzməli karton və qablaşdırma sifarişləri üzrə kömək edirəm. Bu istiqamətdə hansı qutu və ya xidmət sizi maraqlandırır?';
    } else if (lang === 'en') {
      reply = 'I specialize in FLAZER corrugated cardboard, packaging, and orders. What packaging solution can I help you with today?';
    } else if (lang === 'tr') {
      reply = 'Ben FLAZER oluklu mukavva, kutu ve ambalaj siparişleri konusunda yardımcı oluyorum. Bu alanda size nasıl destek olabilirim?';
    } else {
      reply = 'Я помогаю с продукцией FLAZER, гофрокартоном и заказами упаковки. Что именно вас интересует в этом направлении?';
    }
  }
  // 7. Personal cabinet / video tracking (NOT launched yet — red guardrail!)
  else if (intent === 'cabinet') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = `Şəxsi kabinet və istehsalın video-izlənməsi hazırda hazırlanma mərhələsindədir, hələ aktiv deyil. Amma sifariş və məsləhət üçün 24/7 buradayam — hansı qablaşdırmanı hesablayaq?`;
    } else if (lang === 'en') {
      reply = `Our client portal and production video tracking are still in development and not live yet. In the meantime, I'm here 24/7 to help prepare your order request — what packaging do you need?`;
    } else if (lang === 'tr') {
      reply = `Müşteri paneli ve üretim video takibi şu anda geliştirme aşamasında, henüz aktif değil. Ancak sipariş ve bilgi için 7/24 buradayım — hangi ambalajla ilgileniyorsunuz?`;
    } else {
      reply = `Личный кабинет и видеоотслеживание производства сейчас в разработке и пока не запущены. Зато я доступен 24/7 и помогу сразу подготовить заявку для менеджера — какую упаковку вы ищете?`;
    }
  }
  else if ((intent === null || intent === 'company' || intent === 'catalog') && YEAR_RE.test(text) && FOUNDED_RE.test(text)) {
    reply = FOUNDED[lang] || FOUNDED.ru;
  } else if (siteFact) {
    reply = siteFact.reply;
    sources.splice(0, sources.length, { title: siteFact.page.h1 || siteFact.page.title, url: siteFact.page.url, lang: siteFact.page.lang });
  }
  else if (kb && intent === null && (QUESTION_RE.test(text) || COMMAND_RE.test(text)) && !DOMAIN.test(text) && !PRODUCT_RE.test(text) && !BUYING_RE.test(text)) {
    emotion = 'neutral';
    reply = (OUTSIDE[lang] || OUTSIDE.ru)(contacts);
  } else if (kb && intent === null && QUESTION_RE.test(text) && !PRODUCT_RE.test(text) && !BUYING_RE.test(text)) {
    emotion = 'neutral';
    reply = `${UNKNOWN[lang] || UNKNOWN.ru} ${(NEEDS_MANAGER[lang] || NEEDS_MANAGER.ru)(contacts)}`;
  }
  // 8. Not produced now: cake boxes, thin retail boxes, cardboard pallets, paper rolls
  else if (intent === 'notCake') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = 'Tort və qənnadı qutuları gələcək planlarımızdadır, hazırda istehsal olunmur. Əvəzində 3 və 5 qatlı büzməli nəqliyyat qutuları və özüyığılan konstruksiyalar hazırlayırıq — belə qablaşdırma lazımdırmı?';
    } else if (lang === 'en') {
      reply = 'Cake and pastry boxes are in our future plans and not currently manufactured. We specialize in 3- and 5-ply corrugated boxes and transport packaging — would you like to explore those?';
    } else if (lang === 'tr') {
      reply = 'Pasta ve pastane kutuları gelecek planlarımızda yer alıyor, şu an üretilmiyor. Bunun yerine 3 ve 5 katlı oluklu nakliye ve kesimli kutular üretiyoruz — bu yönde bir ihtiyacınız var mı?';
    } else {
      reply = 'Коробки для тортов и кондитерских изделий пока в планах на будущее, сейчас мы их не выпускаем. Зато делаем прочную 3- и 5-слойную гофроупаковку, транспортные и самосборные коробки — подсказать по ним?';
    }
  } else if (intent === 'notThin') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Nazik birqatlı pərakəndə qutular istehsal etmirik — biz 3 və 5 qatlı büzməli karton və xarici nəqliyyat qablaşdırması istehsal edirik. Xarici daşıma qutuları sizə uyğundurmu?';
    } else if (lang === 'en') {
      reply = 'We do not manufacture thin single-layer retail cartons — we produce 3- and 5-ply corrugated cardboard and outer transport packaging. Would outer corrugated shipping boxes fit your need?';
    } else if (lang === 'tr') {
      reply = 'İnce tek katmanlı perakende kutuları üretmiyoruz — 3 ve 5 katlı oluklu mukavva ve dış taşıma kolileri üretiyoruz. Dış nakliye kolileri işinizi görür mü?';
    } else {
      reply = 'Тонкие однослойные розничные коробочки мы не производим — наш профиль это 3- и 5-слойный гофрокартон и транспортная гофроупаковка. Подойдёт ли внешняя транспортная коробка?';
    }
  } else if (intent === 'notPallet') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Karton paletlər təklif etmirik, amma hazır sifarişləri standart paletlərdə komplektləşdiririk. Büzməli karton vərəqlər və ya qutular üzrə kömək edə bilərəmmi?';
    } else if (lang === 'en') {
      reply = 'We do not offer cardboard pallets, though finished orders are packed on standard pallets for pickup. Can I help you with corrugated sheets or boxes instead?';
    } else if (lang === 'tr') {
      reply = 'Karton palet üretmiyoruz, ancak hazır siparişleri standart paletlerde teslim ediyoruz. Oluklu levha veya kutu konusunda yardımcı olabilir miyim?';
    } else {
      reply = 'Картонные палеты мы не предлагаем, но готовую упаковку отгружаем аккуратно на стандартных палетах. Подсказать по гофролистам или коробкам?';
    }
  } else if (intent === 'notRoll') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Fabrikimiz öz kağızını istehsal etmir və rulon kağız satmır — biz 3 və 5 qatlı büzməli karton vərəqləri və hazır qutular istehsal edirik. Vərəq və ya qutu maraqlandırırmı?';
    } else if (lang === 'en') {
      reply = 'Our factory does not produce paper or sell paper in rolls — we manufacture 3- and 5-ply corrugated sheets and custom boxes. Would corrugated sheets or boxes work for you?';
    } else if (lang === 'tr') {
      reply = 'Fabrikamız kendi kağıdını üretmiyor ve rulo kağıt satışı yapmıyor — 3 ve 5 katlı oluklu mukavva levha ve kutu üretiyoruz. Levha veya kutu için yardımcı olabilir miyim?';
    } else {
      reply = 'Фабрика не производит собственную бумагу и не продаёт бумагу в рулонах — мы выпускаем 3- и 5-слойный гофрокартон в листах и готовую гофроупаковку. Вас интересуют листы или коробки?';
    }
  }
  // 9. MOQ check when user gives a concrete quantity < 20,000
  else if (intent === 'moqQty') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = `Bizdə minimum istehsal tirajı 20 000 qutudur, ona görə ${quantity.toLocaleString('ru-RU')} ədədlik sifariş qəbul edə bilmirik. İstəsəniz, böyük partiyadan əvvəl SINajet-də pulsuz sınaq nümunəsi hazırlaya bilərik — 20 000 və daha yuxarı tiraj planlaşdırırsınızmı?`;
    } else if (lang === 'en') {
      reply = `Our minimum production run is 20,000 boxes, so we cannot accept an order of ${quantity.toLocaleString('en-US')} pieces. As an exception before a full run, we can make a free trial sample on our SINajet plotter — are you planning a batch of 20,000+?`;
    } else if (lang === 'tr') {
      reply = `Minimum üretim tirajımız 20.000 kutudur, bu nedenle ${quantity.toLocaleString('tr-TR')} adetlik sipariş alamıyoruz. Ancak büyük parti öncesinde SINajet ile ücretsiz numune hazırlayabiliriz — 20.000 ve üzeri bir adet planlıyor musunuz?`;
    } else {
      reply = `Минимальный тираж на производстве — 20 000 коробок, поэтому партию на ${quantity.toLocaleString('ru-RU')} штук мы не сможем взять в работу. Зато перед крупным заказом делаем бесплатный пробный образец на SINajet — планируете выход на тираж от 20 000?`;
    }
  }
  // 10. Pizza boxes — note food-contact confirmation requirement! (Item 46)
  else if (intent === 'pizza') {
    emotion = 'excited';
    const catNote = formatCatalogSnippet(ragHits, lang);
    if (lang === 'az') {
      reply = `Pizza qutuları texniki cəhətdən mümkündür, lakin qida ilə birbaşa təmas üçün uyğunluq sənədlərini texnoloqla əvvəlcədən təsdiqləmək lazımdır. ${catNote} Hansı ölçü və tiraj (20 000-dən) planlaşdırırsınız?`;
    } else if (lang === 'en') {
      reply = `Pizza boxes are technically possible, though food-contact compliance must be confirmed by our technologist before quoting for direct food contact. ${catNote} What box dimensions and quantity (from 20,000) are you considering?`;
    } else if (lang === 'tr') {
      reply = `Pizza kutuları teknik olarak üretilebilir, ancak gıdayla doğrudan temas için uygunluk belgelerinin önceden teyit edilmesi gerekir. ${catNote} Hangi ölçüler ve kaç adet (en az 20.000) düşünüyorsunuz?`;
    } else {
      reply = `Отличная задача! Коробки для пиццы технически возможны, но до предложения для прямого контакта с пищей наш технолог должен подтвердить пищевые допуски. ${catNote} Подскажите желаемые размеры и тираж от 20 000 штук?`;
    }
  }
  // 11. Specific FEFCO code inquiry
  else if (intent === 'fefco') {
    emotion = 'excited';
    const catNote = formatCatalogSnippet(ragHits, lang);
    if (lang === 'az') {
      reply = `Əla seçim — FEFCO ${fefco}! ${catNote} Bu konstruksiya üçün daxili ölçülərinizi və təxmini tirajınızı (20 000-dən) paylaşın, texniki şöbəyə hesablama üçün ötürüm.`;
    } else if (lang === 'en') {
      reply = `Great choice — FEFCO ${fefco}! ${catNote} Share your internal dimensions and target quantity (20,000+), and I'll prepare the request for our engineering team.`;
    } else if (lang === 'tr') {
      reply = `Süper seçim — FEFCO ${fefco}! ${catNote} İç ölçülerinizi ve tahmini adedinizi (20.000+) paylaşırsanız teknik ekibimize hesaplama için ileteyim.`;
    } else {
      reply = `Супервыбор — конструкция FEFCO ${fefco}! ${catNote} Подскажите внутренние размеры, нужна ли печать и тираж от 20 000 — я сразу подготовлю заявку на расчёт.`;
    }
  }
  // 12. Industry matches (Fruits/Export, Thermo/Meat/Broilers, Bottles/Wine, Shoes/Textile, Appliances/Tiles)
  else if (intent === 'fruit') {
    emotion = 'excited';
    if (lang === 'az') {
      reply = 'Əla, alma, pomidor və digər meyvə-tərəvəzlərin ixracı üçün 3 və 5 qatlı büzməli qutular istehsal edirik! Ölçüləri, təxmini çəkini və tirajı (20 000-dən) deyə bilərsinizmi?';
    } else if (lang === 'en') {
      reply = 'Great choice — we manufacture durable 3- and 5-ply corrugated boxes for apples, tomatoes, and export produce! What box dimensions, approximate product weight, and quantity (20,000+) do you need?';
    } else if (lang === 'tr') {
      reply = 'Harika! İhracata yönelik elma, domates ve meyve-sebze için dayanıklı 3 ve 5 katlı oluklu kutular üretiyoruz. Ölçüleri, tahmini ağırlığı ve adedi (20.000+) paylaşır mısınız?';
    } else {
      reply = 'Отлично, мы выпускаем прочные 3- и 5-слойные коробки для яблок, помидоров и других фруктов и овощей, в том числе на экспорт! Подскажите размеры, примерный вес продукции и тираж от 20 000?';
    }
  } else if (intent === 'thermo') {
    emotion = 'excited';
    if (lang === 'az') {
      reply = 'Super seçim! Broyler, ət, balıq və dondurulmuş məhsullar üçün 5 qatlı teleskopik «qapaq-dib» termoqutular istehsal edirik. Hansı ölçü və tiraj (20 000-dən) maraqlandırır?';
    } else if (lang === 'en') {
      reply = 'Great fit! We produce 5-ply telescopic lid-and-base thermo boxes specifically for broilers, meat, fish, and frozen goods. What dimensions and batch size (20,000+) are you looking for?';
    } else if (lang === 'tr') {
      reply = 'Çok iyi seçim! Broyler, et, balık ve donmuş ürünler için 5 katlı teleskopik kapak-taban termo kutular üretiyoruz. Hangi ölçüler ve adet (20.000+) gerekiyor?';
    } else {
      reply = 'Супервыбор! Для бройлеров, мяса, рыбы и заморозки мы выпускаем пятислойные телескопические термокоробки «крышка-дно». Подскажите нужные размеры и тираж от 20 000?';
    }
  } else if (intent === 'industry') {
    emotion = 'excited';
    if (lang === 'az') {
      reply = 'Bəli, bu sahə üçün sifarişə uyğun 3 və 5 qatlı büzməli qutular və karton arakəsmələr istehsal edirik! Zəhmət olmasa ölçüləri və tirajı (20 000-dən) bildirin.';
    } else if (lang === 'en') {
      reply = 'Yes! We manufacture custom 3- and 5-ply corrugated boxes and cardboard dividers for this category. Could you share the box dimensions and target quantity (from 20,000)?';
    } else if (lang === 'tr') {
      reply = 'Evet, bu sektör için özel 3 ve 5 katlı oluklu kutular ve karton seperatörler üretiyoruz! Ölçülerinizi ve tahmini adedinizi (20.000+) paylaşır mısınız?';
    } else {
      reply = 'Отлично, мы изготавливаем для этой отрасли 3- и 5-слойные гофрокоробки, в том числе с картонными перегородками по вашим размерам! Подскажите габариты и ориентировочный тираж от 20 000?';
    }
  }
  // 13. Price / Quote / Stock — NEVER fabricate prices or stock! (TZ Section 05 & Item 142)
  else if (intent === 'price') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Qiymət ölçülərdən, qat sayından, çapdan və tirajdan asılıdır — fərdi qiyməti təxmini demirəm, texniki şöbə dəqiq hesablayıb 3 iş gününə qədər təqdim edir (ödəniş AZN, ƏDV daxil). Ölçü, tiraj (20 000-dən) və telefon nömrənizi yazın — dərhal müraciət kartı yaradım!';
    } else if (lang === 'en') {
      reply = 'Pricing depends on dimensions, board structure, printing, and volume — I never guess prices. Our engineering team calculates an exact quote in AZN (VAT included) within 3 business days. Share your dimensions, quantity (20,000+), and phone or email, and I will create your quote card right now!';
    } else if (lang === 'tr') {
      reply = 'Fiyat; ölçülere, katman sayısına, baskıya ve adede göre belirlenir — tahmini fiyat vermiyorum. Teknik ekibimiz 3 iş günü içinde KDV dahil AZN cinsinden net teklif hazırlar. Ölçü, adet (20.000+) ve telefon/e-posta bilginizi paylaşın, hemen talep kartınızı açayım!';
    } else {
      reply = 'Точная цена зависит от размеров, конструкции, печати и тиража — я не называю приблизительных цифр, чтобы не ввести вас в заблуждение. Технический отдел делает точный расчёт в AZN с НДС до 3 рабочих дней: подскажите размеры, тираж от 20 000 и ваш телефон или e-mail, и я сразу оформлю заявку!';
    }
  }
  // 14. MOQ & Sample
  else if (intent === 'moqSample') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = 'Minimum istehsal tirajı 20 000 qutudur (100 və ya 1000 ədədlik kiçik partiyalar qəbul edilmir). Amma böyük sifarişdən əvvəl SINajet avadanlığında 10–15 dəqiqəyə pulsuz sınaq nümunəsi hazırlayırıq! Hansı məhsul üçün nümunə lazımdır?';
    } else if (lang === 'en') {
      reply = 'Our minimum production order is 20,000 boxes (we do not accept small retail batches of 100–1,000 pcs). As an exception, we make a free trial sample on our SINajet plotter in about 10–15 minutes on site! What box would you like to sample?';
    } else if (lang === 'tr') {
      reply = 'Minimum üretim siparişimiz 20.000 kutudur (100–1.000 adetlik küçük partiler kabul edilmiyor). Ancak büyük sipariş öncesi SINajet ile yerinde 10–15 dakikada ücretsiz numune hazırlıyoruz! Hangi kutu için numune istersiniz?';
    } else {
      reply = 'Минимальный тираж производства — 20 000 коробок (мелкие заказы на 100 или 1000 штук не принимаются). Зато мы делаем бесплатный пробный образец на плоттере SINajet — на месте это занимает около 10–15 минут! Для какого товара хотите сделать образец?';
    }
  }
  // 15. Printing / Design / Dies
  else if (intent === 'print') {
    emotion = 'excited';
    if (lang === 'az') {
      reply = 'Bəli! 4+1 və 3+1 çap avadanlıqlarımızla loqo, QR-kod və ştrixkod çap edirik, həmçinin öz laboratoriyamız və dizaynerimiz var. Fərdi klişe və kəsim bıçaqları bir dəfə ödənilir və təkrar sifarişlərdə yenidən istifadə olunur. Hazır maketiniz varmı?';
    } else if (lang === 'en') {
      reply = 'Yes! We offer 4+1 and 3+1 printing for logos, QR codes, and barcodes, plus an in-house engineering lab and designer. Custom printing plates and cutting dies are paid once and reused on repeat orders. Do you already have artwork or dimensions ready?';
    } else if (lang === 'tr') {
      reply = 'Evet! 4+1 ve 3+1 baskı hatlarımızla logo, QR kod ve barkod basıyoruz; ayrıca kendi laboratuvarımız ve tasarımcımız var. Klişe ve kesim bıçakları bir kez ödenir ve tekrar siparişlerde kullanılır. Hazır tasarımınız veya ölçüleriniz var mı?';
    } else {
      reply = 'Да! У нас печать 4+1 и 3+1 — наносим логотип, QR-код и штрихкод, а собственная лаборатория и дизайнер помогают разработать конструкцию с нуля. Клише и высекальные ножи оплачиваются один раз и используются при повторных заказах. У вас уже есть макет или размеры?';
    }
  }
  // 16. Payment / Contract / Currency
  else if (intent === 'payment') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Ödəniş yalnız bank köçürməsi ilə, AZN valyutasında və ƏDV daxil aparılır: 50% ilkin ödəniş, qalan 50% müqavilə şərtlərinə əsasən. Aylıq müntəzəm alışlar üçün illik müqavilə də mümkündür. Sifariş üçün hesablama hazırlayaqmı?';
    } else if (lang === 'en') {
      reply = 'Payments are made by bank transfer in AZN only, with VAT included: 50% prepayment and 50% per contract terms. For regular monthly volumes, an annual agreement is available. Would you like to submit a quote request?';
    } else if (lang === 'tr') {
      reply = 'Ödemeler yalnızca banka havalesi ile, AZN cinsinden ve KDV dahil yapılır: %50 ön ödeme, kalan %50 sözleşme şartlarına göre. Düzenli aylık alımlarda yıllık sözleşme de mümkündür. Teklif talebi oluşturalım mı?';
    } else {
      reply = 'Оплата производится банковским переводом, только в AZN, цены включают НДС: 50% предоплата и 50% по условиям контракта. При регулярных ежемесячных закупках возможен годовой договор. Подготовить заявку на расчёт?';
    }
  }
  // 17. Delivery / Pickup / Pallets / Lead time
  else if (intent === 'delivery') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = `İstehsal müddəti yüklənmədən asılı olaraq təxminən 1 həftəyə qədərdir (dəqiq müddət müqavilədə təsdiqlənir). Təhvil fabrikdən özünü götürmə ilə, standart paletlərdə tam partiya şəklində həyata keçirilir; daxili və ixrac sənədləri təqdim olunur. Hansı tarixə qablaşdırma lazımdır?`;
    } else if (lang === 'en') {
      reply = `Production lead time is roughly up to 1 week depending on line load (confirmed in the contract). Orders are picked up directly from our factory in Baku on standard pallets as a full batch, with domestic and export documentation provided. What delivery window are you targeting?`;
    } else if (lang === 'tr') {
      reply = `Üretim süresi hat yoğunluğuna bağlı olarak yaklaşık 1 haftaya kadardır (kesin süre sözleşmede onaylanır). Teslimat Bakü'deki fabrikamızdan standart paletlerde tam parti olarak yapılır; yurt içi ve ihracat evrakları sağlanır. Hangi tarihe ihtiyacınız var?`;
    } else {
      reply = `Ориентировочный срок изготовления — до одной недели, точная дата фиксируется в договоре. Отгрузка — самовывозом с фабрики на палетах целиком (хранение частями не предусмотрено), предоставляем все документы для внутренних поставок и экспорта. К какому сроку вам нужна партия?`;
    }
  }
  // 18. Technical specs (ECT/BCT/ISO/grades/moisture/stacking — red guardrail!)
  else if (intent === 'tech') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Biz 3 və 5 qatlı büzməli karton (B, C, E profilləri, ağ və qəhvəyi, Kraftliner/Testliner/Fluting) istehsal edirik. Dəqiq karton markaları, q/m², ECT/BCT test göstəriciləri, nəmə davamlılıq və ISO sənədləri üzrə təsdiqlənmiş rəqəmləri baş texnoloqumuz təqdim edir — telefon və ya e-mail paylaşın, sorğunu yönləndirim.';
    } else if (lang === 'en') {
      reply = 'We manufacture 3- and 5-ply corrugated board in B, C, and E flutes (white and brown, using Kraftliner, Testliner, and Fluting). Confirmed lab values for specific board grades, gsm, ECT/BCT, moisture resistance, and ISO certificates are provided by our chief technologist — share your contact and requirements so I can forward them right away.';
    } else if (lang === 'tr') {
      reply = 'B, C ve E dalga profillerinde 3 ve 5 katlı oluklu mukavva (beyaz ve kahverengi; Kraftliner, Testliner, Fluting) üretiyoruz. Spesifik karton kalitesi, g/m², ECT/BCT test değerleri, nem dayanımı ve ISO sertifikalarının onaylı verilerini baş teknoloğumuz paylaşıyor — iletişiminizi bırakın hemen iletelim.';
    } else {
      reply = 'Мы работаем с 3- и 5-слойным гофрокартоном профилей B, C и E (белый и бурый; Kraftliner, Testliner, Fluting). Подтверждённые данные по конкретным маркам картона, г/м², испытаниям ECT/BCT, влагостойкости, ярусам штабелирования и копиям ISO предоставляет наш главный технолог — оставьте телефон или e-mail, и мы сразу передадим запрос.';
    }
  }
  // 19. Contacts / Address / Hours
  else if (intent === 'contacts') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = `Fabrikimizin ünvanı: ${addr}. İş saatları: ${hours}. Ofis telefonu: ${contacts.officePhone}, e-mail: ${contacts.email} (satış: ${contacts.salesEmail}). Görüş və ya nümunə üçün əlaqə nömrənizi qoymaq istəyərdinizmi?`;
    } else if (lang === 'en') {
      reply = `Our factory is located at ${addr}, open ${hours}. Office phone: ${contacts.officePhone}, email: ${contacts.email} (sales: ${contacts.salesEmail}). Would you like me to register a callback or quote request for you?`;
    } else if (lang === 'tr') {
      reply = `Fabrika adresimiz: ${addr}. Çalışma saatleri: ${hours}. Ofis telefonu: ${contacts.officePhone}, e-posta: ${contacts.email} (satış: ${contacts.salesEmail}). Sizi aramamız için numaranızı bırakmak ister misiniz?`;
    } else {
      reply = `Наша фабрика находится по адресу: ${addr}. График работы: ${hours}. Телефон офиса: ${contacts.officePhone}, почта: ${contacts.email} (продажи: ${contacts.salesEmail}). Хотите, чтобы я сразу оформил заявку на обратный звонок или расчёт?`;
    }
  }
  // 20. About Company
  else if (intent === 'company') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = 'FLAZER Paper and Packaging — 2022-ci ildə Bakıda 2 hektarlıq ərazidə fəaliyyətə başlamış müasir büzməli karton və qablaşdırma fabrikidir (Azərbaycan, Gürcüstan və MDB bazarlarına ixrac edirik). Hansı məhsulunuz üçün qablaşdırma axtarırsınız?';
    } else if (lang === 'en') {
      reply = 'FLAZER Paper and Packaging is a modern corrugated cardboard and packaging plant in Baku (2-hectare site, launched in 2022), serving Azerbaijan, Georgia, and CIS markets. What kind of packaging can we help you manufacture?';
    } else if (lang === 'tr') {
      reply = "FLAZER Paper and Packaging, 2022 yılında Bakü'de 2 hektarlık alanda faaliyete geçen modern bir oluklu mukavva ve ambalaj fabrikasıdır; Azerbaycan, Gürcistan ve BDT pazarlarına üretim yapıyoruz. Hangi ürününüz için ambalaj arıyorsunuz?";
    } else {
      reply = 'FLAZER Paper and Packaging — современное предприятие в Баку на территории 2 га, запущенное в 2022 году: производим 3- и 5-слойный гофрокартон и упаковку для Азербайджана, Грузии и стран СНГ. Для какой задачи вы ищете упаковку?';
    }
  }
  // 21. Doubts / Needs guidance
  else if (intent === 'doubt') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = 'Heç narahat olmayın, birlikdə ən uyğun variantı seçərik! Sadəcə deyin: hansı məhsulu qablaşdıracaqsınız və təxmini çəkisi nə qədərdir?';
    } else if (lang === 'en') {
      reply = "Don't worry at all — we'll pick the best option together! Just tell me what product you're packing and its approximate weight?";
    } else if (lang === 'tr') {
      reply = 'Hiç merak etmeyin, en doğru seçeneği birlikte belirleyelim! Sadece hangi ürünü paketleyeceğinizi ve yaklaşık ağırlığını paylaşır mısınız?';
    } else {
      reply = 'Не переживайте, вместе подберём лучший вариант! Просто расскажите, что именно нужно упаковать и какой примерно вес товара?';
    }
  }
  // 22. Catalog / General product query with RAG grounding
  else if (intent === 'catalog' || (intent === null && ragHits.length > 0)) {
    emotion = 'excited';
    const catNote = formatCatalogSnippet(ragHits, lang);
    if (lang === 'az') {
      reply = `Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar, termoqutular və karton arakəsmələr istehsal edirik. ${catNote} Hansı məhsul üçün ölçü və tiraj (20 000-dən) baxaq?`;
    } else if (lang === 'en') {
      reply = `We manufacture 3- and 5-ply corrugated cardboard, regular slotted and die-cut boxes, custom structures, telescopic thermo boxes, and partitions. ${catNote} Which product are you looking to pack and what volume (20,000+) do you have in mind?`;
    } else if (lang === 'tr') {
      reply = `3 ve 5 katlı oluklu mukavva, standart ve kesimli kutular, özel tasarımlar, termo kutular ve seperatörler üretiyoruz. ${catNote} Hangi ürün için ölçü ve adet (20.000+) bakalım?`;
    } else {
      reply = `Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции, термокоробки и перегородки. ${catNote} Для какого товара подобрать упаковку и какой тираж от 20 000 вы планируете?`;
    }
  }
  // 23. Fallback — friendly, energetic intake question
  else {
    emotion = 'warm';
    if (lang === 'az') {
      reply = 'Məmnuniyyətlə kömək edərəm! Sifarişinizi düzgün hesablamaq üçün deyin: hansı məhsulu qablaşdıracaqsınız, ölçülər və təxmini tiraj (20 000-dən) necədir?';
    } else if (lang === 'en') {
      reply = "I'd love to help! To recommend the right FLAZER packaging, could you tell me what product you're packing, the approximate dimensions, and quantity (20,000+)?";
    } else if (lang === 'tr') {
      reply = 'Memnuniyetle yardımcı olurum! Size en doğru FLAZER ambalajını önerebilmem için hangi ürünü paketleyeceğinizi, ölçüleri ve tahmini adedi (20.000+) paylaşır mısınız?';
    } else {
      reply = 'С удовольствием помогу! Чтобы подобрать оптимальную упаковку FLAZER, подскажите, что планируете упаковывать, примерные размеры и тираж от 20 000 коробок?';
    }
  }

  if (intent === 'delivery' && WHERE_TO_RE.test(text)) reply = `${MARKETS[lang] || MARKETS.ru} ${reply}`;
  // Цена, скидка, остатки, марки и сертификаты: точный ответ даёт только человек.
  if (!leadCard && ['price', 'tech', 'fefco'].includes(intent) && (scores.price || scores.stock || TECH_RED_RE.test(text)) && !reply.includes(contacts.officePhone)) {
    reply = `${reply} ${(NEEDS_MANAGER[lang] || NEEDS_MANAGER.ru)(contacts)}`;
  }

  const ttsText = normalizeTextForTts(reply, lang, { modelId: ttsModel, emotion });

  return {
    reply,
    emotion,
    ttsText,
    detectedLang: lang,
    sources,
    leadCard,
    followUpChips,
    model: 'flazer-sales-engine',
  };
}
