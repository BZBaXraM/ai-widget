/**
 * Один ход текстового диалога (задачи 0, 2, 3, 4, 8, 10 этапа 1).
 *
 *  1. Проверка сообщения и лимитов, диалог по conversation_id (история — из базы, не из браузера).
 *  2. Выбор движка: модель (по умолчанию), шаблоны — только страховка (жалобы, контакты для заявки,
 *     модель не настроена или недоступна, исчерпан дневной бюджет или лимит посетителя).
 *     Приветствия, бессмыслица, оффтоп и повторы получают готовый ответ без модели (chat-guard.mjs).
 *  3. Модель получает неизменный системный промпт, историю, найденные фрагменты и инструмент open_page.
 *     Сервер проверяет URL перехода: только страницы из базы знаний сайта.
 *     Текст модели проходит проверку по источникам до показа посетителю (ReplyFilter).
 *  4. Каждый запрос к модели пишется в журнал (llm_requests) с токенами, временем и ошибкой.
 *
 * События для потоковой выдачи: meta, delta, action, done, error.
 */
import { detectLanguage, turkicByWords, turkicScores } from './rag.mjs';
import { buildAssistantSystemPrompt, buildChatMessages, buildRewriteMessages, OPEN_PAGE_TOOL } from './prompt.mjs';
import { estimateMessagesTokens } from './llm.mjs';
import { screenMessage, buildEvidence, foreignWords, ReplyFilter } from './chat-guard.mjs';
import { UsageLimits, ModelBudget } from './usage-limits.mjs';
import { isAffirmation, isBareAnswer, isTranslitRussian } from './order-flow.mjs';
import { overviewLine, overviewStep } from './overview.mjs';
import { factText } from './fact-answers.mjs';
import { findNavigationPage } from './site-answers.mjs';
import { generateSalesReply, getOrderState, isComplaint, hasContactDetails, answersNameQuestion, directReply } from './sales-dialogue.mjs';
import { SALES_FACTS, VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
import { normalizeTextForTts } from './voice-profile.mjs';
import { isConversationId } from './store.mjs';
import { t } from './messages.mjs';

export class ChatError extends Error {
  constructor(code, status, message, extra = {}) {
    super(message);
    this.code = code;
    this.statusCode = status;
    this.extra = extra;
  }
}

const NAV_RE =
  /(?<![\p{L}])(откр[оы]\p{L}*|покаж\p{L}*|показ\p{L}*|перейд\p{L}*|перейти|перекин\p{L}*|направ\p{L}*\s+на|ссылк\p{L}*\s+на|страниц\p{L}*|раздел\p{L}*|aç\p{L}*|göstər(?!ici)\p{L}*|keç\p{L}*|səhifə\p{L}*|bölmə\p{L}*|open|show|go\s+to|navigate|page|göster\p{L}*|git|sayfa\p{L}*)(?![\p{L}])/iu;

/** Просьба открыть раздел — нужна «сильная» модель (действие). */
export function isNavigationRequest(text) {
  return NAV_RE.test(String(text || ''));
}

// «Хочу посмотреть каталог», «yenilikləri oxumaq istəyirəm»: просьба без слов «открой» и «покажи».
const LOOK_RE = /(?<!\p{L})(?:посмотр|почита|взгля|загля|bax(?!ış)|oxu|view|see(?!\p{L})|read(?!\p{L})|look|browse|bak(?!ı|ü)|incele|oku)\p{L}*/iu;
const OFFERED_PAGE_RE = /(?:откры|показать|перейти|aç|göstər|keç|open|show|göster)[^?\n]*\?\s*$/iu;

/**
 * Просил ли посетитель страницу. Без просьбы модели запрещено её открывать: на «sabah gələ bilərəm?» и
 * «bütün nə bildiyin var» она открывала раздел вместо ответа. Разрешение не приказ: открывать ли, решает модель.
 */
export function mayOpenPage(text, { history = [], kb = null, lang = 'ru' } = {}) {
  if (isNavigationRequest(text) || LOOK_RE.test(String(text || ''))) return true;
  const last = [...history].reverse().find((m) => m.role === 'assistant');
  if (!last) return false;
  if (isAffirmation(text)) return OFFERED_PAGE_RE.test(String(last.content || ''));
  // «А теперь новости» сразу после открытой страницы.
  return Boolean(last.meta?.action) && String(text).length <= 40 && Boolean(findNavigationPage(text, kb, lang));
}

/** «25000», «+994 50 …», «ivan@mail.ru», «40x30x20»: по такому сообщению язык не определить. */
export function hasNoLanguage(text) {
  const rest = String(text || '').replace(/[^\s@]+@[^\s@]+|https?:\/\/\S+/g, ' ').replace(/\d+\s*[xх×*]\s*(?=\d)/giu, ' ').replace(/\d\s*(?:mm|cm|sm|m)(?!\p{L})/giu, ' ');
  return !/\p{L}/u.test(rest);
}

const ENGLISH_WORDS =
  /(?<!\p{L})(?:hello|hi|hey|price|prices|pricing|cost|order|orders|delivery|deliver|shipping|terms|payment|box|boxes|cardboard|corrugated|packaging|samples?|quantity|catalogue?|products?|address|phone|contacts?|manager|website|thanks|thank|please|yes|help|open|show|page|the|how|what|when|where|why|who|which|is|are|do|does|can|you|your|we|need|want|for|and|have|with|about|working|hours|free|lead|time)(?!\p{L})/giu;
/** «price?», «Hello», «delivery terms?»: латиница без букв и слов других языков, и английских слов не меньше половины. */
function isShortEnglish(s) {
  const words = s.match(/\p{L}+/gu) || [];
  if (!words.length || /[^\x00-\x7f]/.test(words.join('')) || turkicByWords(s)) return false;
  return (s.match(ENGLISH_WORDS) || []).length * 2 >= words.length;
}

/**
 * Язык ответа: явные признаки в тексте важнее языка интерфейса
 * (кириллица → ru, ə → az), иначе — язык интерфейса, иначе — определение по словам.
 */
export function resolveLang(text, preferred, fallback = 'ru') {
  const s = String(text || '');
  if (/[а-яё]/i.test(s)) return 'ru';
  if (/[əƏ]/.test(s)) return 'az';
  // Набрано латиницей: «qiymet necedi» и «how much do you…» на русской странице — это не русский.
  if (isTranslitRussian(s)) return 'ru';
  if (!['az', 'tr'].includes(preferred)) {
    const turkic = turkicByWords(s);
    if (turkic) return turkic;
  }
  // Азербайджанский и турецкий делят много слов: язык страницы меняем только при явном перевесе другого.
  else {
    const score = turkicScores(s.replace(/(?<!\p{L})(?:ambalaj|nedir)(?!\p{L})/giu, ' '));
    const other = preferred === 'az' ? 'tr' : 'az';
    if (score[other] - score[preferred] >= 4) return other;
  }
  if (preferred !== 'en' && isShortEnglish(s)) return 'en';
  if (preferred !== 'en' && (s.match(/(?<![\p{L}])(?:the|how|much|many|what|do|does|you|need|we|is|are|can|for|boxes|price|where|your|have|deliver|want)(?![\p{L}])/giu) || []).length >= 2) return 'en';
  if (['ru', 'az', 'en', 'tr'].includes(preferred)) return preferred;
  return detectLanguage(s, 'auto', fallback);
}

/** Сколько последних сообщений читают шаблоны, чтобы помнить заказ. */
const ORDER_HISTORY = 40;

const contactVars = () => ({ phone: VERIFIED_COMPANY_CONTACTS.salesPhone, email: VERIFIED_COMPANY_CONTACTS.salesEmail });

export class ChatService {
  /**
   * @param {object} deps
   * @param {object} deps.cfg     конфиг (config.mjs)
   * @param {object} deps.store   MemoryStore | PgStore
   * @param {object|null} deps.llm  LlmClient
   * @param {() => object|null} deps.getKb  текущая база знаний (SiteKnowledgeBase)
   * @param {object|null} deps.leadStore
   */
  constructor({ cfg, store, llm = null, getKb, leadStore = null, ttsSigner = null, leadGuard = null, limits = null, onAlert = () => {}, logger = console }) {
    this.cfg = cfg;
    this.store = store;
    this.llm = llm;
    this.getKb = getKb;
    this.leadStore = leadStore;
    this.ttsSigner = ttsSigner;
    this.leadGuard = leadGuard;
    this.logger = logger;
    this.promptCache = new Map();
    this.limits = limits || new UsageLimits({ store, cfg });
    this.budget = new ModelBudget({ store, cfg, onAlert });
    this.active = new Map(); // ответы, которые готовятся сейчас: посетитель или диалог → число
  }

  /** Занимает место для ответа; false — этот посетитель или диалог уже ждёт ответа. */
  _enter(keys) {
    if (keys.some(({ key, max }) => max > 0 && (this.active.get(key) || 0) >= max)) return null;
    for (const { key } of keys) this.active.set(key, (this.active.get(key) || 0) + 1);
    return () => {
      for (const { key } of keys) {
        const n = (this.active.get(key) || 1) - 1;
        if (n > 0) this.active.set(key, n);
        else this.active.delete(key);
      }
    };
  }

  _systemPrompt(kb, lang) {
    const key = `${lang}:${kb ? kb.knowledge?.crawledAt || kb.pages.length : 'none'}`;
    let p = this.promptCache.get(key);
    if (!p) {
      p = buildAssistantSystemPrompt({
        channel: 'text',
        lang,
        pages: kb ? kb.listPages(lang) : [],
        companyName: 'FLAZER',
        systemPromptExtra: this.cfg.systemPromptExtra,
      });
      if (this.promptCache.size > 20) this.promptCache.clear();
      this.promptCache.set(key, p);
    }
    return p;
  }

  /**
   * @param {object} p
   * @param {string} p.message
   * @param {string} [p.conversationId]
   * @param {string} [p.lang]  язык интерфейса виджета
   * @param {string} [p.clientHash]
   * @param {string} [p.subnetHash]
   * @param {boolean} [p.enforceLimits]  дневные лимиты посетителя (false — администратор, eval)
   * @param {string} [p.userAgent]
   * @param {{engine?:string, model?:string}} [p.overrides]  только для администратора (eval)
   * @param {AbortSignal} [p.signal]
   * @param {(event:string, data:object)=>void} [p.emit]
   */
  async handle(params) {
    const { conversationId = null, clientHash = null, enforceLimits = true, lang: uiLang = 'auto', message } = params;
    // Параллельные вопросы одного диалога не видят истории друг друга, а поток запросов одного посетителя
    // умножает расход, поэтому следующий вопрос принимается после ответа на предыдущий.
    const keys = [];
    if (isConversationId(conversationId)) keys.push({ key: `conv:${conversationId}`, max: 1 });
    if (enforceLimits && clientHash) keys.push({ key: `client:${clientHash}`, max: this.cfg.chatMaxConcurrent ?? 4 });
    const leave = this._enter(keys);
    if (!leave) {
      const lang = resolveLang(message, uiLang, this.cfg.defaultLang);
      throw new ChatError('busy', 429, t('busy', lang));
    }
    try {
      return await this._handle(params);
    } finally {
      leave();
    }
  }

  async _handle({
    message,
    conversationId = null,
    lang: uiLang = 'auto',
    clientHash = null,
    subnetHash = null,
    enforceLimits = true,
    userAgent = null,
    overrides = {},
    signal = null,
    emit = () => {},
  }) {
    const text = typeof message === 'string' ? message.trim() : '';
    let lang = resolveLang(text, uiLang, this.cfg.defaultLang);
    const maxLen = this.cfg.maxMessageChars || 1000;
    if (!text) throw new ChatError('empty', 400, t('empty', lang));
    if (text.length > maxLen) throw new ChatError('too_long', 400, t('too_long', lang, { max: maxLen }));

    // Диалог: существующий по conversation_id или новый.
    let convId = isConversationId(conversationId) ? conversationId : null;
    if (convId) {
      // Чужой conversation_id не продолжаем: в истории могут быть контакты другого человека (ревью этапа 1, L4).
      const conv = await this.store.getConversation(convId);
      if (!conv || (conv.clientHash && clientHash && conv.clientHash !== clientHash)) convId = null;
    }
    // Телефон, число, имя или «sm» языка не несут: продолжаем на языке предыдущей реплики посетителя.
    if (convId) {
      const recent = (await this.store.getMessages(convId, { limit: 6 })).reverse();
      const previous = recent.find((m) => m.role === 'user' && m.meta?.lang);
      if (previous && (hasNoLanguage(text) || isBareAnswer(text, recent.find((m) => m.role === 'assistant')?.content))) lang = previous.meta.lang;
    }
    if (convId && (await this.store.countMessages(convId)) >= (this.cfg.maxConversationMessages || 100)) {
      throw new ChatError('conversation_too_long', 409, t('conversation_too_long', lang), { conversationId: convId });
    }

    // Шаблонам нужна вся переписка: по ней собирается заказ. Модели — только последние сообщения (это деньги).
    const modelLimit = this.cfg.historyMaxMessages || 10;
    const fullHistory = convId ? await this.store.getMessages(convId, { limit: Math.max(ORDER_HISTORY, modelLimit) }) : [];

    // Жалобы и контакты для заявки отвечают шаблоны: это бесплатно и не должно теряться из-за лимита.
    const templateOnly = isComplaint(text) || hasContactDetails(text) || answersNameQuestion({ message: text, history: fullHistory });
    // Свой, отдельный предел у них всё же есть: иначе телефон в тексте снимал бы дневной лимит совсем.
    if (enforceLimits) {
      const visitor = { client: clientHash, subnet: subnetHash };
      const admitted = templateOnly ? await this.limits.admitContact(visitor) : await this.limits.admitMessage({ ...visitor, newConversation: !convId });
      if (!admitted.ok) throw new ChatError('daily_limit', 429, t(templateOnly || !this._leadsNotify() ? 'daily_limit_no_call' : 'daily_limit', lang, contactVars()));
    }
    if (!convId) {
      convId = await this.store.createConversation({ lang, channel: 'text', clientHash, userAgent, siteUrl: this.cfg.publicSiteUrl });
    }
    emit('meta', { conversationId: convId, lang });

    const history = fullHistory.slice(-modelLimit);
    const userMessageId = await this.store.addMessage(convId, { role: 'user', content: text, meta: { lang } });

    const kb = this.getKb();
    let engine = 'llm';
    if (overrides.engine === 'templates' || !this.llm?.enabled || templateOnly) engine = 'templates';

    let result = null;
    let fallbackEngine = engine === 'llm' ? 'templates-fallback' : 'templates';
    // Фильтр до ответа нужен и без модели: иначе на «расскажи анекдот» отвечал бы рекламный шаблон.
    // Для части рассказа фильтр не нужен: «дальше» два раза подряд — это две части, а не повтор вопроса.
    const step = templateOnly ? null : overviewStep({ message: text, history: fullHistory });
    if (step?.kind === 'overview') {
      const reply = factText('overview', lang);
      emit('delta', { text: reply });
      result = { reply, engine: 'guard', model: null, action: null, sources: [], usage: null, emotion: 'warm', followUpChips: [] };
    } else if (!templateOnly && !step) result = await this._screen({ text, lang, history, fullHistory, emit });
    if (!result && engine === 'llm') {
      const client = enforceLimits ? clientHash : null;
      const r = await this._runLlm({ text, lang, history, kb, convId, userMessageId, overrides, client, step, signal, emit });
      if (r?.denied) fallbackEngine = r.denied === 'budget' ? 'templates-budget' : 'templates-limit';
      else result = r;
    }
    if (!result) {
      result = await this._runTemplates({ text, lang, history: fullHistory, kb, emit, engine: fallbackEngine, convId, clientHash });
    }

    const meta = {
      engine: result.engine,
      model: result.model,
      action: result.action,
      sources: result.sources,
      usage: result.usage,
      leadId: result.leadCard?.leadId || null,
      ...(result.error ? { error: result.error } : {}),
      ...(result.guard?.length ? { guard: result.guard } : {}),
    };
    if (result.reply || result.action) {
      await this.store.addMessage(convId, { role: 'assistant', content: result.reply || '', meta });
    }

    const final = {
      conversationId: convId,
      reply: result.reply || '',
      action: result.action || null,
      sources: result.sources || [],
      engine: result.engine,
      model: result.model,
      usage: result.usage || null,
      detectedLang: lang,
      emotion: result.emotion || 'warm',
      ttsText: normalizeTextForTts(result.reply || '', lang, { emotion: result.emotion || 'warm' }),
      ttsToken: null,
      leadCard: result.leadCard || null,
      followUpChips: result.followUpChips || [],
      error: result.error || null,
    };
    // Разрешение озвучить именно этот ответ (POST /api/tts принимает только подписанный сервером текст).
    if (this.ttsSigner && final.ttsText) final.ttsToken = this.ttsSigner.sign(final.ttsText, { skipNormalization: true });
    // Разрешение на заявку из этого диалога (голосовой инструмент submit_order_lead → POST /api/leads).
    if (this.leadGuard) final.leadToken = this.leadGuard.issue(`conv:${convId}`);
    if (result.error && result.error !== 'aborted') {
      emit('error', { code: result.error, message: t(result.error, lang), conversationId: convId });
    }
    emit('done', final);
    return final;
  }

  /** Готовый ответ без обращения к модели или null, если вопрос нужно отдать модели. */
  async _screen({ text, lang, history, fullHistory, emit }) {
    const base = { engine: 'guard', model: null, action: null, sources: [], usage: null, emotion: 'warm', followUpChips: [] };
    const hit = screenMessage(text, history);
    if (!hit) {
      const reply = directReply({ message: text, history: fullHistory, lang });
      if (!reply) return null;
      emit('delta', { text: reply });
      return { ...base, reply, emotion: 'neutral' };
    }
    if (hit.kind === 'repeat') {
      const { content, meta } = hit.previous;
      emit('delta', { text: content });
      if (meta?.action) emit('action', meta.action);
      return { ...base, engine: 'guard-repeat', reply: content, action: meta?.action || null, sources: meta?.sources || [] };
    }
    if (hit.kind === 'greeting') {
      const r = await generateSalesReply({ message: text, history, preferredLang: lang, defaultLang: this.cfg.defaultLang });
      emit('delta', { text: r.reply });
      return { ...base, reply: r.reply, followUpChips: r.followUpChips };
    }
    const key = { thanks: 'guard_thanks', identity: this._leadsNotify() ? 'guard_identity' : 'guard_identity_no_call', gibberish: 'guard_gibberish', injection: 'guard_offtopic', offtopic: 'guard_offtopic' }[hit.kind];
    const reply = t(key, lang, contactVars());
    emit('delta', { text: reply });
    return { ...base, reply, emotion: hit.kind === 'thanks' ? 'warm' : 'neutral' };
  }

  /** Заявки кому-то отправляются: только тогда можно обещать звонок менеджера. */
  _leadsNotify() {
    return Boolean(this.leadStore?.channels?.length);
  }

  /** Заявки из чата: лимиты LeadGuard, переписка и диалог — с сервера (CODE_REVIEW H2). */
  _guardedLeadStore({ convId, clientHash }) {
    if (!this.leadStore) return null;
    const guard = this.leadGuard;
    const ref = `conv:${convId}`;
    return {
      notifies: this._leadsNotify(),
      create: async (payload, trusted = {}) => {
        const check = guard ? guard.check({ clientKey: clientHash, ref }) : { ok: true };
        if (!check.ok) {
          const err = new Error('Lead limit reached');
          err.statusCode = 429;
          err.code = check.code;
          throw err;
        }
        const lead = await this.leadStore.create(payload, { ...trusted, conversationId: convId });
        if (guard) guard.record({ clientKey: clientHash, ref });
        // Прежняя заявка может быть чужой: в чат возвращаем только её номер (ревью этапа 1, C1).
        return lead.duplicate ? { leadId: lead.leadId, duplicate: true } : lead;
      },
    };
  }

  async _runTemplates({ text, lang, history, kb, emit, engine, convId = null, clientHash = null }) {
    // «Открыть раздел» работает и без модели: страница — только из базы знаний.
    const page = isNavigationRequest(text) && !isComplaint(text) && !hasContactDetails(text) ? findNavigationPage(text, kb, lang) : null;
    if (page) {
      const title = page.h1 || page.title;
      const action = { type: 'open_page', url: page.url, title, reason: '' };
      const reply = t('opening_page', lang, { title, url: page.url });
      emit('delta', { text: reply });
      emit('action', action);
      const sources = [{ title, url: page.url, lang: page.lang }];
      return { reply, engine, model: 'flazer-sales-engine', action, sources, usage: null, emotion: 'warm', leadCard: null, followUpChips: [] };
    }
    const r = await generateSalesReply({
      message: text,
      history,
      preferredLang: lang,
      defaultLang: this.cfg.defaultLang,
      kb,
      leadStore: this._guardedLeadStore({ convId, clientHash }),
    });
    emit('delta', { text: r.reply });
    return {
      reply: r.reply,
      engine,
      model: r.model || 'flazer-sales-engine',
      action: null,
      sources: r.sources || [],
      usage: null,
      emotion: r.emotion,
      leadCard: r.leadCard,
      followUpChips: r.followUpChips,
    };
  }

  async _runLlm({ text, lang, history, kb, convId, userMessageId, overrides, client = null, step = null, signal, emit }) {
    const lastUser = [...history].reverse().find((m) => m.role === 'user');
    const retrievalQuery = lastUser && text.length < 60 ? `${text} ${lastUser.content.slice(0, 200)}` : text;
    const hits = kb ? kb.retrieve(retrievalQuery, lang, { topK: this.cfg.ragTopK || 20, maxPerPage: 6, onlyRelevant: true }) : [];
    // Сайт небольшой: остаток бюджета SITE_DATA_MAX_TOKENS заполняем прочими фрагментами на языке посетителя,
    // иначе поиск по словам пропускает факт, спрошенный другими словами. В «источники» ответа они не входят.
    const known = new Set(hits.map((h) => h.chunk));
    const rest = (kb?.docStats || []).filter((d) => d.page.lang === lang && !known.has(d.chunk));
    const orderState = step ? null : getOrderState({ message: text, history, lang });
    // Кнопки страниц под ответом; когда посетитель диктует заказ, они лишние.
    const sources = !kb || orderState?.dictating ? [] : kb.sourcesFor(text, lang);

    const tier = isNavigationRequest(text) ? 'strong' : 'fast';
    const messages = buildChatMessages({
      systemPrompt: this._systemPrompt(kb, lang),
      history: history.map((m) => ({ role: m.role, content: m.content })),
      hits: [...hits, ...rest],
      message: text,
      lang,
      orderState,
      note: overviewLine(step, lang),
      siteDataMaxTokens: this.cfg.siteDataMaxTokens || 5000,
    });
    const tools = kb ? [OPEN_PAGE_TOOL] : [];
    const toolChoice = !step && mayOpenPage(text, { history, kb, lang }) ? 'auto' : 'none'; // список инструментов прежний: он входит в кэш промпта

    let action = null;
    let model = null;
    const usage = { inputTokens: 0, outputTokens: 0 };
    const publicOrigin = (() => {
      try {
        return new URL(this.cfg.publicSiteUrl).origin;
      } catch {
        return null;
      }
    })();
    const resolvePage = (url) => {
      try {
        return kb?.resolvePage(url, { publicOrigin }) || null;
      } catch (err) {
        this.logger.warn?.(`[chat] page lookup failed: ${err.message}`);
        return null;
      }
    };
    // Источники ответа: системный промпт (факты, карта сайта), показанные модели фрагменты и прежние
    // ответы помощника. Слова посетителя источником не считаются.
    const evidence = buildEvidence(
      [
        messages[0].content,
        messages.at(-1).content.split('<visitor_question>')[0],
        ...history.filter((m) => m.role === 'assistant').map((m) => m.content),
      ].join('\n'),
      { questionText: [text, ...history.map((m) => m.content)].join('\n') }
    );
    const visitorText = [text, ...history.filter((m) => m.role === 'user').map((m) => m.content)].join('\n');
    const filter = new ReplyFilter({
      evidence,
      fallback: t('guard_unverified', lang, contactVars()),
      resolveUrl: (url) => resolvePage(url)?.url || null,
      emit: (chunk) => emit('delta', { text: chunk }),
      minOrder: SALES_FACTS.minOrderQuantity,
      lang,
      visitorText,
    });
    const journal = [];
    const onAttempt = (a) => {
      const inputTokens = a.usage?.inputTokens || 0;
      const outputTokens = a.usage?.outputTokens || 0;
      usage.inputTokens += inputTokens;
      usage.outputTokens += outputTokens;
      journal.push(this.store
        .logLlmRequest({
          conversationId: convId,
          messageId: userMessageId,
          provider: this.llm.cfg.provider,
          model: a.model,
          tier,
          inputTokens,
          outputTokens,
          cachedTokens: a.usage?.cachedTokens || 0,
          tokensEstimated: Boolean(a.usage?.estimated),
          costUsd: this.llm.estimateCostUsd(inputTokens, outputTokens, a.model),
          latencyMs: a.latencyMs,
          firstTokenMs: a.firstTokenMs ?? null,
          ok: a.ok,
          error: a.ok ? null : a.error,
          errorCode: a.ok ? null : a.errorCode,
          toolCalls: (a.toolCalls || []).map((c) => ({ name: c.name, arguments: c.arguments })),
        })
        .catch((err) => this.logger.error?.(`[chat] journal write failed: ${err.message}`)));
    };

    /** Один запрос к модели: резерв бюджета до него, фактический расход — после. */
    const askModel = async ({ input = messages, useTools = tools, onDelta = (chunk) => filter.push(chunk) } = {}) => {
      const maxOutput = this.llm.cfg.maxOutputTokens;
      const inputEstimate = estimateMessagesTokens(input) + estimateMessagesTokens([{ content: useTools }]);
      const reserved = inputEstimate + maxOutput;
      const slot = await this.budget.reserve({ tokens: reserved, usd: this.llm.estimateCostUsd(inputEstimate, maxOutput, overrides.model || this.llm.modelFor(tier)) });
      if (!slot.ok) return { denied: 'budget' };
      const before = usage.inputTokens + usage.outputTokens;
      try {
        const admitted = await this.limits.admitModel({ client, tokens: reserved });
        if (!admitted.ok) return { denied: admitted.code };
        try {
          return await this.llm.chat({
            messages: input,
            tools: useTools,
            toolChoice,
            tier,
            model: overrides.model || null,
            onDelta,
            signal,
            onAttempt,
          });
        } finally {
          await Promise.all(journal); // расход попал в журнал раньше, чем снят резерв
          await this.limits
            .settleModel({ client, reserved, actual: usage.inputTokens + usage.outputTokens - before })
            .catch((err) => this.logger.error?.(`[chat] limit counter failed: ${err.message}`));
        }
      } finally {
        slot.release();
      }
    };
    /** В ответ попал другой язык: хвост, который посетитель ещё не видел, модель переписывает один раз. */
    const fixLanguage = async () => {
      const held = filter.takeHeld();
      if (!held.trim()) return;
      let rewritten = '';
      try {
        const res = await askModel({ input: buildRewriteMessages(held, lang, foreignWords(held, lang, visitorText)), useTools: [], onDelta: (chunk) => (rewritten += chunk) });
        if (res.denied || res.finishReason === 'length') rewritten = '';
      } catch (err) {
        if (err.code === 'aborted' || signal?.aborted) throw err;
        this.logger.warn?.(`[chat] language rewrite failed: ${err.message}`);
        rewritten = '';
      }
      filter.releaseRewritten(rewritten || held);
    };
    const finish = (extra = {}) => {
      if (filter.violations.length) this.logger.warn?.(`[chat] ${convId}: reply filtered (${filter.violations.join(', ')})`);
      return { reply: filter.text.trim(), engine: 'llm', model, action, sources: sources.slice(0, 3), usage, emotion: 'warm', guard: filter.violations, ...extra };
    };

    try {
      for (let round = 0; round < 2; round++) {
        const res = await askModel();
        if (res.denied) {
          if (round === 0) return { denied: res.denied };
          break;
        }
        model = res.model;
        const cut = res.finishReason === 'length';
        filter.flush({ complete: !cut });
        await fixLanguage();
        const call = toolChoice === 'none' ? null : res.toolCalls.find((c) => c.name === 'open_page');
        if (!call) {
          if (cut && filter.text.trim()) filter.say(t('answer_cut', lang));
          break;
        }

        const page = resolvePage(call.arguments?.url);
        if (page) {
          action = {
            type: 'open_page',
            url: page.url,
            title: page.h1 || page.title,
            reason: String(call.arguments?.reason || '').slice(0, 200),
          };
          emit('action', action);
          if (!sources.some((s) => s.url === page.url)) sources.unshift({ title: action.title, url: page.url, lang: page.lang });
          if (!filter.text.trim()) filter.say(t('opening_page', lang, { title: action.title, url: page.url }));
          break;
        }
        if (filter.text.trim() || round === 1) break;
        // Неизвестный адрес: даём модели ещё одну попытку с подсказкой.
        messages.push({
          role: 'assistant',
          content: null,
          tool_calls: [
            {
              id: call.id,
              type: 'function',
              function: { name: 'open_page', arguments: call.rawArguments || JSON.stringify(call.arguments || {}) },
              ...(call.extraContent ? { extra_content: call.extraContent } : {}),
            },
          ],
        });
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ ok: false, error: 'URL is not a page of this site. Use an exact URL from the site map, or answer without navigation.' }),
        });
      }
    } catch (err) {
      this.logger.warn?.(`[chat] LLM failed (${err.code || 'error'}): ${err.message}`);
      filter.flush({ complete: false });
      if (err.code === 'aborted' || signal?.aborted) return finish({ error: 'aborted' });
      if (!filter.text.trim()) return null; // ничего не показали — отвечаем шаблоном
      return finish({ error: 'stream_failed' });
    }

    if (!filter.text.trim() && !action) return null;
    return finish();
  }
}
