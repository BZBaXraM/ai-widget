/**
 * Слой работы с языковой моделью (задача 7 этапа 1).
 *
 * Все вызовы модели идут через LlmClient. Первый адаптер — OpenAI-совместимый API
 * (/chat/completions), он покрывает OpenAI (по умолчанию), Gemini, Groq, OpenRouter и др.
 * Возможности: потоковая выдача, вызов функций (tools), таймауты, резервная модель,
 * два уровня модели (fast — ответы, strong — действия). Ключ никогда не попадает в логи и ошибки.
 */

export const PROVIDER_DEFAULTS = Object.freeze({
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    // gemini-2.5-flash с 01.12.2026 Google сам направляет на gemini-3.5-flash-lite — указываем её явно.
    modelFast: 'gemini-3.5-flash-lite',
    modelStrong: 'gemini-3.5-flash-lite',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    modelFast: 'gpt-6-luna',
    modelStrong: 'gpt-6-luna',
  },
  groq: {
    baseUrl: 'https://api.groq.com/openai/v1',
    modelFast: 'llama-3.3-70b-versatile',
    modelStrong: 'llama-3.3-70b-versatile',
  },
  'openai-compatible': {
    baseUrl: '',
    modelFast: '',
    modelStrong: '',
  },
});

/**
 * Цены OpenAI, USD за 1M токенов [ввод, вывод], тариф Standard — https://developers.openai.com/api/docs/pricing
 * (сверено 23.12.2026). LLM_PRICE_* важнее для моделей из настроек; таблица нужна и для сравнения моделей в eval.
 */
export const MODEL_PRICES = Object.freeze({
  'gpt-6-luna': [0.1, 0.5],
  'gpt-5.6-luna': [0.2, 1.2],
  'gpt-5.4-mini': [0.75, 4.5],
  'gpt-6.1-terra': [1, 5],
  'gpt-5.6-terra': [2, 12],
  'gpt-6.2-sol': [2, 10],
});

export class LlmError extends Error {
  constructor(message, { code = 'llm_error', status = 0, retryable = false } = {}) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.status = status;
    this.retryable = retryable; // повтор на резервной модели — только для явно перечисленных сбоев
    this.partialContent = '';
    this.billable = false; // провайдер мог начать считать токены (запрос принят)
  }
}

/** Удаляет ключ API из любого текста, который может попасть в лог или ответ. */
function redact(text, secret) {
  let s = String(text ?? '');
  if (secret && secret.length >= 6) s = s.split(secret).join('***');
  return s.replace(/(key=|Bearer\s+)[A-Za-z0-9._-]{8,}/g, '$1***').slice(0, 500);
}

/** Грубая оценка токенов, если провайдер не вернул usage. */
export function estimateTokens(text) {
  const s = String(text || '');
  if (!s) return 0;
  return Math.ceil(s.length / 3.5);
}

export function estimateMessagesTokens(messages) {
  let total = 0;
  for (const m of messages || []) {
    total += 4 + estimateTokens(typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''));
    if (m.tool_calls) total += estimateTokens(JSON.stringify(m.tool_calls));
  }
  return total;
}

/**
 * Разбирает поток Server-Sent Events OpenAI-совместимого API.
 * Возвращает async-генератор JSON-объектов chunk.
 */
export async function* parseSseStream(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  const iterate = typeof body?.getReader === 'function'
    ? (async function* () {
        const reader = body.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) return;
            yield value;
          }
        } finally {
          reader.releaseLock?.();
        }
      })()
    : body;

  for await (const part of iterate) {
    buffer += typeof part === 'string' ? part : decoder.decode(part, { stream: true });
    // Одиночный CR — тоже конец строки (спецификация SSE); последний CR может быть началом CRLF из следующей части.
    buffer = buffer.replace(/\r(?=[^\n])/g, '\n');
    let idx;
    while ((idx = buffer.search(/\r?\n\r?\n/)) !== -1) {
      const rawEvent = buffer.slice(0, idx);
      buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
      const data = rawEvent
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (!data) continue;
      if (data === '[DONE]') return;
      try {
        yield JSON.parse(data);
      } catch {
        // пропускаем повреждённый фрагмент
      }
    }
  }
  buffer += decoder.decode(); // остаток многобайтового символа
  const tail = buffer.trim();
  if (tail.startsWith('data:')) {
    const data = tail.slice(5).trim();
    if (data && data !== '[DONE]') {
      try {
        yield JSON.parse(data);
      } catch {
        /* ignore */
      }
    }
  }
}

export function loadLlmConfig(env = process.env) {
  const provider = String(env.LLM_PROVIDER || 'openai').trim().toLowerCase();
  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS['openai-compatible'];
  const apiKey = String(
    env.LLM_API_KEY ||
      (provider === 'gemini' ? env.GEMINI_API_KEY : '') ||
      (provider === 'openai' ? env.OPENAI_API_KEY : '') ||
      (provider === 'groq' ? env.GROQ_API_KEY : '') ||
      ''
  ).trim();
  const model = String(env.LLM_MODEL || '').trim();
  const modelFast = String(env.LLM_MODEL_FAST || model || defaults.modelFast).trim();
  const modelStrong = String(env.LLM_MODEL_STRONG || model || defaults.modelStrong || modelFast).trim();
  const num = (v, d, min, max) => {
    const n = Number(v);
    return Number.isFinite(n) && v !== '' && v !== undefined ? Math.max(min, Math.min(max, n)) : d;
  };
  const known = MODEL_PRICES[modelFast] || [0, 0];
  return {
    provider,
    baseUrl: String(env.LLM_BASE_URL || defaults.baseUrl).trim().replace(/\/+$/, ''),
    apiKey,
    modelFast,
    modelStrong,
    modelFallback: String(env.LLM_MODEL_FALLBACK || '').trim(),
    temperature: num(env.LLM_TEMPERATURE, 0.3, 0, 2),
    maxOutputTokens: num(env.LLM_MAX_OUTPUT_TOKENS, 1024, 64, 8192),
    // Уровень рассуждений: none|minimal|low|medium|high, off — не передавать, пусто — минимум для модели.
    reasoningEffort: String(env.LLM_REASONING_EFFORT || '').trim().toLowerCase(),
    reasoningEffortStrong: String(env.LLM_REASONING_EFFORT_STRONG || '').trim().toLowerCase(),
    firstTokenTimeoutMs: num(env.LLM_FIRST_TOKEN_TIMEOUT_MS, 12000, 1000, 120000),
    totalTimeoutMs: num(env.LLM_TIMEOUT_MS, 45000, 2000, 300000),
    // Цены (USD за 1M токенов): по ним считаются отчёты и DAILY_BUDGET_USD. Пусто — из MODEL_PRICES.
    priceInputPerM: num(env.LLM_PRICE_INPUT_PER_M, known[0], 0, 1000),
    priceOutputPerM: num(env.LLM_PRICE_OUTPUT_PER_M, known[1], 0, 1000),
    pricesFromEnv: Number(env.LLM_PRICE_INPUT_PER_M) > 0 && Number(env.LLM_PRICE_OUTPUT_PER_M) > 0,
  };
}

/**
 * reasoning_effort для запроса или null. Токены рассуждений входят в лимит вывода и в счёт, поэтому
 * по умолчанию берём минимум: для 2.5 — none, для 3.x отключить нельзя — minimal (для действий — low).
 * У OpenAI рассуждения есть у gpt-5 и новее; вызов функций (open_page) в /chat/completions они принимают
 * только с reasoning_effort: none.
 */
export function reasoningEffortFor(cfg, model, tier) {
  const openai = cfg.provider === 'openai' && /^(?:gpt-(?:[5-9]|\d{2})|o\d)/.test(model);
  if (cfg.provider !== 'gemini' && !openai) return null;
  const explicit = tier === 'strong' ? cfg.reasoningEffortStrong || '' : cfg.reasoningEffort || '';
  if (explicit) return explicit === 'off' ? null : explicit;
  if (openai) return 'none';
  if (tier === 'strong') return 'low';
  return /gemini-2\.5/.test(model) ? 'none' : 'minimal';
}

/** Столько повторяемых сбоев подряд — и модель пропускается: посетитель не ждёт таймаут на каждом вопросе. */
const BREAKER_FAILURES = 3;
const BREAKER_PAUSE_MS = 60_000;

export class LlmClient {
  constructor(config = {}, { fetchImpl = globalThis.fetch, now = Date.now } = {}) {
    this.cfg = { ...loadLlmConfig({}), ...config };
    this.fetchImpl = fetchImpl;
    this.now = now;
    this.breakers = new Map(); // модель → { failures, openUntil, trial }
    this.noReasoningParam = new Set(); // модели, которые отвергли reasoning_effort
  }

  get enabled() {
    return Boolean(this.cfg.apiKey && this.cfg.baseUrl && this.cfg.modelFast);
  }

  describe() {
    return {
      enabled: this.enabled,
      provider: this.cfg.provider,
      modelFast: this.cfg.modelFast,
      modelStrong: this.cfg.modelStrong,
      modelFallback: this.cfg.modelFallback || null,
      temperature: this.cfg.temperature,
      maxOutputTokens: this.cfg.maxOutputTokens,
      reasoningEffort: reasoningEffortFor(this.cfg, this.modelFor('fast'), 'fast'),
      reasoningEffortStrong: reasoningEffortFor(this.cfg, this.modelFor('strong'), 'strong'),
    };
  }

  modelFor(tier) {
    return tier === 'strong' ? this.cfg.modelStrong || this.cfg.modelFast : this.cfg.modelFast;
  }

  /** model — чья цена нужна; без неё или для неизвестной модели берётся цена из настроек. */
  estimateCostUsd(inputTokens, outputTokens, model = null) {
    const c = this.cfg;
    const configured = [c.modelFast, c.modelStrong, c.modelFallback].includes(model);
    const known = model && !(configured && c.pricesFromEnv) ? MODEL_PRICES[model] : null;
    const [input, output] = known || [c.priceInputPerM, c.priceOutputPerM];
    return (inputTokens * input + outputTokens * output) / 1_000_000;
  }

  /** Можно ли обращаться к модели; после паузы пропускает один пробный запрос. */
  #admit(model) {
    const b = this.breakers.get(model);
    if (!b || b.failures < BREAKER_FAILURES) return true;
    if (b.trial || this.now() < b.openUntil) return false;
    b.trial = true;
    return true;
  }

  /** outcome: 'ok' — модель ответила (в том числе отказом 4xx), 'fail' — повторяемый сбой, 'aborted' — посетитель ушёл. */
  #settle(model, outcome) {
    if (outcome === 'ok') return void this.breakers.delete(model);
    const b = this.breakers.get(model) || { failures: 0, openUntil: 0, trial: false };
    b.trial = false;
    if (outcome === 'fail') {
      b.failures += 1;
      if (b.failures >= BREAKER_FAILURES) b.openUntil = this.now() + BREAKER_PAUSE_MS;
    }
    this.breakers.set(model, b);
  }

  /**
   * Один логический запрос к модели с резервной моделью.
   * @param {object} p
   * @param {Array} p.messages
   * @param {Array} [p.tools]  OpenAI-формат: [{type:'function', function:{name, description, parameters}}]
   * @param {'auto'|'none'} [p.toolChoice]  'none' — инструменты в запросе остаются, но вызвать их модель не может
   * @param {'fast'|'strong'} [p.tier]
   * @param {string} [p.model]  явная модель (для eval)
   * @param {(text:string)=>void} [p.onDelta]
   * @param {AbortSignal} [p.signal]
   * @param {(attempt:object)=>void} [p.onAttempt]  вызывается после каждой попытки (для журнала)
   */
  async chat({ messages, tools = null, toolChoice = 'auto', tier = 'fast', model = null, onDelta = null, signal = null, onAttempt = null } = {}) {
    if (!this.enabled) {
      throw new LlmError('LLM is not configured', { code: 'llm_disabled', retryable: false });
    }
    const primary = model || this.modelFor(tier);
    const chain = [primary];
    if (this.cfg.modelFallback && this.cfg.modelFallback !== primary) chain.push(this.cfg.modelFallback);

    let lastErr = null;
    for (const m of chain) {
      if (!this.#admit(m)) {
        lastErr ||= new LlmError(`${m} is paused after repeated failures`, { code: 'circuit_open', retryable: true });
        continue;
      }
      let emitted = false;
      const startedAt = Date.now();
      try {
        const result = await this._streamOnce({
          model: m,
          tier,
          messages,
          tools,
          toolChoice,
          signal,
          onDelta: onDelta
            ? (t) => {
                emitted = true;
                onDelta(t);
              }
            : null,
        });
        this.#settle(m, 'ok');
        onAttempt?.({ ...result, ok: true });
        return result;
      } catch (err) {
        const e = err instanceof LlmError ? err : new LlmError(redact(err?.message, this.cfg.apiKey), { code: err?.name === 'AbortError' ? 'aborted' : 'internal' });
        this.#settle(m, e.code === 'aborted' || signal?.aborted ? 'aborted' : e.retryable ? 'fail' : 'ok');
        onAttempt?.({
          ok: false,
          model: m,
          error: e.message,
          errorCode: e.code,
          latencyMs: Date.now() - startedAt,
          // Оборванная попытка тоже оплачивается: считаем запрос и уже выданный текст (ревью этапа 1, M8).
          usage: {
            inputTokens: e.billable ? estimateMessagesTokens(messages) : 0,
            outputTokens: e.billable ? estimateTokens(e.partialContent) : 0,
            estimated: true,
          },
        });
        lastErr = e;
        // Нельзя переключаться на резервную модель, если пользователь уже видит текст или запрос отменён.
        if (emitted || e.code === 'aborted' || signal?.aborted || !e.retryable) break;
      }
    }
    throw lastErr || new LlmError('LLM request failed');
  }

  async _streamOnce({ model, tier = 'fast', messages, tools, toolChoice = 'auto', signal, onDelta }) {
    const c = this.cfg;
    const controller = new AbortController();
    const onOuterAbort = () => controller.abort(signal.reason);
    if (signal) {
      if (signal.aborted) throw new LlmError('Request aborted', { code: 'aborted', retryable: false });
      signal.addEventListener('abort', onOuterAbort, { once: true });
    }
    let timeoutCode = null;
    const totalTimer = setTimeout(() => {
      timeoutCode = 'timeout';
      controller.abort();
    }, c.totalTimeoutMs);
    let firstTimer = setTimeout(() => {
      timeoutCode = 'first_token_timeout';
      controller.abort();
    }, c.firstTokenTimeoutMs);
    const clearFirst = () => {
      if (firstTimer) {
        clearTimeout(firstTimer);
        firstTimer = null;
      }
    };

    const startedAt = Date.now();
    let firstTokenMs = null;
    const body = {
      model,
      messages,
      stream: true,
      stream_options: { include_usage: true },
      temperature: c.temperature,
    };
    if (c.provider === 'openai') {
      body.max_completion_tokens = c.maxOutputTokens; // max_tokens новые модели не принимают
      body.store = false; // не сохранять переписку посетителей в кабинете OpenAI
    } else {
      body.max_tokens = c.maxOutputTokens;
    }
    if (Array.isArray(tools) && tools.length > 0) {
      body.tools = tools;
      body.tool_choice = toolChoice;
    }

    const effort = this.noReasoningParam.has(model) ? null : reasoningEffortFor(c, model, tier);
    if (effort) body.reasoning_effort = effort;
    // С включёнными рассуждениями OpenAI отвергает temperature.
    if (c.provider === 'openai' && effort && effort !== 'none') delete body.temperature;

    let content = '';
    try {
      let res;
      const send = () =>
        this.fetchImpl(`${c.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            Authorization: `Bearer ${c.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      try {
        res = await send();
        if (res.status === 400 && body.reasoning_effort) {
          // Модель не знает такой уровень рассуждений: повторяем без параметра и запоминаем это.
          const detail = await res.text().catch(() => '');
          if (/reasoning|thinking/i.test(detail)) {
            this.noReasoningParam.add(model);
            console.warn(`[llm] ${model} rejected reasoning_effort=${body.reasoning_effort}; continuing without it`);
            delete body.reasoning_effort;
            res = await send();
          } else {
            res = new Response(detail, { status: 400 });
          }
        }
      } catch (err) {
        if (timeoutCode) throw new LlmError(`LLM ${timeoutCode} (${model})`, { code: timeoutCode, retryable: true });
        if (signal?.aborted) throw new LlmError('Request aborted', { code: 'aborted' });
        throw new LlmError(`LLM network error: ${redact(err?.message, c.apiKey)}`, { code: 'network', retryable: true });
      }

      if (!res.ok) {
        let detail = '';
        try {
          detail = await res.text();
        } catch {
          /* ignore */
        }
        const retryable = res.status === 429 || res.status >= 500 || res.status === 404;
        throw new LlmError(`LLM HTTP ${res.status} (${model}): ${redact(detail, c.apiKey)}`, {
          code: res.status === 429 ? 'rate_limited' : 'http_error',
          status: res.status,
          retryable,
        });
      }

      const toolCalls = [];
      let usage = null;
      let finishReason = null;

      try {
        for await (const chunk of parseSseStream(res.body)) {
          if (chunk?.error) {
            throw new LlmError(`LLM stream error: ${redact(chunk.error?.message || JSON.stringify(chunk.error), c.apiKey)}`, { code: 'stream_error', retryable: !content });
          }
          if (chunk?.usage) usage = chunk.usage;
          const choice = chunk?.choices?.[0];
          if (!choice) continue;
          if (choice.finish_reason) finishReason = choice.finish_reason;
          const delta = choice.delta || {};
          if (typeof delta.content === 'string' && delta.content) {
            if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
            clearFirst();
            content += delta.content;
            onDelta?.(delta.content);
          }
          if (Array.isArray(delta.tool_calls)) {
            clearFirst();
            if (firstTokenMs === null) firstTokenMs = Date.now() - startedAt;
            for (const tc of delta.tool_calls) {
              const i = Number.isInteger(tc.index) ? tc.index : toolCalls.length;
              if (!toolCalls[i]) toolCalls[i] = { id: tc.id || `call_${i}`, name: '', arguments: '' };
              if (tc.id) toolCalls[i].id = tc.id;
              // Gemini 3: подпись рассуждений (extra_content.google.thought_signature) нужно вернуть во втором раунде.
              if (tc.extra_content) toolCalls[i].extraContent = tc.extra_content;
              if (tc.function?.name) toolCalls[i].name += tc.function.name;
              if (typeof tc.function?.arguments === 'string') toolCalls[i].arguments += tc.function.arguments;
              else if (tc.function?.arguments && typeof tc.function.arguments === 'object') {
                toolCalls[i].arguments = JSON.stringify(tc.function.arguments);
              }
            }
          }
        }
      } catch (err) {
        if (err instanceof LlmError) throw err;
        if (timeoutCode) throw new LlmError(`LLM ${timeoutCode} (${model})`, { code: timeoutCode, retryable: !content });
        if (signal?.aborted) throw new LlmError('Request aborted', { code: 'aborted', retryable: false });
        throw new LlmError(`LLM stream interrupted: ${redact(err?.message, c.apiKey)}`, { code: 'stream_error', retryable: !content });
      }

      const parsedCalls = toolCalls.filter(Boolean).map((tc) => {
        let args = {};
        try {
          args = tc.arguments ? JSON.parse(tc.arguments) : {};
        } catch {
          args = { _raw: tc.arguments };
        }
        return {
          id: tc.id,
          name: tc.name,
          arguments: args && typeof args === 'object' ? args : {},
          rawArguments: tc.arguments,
          ...(tc.extraContent ? { extraContent: tc.extraContent } : {}),
        };
      });

      if (finishReason === 'length') console.warn(`[llm] ${model}: answer cut by max_tokens=${c.maxOutputTokens}`);
      const estimatedIn = estimateMessagesTokens(messages);
      const estimatedOut = estimateTokens(content) + (parsedCalls.length ? estimateTokens(JSON.stringify(parsedCalls)) : 0);
      // Рассуждения могут не входить в completion_tokens, но оплачиваются как вывод: total − prompt.
      const promptTokens = Number(usage?.prompt_tokens ?? estimatedIn) || 0;
      const outputTokens = Math.max(
        Number(usage?.completion_tokens ?? estimatedOut) || 0,
        usage?.total_tokens ? Number(usage.total_tokens) - promptTokens || 0 : 0
      );
      return {
        ok: true,
        model,
        content,
        toolCalls: parsedCalls,
        finishReason,
        latencyMs: Date.now() - startedAt,
        firstTokenMs,
        usage: {
          inputTokens: promptTokens,
          outputTokens,
          cachedTokens: Number(usage?.prompt_tokens_details?.cached_tokens ?? 0) || 0,
          estimated: !usage,
        },
      };
    } catch (err) {
      if (err instanceof LlmError) {
        err.partialContent = content;
        // HTTP-отказ и сбой соединения не оплачиваются; таймаут, обрыв и отмена после отправки — да.
        err.billable = !['http_error', 'rate_limited', 'network'].includes(err.code);
      }
      throw err;
    } finally {
      clearTimeout(totalTimer);
      clearFirst();
      controller.abort(); // закрывает соединение после [DONE], ошибки или исключения; после успеха безвредно
      if (signal) signal.removeEventListener('abort', onOuterAbort);
    }
  }
}
