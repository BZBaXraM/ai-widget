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
import { factAnswer, factTopics } from './fact-answers.mjs';
import { MANAGEMENT, SALES_FACTS, VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { LANGUAGE_VOICE_PRESETS, normalizeTextForTts } from './voice-profile.mjs';
import { DOMAIN } from './chat-guard.mjs';
import { findSiteAnswer } from './site-answers.mjs';
import { extractDimensions, extractProduct, describeProduct, isAffirmation, isLeadRequest, normalizeInput, nudge, orderReply, orderState, readOrder, readContact, askName, askNameReply, leadCreatedReply, missingDetails, unitReply } from './order-flow.mjs';
import { normalizeEmail, normalizePhone } from './lead-guard.mjs';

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
// «Коробки для мебельной фурнитуры» — обычный товар.
const NOT_PRODUCED_FURNITURE_RE = uRe('(?:мебел|mebel|mobilya|furniture)(?!\\p{L}*\\s+(?:фурнитур|furnitur|aksesuar|hardware|fitting))');
const NOT_PRODUCED_THERMO_RE = uRe('термо(?:короб|упаков|контейнер|бокс|тар)|изотермич|termo[\\s-]?(?:qutu|qab|kutu|ambalaj|boks)|thermo[\\s-]?(?:box|packag|container)|thermal\\s+(?:box|packag)|insulated\\s+(?:box|packag)');
const FURNITURE_REPLY = {
  ru: (c) => `Серийную упаковку для мебели мы сейчас не выпускаем. Если нужна упаковка для другого товара, напишите его и размеры. Вопрос по мебели можно задать в офисе: ${c.officePhone}.`,
  az: (c) => `Hazırda mebel üçün seriyalı qablaşdırma istehsal etmirik. Başqa məhsul üçün qablaşdırma lazımdırsa, məhsulu və ölçüləri yazın. Mebellə bağlı sualı ofisə verə bilərsiniz: ${c.officePhone}.`,
  en: (c) => `We do not currently produce serial packaging for furniture. If you need packaging for another product, tell me what it is and its dimensions. For furniture, you can ask our office: ${c.officePhone}.`,
  tr: (c) => `Şu anda mobilya için seri ambalaj üretmiyoruz. Başka bir ürün için ambalaj gerekiyorsa ürünü ve ölçüleri yazın. Mobilya konusunu ofisimize sorabilirsiniz: ${c.officePhone}.`,
};
/** Посетитель заказывает упаковку для мебели и другого товара не назвал. */
const wantsFurniture = (order, history, text) =>
  !order.product && [...history.filter((m) => m.role === 'user').map((m) => m.content), text].some((x) => NOT_PRODUCED_FURNITURE_RE.test(x));
const NOT_PRODUCED_ROLL_RE = uRe('бумаг\\p{L}*\\s+в\\s+рулон|бобин|продаёте\\s+бумаг|rulon\\s+kağız|paper\\s+roll|rulo\\s+kağıt');
const CABINET_RE = wordRe(
  'личн\\p{L}*\\s+кабинет|отслеживан\\p{L}*\\s+видео|видео\\s+производств|şəxsi\\s+kabinet|personal\\s+account|tracking\\s+video|müşteri\\s+paneli|customer\\s+portal',
  'portal'
);

const PIZZA_RE = uRe('пицц|pizza');
const THERMO_MEAT_RE = wordRe(
  'бройлер|мяс|рыб|замороз|холодильн|морозильн|broyler|balıq|dondurul|soyuducu|meat|fish|frozen|broiler|et\\s+kutu|balık|donmuş|toyuq|tavuk',
  // «ət» (мясо) и «et» — только целым словом: иначе «Ətraflı məlumat» (подробности) уходит в упаковку для мяса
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

const PRICE_RE = wordRe('цен[аыуе]|скидк|endirim|güzəşt|discount|indirim|скольк\\p{L}*\\s+(?:(?:они|это|она|он|будет|примерно|у\\s+вас)\\s+)*(?:будет\\s+)?сто[ия]|почему\\s+так\\s+дорог|how\\s+much(?!\\s+time)|прайс|стоимост|расч[ёе]т|qiymət|neçəyə|hesabla|price|pricing|quote|fiyat|ücret|teklif|ne\\s+kadar',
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
  'доставк|доставля|поставля|прив[её]з|привози|довез|gətir(?:ir|ə)|göndərirsiniz|(?:can|do)\\s+you\\s+ship|ship\\s+to|gönderiyor|самовывоз|отгрузк|палет|склад|çatdırılma|çatdırırsınız|özünü\\s+götürmə|palet|delivery|deliver|pickup|shipping|pallet|teslimat',
  'фура|фуры|фуру'
);
const LEADTIME_RE = uRe('срок|сколько\\s+(?:это\\s+)?(?:по\\s+времени|ждать|времени)|как\\s+быстро|сколько\\s+дней|недел|müddət|neçə\\s+gün|lead\\s+time|how\\s+long|teslim\\s+süresi');
const CONTACTS_RE = uRe('контакт|телефон|позвон|адрес|почт|email|e-mail|график|где\\s+(?:вы\\s+|у\\s+вас\\s+)?(?:находит|расположен)|как\\s+(?:до\\s+вас\\s+)?добраться|haradasınız|harada\\s+yerləşir|where\\s+are\\s+you|nerede|до\\s+(?:скольки|которого\\s+часа)|(?:во|со)\\s+скольк\\p{L}*\\s+(?:вы\\s+)?(?:работ|откр|закр)|часы\\s+работы|работаете\\s+(?:в|по)\\s+(?:суббот|воскрес|выходн)|əlaqə|ünvan|telefon|iş\\s+saat|contact|phone|address|hours|iletişim|adres');
const TECH_SPEC_RE = wordRe(
  'марк\\p{L}*\\s+картон|г\\/м|плотност|влагостойк|штабелир|сертификат|профил|сло[йяеё]|fefco|sıxlıq|nəmə\\s+davaml|sertifikat|moisture|stacking|certificate|dayanım',
  'ect|bct|iso|gsm|grade|nem'
);
// Техданные без общей цифры: в ответе обязательно есть контакты менеджера.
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
  { name: 'notThermo', re: NOT_PRODUCED_THERMO_RE, weight: 5 },
  { name: 'notFurniture', re: NOT_PRODUCED_FURNITURE_RE, weight: 5 },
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
 *   intent — одно из: cabinet, notCake, notThin, notPallet, notRoll, notThermo, notFurniture, offtopic, moqQty, pizza, fefco,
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

/**
 * Вопрос о руководстве: ответ по данным фабрики (sales-knowledge.mjs#MANAGEMENT), а не по сайту — там прежний состав.
 * По имени называем директора и менеджера по продажам; по остальным — должность и контакты менеджера.
 */
const WHO_RE = uReFull('кто|кого|кем|как\\s+зовут|как\\s+звать|имя|фамили\\p{L}*|фио|kim|kimdir|kimdi|ad[ıi]|soyad\\p{L}*|who|whose|name|surname|kimin');
const BOSS_RE = uRe('директор|гендир|руковод|возглавля|начальник|владел|основател|директрис|direkt[oö]r|rəhbər|müdir|təsisçi|sahib|director|ceo|head\\s+of|boss|founder|owner|runs?(?!\\p{L})|müdür|yönetici|kurucu|маркетолог|технолог|дизайнер|marketoloq|texnoloq');
const OTHER_ROLE_RE = uRe('склад|anbar|warehouse|depo(?!\\p{L})|заместител|müavin|deputy|yardımcı|производств|коммерч|финанс|эконом|маркет|продаж|экспорт|технолог|качеств|логист|отдел|дизайн|istehsal|kommers|maliyyə|iqtisad|marketinq|satış|ixrac|texnoloq|şöbə|keyfiyyət|production|commercial|financ|econom|marketing|sales|export|quality|department|üretim|ticari|finans|ekonomi|pazarlama|ihracat|владел|основател|təsisçi|sahib|founder|owner|kurucu');
const SALES_HEAD_RE = uRe('продаж|экспорт|satış|ixrac|sales|export|ihracat');

const SURNAME_RE = /фамили|soyad|surname|last\s+name|family\s+name/iu;
// Последнее слово имени — фамилия на всех четырёх языках.
const surnameReply = (lang) => {
  const surname = (MANAGEMENT.generalDirector[lang] || MANAGEMENT.generalDirector.ru).split(' ').at(-1);
  return {
    ru: `Фамилия генерального директора — ${surname}.`,
    az: `Baş direktorun soyadı ${surname}dur.`,
    en: `The General Director's surname is ${surname}.`,
    tr: `Genel Müdürün soyadı ${surname}.`,
  }[lang];
};
const SALES_MANAGER_RE = uRe('менеджер|menecer|manager(?!\\p{L})|satış\\s+(?:temsilci|yönetici)');
const COMMERCIAL_RE = uRe('коммерч|kommers|commercial|ticari');
const PRODUCTION_HEAD_RE = uRe('производств|технолог|istehsal|texnoloq|production|technolog|üretim|teknolog');
const QUALITY_RE = uRe('качеств|keyfiyyət|quality|kalite');

const REACH_RE = /(?:как|necə|how|nasıl)(?!\p{L}).*(?:связ|позвон|написать|найти|əlaqə|zəng|contact|reach|call|ulaş|iletişim|ara(?!\p{L}))/iu;

export function managementReply(text, lang) {
  const s = String(text || '');
  const boss = BOSS_RE.test(s) && !/satış\s+yönetici/iu.test(s); // так по-турецки называется менеджер
  if (!WHO_RE.test(s) && !(!boss && SALES_MANAGER_RE.test(s) && REACH_RE.test(s))) return '';
  const c = VERIFIED_COMPANY_CONTACTS;
  const nameOf = (person) => person[lang] || person.ru;
  const manager = nameOf(MANAGEMENT.salesManager);
  if (!boss && !SALES_MANAGER_RE.test(s)) return '';
  if (boss && !OTHER_ROLE_RE.test(s)) {
    const name = nameOf(MANAGEMENT.generalDirector);
    return {
      ru: `Генеральный директор FLAZER — ${name}.`,
      az: `FLAZER-in baş direktoru ${name}dur.`,
      en: `The General Director of FLAZER is ${name}.`,
      tr: `FLAZER Genel Müdürü ${name}'dur.`,
    }[lang] || '';
  }
  const contact = `${c.salesPhone}, ${c.salesEmail}`;
  if (boss && COMMERCIAL_RE.test(s) && !PRODUCTION_HEAD_RE.test(s)) {
    return {
      ru: `Должности коммерческого директора у нас нет. По продажам обращайтесь к менеджеру — ${manager}: ${contact}.`,
      az: `Kommersiya direktoru vəzifəsi bizdə yoxdur. Satışla bağlı menecerə müraciət edin — ${manager}: ${contact}.`,
      en: `We have no commercial director. For sales, please contact our manager, ${manager}: ${contact}.`,
      tr: `Ticari direktör pozisyonumuz yok. Satış için yöneticimize başvurun — ${manager}: ${contact}.`,
    }[lang] || '';
  }
  if (!boss || SALES_HEAD_RE.test(s)) {
    const head = boss
      ? { ru: 'Отдельного руководителя отдела продаж у нас нет. ', az: 'Ayrıca satış şöbəsi rəhbərimiz yoxdur. ', en: 'We have no separate head of sales. ', tr: 'Ayrı bir satış müdürümüz yok. ' }[lang] || ''
      : '';
    return {
      ru: `${head}Продажи и экспорт ведёт менеджер ${manager}: ${contact}.`,
      az: `${head}Satış və ixracla menecer ${manager} məşğul olur: ${contact}.`,
      en: `${head}Sales and export are handled by our manager, ${manager}: ${contact}.`,
      tr: `${head}Satış ve ihracatla yöneticimiz ${manager} ilgileniyor: ${contact}.`,
    }[lang] || '';
  }
  if (QUALITY_RE.test(s)) return factAnswer(s, lang);
  if (PRODUCTION_HEAD_RE.test(s)) {
    // Про директора по производству сначала говорим, что такой должности нет; про технолога и начальника — что имени не знаем.
    const noDirector = /директор|direkt[oö]r|director/iu.test(s)
      ? { ru: 'Должности директора по производству у нас нет: п', az: 'İstehsalat direktoru vəzifəsi bizdə yoxdur: i', en: 'We have no production director: p', tr: 'Üretim direktörü pozisyonumuz yok: ü' }
      : { ru: 'Имени этого сотрудника у меня нет: п', az: 'Bu əməkdaşın adı məndə yoxdur: i', en: "I don't have this employee's name: p", tr: 'Bu çalışanın adı bende yok: ü' };
    return {
      ru: `${noDirector.ru}роизводством руководит начальник производства. Вопрос можно передать через менеджера по продажам: ${contact}.`,
      az: `${noDirector.az}stehsala istehsalat rəisi rəhbərlik edir. Sualınızı satış meneceri vasitəsilə çatdıra bilərsiniz: ${contact}.`,
      en: `${noDirector.en}roduction is run by the head of production. You can pass your question through our sales manager: ${contact}.`,
      tr: `${noDirector.tr}retimi üretim şefi yönetiyor. Sorunuzu satış yöneticimiz aracılığıyla iletebilirsiniz: ${contact}.`,
    }[lang] || '';
  }
  return {
    ru: `Имени этого сотрудника у меня нет. Уточнить можно у менеджера: ${contact}.`,
    az: `Bu əməkdaşın adı məndə yoxdur. Menecerdən öyrənə bilərsiniz: ${contact}.`,
    en: `I don't have this employee's name. You can ask our manager: ${contact}.`,
    tr: `Bu çalışanın adı bende yok. Yöneticimizden öğrenebilirsiniz: ${contact}.`,
  }[lang] || '';
}

/** Темы, где точные данные даёт только менеджер: в ответе обязательно есть его контакты. */
const NEEDS_MANAGER = {
  ru: (c) => `Точные данные подтвердит менеджер: ${c.salesPhone}, ${c.salesEmail}.`,
  az: (c) => `Dəqiq məlumatı menecer təsdiqləyir: ${c.salesPhone}, ${c.salesEmail}.`,
  en: (c) => `Our manager will confirm the exact details: ${c.salesPhone}, ${c.salesEmail}.`,
  tr: (c) => `Kesin bilgiyi yöneticimiz onaylar: ${c.salesPhone}, ${c.salesEmail}.`,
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
// «в Гянджу», «Gəncəyə», «to Ganja» — назван город: регистр важен.
const TO_PLACE_RE = /(?<!\p{L})(?:в|до|to)\s+\p{Lu}\p{L}+|(?<!\p{L})\p{Lu}\p{L}+(?:yə|ya|’ya|'ya|’ye|'ye)(?!\p{L})/u;
const MARKETS = {
  ru: 'У нас заказывают клиенты из всех регионов Азербайджана, из Грузии и стран СНГ.',
  az: 'Bizə Azərbaycanın bütün bölgələrindən, Gürcüstandan və MDB ölkələrindən müştərilər sifariş verir.',
  en: 'Customers from all regions of Azerbaijan, Georgia and the CIS countries order from us.',
  tr: "Azerbaycan'ın tüm bölgelerinden, Gürcistan'dan ve BDT ülkelerinden müşterilerimiz sipariş veriyor.",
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

/** Группа товара по словам реплики — для памяти заказа. */
const PRODUCT_GROUPS = { pizza: PIZZA_RE, fruit: FRUIT_RE, thermo: THERMO_MEAT_RE, bottle: BOTTLE_RE, shoe: SHOE_TEXTILE_RE, tile: TILE_TECH_RE };
// «экспорт» сам по себе — не фрукты.
const EXPORT_RE = /(?<!\p{L})(?:экспорт|ixrac|export|ihracat)\p{L}*/giu;
const productGroup = (text) => Object.keys(PRODUCT_GROUPS).find((k) => PRODUCT_GROUPS[k].test(String(text).replace(EXPORT_RE, ' '))) || null;
/** Товар или изделие, которое фабрика не выпускает: в заказ не записываем. */
const isExcluded = (text) => [NOT_PRODUCED_CAKE_RE, NOT_PRODUCED_THIN_RE, NOT_PRODUCED_PALLET_RE, NOT_PRODUCED_ROLL_RE, NOT_PRODUCED_THERMO_RE, NOT_PRODUCED_FURNITURE_RE].some((x) => x.test(text));
// Товары, у которых есть своя ветка ответа (или запрет): их название нужно для выбора темы.
const PRODUCT_INTENT_RE = new RegExp(
  [...Object.values(PRODUCT_GROUPS), NOT_PRODUCED_CAKE_RE, NOT_PRODUCED_THIN_RE, NOT_PRODUCED_PALLET_RE, NOT_PRODUCED_ROLL_RE, NOT_PRODUCED_THERMO_RE, NOT_PRODUCED_FURNITURE_RE].map((x) => `(?:${x.source})`).join('|'),
  'iu'
);

const isPitch = (s) => /четыр[её]хклапанные и самосборные|dördqapaqlı və özüyığılan|regular slotted and die-cut|standart ve kesimli/u.test(String(s));

// «Какой номер FEFCO у коробки для пиццы?», «на пиццу есть документ?» — справка о товаре, а не заказ. «Какая коробка подойдёт» сюда не входит.
const CODE_OR_DOCS_RE = uRe(
  '(?:как(?:ой|ая|им|ие)|hansı|which|what|hangi)\\s+(?:[\\p{L}\\p{N}]+\\s+){0,3}(?:код|номер|артикул|kod|nömrə|code|number|numara)|(?:код|номер|kod|nömrə|numara)\\p{L}*\\s+(?:как(?:ой|ая)|nədir|neçədir|hansı|nedir|kaç)|' +
    '(?:есть|нужн\\p{L}*|какие)\\s+(?:\\p{L}+\\s+){0,3}документ|документ\\p{L}*\\s+(?:есть|име)|sənəd\\p{L}*\\s+var|(?:have|any)\\s+(?:\\p{L}+\\s+){0,3}documents?|belge\\p{L}*\\s+var'
);

/** Вопрос о фабрике или справка о товаре (марки, сертификаты, код FEFCO, руководство, контакты), а не описание заказа. */
const isReference = (text) =>
  !BUYING_RE.test(text) && !isLeadRequest(text) && !hasContactDetails(text) && (factTopics(text).length > 0 || CODE_OR_DOCS_RE.test(text) || Boolean(managementReply(text, 'ru')) || (classifyIntent(text).intent === 'contacts' && !extractProduct(text))); // «коробка для телефонов» — товар

/** Нужен ли ответ о заказе: 'details' — назвали детали, 'request' — просят оформить, 'price' — цена при начатом заказе. */
const readVisitorOrder = ({ history, text, lang }) =>
  readOrder({ history, text, lang, extractQuantity, classify: productGroup, isExcluded, isReference, isFreeProduct: (t) => classifyIntent(t).intent === null || Boolean(productGroup(t)) });

/** «Если придут с браком» — вопрос об условиях, а не жалоба: isComplaint ловит только «брак». */
const DEFECT_RE = uRe('(?<!\\p{L})брак(?:а|у|ом|е)?(?!\\p{L})|бракован|верн[её]те\\s+деньг|zay\\s+(?:mal|məhsul|çıx)|qüsurlu|defect|kusurlu|refund');

// Контакт считается названным, только если он в правильном формате: иначе заявку всё равно не создать.
const readVisitorContact = ({ history, text }) =>
  readContact({
    history,
    text,
    findPhone: (s) => (normalizePhone(extractPhone(s)) ? extractPhone(s) : ''),
    findEmail: (s) => (normalizeEmail(extractEmail(s)) ? extractEmail(s) : ''),
  });

/** Посетитель отвечает на «как к вам обращаться?»: телефон уже есть, осталось оформить заявку — это делают шаблоны. */
export const answersNameQuestion = ({ message, history = [] }) => readVisitorContact({ history, text: String(message || '') }).answered;

/**
 * Короткие вопросы с точным ответом сервера: кто директор, в каких единицах записаны размеры. Модель здесь
 * только добавляет лишнее. Составной вопрос («кто директор и какой тираж?») — '' и уходит модели.
 */
export function directReply({ message, history = [], lang }) {
  const text = normalizeInput(message, lang);
  if (text.length > 90) return '';
  const lastReply = [...history].reverse().find((m) => m.role === 'assistant')?.content || '';
  if (SURNAME_RE.test(text) && text.length < 40 && Object.values(MANAGEMENT.generalDirector).some((n) => lastReply.includes(n))) return surnameReply(lang);
  const { intent } = classifyIntent(text, { quantity: extractQuantity(text), fefco: extractFefco(text) });
  if ([null, 'company', 'catalog'].includes(intent)) {
    const management = managementReply(text, lang);
    if (management) return management;
  }
  const order = readVisitorOrder({ history, text, lang });
  return order.unitQuestion && [null, 'catalog'].includes(intent) ? unitReply({ order, history, lang, text }) : '';
}

/** Подсказка модели о заказе посетителя (prompt.mjs#orderStateBlock) или null, если речь не о заказе. */
export function getOrderState({ message, history = [], lang }) {
  const text = normalizeInput(message, lang);
  const order = readVisitorOrder({ history, text, lang });
  const wantsLead = isLeadRequest(text);
  const contact = readVisitorContact({ history, text: message });
  if ((contact.phone || contact.email) && !contact.name) order.contactGiven = order.active = true;
  order.name = contact.name;
  order.named = contact.named;
  const furniture = !wantsLead && !order.contactGiven && !order.leadDone && wantsFurniture(order, history, text);
  if (!order.active && !order.leadDone && !wantsLead && !(furniture && NOT_PRODUCED_FURNITURE_RE.test(text))) return null;
  // Посетитель диктует заказ — следующий вопрос обязателен; спрашивает сам — сначала ответ, вопрос по желанию.
  const { intent, scores } = classifyIntent(text, { quantity: extractQuantity(text), fefco: extractFefco(text) });
  const dictating = wantsLead || (!text.includes('?') && !QUESTION_RE.test(text) && Boolean(chooseOrderReply({ order, intent, scores, text, history })));
  // Оплата, доставка, сроки, брак, контакты: уточнять размеры и тираж после такого ответа навязчиво.
  const { product, dimensions, quantity } = order.fresh; // назвал часть заказа — разговор о заказе продолжается
  const aside = !dictating && !order.contactGiven && !product && !dimensions && !quantity && !scores.price && (isComplaint(text) || DEFECT_RE.test(text) || isReference(text) || ['payment', 'delivery', 'contacts'].includes(intent));
  return { ...orderState({ order, history, lang, text, wantsLead }), dictating, aside: aside || furniture, notMade: furniture && (dictating || NOT_PRODUCED_FURNITURE_RE.test(text)) };
}

function chooseOrderReply({ order, intent, scores, text, history }) {
  if (order.unitQuestion && [null, 'catalog'].includes(intent)) return 'unit';
  if (isLeadRequest(text)) return 'request';
  if (isAffirmation(text) && history.length) return 'details';
  // Весь заказ одной фразой: сначала записываем его, даже если рядом упомянуты печать или доставка.
  const named = [order.fresh.product, order.fresh.dimensions, order.fresh.quantity].filter(Boolean).length;
  if (named >= 2 && ['print', 'delivery', 'moqSample', 'tech', 'payment'].includes(intent) && !text.includes('?')) return 'details';
  if (!order.active) return null;
  if (order.named && [null, 'catalog'].includes(intent)) return 'details';
  const { fresh } = order;
  const started = history.some((m) => m.role === 'user');
  if (intent === 'price' && !scores.stock && started && (order.product || order.dimensions || order.quantity)) return 'price';
  // «Не знаю размеров» посреди заказа — не повод спрашивать о товаре заново.
  if (intent === 'doubt' && order.product) return 'details';
  if (intent === 'moqQty') return started && order.product ? 'details' : null;
  if (fresh.dimensions || fresh.quantity) return [null, 'catalog', 'fruit', 'thermo', 'industry', 'pizza', 'contacts'].includes(intent) ? 'details' : null;
  // Товар без своей ветки ответа (мёд, игрушки) и любой товар, когда часть заказа уже известна.
  if (fresh.product) {
    if ([null, 'catalog'].includes(intent)) return 'details';
    if (['fruit', 'thermo', 'industry'].includes(intent) && (order.dimensions || order.quantity)) return 'details';
  }
  return null;
}

const AFTER_COMPLAINT = {
  ru: (c) => `Напишите номер заказа, что случилось и ваш телефон: передам менеджеру. Срочно — ${c.officePhone}.`,
  az: (c) => `Sifariş nömrəsini, nə baş verdiyini və telefonunuzu yazın: menecerə ötürəcəyəm. Təcilidirsə — ${c.officePhone}.`,
  en: (c) => `Please write your order number, what happened and your phone: I will pass it to our manager. If urgent, call ${c.officePhone}.`,
  tr: (c) => `Sipariş numaranızı, ne olduğunu ve telefonunuzu yazın: yöneticimize ileteceğim. Acilse ${c.officePhone}.`,
};
const SAMPLE_SHORT = {
  ru: 'Да, пробный образец бесплатный: делаем его на SINajet за 10–15 минут на фабрике. Нужны размеры коробки или сам товар.',
  az: 'Bəli, nümunə pulsuzdur: fabrikdə SINajet-də 10–15 dəqiqəyə hazırlayırıq. Qutunun ölçüləri və ya məhsulun özü lazımdır.',
  en: 'Yes, the sample is free: we make it on SINajet at the factory in 10–15 minutes. We need the box dimensions or the product itself.',
  tr: 'Evet, numune ücretsiz: fabrikada SINajet ile 10–15 dakikada hazırlıyoruz. Kutu ölçüleri veya ürünün kendisi gerekiyor.',
};

const WEEKEND_RE = /суббот|воскрес|выходн|(?<!\p{L})(?:şənbə|bazar)\s+gün|həftəsonu|saturday|sunday|weekend|cumartesi|pazar\s+gün|hafta\s+sonu/iu;
const OPEN_RE = /работ|откр|закр|приехать|приезжа|график|işlə|açıq|gəl|open|work|closed|çalış|açık/iu;
const WEEKEND = {
  ru: 'Нет, в субботу и воскресенье фабрика не работает. График: Пн–Пт, 09:00–18:00. Вопрос или телефон можно оставить здесь в любое время.',
  az: 'Xeyr, şənbə və bazar günləri fabrik işləmir. İş saatları: bazar ertəsi – cümə, 09:00–18:00. Sualınızı və ya telefonunuzu istənilən vaxt burada yaza bilərsiniz.',
  en: 'No, the factory is closed on Saturday and Sunday. Opening hours: Mon–Fri, 09:00–18:00. You can leave a question or phone number here at any time.',
  tr: 'Hayır, fabrika cumartesi ve pazar günleri kapalı. Çalışma saatleri: Pzt–Cum, 09:00–18:00. Sorunuzu veya telefonunuzu istediğiniz zaman buraya yazabilirsiniz.',
};
const EXPENSIVE_RE = /(?<!\p{L})(?:дорог(?:о|овато|ая|ие)|дороже|дешевле|ucuz\p{L}*|cheaper|daha\s+ucuz|bahadır|baha(?!\p{L})|expensive|pahalı)/iu;
const EXPENSIVE = {
  ru: 'Понимаю, цена важна. Она зависит от размеров, числа слоёв, печати и тиража, поэтому точную сумму менеджер считает под ваш заказ. До заказа сделаем бесплатный пробный образец. Напишите размеры и тираж — подготовлю заявку на расчёт.',
  az: 'Başa düşürəm, qiymət vacibdir. O, ölçüdən, qat sayından, çapdan və tirajdan asılıdır, ona görə dəqiq məbləği menecer sifarişinizə görə hesablayır. Sifarişdən əvvəl pulsuz nümunə hazırlayırıq. Ölçü və tirajı yazın — hesablama üçün müraciət hazırlayım.',
  en: 'I understand, price matters. It depends on dimensions, plies, printing and quantity, so our manager calculates it for your order. We make a free sample before the order. Send me the dimensions and quantity and I will prepare a quote request.',
  tr: 'Anlıyorum, fiyat önemli. Ölçülere, kat sayısına, baskıya ve adede bağlı olduğu için kesin tutarı yöneticimiz siparişinize göre hesaplar. Siparişten önce ücretsiz numune yapıyoruz. Ölçü ve adedi yazın, teklif talebini hazırlayayım.',
};
const THINKING_RE = /(?<!\p{L})(?:я\s+)?(?:подума[юе]|надо\s+подумать|позже\s+(?:напиш|верн|решу))|düşün(?:üm|ərəm|məliyəm|eceğim|eyim)|(?:i.?ll|let\s+me|need\s+to)\s+think/iu;
const THINKING = {
  ru: 'Конечно, не торопитесь. Переписка сохранится, можно вернуться в любой момент. Если удобнее, оставьте телефон — менеджер подготовит расчёт к вашему решению.',
  az: 'Əlbəttə, tələsməyin. İstənilən vaxt qayıda bilərsiniz. İstəsəniz, telefonunuzu yazın — menecer qərarınız üçün hesablama hazırlasın.',
  en: 'Of course, take your time. You can come back whenever you like. If it helps, leave your phone number and our manager will prepare a quote for your decision.',
  tr: 'Elbette, acele etmeyin. İstediğiniz zaman dönebilirsiniz. İsterseniz telefonunuzu bırakın, yöneticimiz kararınız için teklif hazırlasın.',
};
const COMPARE_RE = /(?:чем|почему)\s+(?:вы|ваш\p{L}*|именно\s+вы|у\s+вас)\s+(?:\p{L}+\s+)?лучше|конкурент|почему\s+(?:именно\s+)?вы(?!\p{L})|преимуществ|rəqib|üstünlü|niyə\s+siz|competitor|why\s+(?:choose\s+)?you|advantage|rakip|avantaj|neden\s+siz/iu;
const COMPARE = {
  ru: 'Сравнивать с другими не буду, скажу о себе: своё производство в Баку, собственная лаборатория, печать 4+1 и 3+1, бесплатный пробный образец за 10–15 минут до заказа. Что вы хотите упаковать?',
  az: 'Başqaları ilə müqayisə etməyəcəyəm, özümüz haqqında deyim: Bakıda öz istehsalımız, öz laboratoriyamız, 4+1 və 3+1 çap, sifarişdən əvvəl 10–15 dəqiqəyə pulsuz nümunə. Nə qablaşdırmaq istəyirsiniz?',
  en: "I won't compare us with others, but here is what we have: our own plant in Baku, in-house laboratory, 4+1 and 3+1 printing, and a free sample in 10–15 minutes before you order. What would you like to pack?",
  tr: "Başkalarıyla kıyaslamayacağım, kendimizi anlatayım: Bakü'de kendi üretimimiz, laboratuvarımız, 4+1 ve 3+1 baskı, siparişten önce 10–15 dakikada ücretsiz numune. Ne paketlemek istiyorsunuz?",
};
const ORDER_STATUS_RE =
  /(?:мой|наш|моего|нашего)\s+заказ|заказ\p{L}*\s+(?:ещё\s+|еще\s+)?не\s+(?:приш|приех|готов|получ)|статус\p{L}*\s+заказ|sifarişim|sifariş(?:in)?\s+(?:statusu|hardadır|haradadır)|(?:my|our)\s+order|order\s+status|siparişim|sifariş\p{L}*\s+(?:hələ\s+)?(?:gəlm|çatm|gecik)|sipariş\p{L}*\s+(?:h[aâ]l[aâ]\s+)?(?:gelme|gecik)/iu;
const ORDER_LATE_RE = /не\s+(?:приш|приех|готов|получ|привез)|задерж|опазд|gəlm|çatm|gecik|hazır\s+deyil|(?:not|n.t)\s+(?:\p{L}+\s+)?(?:arrive|come|ready|receive)|late(?!\p{L})|delay|gelme|ulaşma/iu;
const SORRY = { ru: 'Извините за неудобства. ', az: 'Narahatlığa görə üzr istəyirik. ', en: 'We are sorry for the inconvenience. ', tr: 'Yaşadığınız aksaklık için özür dileriz. ' };
const ORDER_STATUS = {
  ru: (c, calls) => `Статус заказа я не вижу, его подскажет менеджер: ${c.salesPhone}, ${c.salesEmail}.${!calls ? '' : ' Или оставьте здесь номер заказа и телефон — передам, чтобы вам перезвонили.'}`,
  az: (c, calls) => `Sifarişin statusunu görmürəm, onu menecer deyəcək: ${c.salesPhone}, ${c.salesEmail}.${!calls ? '' : ' Və ya sifariş nömrəsini və telefonunuzu burada yazın — sizə zəng etmələri üçün ötürəcəyəm.'}`,
  en: (c, calls) => `I can't see order status; our manager can tell you: ${c.salesPhone}, ${c.salesEmail}.${!calls ? '' : ' Or leave your order number and phone here and I will ask them to call you back.'}`,
  tr: (c, calls) => `Sipariş durumunu göremiyorum, yöneticimiz söyleyebilir: ${c.salesPhone}, ${c.salesEmail}.${!calls ? '' : ' Ya da sipariş numaranızı ve telefonunuzu buraya yazın, sizi aramaları için ileteyim.'}`,
};
const NO_PHONE_RE =
  /не\s+(?:хочу|буду|могу)\s+(?:\p{L}+\s+){0,2}(?:телефон|номер|контакт)|без\s+(?:телефон|номер)|nömrə\p{L}*\s+(?:vermək\s+istəmirəm|verməyəcəyəm)|(?:don.?t|not)\s+(?:want\s+to\s+)?(?:give|leave|share)\s+(?:you\s+)?my\s+(?:phone|number|contact)|numaramı\s+(?:vermek\s+istemiyorum|vermem)/iu;
const NO_PHONE = {
  ru: (c) => `Хорошо, это не обязательно. Можно оставить e-mail или самим написать на ${c.salesEmail}, позвонить ${c.officePhone}. Если есть вопросы — отвечу здесь.`,
  az: (c) => `Yaxşı, bu məcburi deyil. E-mail yaza, özünüz ${c.salesEmail} ünvanına yaza və ya ${c.officePhone} nömrəsinə zəng edə bilərsiniz. Sualınız varsa, burada cavab verəcəyəm.`,
  en: (c) => `That's fine, it is optional. You can leave an email, write to ${c.salesEmail} or call ${c.officePhone} yourself. If you have questions, I will answer here.`,
  tr: (c) => `Sorun değil, zorunlu değil. E-posta bırakabilir, ${c.salesEmail} adresine yazabilir veya ${c.officePhone} numarasını arayabilirsiniz. Sorularınızı burada yanıtlarım.`,
};
const VISIT_RE =
  /экскурси|(?:можно|могу|хочу|можем|хотим)\s+(?:ли\s+)?(?:к\s+вам\s+)?(?:приехать|подъехать|посетить|заехать)|(?:sabah|bu\s+gün|sizə|fabrikə)?\s*gələ\s+bilər(?:əm|ik)|ekskursiya|(?:can|may)\s+(?:i|we)\s+(?:visit|come)|ziyaret\s+ed|gelebilir\s+mi/iu;
const VISIT = {
  ru: (c, a) => `О визите лучше договориться заранее: ${c.officePhone}. Адрес: ${a}. Фабрика открыта Пн–Пт, 09:00–18:00.`,
  az: (c, a) => `Gəlişi əvvəlcədən razılaşdırmaq yaxşıdır: ${c.officePhone}. Ünvan: ${a}. Fabrik bazar ertəsi – cümə, 09:00–18:00 açıqdır.`,
  en: (c, a) => `It is best to arrange a visit in advance: ${c.officePhone}. Address: ${a}. The factory is open Mon–Fri, 09:00–18:00.`,
  tr: (c, a) => `Ziyareti önceden ayarlamak en iyisi: ${c.officePhone}. Adres: ${a}. Fabrika Pzt–Cum, 09:00–18:00 açık.`,
};
const WHERE_BUY_RE = /где\s+(?:\p{L}+\s+){0,2}(?:купить|заказать|приобрести)|как\s+(?:\p{L}+\s+)?(?:заказать|купить|сделать\s+заказ)|(?:haradan|necə)\s+(?:ala|sifariş)|(?:where|how)\s+(?:can|do)\s+(?:i|we)\s+(?:buy|order)|nasıl\s+sipariş|nereden\s+al/iu;
const WHERE_BUY = {
  ru: 'Заказать можно прямо здесь: напишите товар, размеры и тираж от 20 000 коробок и оставьте телефон или e-mail. Менеджер рассчитает цену до 3 рабочих дней. Коробки изготавливаем под заказ.',
  az: 'Elə burada sifariş verə bilərsiniz: məhsulu, ölçüləri və 20 000 qutudan başlayan tirajı yazın, telefon və ya e-mail qoyun. Menecer qiyməti 3 iş gününə qədər hesablayacaq. Qutuları sifarişlə hazırlayırıq.',
  en: 'You can order right here: tell me the product, dimensions and quantity from 20,000 boxes, and leave a phone number or email. Our manager will prepare a quote within 3 business days. Boxes are made to order.',
  tr: 'Buradan sipariş verebilirsiniz: ürünü, ölçüleri ve 20.000 kutudan başlayan adedi yazın, telefon veya e-posta bırakın. Yöneticimiz teklifi 3 iş günü içinde hazırlar. Kutuları sipariş üzerine üretiyoruz.',
};
function smallTalk(text, lang, contacts, notifies = false) {
  const pick = (map) => map[lang] || map.ru;
  if (WEEKEND_RE.test(text) && OPEN_RE.test(text)) return pick(WEEKEND);
  if (ORDER_STATUS_RE.test(text)) return (ORDER_LATE_RE.test(text) ? pick(SORRY) : '') + pick(ORDER_STATUS)(contacts, notifies);
  if (NO_PHONE_RE.test(text)) return pick(NO_PHONE)(contacts);
  if (VISIT_RE.test(text)) return pick(VISIT)(contacts, contacts.address[lang] || contacts.address.ru);
  if (COMPARE_RE.test(text)) return pick(COMPARE);
  if (WHERE_BUY_RE.test(text)) return pick(WHERE_BUY);
  if (EXPENSIVE_RE.test(text)) return pick(EXPENSIVE);
  if (THINKING_RE.test(text) && text.length < 80) return pick(THINKING);
  return '';
}

// Условия отгрузки — первым предложением: на «привезёте?» нужен прямой ответ.
const PICKUP = {
  ru: 'Доставки нет, заказ забирают самовывозом с фабрики в Баку: на палетах, целиком, хранение частями не предусмотрено. Документы для внутренних перевозок и экспорта даём. Изготовление — ориентировочно до одной недели, точный срок фиксируется в договоре.',
  az: 'Çatdırılma yoxdur, sifariş Bakıdakı fabrikdən özünü götürmə ilə təhvil verilir: paletlərdə, tam partiya şəklində. Daxili daşıma və ixrac sənədlərini veririk. İstehsal təxminən 1 həftəyə qədərdir, dəqiq müddət müqavilədə təsdiqlənir.',
  en: 'We do not deliver; orders are picked up from our factory in Baku: on pallets, as a full batch. We provide documents for domestic transport and export. Production takes roughly up to 1 week; the exact date is fixed in the contract.',
  tr: 'Teslimat hizmetimiz yok, siparişler Bakü\'deki fabrikamızdan teslim alınır: paletlerde, tam parti olarak. Yurt içi taşıma ve ihracat belgelerini veriyoruz. Üretim yaklaşık 1 haftaya kadar sürer, kesin tarih sözleşmede belirlenir.',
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
const minOrderText = (lang) => SALES_FACTS.minOrderQuantity.toLocaleString({ en: 'en-US', tr: 'tr-TR' }[lang] || 'ru-RU').replace(/[\u00a0\u202f]/g, ' ');

/** Заявку создать не удалось: неверный контакт или лимит (CODE_REVIEW H2). */
function leadFailureReply(code, lang, contacts) {
  const invalid = code === 'lead_contact_invalid' || code === 'lead_contact_required';
  if (lang === 'az') {
    return invalid
      ? `Bu nömrəni tanıya bilmədim. Telefonu +994 50 123 45 67 formatında və ya e-mail ünvanınızı yazın. Ofis: ${contacts.officePhone}, ${contacts.salesEmail}.`
      : `Müraciətinizi indi qəbul edə bilmirəm. Zəhmət olmasa, menecerlə birbaşa əlaqə saxlayın: ${contacts.salesPhone}, ${contacts.salesEmail}.`;
  }
  if (lang === 'en') {
    return invalid
      ? `I couldn't recognise that number. Please write your phone as +994 50 123 45 67 or leave an email. Office: ${contacts.officePhone}, ${contacts.salesEmail}.`
      : `I can't accept another request right now. Please contact our manager directly: ${contacts.salesPhone}, ${contacts.salesEmail}.`;
  }
  if (lang === 'tr') {
    return invalid
      ? `Bu numarayı tanıyamadım. Lütfen telefonunuzu +994 50 123 45 67 biçiminde veya e-posta adresinizi yazın. Ofis: ${contacts.officePhone}, ${contacts.salesEmail}.`
      : `Şu anda yeni bir talep alamıyorum. Lütfen yöneticimizle doğrudan iletişime geçin: ${contacts.salesPhone}, ${contacts.salesEmail}.`;
  }
  return invalid
    ? `Не получилось распознать номер. Напишите телефон в формате +994 50 123 45 67 или оставьте email. Офис: ${contacts.officePhone}, ${contacts.salesEmail}.`
    : `Сейчас не могу принять ещё одну заявку. Пожалуйста, свяжитесь с менеджером напрямую: ${contacts.salesPhone}, ${contacts.salesEmail}.`;
}

/** Повтор: с этим контактом заявка уже есть за последние сутки. */
function leadDuplicateReply(leadId, lang, contacts) {
  if (lang === 'az') return `Bu əlaqə ilə müraciətiniz artıq qeydə alınıb: **${leadId}**. Yeni detalları bildirmək üçün zəng edin: ${contacts.officePhone}.`;
  if (lang === 'en') return `Your request with these contacts is already registered: **${leadId}**. To add details, please call ${contacts.officePhone}.`;
  if (lang === 'tr') return `Bu iletişim bilgileriyle talebiniz zaten kayıtlı: **${leadId}**. Yeni ayrıntılar için arayın: ${contacts.officePhone}.`;
  return `Заявка с этими контактами уже есть: **${leadId}**. Новые детали можно сообщить по телефону ${contacts.officePhone}.`;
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
  const original = String(message || '').trim();
  // CODE_REVIEW M1: история — только проверенные элементы {role, content:string}.
  history = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-40)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000), ...(m.emotion ? { emotion: String(m.emotion) } : {}) }));
  const lang = detectLanguage(original, preferredLang, defaultLang);
  // Правила работают с исправленным текстом; в заявку и переписку идёт то, что написал посетитель.
  const text = normalizeInput(original, lang);
  const contacts = VERIFIED_COMPANY_CONTACTS;
  const addr = contacts.address[lang] || contacts.address.ru;
  const hours = contacts.workingHours[lang] || contacts.workingHours.ru;

  // Retrieve relevant pages from crawled site knowledge base
  const ragHits = kb ? kb.retrieve(text, lang, { topK: 4 }) : [];
  const sources = kb ? kb.sourcesFor(text, lang) : [];

  const quantity = extractQuantity(text);
  const fefco = extractFefco(text);
  const contact = readVisitorContact({ history, text: original });
  const badContact = !contact.given && hasContactDetails(text);

  let emotion = 'warm';
  let reply = '';
  let leadCard = null;
  let followUpChips = getDefaultChips(lang);
  const order = readVisitorOrder({ history, text, lang });
  const waitingName = Boolean(contact.phone || contact.email) && !contact.name;
  order.contactGiven = waitingName;
  order.name = contact.name;
  order.named = contact.named;
  // «Коробка для телефонов» — это про товар, а не про контакты: название товара в выборе темы не участвует.
  const named = isExcluded(text) ? null : extractProduct(text, { active: order.active });
  const generic = !named || PRODUCT_INTENT_RE.test(named.core) ? text : text.replace(named.core, ' ');
  const classified = classifyIntent(generic, { quantity, fefco });
  const { scores } = classified;
  // «Подойдёт для экспорта в Россию?» — вопрос о географии, а не о яблоках.
  const intent = classified.intent === 'fruit' && productGroup(text) !== 'fruit' ? (order.fresh.product ? null : 'delivery') : classified.intent;
  const lastReply = [...history].reverse().find((m) => m.role === 'assistant')?.content || '';
  const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content || '';
  const talk =
    isAffirmation(text) && isComplaint(lastUser) ? (AFTER_COMPLAINT[lang] || AFTER_COMPLAINT.ru)(contacts) : kb || history.length ? smallTalk(text, lang, contacts, Boolean(leadStore?.notifies)) : '';
  const management = managementReply(text, lang);
  // «Есть документы на краски для пищевых коробок?», «How many boxes do you produce per day?» — вопросы о фабрике, а не новый заказ.
  const asksFactory = factTopics(text).some((t) => t === 'materialDocs' || t === 'capacity' || t === 'grades' || t === 'iso') && !order.fresh.dimensions && !order.fresh.quantity;
  const orderKind = management || asksFactory ? null : chooseOrderReply({ order, intent, scores, text, history });

  // «Есть коробки для бутылок?» — сначала подходящая страница сайта, потом вопросы о заказе.
  const productFact =
    kb && orderKind === 'details' && order.fresh.product && !order.dimensions && !order.quantity && QUESTION_RE.test(text) ? findSiteAnswer(text, kb, lang) : null;

  // Факт прямо с сайта вместо общего ответа о продукции. Цены, техданные и «не производим» остаются за шаблонами ниже.
  const siteFact =
    kb && [null, 'catalog', 'company', 'fefco', 'thermo'].includes(intent) && !orderKind && !talk && !scores.price && !scores.stock && !BUYING_RE.test(text)
      ? findSiteAnswer(text, kb, lang)
      : null;

  // Марки, сертификаты, мощность, форматы файлов: ответы фабрики важнее цитаты с сайта.
  const fact = !scores.price && !management && !BUYING_RE.test(text) ? factAnswer(text, lang) : '';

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
  else if (leadStore && badContact) {
    reply = leadFailureReply('lead_contact_invalid', lang, contacts);
  }
  // Контакт есть, имени нет: сначала спрашиваем имя, карточка — потом.
  else if (leadStore && contact.given && waitingName) {
    reply = askNameReply(lang);
  } else if (leadStore && (contact.given || contact.answered)) {
    const { phone, email, name } = contact;
    const contextText = [...history.filter((m) => m.role === 'user').slice(-6).map((m) => m.content), original].join(' | ');
    const ctxQty = order.quantity;
    const ctxDim = order.dimensions;
    const ctxFefco = fefco || extractFefco(contextText);

    const complained = history.some((m) => m.role === 'user' && isComplaint(m.content));
    let leadError = null;
    try {
      leadCard = await leadStore.create(
        {
          lang,
          phone,
          email,
          contactName: name,
          openQuestions: missingDetails(order, { name }).filter((x) => !complained || x.startsWith('имя')),
          product: describeProduct(order, lang),
          purpose: (describeProduct(order, lang) || contextText).slice(0, 240),
          construction: ctxFefco ? `FEFCO ${ctxFefco}` : '',
          dimensions: ctxDim || (order.weight && `вес ${order.weight}`),
          quantity: ctxQty,
          summary: contextText.slice(0, 600),
        },
        // history здесь — сообщения из базы сервера, не из браузера (CODE_REVIEW H2)
        { source: 'chat', transcript: [...history.slice(-12), { role: 'user', content: original }] }
      );
    } catch (err) {
      leadError = err?.code || 'lead_failed';
      leadCard = null;
    }

    emotion = leadCard ? 'excited' : 'warm';
    const warnText =
      leadCard?.warnings?.length > 0 && !leadCard.duplicate
        ? lang === 'az'
          ? ` Qeyd: minimum istehsal tirajı ${minOrderText(lang)} qutudur, amma SINajet-də pulsuz nümunə hazırlaya bilərik.`
          : lang === 'en'
            ? ` Note: our production MOQ is ${minOrderText(lang)} boxes, and we can also prepare a free SINajet sample.`
            : lang === 'tr'
              ? ` Not: minimum üretim adedimiz ${minOrderText(lang)} kutudur; ayrıca SINajet ile ücretsiz numune hazırlayabiliriz.`
              : ` Уточню: минимальный тираж производства — ${minOrderText(lang)} коробок, но на SINajet можем сделать бесплатный пробный образец.`
        : '';

    if (!leadCard) {
      reply = leadFailureReply(leadError, lang, contacts);
    } else if (leadCard.duplicate) {
      reply = leadDuplicateReply(leadCard.leadId, lang, contacts);
    } else {
      reply = leadCreatedReply({ lang, leadId: leadCard.leadId, name: contact.name, order, notifies: Boolean(leadStore.notifies), phone: contacts.officePhone, note: warnText });
    }
  }
  // 2b. Возражения, выходные, сравнение с другими
  else if (talk) {
    reply = talk;
  }
  // 2c. Заказ по шагам: товар → размеры → тираж → телефон (order-flow.mjs)
  else if (orderKind) {
    if (orderKind === 'details' && wantsFurniture(order, history, text)) reply = (FURNITURE_REPLY[lang] || FURNITURE_REPLY.ru)(contacts);
    else reply = orderKind === 'unit' ? unitReply({ order, history, lang, text }) : orderReply({ order: productFact ? { ...order, fresh: {} } : order, history, lang, text, kind: orderKind, phone: contacts.officePhone });
    if (productFact) {
      reply = `${productFact.reply} ${reply}`;
      sources.splice(0, sources.length, { title: productFact.page.h1 || productFact.page.title, url: productFact.page.url, lang: productFact.page.lang });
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
  // 5. Вопрос о руководстве — раньше цитаты с сайта
  else if (management) {
    emotion = 'neutral';
    reply = management;
  }
  // 6. Посторонняя тема или шутка — короткий отказ
  else if (intent === 'offtopic' || intent === 'joke') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Mən yalnız FLAZER qablaşdırması və büzməli karton üzrə kömək edirəm. Bu mövzuda sualınız var?';
    } else if (lang === 'en') {
      reply = 'I can only help with FLAZER packaging and corrugated cardboard. Do you have a question about that?';
    } else if (lang === 'tr') {
      reply = 'Yalnızca FLAZER ambalajı ve oluklu mukavva konusunda yardımcı olabilirim. Bu konuda sorunuz var mı?';
    } else {
      reply = 'Я помогаю только с упаковкой и гофрокартоном FLAZER. Есть вопрос об этом?';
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
  else if (fact && !/^not[A-Z]/.test(intent || '')) {
    emotion = 'neutral';
    reply = fact;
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
  } else if (intent === 'notThermo') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = 'Termoqutu istehsal etmirik. Ət, balıq, broyler və dondurulmuş məhsullar üçün 3 və 5 qatlı adi büzməli karton qutular hazırlayırıq. Belə qutu sizə uyğundurmu?';
    } else if (lang === 'en') {
      reply = 'We do not make thermo boxes. For meat, fish, broilers and frozen goods we produce regular 3- and 5-ply corrugated boxes. Would those work for you?';
    } else if (lang === 'tr') {
      reply = 'Termo kutu üretmiyoruz. Et, balık, tavuk ve donmuş ürünler için standart 3 ve 5 katlı oluklu kutular hazırlıyoruz. Böyle bir kutu işinizi görür mü?';
    } else {
      reply = 'Термокоробки мы не производим. Для мяса, рыбы, бройлеров и заморозки делаем обычные 3- и 5-слойные гофрокоробки. Подойдёт такой вариант?';
    }
  } else if (intent === 'notFurniture') {
    reply = (FURNITURE_REPLY[lang] || FURNITURE_REPLY.ru)(contacts);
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
  // 10. Pizza boxes — сертификат AQTA (ответы фабрики, п. 13)
  else if (intent === 'pizza') {
    emotion = 'excited';
    const catNote = formatCatalogSnippet(ragHits, lang);
    if (lang === 'az') {
      reply = `Bəli, pizza qutuları hazırlayırıq; qida ilə təmas üçün AQTA-nın təsdiqedici sertifikatı var. ${catNote} Hansı ölçü və tiraj (20 000-dən) planlaşdırırsınız?`;
    } else if (lang === 'en') {
      reply = `Yes, we make pizza boxes, and they have a food-contact certificate from AQTA, the Food Safety Agency of Azerbaijan. ${catNote} What box dimensions and quantity (from 20,000) are you considering?`;
    } else if (lang === 'tr') {
      reply = `Evet, pizza kutusu üretiyoruz; gıda teması için AQTA (Azerbaycan Gıda Güvenliği Ajansı) onay sertifikası var. ${catNote} Hangi ölçüler ve kaç adet (en az 20.000) düşünüyorsunuz?`;
    } else {
      reply = `Да, коробки для пиццы делаем, для контакта с пищей есть подтверждающий сертификат AQTA. ${catNote} Подскажите желаемые размеры и тираж от 20 000 штук?`;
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
      reply = 'Broyler, ət, balıq və dondurulmuş məhsullar üçün 3 və 5 qatlı büzməli karton qutular istehsal edirik (termoqutu hazırlamırıq). Hansı ölçü və tiraj (20 000-dən) maraqlandırır?';
    } else if (lang === 'en') {
      reply = 'We produce 3- and 5-ply corrugated boxes for broilers, meat, fish, and frozen goods (we do not make thermo boxes). What dimensions and batch size (20,000+) are you looking for?';
    } else if (lang === 'tr') {
      reply = 'Tavuk, et, balık ve donmuş ürünler için 3 ve 5 katlı oluklu kutular üretiyoruz (termo kutu üretmiyoruz). Hangi ölçüler ve adet (20.000+) gerekiyor?';
    } else {
      reply = 'Для бройлеров, мяса, рыбы и заморозки выпускаем 3- и 5-слойные гофрокоробки (термокоробки не производим). Подскажите нужные размеры и тираж от 20 000?';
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
      reply = 'Bəli! 4+1 və 3+1 çap avadanlıqlarımızla loqo, QR-kod və ştrixkod çap edirik, həmçinin öz laboratoriyamız var. Fərdi klişe və kəsim bıçaqları bir dəfə ödənilir və təkrar sifarişlərdə yenidən istifadə olunur. Hazır maketiniz varmı?';
    } else if (lang === 'en') {
      reply = 'Yes! We offer 4+1 and 3+1 printing for logos, QR codes, and barcodes, and we have an in-house lab. Custom printing plates and cutting dies are paid once and reused on repeat orders. Do you already have artwork or dimensions ready?';
    } else if (lang === 'tr') {
      reply = 'Evet! 4+1 ve 3+1 baskı hatlarımızla logo, QR kod ve barkod basıyoruz; ayrıca kendi laboratuvarımız var. Klişe ve kesim bıçakları bir kez ödenir ve tekrar siparişlerde kullanılır. Hazır tasarımınız veya ölçüleriniz var mı?';
    } else {
      reply = 'Да! У нас печать 4+1 и 3+1 — наносим логотип, QR-код и штрихкод, есть собственная лаборатория. Чертёж присылаете вы, мы можем внести в него изменения. Клише и высекальные ножи оплачиваются один раз и используются при повторных заказах. У вас уже есть макет или размеры?';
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
  // 18. Technical specs: конкретные показатели уже ответил fact-answers.mjs, здесь — общий обзор
  else if (intent === 'tech') {
    emotion = 'neutral';
    if (lang === 'az') {
      reply = '3 qatlı (T21–T27) və 5 qatlı (P31–P37) büzməli karton istehsal edirik: profillər B, C, E, 5 qatlıda BC və BE; ağ və qəhvəyi. Hansı göstərici maraqlandırır?';
    } else if (lang === 'en') {
      reply = 'We manufacture 3-ply (grades T21–T27) and 5-ply (P31–P37) corrugated board in B, C and E flutes, with BC and BE for 5-ply, in white and brown. Which specification do you need?';
    } else if (lang === 'tr') {
      reply = '3 katlı (T21–T27) ve 5 katlı (P31–P37) oluklu mukavva üretiyoruz: B, C ve E profilleri, 5 katlıda BC ve BE; beyaz ve kahverengi. Hangi özelliği öğrenmek istersiniz?';
    } else {
      reply = 'Выпускаем трёхслойный (марки Т21–Т27) и пятислойный (П31–П37) гофрокартон: профили B, C и E, у пятислойного — BC и BE; белый и бурый. Какой показатель вас интересует?';
    }
  }
  // 19. Contacts / Address / Hours
  else if (intent === 'contacts') {
    emotion = 'warm';
    if (lang === 'az') {
      reply = `Fabrikimizin ünvanı: ${addr}. İş saatları: ${hours}. Ofis telefonu: ${contacts.officePhone}, satış meneceri: ${contacts.salesPhone}, e-mail: ${contacts.email}. Görüş və ya nümunə üçün əlaqə nömrənizi qoymaq istəyərdinizmi?`;
    } else if (lang === 'en') {
      reply = `Our factory is located at ${addr}, open ${hours}. Office phone: ${contacts.officePhone}, sales manager: ${contacts.salesPhone}, email: ${contacts.email}. Would you like me to register a callback or quote request for you?`;
    } else if (lang === 'tr') {
      reply = `Fabrika adresimiz: ${addr}. Çalışma saatleri: ${hours}. Ofis telefonu: ${contacts.officePhone}, satış yöneticisi: ${contacts.salesPhone}, e-posta: ${contacts.email}. Sizi aramamız için numaranızı bırakmak ister misiniz?`;
    } else {
      reply = `Наша фабрика находится по адресу: ${addr}. График работы: ${hours}. Телефон офиса: ${contacts.officePhone}, менеджер по продажам: ${contacts.salesPhone}, почта: ${contacts.email}. Хотите, чтобы я сразу оформил заявку на обратный звонок или расчёт?`;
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
      reply = `Biz 3 və 5 qatlı büzməli karton, dördqapaqlı və özüyığılan qutular, mürəkkəb konstruksiyalar və karton arakəsmələr istehsal edirik. ${catNote} Hansı məhsul üçün ölçü və tiraj (20 000-dən) baxaq?`;
    } else if (lang === 'en') {
      reply = `We manufacture 3- and 5-ply corrugated cardboard, regular slotted and die-cut boxes, custom structures, telescopic boxes, and partitions. ${catNote} Which product are you looking to pack and what volume (20,000+) do you have in mind?`;
    } else if (lang === 'tr') {
      reply = `3 ve 5 katlı oluklu mukavva, standart ve kesimli kutular, özel tasarımlar ve seperatörler üretiyoruz. ${catNote} Hangi ürün için ölçü ve adet (20.000+) bakalım?`;
    } else {
      reply = `Мы выпускаем 3- и 5-слойный гофрокартон, четырёхклапанные и самосборные коробки, сложные конструкции и перегородки. ${catNote} Для какого товара подобрать упаковку и какой тираж от 20 000 вы планируете?`;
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

  if (!orderKind && !talk && !fact && intent === 'delivery' && !scores.leadtime) reply = PICKUP[lang] || PICKUP.ru;
  if (!orderKind && !talk && !fact && intent === 'delivery' && (WHERE_TO_RE.test(text) || TO_PLACE_RE.test(original))) reply = `${MARKETS[lang] || MARKETS.ru} ${reply}`;
  // Цена, скидка, остатки, марки и сертификаты: точный ответ даёт только человек.
  // Один и тот же абзац дважды подряд не повторяем.
  if (reply === lastReply && scores.sample) reply = SAMPLE_SHORT[lang] || SAMPLE_SHORT.ru;
  const pitched = history.some((m) => m.role === 'assistant' && isPitch(m.content));
  if (!leadCard && reply && isPitch(reply) && (isPitch(lastReply) || (pitched && intent === null))) {
    reply = lastReply.includes(nudge(lang)) ? `${nudge(lang)} ${(NEEDS_MANAGER[lang] || NEEDS_MANAGER.ru)(contacts)}` : nudge(lang);
  }
  if (!leadCard && !orderKind && !talk && ['price', 'tech', 'fefco'].includes(intent) && (scores.price || scores.stock || TECH_RED_RE.test(text)) && !fact && !reply.includes(contacts.salesPhone)) {
    reply = `${reply} ${(NEEDS_MANAGER[lang] || NEEDS_MANAGER.ru)(contacts)}`;
  }

  // Вместо имени задали вопрос: ответили на него и снова просим имя.
  if (leadStore && waitingName && !contact.given && !contact.answered && !reply.includes(askName(lang)) && !isComplaint(text)) reply = `${reply} ${askName(lang)}`;

  // Заявка оформлена — кнопки страниц под карточкой только отвлекают.
  if (leadCard) sources.length = 0;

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
