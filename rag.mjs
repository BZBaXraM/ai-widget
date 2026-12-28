import { cleanSiteText } from './sales-knowledge.mjs';
import { chunkPages, CHUNK_DEFAULTS } from './chunker.mjs';

const SUPPORTED_LANGS = ['az', 'ru', 'en', 'tr'];

export const LANG_NAMES = {
  ru: 'Russian (Русский)',
  az: 'Azerbaijani (Azərbaycan dili)',
  en: 'English',
  tr: 'Turkish (Türkçe)',
};

const STOPWORDS = new Set([
  // ru
  'и', 'в', 'во', 'не', 'что', 'он', 'на', 'я', 'с', 'со', 'как', 'а', 'то', 'все', 'она', 'так',
  'его', 'но', 'да', 'ты', 'к', 'у', 'же', 'вы', 'за', 'бы', 'по', 'только', 'ее', 'мне', 'было',
  'вот', 'от', 'меня', 'еще', 'нет', 'о', 'из', 'ему', 'теперь', 'когда', 'даже', 'ну', 'вдруг',
  'ли', 'если', 'уже', 'или', 'ни', 'быть', 'был', 'него', 'до', 'вас', 'нибудь', 'опять', 'уж',
  'вам', 'ведь', 'там', 'потом', 'себя', 'ничего', 'ей', 'может', 'они', 'тут', 'где', 'есть',
  'надо', 'ней', 'для', 'мы', 'тебя', 'их', 'чем', 'была', 'сам', 'чтоб', 'без', 'будто', 'чего',
  'раз', 'тоже', 'себе', 'под', 'будет', 'ж', 'тогда', 'кто', 'этот', 'того', 'потому', 'этого',
  'какой', 'какие', 'какая', 'ваши', 'ваш', 'ваша', 'наш', 'про', 'это',
  // en
  'the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with',
  'he', 'as', 'you', 'do', 'at', 'this', 'but', 'his', 'by', 'from', 'they', 'we', 'say', 'her',
  'she', 'or', 'an', 'will', 'my', 'one', 'all', 'would', 'there', 'their', 'what', 'so', 'up',
  'out', 'if', 'about', 'who', 'get', 'which', 'go', 'me', 'are', 'is', 'can', 'your', 'our',
  // az / tr
  'və', 've', 'bir', 'bu', 'üçün', 'için', 'ilə', 'ile', 'da', 'də', 'de', 'ki', 'nə', 'ne',
  'var', 'yox', 'olan', 'olur', 'edir', 'hər', 'her', 'çox', 'çok', 'daha', 'ən', 'en',
]);

const DEFAULT_INTENT_RULES = [
  {
    re: /(контакт|телефон|позвон|номер|адрес|почт|email|e-mail|mail|офис|располож|карт|график|режим|работ|связ|əlaqə|ünvan|telefon|nömrə|ofis|iş saat|contact|phone|address|office|hours|call|location|iletişim|adres|numara)/i,
    pathKeywords: ['kontakty', 'contact', 'elaqe', 'iletisim'],
    boost: 8,
  },
  {
    re: /(продукц|каталог|товар|ассортимент|модел|məhsul|kataloq|product|catalog|shop|store|ürün|katalog)/i,
    pathKeywords: ['produktsiya', 'product', 'catalog', 'katalog', 'shop', 'mehsul', 'urun'],
    boost: 5,
  },
  {
    re: /(услуг|сервис|доставк|логистик|производств|заказ|индивидуальн|xidmət|çatdırılma|service|delivery|custom|hizmet|teslimat)/i,
    pathKeywords: ['uslugi', 'service', 'xidmet', 'hizmet', 'delivery', 'klientam'],
    boost: 7,
  },
  {
    re: /(компан|о вас|о нас|кто вы|истори|завод|преимущест|şirkət|haqqında|company|about|hakkında|şirket)/i,
    pathKeywords: ['kompaniya', 'about', 'company', 'haqqimizda', 'hakkimizda'],
    exactPaths: ['/'],
    boost: 6,
  },
  {
    re: /(цен|прайс|стоимост|тариф|оплат|услови|qiymət|ödəniş|price|pricing|cost|payment|fiyat|ödeme)/i,
    pathKeywords: ['price', 'pricing', 'tariff', 'klientam', 'payment', 'oplata'],
    boost: 6,
  },
  {
    re: /(поставщ|сырь|закуп|партнер|сотрудничеств|təchizat|tərəfdaş|supplier|partner|tedarik)/i,
    pathKeywords: ['postavshchikam', 'supplier', 'partner'],
    boost: 7,
  },
  {
    re: /(новост|блог|стать|событи|xəbər|news|blog|haber)/i,
    pathKeywords: ['novosti', 'news', 'blog', 'xeber', 'haber'],
    boost: 6,
  },
  {
    re: /(вопрос|faq|помощ|поддержк|suallar|help|support|yardım)/i,
    pathKeywords: ['faq', 'help', 'support', 'pomosh'],
    boost: 6,
  },
];

/** Баллы азербайджанского и турецкого по характерным словам (в том числе без диакритики). */
export function turkicScores(text) {
  // CODE_REVIEW H3: азербайджанский без «ə» не должен уходить в турецкий. Считаем признаки обоих языков:
  // буквы q и x есть в азербайджанском и отсутствуют в турецком алфавите; плюс характерные слова
  // (в том числе набранные без диакритики: «isteyirem», «melumat», «qiymet»).
  const lower = String(text || '').replace(/İ/g, 'i').toLowerCase();
  const AZ_WORDS =
    /(?<![\p{L}])(salam|qutu\p{L}*|məhsul\p{L}*|mehsul\p{L}*|əlaqə|elaqe|ünvan\p{L}*|unvan\p{L}*|şirkət|sirket|xidmət\p{L}*|qiymət\p{L}*|qiymet\p{L}*|necə|nece|neced[iı]\p{L}*|laz[ıi]md[ıi]\p{L}*|harada\p{L}*|neçə|bəli|xeyr|istehsal\p{L}*|sifariş\p{L}*|sifaris\p{L}*|haqqında|haqqinda|açın|göstərin|keçin|səhifə\p{L}*|bölmə\p{L}*|edirsiniz|istəyirəm|isteyirem|yoxdur|üçün|ucun|və|ilə|deyil|lazımdır|məlumat|melumat|ətraflı|etrafli|verin|zəhmət|zehmet|xahiş|xahis|almaq|olar|varmı|nədir|nedir\s+bu|çox|cox|yaxşı|yaxsi|sağ\s+ol|təşəkkür|çatdırılma\p{L}*|catdirilma\p{L}*|çatdırır\p{L}*|göndərin|gonderin|ölçü\p{L}*|olcu\p{L}*)(?![\p{L}])/giu;
  const TR_WORDS =
    /(?<![\p{L}])(merhaba|kutu\p{L}*|ürün\p{L}*|iletişim|adres\p{L}*|hizmet\p{L}*|fiyat\p{L}*|nasıl|nerede|evet|hayır|üretim\p{L}*|sipariş\p{L}*|hakkında|ambalaj\p{L}*|mukavva|oluklu|teslimat|kargo|bilgi\p{L}*|lütfen|teşekkür\p{L}*|çalışma|saatleri|numara\p{L}*|nedir|nelerdir|istiyorum|istiyoruz|almak|için|ile|değil|gerekiyor|mısınız|misiniz|yapıyor\p{L}*|var\s+mı|ne\s+kadar|çok|iyi)(?![\p{L}])/giu;
  const azWords = (lower.match(AZ_WORDS) || []).length;
  const trScore = (lower.match(TR_WORDS) || []).length * 2;
  // Буквы q/x учитываем только в тюркском тексте: в английском «boxes», «quote» они обычны.
  const turkic = azWords > 0 || trScore > 0 || /[çğışöüə]/.test(lower);
  const azScore = azWords * 2 + (turkic ? (lower.match(/[qx]/g) || []).length * 0.5 : 0);
  return { az: azScore, tr: trScore };
}

/** Азербайджанский или турецкий; null — не узнан. */
export function turkicByWords(text) {
  const { az, tr } = turkicScores(text);
  if (az > 0 || tr > 0) return az >= tr ? 'az' : 'tr';
  return null;
}

export function detectLanguage(text, preferredLang = 'auto', defaultLang = 'ru') {
  if (preferredLang && SUPPORTED_LANGS.includes(preferredLang)) {
    return preferredLang;
  }
  const sample = (text || '').trim();
  if (!sample) return SUPPORTED_LANGS.includes(defaultLang) ? defaultLang : 'ru';

  if (/[а-яёА-ЯЁ]/.test(sample)) return 'ru';
  if (/[əƏ]/.test(sample)) return 'az';

  const turkic = turkicByWords(sample);
  if (turkic) return turkic;
  if (/[ğşçıöüĞŞÇİÖÜ]/.test(sample)) return SUPPORTED_LANGS.includes(defaultLang) && defaultLang === 'az' ? 'az' : 'tr';
  if (/[a-zA-Z]/.test(sample)) return 'en';

  return SUPPORTED_LANGS.includes(defaultLang) ? defaultLang : 'ru';
}

export function tokenize(text) {
  if (!text) return [];
  const normalized = text.toLowerCase().replace(/ё/g, 'е').normalize('NFC');
  const rawTokens = normalized.match(/[\p{L}\p{N}]+/gu) || [];
  const tokens = [];
  for (const tok of rawTokens) {
    if (tok.length < 2 || STOPWORDS.has(tok)) continue;
    tokens.push(tok);
    if (tok.length >= 6 && /^[\p{L}]+$/u.test(tok)) {
      tokens.push(tok.slice(0, 5));
      if (tok.length >= 8) tokens.push(`${tok.slice(0, 7)}~`);
    }
  }
  return tokens;
}

/** decodeURIComponent, который не бросает исключение на «%E0%A4%A» и одиночном «%» (ревью этапа 1, M3). */
export function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function compileCustomRules(rawRules = []) {
  const compiled = [];
  for (const rule of rawRules) {
    if (!rule || typeof rule.pattern !== 'string') continue;
    try {
      compiled.push({
        re: new RegExp(rule.pattern, 'i'),
        pathBoosts: Array.isArray(rule.pathBoosts) ? rule.pathBoosts : [],
        boost: Number.isFinite(Number(rule.boost)) ? Number(rule.boost) : 6,
      });
    } catch {
      // skip invalid user regex
    }
  }
  return compiled;
}

/** Слова, которые есть почти в каждом вопросе и в названиях товаров: по ним страницу для кнопки не выбрать. */
const GENERIC_WORDS =
  /(?<!\p{L})(?:короб\p{L}*|гофрокороб\p{L}*|упаков\p{L}*|тара|тары|qutu\p{L}*|qablaşdırma\p{L}*|box(?:es)?|packag\p{L}*|packing|kutu\p{L}*|ambalaj\p{L}*)(?!\p{L})/giu;
const SOURCE_MIN_SCORE = 16;

export class SiteKnowledgeBase {
  constructor(knowledge, options = {}) {
    this.knowledge = knowledge;
    // Прежние сотрудники, контакты и мощность с сайта фабрикой отменены: ни модель, ни шаблоны их не видят.
    let cleaned = false;
    this.pages = (knowledge?.pages || []).map((p) => {
      const text = cleanSiteText(p.text);
      if (!p.text || text === p.text) return p;
      cleaned = true;
      return { ...p, text };
    });
    this.options = {
      companyName: options.companyName || 'Our Company',
      companyDescription: options.companyDescription || '',
      systemPromptExtra: options.systemPromptExtra || '',
      defaultLang: options.defaultLang || 'ru',
    };
    this.intentRules = [...DEFAULT_INTENT_RULES, ...compileCustomRules(options.customIntentRules)];
    this.pageByUrl = new Map(this.pages.map((p) => [p.url, p]));
    // Фрагменты: из базы/knowledge.chunks, иначе нарезаем страницы на лету.
    // Фрагменты, нарезанные прежней версией крупнее нынешнего предела, тоже нарезаем заново.
    const stored = Array.isArray(knowledge?.chunks) ? knowledge.chunks : [];
    const outdated = cleaned || stored.some((c) => (c.tokens || 0) > CHUNK_DEFAULTS.maxTokens * 1.5);
    this.chunks =
      stored.length > 0 && !outdated
        ? knowledge.chunks.filter((c) => this.pageByUrl.has(c.pageUrl))
        : chunkPages(this.pages);
    // Версия страницы на другом языке: «путь без префикса языка | язык» → страница.
    this.pageByBaseLang = new Map();
    for (const p of this.pages) {
      const key = `${this._stripLangPrefix(p.path)}|${p.lang}`;
      if (!this.pageByBaseLang.has(key)) this.pageByBaseLang.set(key, p);
    }
    this.docStats = [];
    this.df = new Map();
    this.avgDocLen = 1;
    this._buildIndex();
  }

  _buildIndex() {
    this.docStats = [];
    this.df = new Map();
    let totalLen = 0;

    for (const chunk of this.chunks) {
      const page = this.pageByUrl.get(chunk.pageUrl);
      if (!page) continue;
      const titleTokens = tokenize(
        `${page.title || ''} ${page.h1 || ''} ${chunk.heading || ''} ${(page.breadcrumbs || []).join(' ')}`
      );
      const bodyTokens = tokenize(`${chunk.ordinal === 0 ? page.description || '' : ''} ${chunk.text || ''}`);
      const tfTitle = new Map();
      const tfBody = new Map();

      for (const t of titleTokens) tfTitle.set(t, (tfTitle.get(t) || 0) + 1);
      for (const t of bodyTokens) tfBody.set(t, (tfBody.get(t) || 0) + 1);

      const seen = new Set([...tfTitle.keys(), ...tfBody.keys()]);
      for (const t of seen) this.df.set(t, (this.df.get(t) || 0) + 1);

      const docLen = Math.max(1, bodyTokens.length + titleTokens.length);
      totalLen += docLen;
      this.docStats.push({ page, chunk, tfTitle, tfBody, docLen });
    }
    this.avgDocLen = this.docStats.length > 0 ? totalLen / this.docStats.length : 1;
  }

  _stripLangPrefix(pagePath) {
    const stripped = String(pagePath || '/').replace(/^\/(az|en|ru|tr)(?=\/|$)/i, '');
    return stripped || '/';
  }

  _matchesIntent(intent, basePath) {
    const lower = basePath.toLowerCase();
    if (Array.isArray(intent.pathBoosts) && intent.pathBoosts.some((p) => lower === p || lower.startsWith(p))) {
      return true;
    }
    if (Array.isArray(intent.exactPaths) && intent.exactPaths.includes(lower)) {
      return true;
    }
    if (Array.isArray(intent.pathKeywords) && intent.pathKeywords.some((kw) => lower.includes(kw))) {
      return true;
    }
    return false;
  }

  /**
   * Поиск фрагментов (BM25 + бусты по интентам и кодам FEFCO).
   * Возвращает [{ page, chunk, score }]; не больше maxPerPage фрагментов с одной страницы.
   * onlyRelevant — отбросить фрагменты, в которых не совпало ничего из запроса.
   */
  retrieve(query, lang, { topK = 8, maxPerPage = 2, onlyRelevant = false } = {}) {
    const qTokens = [...new Set(tokenize(query))];
    const N = Math.max(1, this.docStats.length);
    const k1 = 1.5;
    const b = 0.75;

    const matchedIntents = this.intentRules.filter((rule) => rule.re.test(query));
    const numericCodes = query.match(/\b\d{3,5}\b/g) || [];

    const scored = this.docStats.map(({ page, chunk, tfTitle, tfBody, docLen }) => {
      let score = 0;

      for (const tok of qTokens) {
        const df = this.df.get(tok) || 0;
        if (!df) continue;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));

        const fBody = tfBody.get(tok) || 0;
        if (fBody > 0) {
          score += idf * ((fBody * (k1 + 1)) / (fBody + k1 * (1 - b + (b * docLen) / this.avgDocLen)));
        }

        const fTitle = tfTitle.get(tok) || 0;
        if (fTitle > 0) {
          score += idf * 3.0 * Math.min(2, fTitle);
        }
      }

      for (const code of numericCodes) {
        if ((page.path || '').includes(code) || (page.title || '').includes(code) || (page.h1 || '').includes(code)) {
          score += 12;
        } else if ((chunk.text || '').includes(code)) {
          score += 4;
        }
      }

      const textScore = score;
      const basePath = this._stripLangPrefix(page.path);
      for (const intent of matchedIntents) {
        if (this._matchesIntent(intent, basePath)) {
          score += intent.boost;
        }
      }
      const relevant = score > 0;

      if (page.lang === lang) {
        score = score > 0 ? score * 1.85 + 0.5 : 0.2;
      } else {
        score *= 0.45;
      }

      return { page, chunk, score, basePath, textScore, relevant };
    });

    scored.sort((a, b) => b.score - a.score);

    // Лучший по запросу фрагмент каждой страницы (scored отсортирован, но бусты у страницы общие).
    const bestByPage = new Map();
    for (const s of scored) {
      const cur = bestByPage.get(s.page.url);
      if (!cur || s.textScore > cur.textScore) bestByPage.set(s.page.url, s);
    }

    const picked = [];
    const perBasePath = new Map();
    const pickedChunkIds = new Set();

    for (const item of scored) {
      if (picked.length >= topK) break;
      if (onlyRelevant && !item.relevant) continue;
      let { page, chunk } = item;
      // Найдена страница на другом языке: ссылка — на версию на языке посетителя, а её фрагмент берём,
      // только если он сам отвечает на запрос; иначе оставляем найденный текст (ревью этапа 1, M4).
      if (page.lang !== lang) {
        const localized = this.pageByBaseLang.get(`${item.basePath}|${lang}`);
        if (localized) {
          const alt = bestByPage.get(localized.url);
          page = localized;
          if (alt && (alt.textScore > 0 || item.textScore === 0)) chunk = alt.chunk;
        }
      }
      const count = perBasePath.get(item.basePath) || 0;
      if (count >= maxPerPage || pickedChunkIds.has(chunk.id)) continue;
      perBasePath.set(item.basePath, count + 1);
      pickedChunkIds.add(chunk.id);
      picked.push({ page, chunk, score: item.score });
    }

    return picked;
  }

  /** Кнопки страниц под ответом: только страницы о том, что спросили; ничего близкого нет — без кнопок. */
  sourcesFor(text, lang, { limit = 3 } = {}) {
    let query = String(text || '').replace(GENERIC_WORDS, ' ');
    if (!/fefco/i.test(query)) query = query.replace(/\d+/g, ' ');
    const sources = [];
    const hits = this.retrieve(query, lang, { topK: 20, maxPerPage: 6, onlyRelevant: true });
    for (const { page, score } of hits) {
      const title = page.h1 || page.title;
      if (score < SOURCE_MIN_SCORE || score < hits[0].score * 0.6) break;
      if (!sources.some((s) => s.url === page.url || s.title === title)) sources.push({ title, url: page.url, lang: page.lang });
    }
    return sources.slice(0, limit);
  }

  /** Страницы на языке посетителя (для карты сайта и open_page). */
  listPages(lang) {
    const langPages = this.pages.filter((p) => p.lang === lang);
    return langPages.length > 0 ? langPages : this.pages.filter((p) => p.lang === this.options.defaultLang);
  }

  /**
   * Проверяет адрес для действия «открыть раздел»: только страницы из базы знаний этого сайта.
   * Принимает абсолютный URL или путь. Возвращает страницу или null.
   */
  resolvePage(rawUrl, { publicOrigin = null } = {}) {
    const value = String(rawUrl || '').trim();
    if (!value || value.length > 500) return null;
    let parsed;
    try {
      const base = publicOrigin || (this.pages[0] ? new URL(this.pages[0].url).origin : 'http://localhost');
      parsed = new URL(value, base);
    } catch {
      return null;
    }
    if (!/^https?:$/.test(parsed.protocol)) return null;
    const norm = (p) => (safeDecode(p || '/').replace(/\/+$/, '') || '/').toLowerCase();
    const wantPath = norm(parsed.pathname);
    for (const page of this.pages) {
      let pageUrl;
      try {
        pageUrl = new URL(page.url);
      } catch {
        continue;
      }
      if (pageUrl.origin !== parsed.origin) continue;
      if (norm(pageUrl.pathname) === wantPath) return page;
    }
    return null;
  }

  getSiteDirectory(lang) {
    const langPages = this.pages.filter((p) => p.lang === lang);
    const list =
      langPages.length > 0
        ? langPages
        : this.pages.filter((p) => p.lang === this.options.defaultLang).length > 0
          ? this.pages.filter((p) => p.lang === this.options.defaultLang)
          : this.pages;
    return list
      .slice(0, 80)
      .map((p) => `- ${p.h1 || p.title} (${p.url})${p.description ? ` — ${p.description}` : ''}`)
      .join('\n');
  }

  _findContactsPage(lang) {
    const isContact = (p) => /(kontakty|contacts?|elaqe|iletisim)/i.test(this._stripLangPrefix(p.path));
    return this.pages.find((p) => p.lang === lang && isContact(p)) || this.pages.find(isContact) || null;
  }
}

// Backwards-compatible alias
export const FlazerKnowledgeBase = SiteKnowledgeBase;
