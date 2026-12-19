const SUPPORTED_LANGS = ['az', 'ru', 'en', 'tr'];

const LANG_NAMES = {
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

export function detectLanguage(text, preferredLang = 'auto', defaultLang = 'ru') {
  if (preferredLang && SUPPORTED_LANGS.includes(preferredLang)) {
    return preferredLang;
  }
  const sample = (text || '').trim();
  if (!sample) return SUPPORTED_LANGS.includes(defaultLang) ? defaultLang : 'ru';

  if (/[а-яёА-ЯЁ]/.test(sample)) return 'ru';
  if (/[əƏ]/.test(sample)) return 'az';

  const lower = sample.toLowerCase();
  const azHints =
    /\b(salam|qutu|qutular|məhsul|məhsullar|əlaqə|ünvan|şirkət|xidmət|qiymət|necə|harada|bəli|xeyr|istehsal|sifariş|haqqında)\b/i;
  if (azHints.test(lower)) return 'az';

  const trHints =
    /\b(merhaba|selam|kutu|kutular|ürün|ürünler|iletişim|adres|şirket|hizmet|hizmetler|fiyat|fiyatlar|fiyatları|nasıl|nerede|evet|hayır|üretim|sipariş|hakkında|ambalaj|mukavva|oluklu|teslimat|kargo|bilgi|lütfen|teşekkür|çalışma|saatleri|numara|numarası|nedir|nelerdir|istiyorum)\b/i;
  if (trHints.test(lower)) return 'tr';

  if (/[ğşçıöüĞŞÇİÖÜ]/.test(sample)) return 'tr';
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
    }
  }
  return tokens;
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

export class SiteKnowledgeBase {
  constructor(knowledge, options = {}) {
    this.knowledge = knowledge;
    this.pages = knowledge?.pages || [];
    this.options = {
      companyName: options.companyName || 'Our Company',
      companyDescription: options.companyDescription || '',
      systemPromptExtra: options.systemPromptExtra || '',
      defaultLang: options.defaultLang || 'ru',
    };
    this.intentRules = [...DEFAULT_INTENT_RULES, ...compileCustomRules(options.customIntentRules)];
    this.docStats = [];
    this.df = new Map();
    this.avgDocLen = 1;
    this._buildIndex();
  }

  _buildIndex() {
    this.docStats = [];
    this.df = new Map();
    let totalLen = 0;

    for (const page of this.pages) {
      const titleTokens = tokenize(`${page.title || ''} ${page.h1 || ''} ${(page.breadcrumbs || []).join(' ')}`);
      const bodyTokens = tokenize(`${page.description || ''} ${page.text || ''}`);
      const tfTitle = new Map();
      const tfBody = new Map();

      for (const t of titleTokens) tfTitle.set(t, (tfTitle.get(t) || 0) + 1);
      for (const t of bodyTokens) tfBody.set(t, (tfBody.get(t) || 0) + 1);

      const seen = new Set([...tfTitle.keys(), ...tfBody.keys()]);
      for (const t of seen) this.df.set(t, (this.df.get(t) || 0) + 1);

      const docLen = Math.max(1, bodyTokens.length + titleTokens.length);
      totalLen += docLen;
      this.docStats.push({ page, tfTitle, tfBody, docLen });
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

  retrieve(query, lang, { topK = 8 } = {}) {
    const qTokens = [...new Set(tokenize(query))];
    const N = Math.max(1, this.docStats.length);
    const k1 = 1.5;
    const b = 0.75;

    const matchedIntents = this.intentRules.filter((rule) => rule.re.test(query));
    const numericCodes = query.match(/\b\d{3,5}\b/g) || [];

    const scored = this.docStats.map(({ page, tfTitle, tfBody, docLen }) => {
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
        } else if ((page.text || '').includes(code)) {
          score += 4;
        }
      }

      const basePath = this._stripLangPrefix(page.path);
      for (const intent of matchedIntents) {
        if (this._matchesIntent(intent, basePath)) {
          score += intent.boost;
        }
      }

      if (page.lang === lang) {
        score = score > 0 ? score * 1.85 + 0.5 : 0.2;
      } else {
        score *= 0.45;
      }

      return { page, score, basePath };
    });

    scored.sort((a, b) => b.score - a.score);

    const picked = [];
    const seenBasePaths = new Set();

    for (const item of scored) {
      if (picked.length >= topK) break;
      if (seenBasePaths.has(item.basePath)) continue;
      if (item.page.lang !== lang) {
        const localized = this.pages.find(
          (p) => p.lang === lang && this._stripLangPrefix(p.path) === item.basePath
        );
        const chosen = localized || item.page;
        seenBasePaths.add(item.basePath);
        picked.push({ page: chosen, score: item.score });
      } else {
        seenBasePaths.add(item.basePath);
        picked.push({ page: item.page, score: item.score });
      }
    }

    return picked;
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

  buildPromptMessages({ query, history = [], lang }) {
    const recentUserContext = history
      .filter((m) => m.role === 'user')
      .slice(-2)
      .map((m) => m.content)
      .join(' ');
    const retrievalQuery = recentUserContext ? `${query} ${recentUserContext}` : query;

    const topPages = this.retrieve(retrievalQuery, lang, { topK: 6 });
    const directory = this.getSiteDirectory(lang);
    const contactsPage = this._findContactsPage(lang);
    const contactsBlock = contactsPage
      ? `URL: ${contactsPage.url}\n${(contactsPage.text || '').slice(0, 700)}`
      : '';

    let contextBudget = 9000;
    const contextBlocks = [];
    for (const { page } of topPages) {
      const crumbs = Array.isArray(page.breadcrumbs) && page.breadcrumbs.length ? `Раздел: ${page.breadcrumbs.join(' / ')}\n` : '';
      const header = `### ${page.h1 || page.title}\nURL: ${page.url}\n${crumbs}`;
      const bodyLimit = Math.min(2400, Math.max(500, contextBudget - header.length));
      if (contextBudget <= 300) break;
      const body = page.text.length > bodyLimit ? `${page.text.slice(0, bodyLimit)}…` : page.text;
      const block = `${header}${body}`;
      contextBlocks.push(block);
      contextBudget -= block.length;
    }

    const companyTitle = this.options.companyName;
    const companyDesc = this.options.companyDescription ? ` (${this.options.companyDescription})` : '';

    const systemPrompt = [
      `Ты — AI-ассистент сайта «${companyTitle}»${companyDesc}.`,
      'Твоя база знаний получена исключительно путём краулинга публичных страниц сайта.',
      '',
      'Строгие правила:',
      `1. Отвечай на языке пользователя: ${LANG_NAMES[lang] || lang}.`,
      '2. Опирайся ТОЛЬКО на факты из разделов «Карта сайта» и «Найденные страницы» ниже. Никогда не выдумывай цены, сроки, телефоны, адреса, характеристики или товары, которых нет в контексте.',
      '3. Если на сайте нет точных данных (например, цен или индивидуальных условий), честно скажи, что эта информация не указана на сайте, и предложи связаться с компанией через контакты или ссылку на нужную страницу.',
      '4. Когда упоминаешь конкретный товар, услугу или раздел, добавляй аккуратную Markdown-ссылку `[Название](URL)` из предоставленных URL.',
      '5. Отвечай структурно, дружелюбно и по делу (используй короткие списки, когда перечисляешь товары или контакты).',
      ...(this.options.systemPromptExtra ? ['', 'Дополнительные инструкции:', this.options.systemPromptExtra] : []),
      '',
      '## Карта сайта (на языке пользователя)',
      directory,
      ...(contactsBlock ? ['', '## Официальные контакты (из краулинга)', contactsBlock] : []),
      '',
      '## Найденные страницы (контент краулинга)',
      contextBlocks.join('\n\n---\n\n'),
    ].join('\n');

    const safeHistory = history
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));

    return {
      messages: [
        { role: 'system', content: systemPrompt },
        ...safeHistory,
        { role: 'user', content: query },
      ],
      sources: topPages.slice(0, 5).map(({ page }) => ({
        title: page.h1 || page.title,
        url: page.url,
        lang: page.lang,
      })),
    };
  }
}

// Backwards-compatible alias
export const FlazerKnowledgeBase = SiteKnowledgeBase;
