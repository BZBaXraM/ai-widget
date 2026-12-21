/**
 * Слой работы с языковой моделью (задача 7 этапа 1).
 *
 * Все вызовы модели идут через LlmClient. Первый адаптер — OpenAI-совместимый API
 * (/chat/completions), он покрывает Gemini, OpenAI, Groq, OpenRouter и др.
 * Возможности: потоковая выдача, вызов функций (tools), таймауты, резервная модель,
 * два уровня модели (fast — ответы, strong — действия). Ключ никогда не попадает в логи и ошибки.
 */

export const PROVIDER_DEFAULTS = Object.freeze({
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    modelFast: 'gemini-2.5-flash',
    modelStrong: 'gemini-2.5-flash',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    modelFast: 'gpt-4.1-mini',
    modelStrong: 'gpt-4.1',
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

export class LlmError extends Error {
  constructor(message, { code = 'llm_error', status = 0, retryable = true } = {}) {
    super(message);
    this.name = 'LlmError';
    this.code = code;
    this.status = status;
    this.retryable = retryable;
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

function estimateMessagesTokens(messages) {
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
  const provider = String(env.LLM_PROVIDER || 'gemini').trim().toLowerCase();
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
  return {
    provider,
    baseUrl: String(env.LLM_BASE_URL || defaults.baseUrl).trim().replace(/\/+$/, ''),
    apiKey,
    modelFast,
    modelStrong,
    modelFallback: String(env.LLM_MODEL_FALLBACK || '').trim(),
    temperature: num(env.LLM_TEMPERATURE, 0.3, 0, 2),
    maxOutputTokens: num(env.LLM_MAX_OUTPUT_TOKENS, 700, 64, 8192),
    firstTokenTimeoutMs: num(env.LLM_FIRST_TOKEN_TIMEOUT_MS, 12000, 1000, 120000),
    totalTimeoutMs: num(env.LLM_TIMEOUT_MS, 45000, 2000, 300000),
    // Цены (USD за 1M токенов) — только для оценки расхода в отчётах.
    priceInputPerM: num(env.LLM_PRICE_INPUT_PER_M, 0, 0, 1000),
    priceOutputPerM: num(env.LLM_PRICE_OUTPUT_PER_M, 0, 0, 1000),
  };
}

export class LlmClient {
  constructor(config = {}, { fetchImpl = globalThis.fetch } = {}) {
    this.cfg = { ...loadLlmConfig({}), ...config };
    this.fetchImpl = fetchImpl;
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
    };
  }

  modelFor(tier) {
    return tier === 'strong' ? this.cfg.modelStrong || this.cfg.modelFast : this.cfg.modelFast;
  }

  estimateCostUsd(inputTokens, outputTokens) {
    const c = this.cfg;
    return (inputTokens * c.priceInputPerM + outputTokens * c.priceOutputPerM) / 1_000_000;
  }

  /**
   * Один логический запрос к модели с резервной моделью.
   * @param {object} p
   * @param {Array} p.messages
   * @param {Array} [p.tools]  OpenAI-формат: [{type:'function', function:{name, description, parameters}}]
   * @param {'fast'|'strong'} [p.tier]
   * @param {string} [p.model]  явная модель (для eval)
   * @param {(text:string)=>void} [p.onDelta]
   * @param {AbortSignal} [p.signal]
   * @param {(attempt:object)=>void} [p.onAttempt]  вызывается после каждой попытки (для журнала)
   */
  async chat({ messages, tools = null, tier = 'fast', model = null, onDelta = null, signal = null, onAttempt = null } = {}) {
    if (!this.enabled) {
      throw new LlmError('LLM is not configured', { code: 'llm_disabled', retryable: false });
    }
    const primary = model || this.modelFor(tier);
    const chain = [primary];
    if (this.cfg.modelFallback && this.cfg.modelFallback !== primary) chain.push(this.cfg.modelFallback);

    let lastErr = null;
    for (const m of chain) {
      let emitted = false;
      const startedAt = Date.now();
      try {
        const result = await this._streamOnce({
          model: m,
          messages,
          tools,
          signal,
          onDelta: onDelta
            ? (t) => {
                emitted = true;
                onDelta(t);
              }
            : null,
        });
        onAttempt?.({ ...result, ok: true });
        return result;
      } catch (err) {
        const e = err instanceof LlmError ? err : new LlmError(redact(err?.message, this.cfg.apiKey), { code: err?.name === 'AbortError' ? 'aborted' : 'network' });
        onAttempt?.({
          ok: false,
          model: m,
          error: e.message,
          errorCode: e.code,
          latencyMs: Date.now() - startedAt,
          usage: { inputTokens: 0, outputTokens: 0, estimated: true },
        });
        lastErr = e;
        // Нельзя переключаться на резервную модель, если пользователь уже видит текст или запрос отменён.
        if (emitted || e.code === 'aborted' || signal?.aborted || !e.retryable) break;
      }
    }
    throw lastErr || new LlmError('LLM request failed');
  }

  async _streamOnce({ model, messages, tools, signal, onDelta }) {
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
      max_tokens: c.maxOutputTokens,
    };
    if (Array.isArray(tools) && tools.length > 0) {
      body.tools = tools;
      body.tool_choice = 'auto';
    }

    try {
      let res;
      try {
        res = await this.fetchImpl(`${c.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
            Authorization: `Bearer ${c.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (err) {
        if (timeoutCode) throw new LlmError(`LLM ${timeoutCode} (${model})`, { code: timeoutCode });
        if (signal?.aborted) throw new LlmError('Request aborted', { code: 'aborted', retryable: false });
        throw new LlmError(`LLM network error: ${redact(err?.message, c.apiKey)}`, { code: 'network' });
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

      let content = '';
      const toolCalls = [];
      let usage = null;
      let finishReason = null;

      try {
        for await (const chunk of parseSseStream(res.body)) {
          if (chunk?.error) {
            throw new LlmError(`LLM stream error: ${redact(chunk.error?.message || JSON.stringify(chunk.error), c.apiKey)}`, { code: 'stream_error' });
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
        return { id: tc.id, name: tc.name, arguments: args, rawArguments: tc.arguments };
      });

      const estimatedIn = estimateMessagesTokens(messages);
      const estimatedOut = estimateTokens(content) + (parsedCalls.length ? estimateTokens(JSON.stringify(parsedCalls)) : 0);
      return {
        ok: true,
        model,
        content,
        toolCalls: parsedCalls,
        finishReason,
        latencyMs: Date.now() - startedAt,
        firstTokenMs,
        usage: {
          inputTokens: Number(usage?.prompt_tokens ?? estimatedIn) || 0,
          outputTokens: Number(usage?.completion_tokens ?? estimatedOut) || 0,
          cachedTokens: Number(usage?.prompt_tokens_details?.cached_tokens ?? 0) || 0,
          estimated: !usage,
        },
      };
    } finally {
      clearTimeout(totalTimer);
      clearFirst();
      if (signal) signal.removeEventListener('abort', onOuterAbort);
    }
  }
}
