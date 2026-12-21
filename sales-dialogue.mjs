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

const W = '(?<![\\p{L}\\p{N}])';
const WE = '(?![\\p{L}\\p{N}])';
const uRe = (body) => new RegExp(`${W}(?:${body})`, 'iu');
const uReFull = (body) => new RegExp(`${W}(?:${body})${WE}`, 'iu');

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

const JOKE_RE = uRe(
  'ха-?ха|хе-?хе|лол|шутк|анекдот|котик|кот\\s+влез|посмея|смешн|haha|hehe|lol|joke|funny|zarafat|gül|şaka|komik'
);

const DOUBT_RE = uRe(
  'сомнева|не\\s+знаю|боюсь|сложно\\s+выбр|помогите\\s+выбр|подскажите\\s+какую|не\\s+уверен|əmin\\s+deyil|bilmirəm|kömək\\s+edin|not\\s+sure|unsure|help\\s+me\\s+choose|emin\\s+değil|kararsız'
);

const OFFTOPIC_RE = uRe(
  'погод|рецепт|футбол|политик|криптовалют|биткоин|стих|песн|переведи\\s+текст|напиши\\s+код|weather|bitcoin|recipe|football|politics|write\\s+code|hava\\s+durumu|futbol|siyaset'
);

const NOT_PRODUCED_CAKE_RE = uRe('торт|кондитерск|пирожн|tort|şirniyyat|cake|pastry|pasta\\s+kutu');
const NOT_PRODUCED_THIN_RE = uRe('однослойн|тонк(?:ая|ие)\\s+короб|подарочн.*тонк|birqat|nazik\\s+qutu|thin\\s+retail|tek\\s+katman');
const NOT_PRODUCED_PALLET_RE = uRe('картонн\\p{L}*\\s+палет|karton\\s+palet|cardboard\\s+pallet');
const NOT_PRODUCED_ROLL_RE = uRe('бумаг\\p{L}*\\s+в\\s+рулон|бобин|продаёте\\s+бумаг|rulon\\s+kağız|paper\\s+roll|rulo\\s+kağıt');
const CABINET_RE = uRe(
  'личный\\s+кабинет|отслеживан\\p{L}*\\s+видео|видео\\s+производств|şəxsi\\s+kabinet|personal\\s+account|portal|tracking\\s+video|müşteri\\s+paneli'
);

const PIZZA_RE = uRe('пицц|pizza');
const THERMO_MEAT_RE = uRe(
  'бройлер|мяс|рыб|замороз|холодильн|морозильн|термокороб|broyler|ət|balıq|dondurul|soyuducu|meat|fish|frozen|broiler|thermo|et\\s+kutu|balık|donmuş|dondurulmuş'
);
const FRUIT_RE = uRe(
  'яблок|помидор|фрукт|овощ|экспорт|alma|pomidor|meyvə|tərəvəz|ixrac|apple|tomato|fruit|vegetable|export|elma|domates|meyve|sebze|ihracat'
);
const BOTTLE_RE = uRe('бутылк|вин[оа]|напитк|şüşə|şərab|içki|bottle|wine|beverage|şişe|şarap|içecek');
const SHOE_TEXTILE_RE = uRe('обув|текстил|одежд|ayaqqabı|tekstil|shoe|textile|ayakkabı');
const TILE_TECH_RE = uRe('техник|сантехник|кафел|плитк|стройматериал|texnika|kafel|metlax|appliance|tile|sanitary|seramik|fayans');

const PRICE_RE = uRe('цен[аыу]|скольк\\p{L}*\\s+стои|прайс|стоимост|расч[ёе]т|qiymət|neçəyə|hesabla|price|cost|quote|pricing|fiyat|ücret|teklif');
const STOCK_RE = uRe('остатк|наличи[еи]|на\\s+склад|готовые\\s+короб|anbarda|mövcud|stock|inventory|in\\s+stock|stok');
const MOQ_RE = uRe('минимальн\\p{L}*\\s+(?:тираж|заказ|парти)|тираж|от\\s+скольки|minimum|min\\s+order|moq|minimum\\s+sipariş');
const SAMPLE_RE = uRe('образец|пробн|sinajet|синаджет|nümunə|sample|prototype|numune');
const PRINT_RE = uRe('печат|логотип|qr|штрихкод|дизайн|клише|нож|высеч|çap|loqo|dizayn|klişe|print|logo|barcode|design|baskı|tasarım');
const PAYMENT_RE = uRe('оплат|предоплат|валют|ндс|договор|контракт|безнал|ödəniş|ədv|müqavilə|azn|payment|prepayment|vat|contract|ödeme|kdv|sözleşme');
const DELIVERY_RE = uRe('доставк|самовывоз|отгрузк|палет|фур[аыу]|склад|çatdırılma|özünü\\s+götürmə|palet|delivery|pickup|shipping|pallet|teslimat');
const LEADTIME_RE = uRe('срок|как\\s+быстро|сколько\\s+дней|недел|müddət|neçə\\s+gün|lead\\s+time|how\\s+long|teslim\\s+süresi');
const CONTACTS_RE = uRe('контакт|телефон|позвон|адрес|почт|email|e-mail|график|где\\s+находит|əlaqə|ünvan|telefon|iş\\s+saat|contact|phone|address|hours|iletişim|adres');
const TECH_SPEC_RE = uRe(
  'ect|bct|марк\\p{L}*\\s+картон|г\\/м|плотност|влагостойк|штабелир|iso|сертификат|профил|сло[йяеё]|fefco|sıxlıq|nəm|sertifikat|grade|gsm|moisture|stacking|certificate|nem|dayanım'
);
const COMPANY_RE = uRe('о\\s+компани|кто\\s+вы|расскажите\\s+о\\s+flazer|истори|завод|фабрик|şirkət\\s+haqqında|about\\s+(?:us|company|flazer)|şirket\\s+hakkında');
const CATALOG_RE = uRe('каталог|продукци|ассортимент|какие\\s+коробк|что\\s+производ|məhsul|kataloq|products|catalog|ürün|katalog');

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
  const kMatch = s.match(/(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*(?:тыс\.?|тысяч|min|bin|k)(?![\p{L}\p{N}])/iu);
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

function extractFefco(text) {
  const m = String(text || '').match(/\b(?:fefco\s*[-#№]?\s*)?(\d{3,4})\b/i);
  if (!m) return '';
  if (/fefco/i.test(text) || /^(0?2\d\d|0?3\d\d|0?4\d\d|0?7\d\d)$/.test(m[1])) {
    return m[1];
  }
  return '';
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

function formatCatalogSnippet(hits = [], lang = 'ru') {
  if (!hits.length) return '';
  const top = hits.slice(0, 2);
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
  else if (JOKE_RE.test(text)) {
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
  else if (OFFTOPIC_RE.test(text)) {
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
  else if (CABINET_RE.test(text)) {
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
  // 8. Not produced now: cake boxes, thin retail boxes, cardboard pallets, paper rolls
  else if (NOT_PRODUCED_CAKE_RE.test(text)) {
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
  } else if (NOT_PRODUCED_THIN_RE.test(text)) {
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
  } else if (NOT_PRODUCED_PALLET_RE.test(text)) {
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
  } else if (NOT_PRODUCED_ROLL_RE.test(text)) {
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
  else if (quantity !== null && quantity > 0 && quantity < SALES_FACTS.minOrderQuantity) {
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
  else if (PIZZA_RE.test(text)) {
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
  else if (fefco) {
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
  else if (FRUIT_RE.test(text)) {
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
  } else if (THERMO_MEAT_RE.test(text)) {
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
  } else if (BOTTLE_RE.test(text) || SHOE_TEXTILE_RE.test(text) || TILE_TECH_RE.test(text)) {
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
  else if (PRICE_RE.test(text) || STOCK_RE.test(text)) {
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
  else if (MOQ_RE.test(text) || SAMPLE_RE.test(text)) {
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
  else if (PRINT_RE.test(text)) {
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
  else if (PAYMENT_RE.test(text)) {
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
  else if (DELIVERY_RE.test(text) || LEADTIME_RE.test(text)) {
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
  else if (TECH_SPEC_RE.test(text)) {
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
  else if (CONTACTS_RE.test(text)) {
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
  else if (COMPANY_RE.test(text)) {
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
  else if (DOUBT_RE.test(text)) {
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
  else if (CATALOG_RE.test(text) || ragHits.length > 0) {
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
