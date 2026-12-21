/**
 * Один ход текстового диалога (задачи 0, 2, 3, 4, 8, 10 этапа 1).
 *
 *  1. Проверка сообщения и лимитов, диалог по conversation_id (история — из базы, не из браузера).
 *  2. Выбор движка: модель (по умолчанию), шаблоны — только страховка (жалобы, контакты для заявки,
 *     модель не настроена или недоступна), дневной потолок расхода — без обращения к модели.
 *  3. Модель получает неизменный системный промпт, историю, найденные фрагменты и инструмент open_page.
 *     Сервер проверяет URL перехода: только страницы из базы знаний сайта.
 *  4. Каждый запрос к модели пишется в журнал (llm_requests) с токенами, временем и ошибкой.
 *
 * События для потоковой выдачи: meta, delta, action, done, error.
 */
import crypto from 'node:crypto';
import { detectLanguage } from './rag.mjs';
import { buildAssistantSystemPrompt, buildChatMessages, OPEN_PAGE_TOOL } from './prompt.mjs';
import { generateSalesReply, isComplaint, hasContactDetails } from './sales-dialogue.mjs';
import { VERIFIED_COMPANY_CONTACTS } from './sales-knowledge.mjs';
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
  /(?<![\p{L}])(откр[оы]\p{L}*|покаж\p{L}*|показ\p{L}*|перейд\p{L}*|перейти|перекин\p{L}*|направ\p{L}*\s+на|ссылк\p{L}*\s+на|страниц\p{L}*|раздел\p{L}*|aç\p{L}*|göstər\p{L}*|keç\p{L}*|səhifə\p{L}*|bölmə\p{L}*|open|show|go\s+to|navigate|page|göster\p{L}*|git|sayfa\p{L}*)(?![\p{L}])/iu;

/** Просьба открыть раздел — нужна «сильная» модель (действие). */
export function isNavigationRequest(text) {
  return NAV_RE.test(String(text || ''));
}

/**
 * Язык ответа: явные признаки в тексте важнее языка интерфейса
 * (кириллица → ru, ə → az), иначе — язык интерфейса, иначе — определение по словам.
 */
export function resolveLang(text, preferred, fallback = 'ru') {
  const s = String(text || '');
  if (/[а-яё]/i.test(s)) return 'ru';
  if (/[əƏ]/.test(s)) return 'az';
  if (['ru', 'az', 'en', 'tr'].includes(preferred)) return preferred;
  return detectLanguage(s, 'auto', fallback);
}

export function hashClient(ip, salt = '') {
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 24);
}

export class ChatService {
  /**
   * @param {object} deps
   * @param {object} deps.cfg     конфиг (config.mjs)
   * @param {object} deps.store   MemoryStore | PgStore
   * @param {object|null} deps.llm  LlmClient
   * @param {() => object|null} deps.getKb  текущая база знаний (SiteKnowledgeBase)
   * @param {object|null} deps.leadStore
   */
  constructor({ cfg, store, llm = null, getKb, leadStore = null, ttsSigner = null, leadGuard = null, logger = console }) {
    this.cfg = cfg;
    this.store = store;
    this.llm = llm;
    this.getKb = getKb;
    this.leadStore = leadStore;
    this.ttsSigner = ttsSigner;
    this.leadGuard = leadGuard;
    this.logger = logger;
    this.promptCache = new Map();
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

  async _checkBudget() {
    const limitTokens = this.cfg.dailyTokenLimit || 0;
    const limitUsd = this.cfg.dailyBudgetUsd || 0;
    if (!limitTokens && !limitUsd) return { ok: true };
    const usage = await this.store.usageForDay();
    if (limitTokens && usage.totalTokens >= limitTokens) return { ok: false, usage };
    if (limitUsd && usage.costUsd >= limitUsd) return { ok: false, usage };
    return { ok: true, usage };
  }

  /**
   * @param {object} p
   * @param {string} p.message
   * @param {string} [p.conversationId]
   * @param {string} [p.lang]  язык интерфейса виджета
   * @param {string} [p.clientHash]
   * @param {string} [p.userAgent]
   * @param {{engine?:string, model?:string}} [p.overrides]  только для администратора (eval)
   * @param {AbortSignal} [p.signal]
   * @param {(event:string, data:object)=>void} [p.emit]
   */
  async handle({ message, conversationId = null, lang: uiLang = 'auto', clientHash = null, userAgent = null, overrides = {}, signal = null, emit = () => {} }) {
    const text = typeof message === 'string' ? message.trim() : '';
    const lang = resolveLang(text, uiLang, this.cfg.defaultLang);
    const maxLen = this.cfg.maxMessageChars || 2000;
    if (!text) throw new ChatError('empty', 400, t('empty', lang));
    if (text.length > maxLen) throw new ChatError('too_long', 400, t('too_long', lang, { max: maxLen }));

    // Диалог: существующий по conversation_id или новый.
    let convId = isConversationId(conversationId) ? conversationId : null;
    if (convId && !(await this.store.getConversation(convId))) convId = null;
    if (!convId) {
      convId = await this.store.createConversation({ lang, channel: 'text', clientHash, userAgent });
    } else if ((await this.store.countMessages(convId)) >= (this.cfg.maxConversationMessages || 200)) {
      throw new ChatError('conversation_too_long', 409, t('conversation_too_long', lang), { conversationId: convId });
    }
    emit('meta', { conversationId: convId, lang });

    const history = await this.store.getMessages(convId, { limit: this.cfg.historyMaxMessages || 10 });
    const userMessageId = await this.store.addMessage(convId, { role: 'user', content: text, meta: { lang } });

    const kb = this.getKb();
    const llmReady = Boolean(this.llm?.enabled);
    let engine = 'llm';
    if (overrides.engine === 'templates' || !llmReady) engine = 'templates';
    else if (isComplaint(text) || hasContactDetails(text)) engine = 'templates';

    let result;
    if (engine === 'llm') {
      const budget = await this._checkBudget();
      if (!budget.ok) {
        const reply = t('budget_exceeded', lang, {
          phone: VERIFIED_COMPANY_CONTACTS.officePhone,
          email: VERIFIED_COMPANY_CONTACTS.salesEmail,
        });
        emit('delta', { text: reply });
        result = { reply, engine: 'budget', model: null, action: null, sources: [], usage: null, emotion: 'neutral' };
      } else {
        result = await this._runLlm({ text, lang, history, kb, convId, userMessageId, overrides, signal, emit });
      }
    }
    if (!result) {
      result = await this._runTemplates({
        text,
        lang,
        history,
        kb,
        emit,
        engine: engine === 'llm' ? 'templates-fallback' : 'templates',
        convId,
        clientHash,
      });
    }

    const meta = {
      engine: result.engine,
      model: result.model,
      action: result.action,
      sources: result.sources,
      usage: result.usage,
      leadId: result.leadCard?.leadId || null,
      ...(result.error ? { error: result.error } : {}),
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

  /** Заявки из чата: лимиты LeadGuard, переписка и диалог — с сервера (CODE_REVIEW H2). */
  _guardedLeadStore({ convId, clientHash }) {
    if (!this.leadStore) return null;
    const guard = this.leadGuard;
    const ref = `conv:${convId}`;
    return {
      create: async (payload, trusted = {}) => {
        const check = guard ? guard.check({ clientKey: clientHash, ref }) : { ok: true };
        if (!check.ok) {
          const err = new Error('Lead limit reached');
          err.statusCode = 429;
          err.code = check.code;
          throw err;
        }
        const lead = await this.leadStore.create(payload, { ...trusted, conversationId: convId });
        if (guard && !lead.duplicate) guard.record({ clientKey: clientHash, ref });
        return lead;
      },
    };
  }

  async _runTemplates({ text, lang, history, kb, emit, engine, convId = null, clientHash = null }) {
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

  async _runLlm({ text, lang, history, kb, convId, userMessageId, overrides, signal, emit }) {
    const lastUser = [...history].reverse().find((m) => m.role === 'user');
    const retrievalQuery = lastUser && text.length < 60 ? `${text} ${lastUser.content.slice(0, 200)}` : text;
    const hits = kb ? kb.retrieve(retrievalQuery, lang, { topK: this.cfg.ragTopK || 6 }) : [];
    const sources = [];
    for (const { page } of hits) {
      if (!sources.some((s) => s.url === page.url)) sources.push({ title: page.h1 || page.title, url: page.url, lang: page.lang });
    }

    const tier = isNavigationRequest(text) ? 'strong' : 'fast';
    const messages = buildChatMessages({
      systemPrompt: this._systemPrompt(kb, lang),
      history: history.map((m) => ({ role: m.role, content: m.content })),
      hits,
      message: text,
    });
    const tools = kb ? [OPEN_PAGE_TOOL] : [];

    let reply = '';
    let action = null;
    let model = null;
    const usage = { inputTokens: 0, outputTokens: 0 };
    const onDelta = (chunk) => {
      reply += chunk;
      emit('delta', { text: chunk });
    };
    const onAttempt = (a) => {
      const inputTokens = a.usage?.inputTokens || 0;
      const outputTokens = a.usage?.outputTokens || 0;
      usage.inputTokens += inputTokens;
      usage.outputTokens += outputTokens;
      this.store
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
          costUsd: this.llm.estimateCostUsd(inputTokens, outputTokens),
          latencyMs: a.latencyMs,
          firstTokenMs: a.firstTokenMs ?? null,
          ok: a.ok,
          error: a.ok ? null : a.error,
          errorCode: a.ok ? null : a.errorCode,
          toolCalls: (a.toolCalls || []).map((c) => ({ name: c.name, arguments: c.arguments })),
        })
        .catch((err) => this.logger.error?.(`[chat] journal write failed: ${err.message}`));
    };

    const publicOrigin = (() => {
      try {
        return new URL(this.cfg.publicSiteUrl).origin;
      } catch {
        return null;
      }
    })();

    try {
      for (let round = 0; round < 2; round++) {
        const res = await this.llm.chat({ messages, tools, tier, model: overrides.model || null, onDelta, signal, onAttempt });
        model = res.model;
        const call = res.toolCalls.find((c) => c.name === 'open_page');
        if (!call) break;

        const page = kb?.resolvePage(call.arguments?.url, { publicOrigin }) || null;
        if (page && !action) {
          action = {
            type: 'open_page',
            url: page.url,
            title: page.h1 || page.title,
            reason: String(call.arguments?.reason || '').slice(0, 200),
          };
          emit('action', action);
          if (!sources.some((s) => s.url === page.url)) sources.unshift({ title: action.title, url: page.url, lang: page.lang });
          if (!reply.trim()) onDelta(t('opening_page', lang, { title: action.title, url: page.url }));
          break;
        }
        if (reply.trim() || round === 1) break;
        // Неизвестный адрес: даём модели ещё одну попытку с подсказкой.
        messages.push({
          role: 'assistant',
          content: null,
          tool_calls: [{ id: call.id, type: 'function', function: { name: 'open_page', arguments: call.rawArguments || JSON.stringify(call.arguments || {}) } }],
        });
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ ok: false, error: 'URL is not a page of this site. Use an exact URL from the site map, or answer without navigation.' }),
        });
      }
    } catch (err) {
      this.logger.warn?.(`[chat] LLM failed (${err.code || 'error'}): ${err.message}`);
      if (err.code === 'aborted' || signal?.aborted) {
        return { reply, engine: 'llm', model, action, sources, usage, error: 'aborted' };
      }
      if (!reply) return null; // ничего не показали — отвечаем шаблоном
      return { reply, engine: 'llm', model, action, sources, usage, error: 'stream_failed' };
    }

    if (!reply.trim() && !action) return null;
    return { reply, engine: 'llm', model, action, sources: sources.slice(0, 4), usage, emotion: 'warm' };
  }
}
