/**
 * FLAZER AI — Сервисный слой над @elevenlabs/elevenlabs-js (единый ELEVENLABS_API_KEY).
 * Поддерживает:
 * - ElevenLabs Streaming TTS с 5 эмоциональными профилями и нормализацией произношения
 * - ElevenLabs Scribe v2 STT (az / ru / en / tr + смешанная речь)
 * - Каталог голосов (приоритет азербайджанским и энергичным разговорным голосам)
 * - Опциональный режим ElevenLabs Conversational AI Agent (syncAgent + getSignedUrl),
 *   автоматически активируемый при наличии прав convai_read / convai_write на ключе.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ElevenLabsClient, ElevenLabsTimeoutError } from '@elevenlabs/elevenlabs-js';
import {
  ASR_KEYWORDS,
  DEFAULT_CONVAI_LLM,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_TTS_SETTINGS,
  DEFAULT_VOICE_ID,
  EMOTION_PROFILES,
  LANGUAGE_VOICE_PRESETS,
  buildElevenLabsPronunciationRules,
  getEmotionProfile,
  normalizeTextForTts,
} from './voice-profile.mjs';
import {
  buildSalesManagerKnowledgeDoc,
  buildSalesManagerSystemPrompt,
  buildWebsiteCatalogKnowledgeDoc,
} from './sales-knowledge.mjs';

const MIME_TO_EXT = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/m4a': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/flac': 'flac',
};

function normalizeMime(rawMime) {
  const base = String(rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  return MIME_TO_EXT[base] ? base : 'audio/webm';
}

function mapLangToIso6393(lang) {
  const map = { ru: 'rus', az: 'aze', en: 'eng', tr: 'tur' };
  return map[String(lang || '').toLowerCase()] || undefined;
}

function isMissingPermissionError(err) {
  const status = err?.statusCode;
  const code = err?.body?.detail?.status || err?.body?.detail?.code || '';
  const msg = String(err?.body?.detail?.message || err?.message || '');
  return status === 401 && (code === 'missing_permissions' || /missing the permission/i.test(msg));
}

function buildVoiceSettingsPayload(profile, modelId) {
  // eleven_v3 and eleven_v4_turbo support stability/similarityBoost/speed; style/useSpeakerBoost work on v2/flash
  const settings = {
    stability: profile.stability,
    similarityBoost: profile.similarityBoost,
    speed: profile.speed,
  };
  if (modelId === 'eleven_multilingual_v2' || modelId === 'eleven_flash_v2_5' || modelId === 'eleven_turbo_v2_5') {
    settings.style = profile.style;
    settings.useSpeakerBoost = profile.useSpeakerBoost;
  }
  return settings;
}

/**
 * Явные таймауты и повторы для вызовов ElevenLabs (CODE_REVIEW M8).
 * По умолчанию SDK ждёт до 240 с и повторяет 2 раза — распознавание речи могло висеть минутами.
 * Таймаут — до получения ответа (для потокового TTS — до первых байтов звука).
 * Посетитель ждёт stt/tts/signedUrl; sync — фоновая синхронизация агента администратором.
 */
export const ELEVENLABS_REQUEST_OPTIONS = Object.freeze({
  stt: Object.freeze({ timeoutInSeconds: 45, maxRetries: 0 }),
  tts: Object.freeze({ timeoutInSeconds: 15, maxRetries: 1 }),
  signedUrl: Object.freeze({ timeoutInSeconds: 8, maxRetries: 1 }),
  voices: Object.freeze({ timeoutInSeconds: 15, maxRetries: 1 }),
  sync: Object.freeze({ timeoutInSeconds: 120, maxRetries: 2 }),
});

/** Таймаут ElevenLabs → понятная ошибка 504 вместо 500 с текстом SDK. */
async function withTimeout(promise, what) {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof ElevenLabsTimeoutError || err?.name === 'ElevenLabsTimeoutError') {
      const e = new Error(`ElevenLabs ${what} did not respond in time`);
      e.statusCode = 504;
      e.code = 'elevenlabs_timeout';
      throw e;
    }
    throw err;
  }
}

export class ElevenLabsService {
  constructor({ config, statePath, client = null } = {}) {
    this.cfg = config;
    this.statePath = statePath || null;
    this._client = client;
    this._agentState = null;
  }

  get hasApiKey() {
    return Boolean(this.cfg?.elevenlabsApiKey);
  }

  getClient() {
    if (this._client) return this._client;
    if (!this.hasApiKey) {
      const err = new Error('ELEVENLABS_API_KEY is not configured in .env');
      err.statusCode = 503;
      throw err;
    }
    // Значения клиента действуют для синхронизации агента; вызовы посетителя задают свои (ELEVENLABS_REQUEST_OPTIONS).
    this._client = new ElevenLabsClient({ apiKey: this.cfg.elevenlabsApiKey, ...ELEVENLABS_REQUEST_OPTIONS.sync });
    return this._client;
  }

  async loadAgentState() {
    if (this._agentState) return this._agentState;
    if (!this.statePath) return null;
    try {
      const raw = await fs.readFile(this.statePath, 'utf8');
      this._agentState = JSON.parse(raw);
      return this._agentState;
    } catch {
      return null;
    }
  }

  async saveAgentState(state) {
    this._agentState = state;
    if (!this.statePath) return;
    await fs.mkdir(path.dirname(this.statePath), { recursive: true });
    await fs.writeFile(this.statePath, JSON.stringify(state, null, 2), 'utf8');
  }

  getEffectiveVoiceId() {
    return this.cfg?.elevenlabsVoiceId || this._agentState?.voiceId || DEFAULT_VOICE_ID;
  }

  getEffectiveTtsModel() {
    return this.cfg?.elevenlabsTtsModel || DEFAULT_TTS_MODEL;
  }

  getEffectiveSttModel() {
    return this.cfg?.elevenlabsSttModel || DEFAULT_STT_MODEL;
  }

  /**
   * Распознавание речи через ElevenLabs Scribe v2 (`POST /api/transcribe`).
   */
  async transcribeAudio(audioBuffer, mimeType = 'audio/webm', langHint = '') {
    const client = this.getClient();
    const cleanMime = normalizeMime(mimeType);
    const ext = MIME_TO_EXT[cleanMime] || 'webm';
    const modelId = this.getEffectiveSttModel();

    const file = new File([audioBuffer], `voice.${ext}`, { type: cleanMime });
    const req = {
      file,
      modelId,
      tagAudioEvents: false,
    };
    const iso3 = mapLangToIso6393(langHint);
    if (iso3) {
      req.languageCode = iso3;
    }

    const res = await withTimeout(client.speechToText.convert(req, ELEVENLABS_REQUEST_OPTIONS.stt), 'speech-to-text');
    const text = String(res?.text || '').trim();
    const detectedIso = String(res?.languageCode || langHint || '').toLowerCase();
    const isoTo2 = { rus: 'ru', aze: 'az', eng: 'en', tur: 'tr' };
    return {
      text,
      language: isoTo2[detectedIso] || (['ru', 'az', 'en', 'tr'].includes(detectedIso) ? detectedIso : langHint || null),
      languageProbability: typeof res?.languageProbability === 'number' ? Number(res.languageProbability.toFixed(3)) : null,
      model: modelId,
    };
  }

  /**
   * Потоковый синтез речи через ElevenLabs TTS с профилем эмоции и нормализацией произношения.
   */
  async synthesizeSpeech({
    text,
    emotion = 'warm',
    lang = 'ru',
    voiceId = '',
    modelId = '',
    speed,
    stability,
    similarityBoost,
    style,
    skipNormalization = false,
  } = {}) {
    const client = this.getClient();
    const effectiveVoice = String(voiceId || this.getEffectiveVoiceId()).trim();
    const effectiveModel = String(modelId || this.getEffectiveTtsModel()).trim();

    const emotionProfile = getEmotionProfile(emotion);
    let computedSpeed = emotionProfile.speed;
    if (speed !== undefined && speed !== null && speed !== '') {
      const explicit = Number(speed);
      if (Number.isFinite(explicit)) computedSpeed = Math.min(1.2, Math.max(0.7, explicit));
    } else if (this.cfg?.elevenlabsSpeed) {
      // Scale emotion tempo proportionally around base speed (default 0.95)
      computedSpeed = emotionProfile.speed * (this.cfg.elevenlabsSpeed / DEFAULT_TTS_SETTINGS.speed);
    }

    const baseOverrides = {
      speed: computedSpeed,
      stability: stability ?? undefined,
      similarityBoost: similarityBoost ?? this.cfg?.elevenlabsSimilarityBoost,
      style: style ?? undefined,
    };
    const profile = getEmotionProfile(emotion, baseOverrides);
    const cleanText = skipNormalization
      ? String(text || '').trim()
      : normalizeTextForTts(text, lang, { modelId: effectiveModel, emotion: profile.tag });

    if (!cleanText) {
      const err = new Error('Text for TTS is empty');
      err.statusCode = 400;
      throw err;
    }

    const voiceSettings = buildVoiceSettingsPayload(profile, effectiveModel);
    const stream = await withTimeout(
      client.textToSpeech.stream(
        effectiveVoice,
        {
          text: cleanText,
          modelId: effectiveModel,
          outputFormat: 'mp3_44100_128',
          voiceSettings,
        },
        ELEVENLABS_REQUEST_OPTIONS.tts
      ),
      'text-to-speech'
    );

    return {
      stream,
      contentType: 'audio/mpeg',
      voiceId: effectiveVoice,
      modelId: effectiveModel,
      emotion: profile.tag,
      normalizedText: cleanText,
      voiceSettings,
    };
  }

  /**
   * Список доступных голосов ElevenLabs (с приоритетом азербайджанских и разговорных голосов).
   */
  async listVoices({ search = '', pageSize = 40 } = {}) {
    const client = this.getClient();
    const res = await withTimeout(
      client.voices.search(
        {
          search: search || undefined,
          pageSize: Math.min(100, Math.max(5, Number(pageSize) || 40)),
        },
        ELEVENLABS_REQUEST_OPTIONS.voices
      ),
      'voices'
    );
    const voices = (res?.voices || []).map((v) => ({
      voiceId: v.voiceId,
      name: v.name,
      category: v.category || '',
      previewUrl: v.previewUrl || '',
      labels: v.labels || {},
      isDefault: v.voiceId === this.getEffectiveVoiceId(),
    }));

    voices.sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      const aAz = String(a.labels?.language || '').toLowerCase() === 'az' ? 1 : 0;
      const bAz = String(b.labels?.language || '').toLowerCase() === 'az' ? 1 : 0;
      if (aAz !== bAz) return bAz - aAz;
      const aPro = a.category === 'professional' ? 1 : 0;
      const bPro = b.category === 'professional' ? 1 : 0;
      return bPro - aPro;
    });

    return voices;
  }

  /**
   * Строит полную конфигурацию ElevenLabs Conversational AI Agent по ТЗ V2.0 + Sales Manager.
   */
  buildAgentPayload({ voiceId, knowledgeBase = [], pronunciationDictionaryLocators = [], pages = [] } = {}) {
    const CONVAI_PRESET_LANGS = ['ru', 'en', 'tr'];
    const rawLang = this.cfg?.defaultLang || 'ru';
    const agentLang = CONVAI_PRESET_LANGS.includes(rawLang) ? rawLang : 'ru';
    const firstMsg = LANGUAGE_VOICE_PRESETS[rawLang]?.firstMessage || LANGUAGE_VOICE_PRESETS.ru.firstMessage;
    const filler = LANGUAGE_VOICE_PRESETS[rawLang]?.filler || LANGUAGE_VOICE_PRESETS.ru.filler;
    const convModel =
      this.cfg?.elevenlabsConvaiTtsModel ||
      (this.getEffectiveTtsModel() === 'eleven_v3' ? 'eleven_v3_conversational' : this.getEffectiveTtsModel());

    const systemPrompt = buildSalesManagerSystemPrompt({
      companyName: this.cfg?.companyName || 'FLAZER',
      companyDescription: this.cfg?.companyDescription,
      systemPromptExtra: this.cfg?.systemPromptExtra,
      // Тот же промпт и правила, что у текстового чата (prompt.mjs), с картой сайта языка агента.
      lang: rawLang,
      pages: (pages || []).filter((p) => p.lang === rawLang),
      expressiveMode: convModel === 'eleven_v3_conversational' || convModel === 'eleven_v4_turbo',
    });

    const languagePresets = {};
    for (const code of CONVAI_PRESET_LANGS) {
      const p = LANGUAGE_VOICE_PRESETS[code];
      languagePresets[code] = {
        overrides: {
          agent: {
            firstMessage: p.firstMessage,
            language: code,
          },
        },
        firstMessageTranslation: {
          sourceHash: `flazer-greeting-${code}-v2`,
          text: p.firstMessage,
        },
        softTimeoutTranslation: {
          sourceHash: `flazer-filler-${code}-v2`,
          text: p.filler,
        },
      };
    }

    const clientTools = [
      {
        type: 'client',
        name: 'open_page',
        description:
          'Open a page of the FLAZER website in the visitor browser when they ask to open, show or go to a section or page. url must be an exact page URL from the website knowledge base.',
        expectsResponse: true,
        responseTimeoutSecs: 8,
        parameters: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'Exact page URL from the FLAZER website knowledge base' },
            reason: { type: 'string', description: 'Why this page is opened' },
          },
          required: ['url'],
        },
      },
      {
        type: 'client',
        name: 'search_catalog',
        description:
          'Search the official FLAZER website catalog and FEFCO box pages by product type, industry, or FEFCO code to get exact titles and URLs.',
        expectsResponse: true,
        responseTimeoutSecs: 10,
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query (e.g. FEFCO 406, apple box, thermo box)' },
            lang: { type: 'string', description: 'Language code: az, ru, en, or tr' },
          },
          required: ['query'],
        },
      },
      {
        type: 'client',
        name: 'submit_order_lead',
        description:
          'Create a structured FLAZER order / quote request card (FLZ-...) for the Sales Manager. Call it only after the client has said a phone number or an email; ask for one first. If the result says the contact is invalid, ask the client to repeat it; if it says duplicate, tell them the request is already registered.',
        expectsResponse: true,
        responseTimeoutSecs: 10,
        parameters: {
          type: 'object',
          properties: {
            company: { type: 'string', description: 'Client company name' },
            contactName: { type: 'string', description: 'Contact person name' },
            phone: { type: 'string', description: 'Phone number in international format, e.g. +994501234567 (phone or email is required)' },
            email: { type: 'string', description: 'Work email (phone or email is required)' },
            purpose: { type: 'string', description: 'What product is being packed' },
            construction: { type: 'string', description: 'Box style or FEFCO code' },
            dimensions: { type: 'string', description: 'Box dimensions in mm or cm' },
            quantity: { type: 'number', description: 'Order quantity (MOQ is 20000)' },
            printing: { type: 'string', description: 'Printing / logo / QR requirements' },
            usageConditions: { type: 'string', description: 'Storage, freezing, export conditions' },
            desiredDeadline: { type: 'string', description: 'Target pickup date' },
          },
        },
      },
      {
        type: 'client',
        name: 'get_company_contacts',
        description: 'Return verified FLAZER factory address, working hours, office phone, and sales email.',
        expectsResponse: true,
        responseTimeoutSecs: 8,
        parameters: {
          type: 'object',
          properties: {
            lang: { type: 'string', description: 'Language code: az, ru, en, or tr' },
          },
        },
      },
    ];

    return {
      name: `${this.cfg?.brandName || 'Flazer AI'} — Voice Sales Manager`,
      conversationConfig: {
        // Разговор тарифицируется поминутно: жёсткий предел длительности (CODE_REVIEW M4).
        conversation: {
          maxDurationSeconds: this.cfg?.convaiMaxDurationSeconds ?? 600,
          maxDurationWarningSeconds: 30,
        },
        asr: {
          provider: 'scribe_realtime',
          quality: 'high',
          keywords: [...ASR_KEYWORDS],
        },
        turn: {
          turnEagerness: 'eager',
          speculativeTurn: true,
          softTimeoutConfig: {
            timeoutSeconds: 1.8,
            message: filler,
            disableUntilFirstUserMessage: true,
          },
        },
        tts: {
          modelId: convModel,
          voiceId: voiceId || this.getEffectiveVoiceId(),
          expressiveMode: convModel === 'eleven_v3_conversational' || convModel === 'eleven_v4_turbo',
          stability: this.cfg?.elevenlabsStability ?? DEFAULT_TTS_SETTINGS.stability,
          similarityBoost: this.cfg?.elevenlabsSimilarityBoost ?? DEFAULT_TTS_SETTINGS.similarityBoost,
          speed: this.cfg?.elevenlabsSpeed ?? DEFAULT_TTS_SETTINGS.speed,
          textNormalisationType: 'system_prompt',
          ...(pronunciationDictionaryLocators.length > 0 ? { pronunciationDictionaryLocators } : {}),
        },
        languagePresets,
        agent: {
          firstMessage: firstMsg,
          language: agentLang,
          prompt: {
            prompt: systemPrompt,
            llm: this.cfg?.elevenlabsLlm || DEFAULT_CONVAI_LLM,
            temperature: 0.35,
            timezone: 'Asia/Baku',
            builtInTools: {
              languageDetection: {
                type: 'system',
                name: 'language_detection',
                description: 'Automatically switch language between az, ru, en, and tr when the customer changes language.',
                params: {
                  systemToolType: 'language_detection',
                },
              },
            },
            knowledgeBase,
            tools: clientTools,
          },
        },
      },
      // CODE_REVIEW M4: из браузера можно менять только язык (приветствие берётся из languagePresets)
      // и скорость речи. Голос, приветствие и настройки синтеза задаёт только сервер.
      platformSettings: {
        // ID агента не секрет (render.yaml, ответ /api/session). Без авторизации к агенту подключались бы напрямую,
        // минуя лимиты сервера. Разговор начинается только по подписанной ссылке из createSession().
        auth: { enableAuth: true },
        // Второй рубеж на стороне ElevenLabs: действует, даже если обойдут сервер. 0 в настройках — без лимита (-1).
        callLimits: {
          agentConcurrencyLimit: (this.cfg?.convaiMaxConcurrent ?? 5) || -1,
          dailyLimit: (this.cfg?.voiceSessionsPerDayTotal ?? 40) || -1,
        },
        overrides: {
          conversationConfigOverride: {
            agent: {
              firstMessage: false,
              language: true,
              maxConversationDurationMessage: false,
              prompt: { prompt: false, llm: false, nativeMcpServerIds: false },
            },
            tts: {
              voiceId: false,
              modelId: false,
              speed: true,
              stability: false,
              similarityBoost: false,
              supportedVoices: false,
              pronunciationDictionaryLocators: false,
            },
            conversation: {
              textOnly: false,
              maxDurationSeconds: false,
            },
          },
        },
      },
    };
  }

  /**
   * Синхронизация агента, словаря произношения и базы знаний в ElevenLabs Conversational AI.
   * Если у ключа пока нет прав convai_write, возвращает структурированный статус без падения сервера.
   */
  async syncAgent({ crawledKnowledge = null } = {}) {
    const client = this.getClient();
    const existing = (await this.loadAgentState()) || {};
    const voiceId = this.getEffectiveVoiceId();
    const warnings = [];

    // 1. Pronunciation dictionary: создаётся один раз и дальше переиспользуется
    const pronLocators = Array.isArray(existing.pronunciationDictionaryLocators)
      ? [...existing.pronunciationDictionaryLocators]
      : [];
    if (pronLocators.length === 0) {
      try {
        const dict = await client.pronunciationDictionaries.createFromRules({
          name: 'FLAZER Packaging Terms V2',
          description: 'Pronunciation rules for FLAZER, FEFCO, ECT, BCT, SINajet, Kraftliner, Testliner, Fluting.',
          rules: buildElevenLabsPronunciationRules(),
        });
        if (dict?.id && dict?.versionId) {
          pronLocators.push({
            pronunciationDictionaryId: dict.id,
            versionId: dict.versionId,
          });
        }
      } catch (err) {
        warnings.push(`Pronunciation dictionary skipped: ${err?.body?.detail?.message || err.message}`);
      }
    }

    // 2. Knowledge Base documents (CODE_REVIEW M2): каждый документ с хешем текста.
    //    Изменился текст (новый краул, новые факты) или документ ещё не загружен — загружаем заново;
    //    прежний документ удаляется только после того, как агент переключён на новый.
    const kb = await this.#syncKnowledgeBase(client, existing, crawledKnowledge, warnings);
    if (kb.missingPermission) {
      return {
        ok: false,
        mode: 'pipeline',
        missingPermission: true,
        message:
          'Текущий ELEVENLABS_API_KEY работает в режиме Scribe v2 STT + Streaming TTS. Для включения ElevenLabs Conversational AI Agent добавьте права convai_read и convai_write к ключу в панели ElevenLabs.',
        detail: kb.detail,
        warnings,
      };
    }
    const kbLocators = kb.locators.map(({ type, id, name }) => ({ type, id, name }));

    // 3. Create or update ConvAI Agent
    const agentPayload = this.buildAgentPayload({
      voiceId,
      knowledgeBase: kbLocators,
      pronunciationDictionaryLocators: pronLocators,
      pages: crawledKnowledge?.pages || [],
    });

    const targetAgentId = this.cfg?.elevenlabsAgentId || existing.agentId || '';
    try {
      let agentId = targetAgentId;
      if (agentId) {
        await client.conversationalAi.agents.update(agentId, agentPayload);
      } else {
        const created = await client.conversationalAi.agents.create(agentPayload);
        agentId = created?.agentId;
      }

      const nextState = {
        agentId,
        voiceId,
        ttsModel: this.getEffectiveTtsModel(),
        sttModel: this.getEffectiveSttModel(),
        pronunciationDictionaryLocators: pronLocators,
        knowledgeBase: kb.locators,
        syncedAt: new Date().toISOString(),
      };
      // Агент уже смотрит на новые документы — старые можно удалить.
      const deletion = await this.#deleteKnowledgeDocs(client, [...kb.superseded, ...(existing.pendingKnowledgeDeletion || [])], warnings);
      if (deletion.failed.length) nextState.pendingKnowledgeDeletion = deletion.failed;
      await this.saveAgentState(nextState);

      return {
        ok: true,
        mode: 'convai',
        ...nextState,
        knowledgeBaseChanges: { uploaded: kb.uploaded, reused: kb.reused, deleted: deletion.deleted },
        warnings,
      };
    } catch (err) {
      // Агент не обновлён: только что загруженные документы никому не нужны.
      await this.#deleteKnowledgeDocs(client, kb.uploadedIds, warnings);
      if (isMissingPermissionError(err)) {
        return {
          ok: false,
          mode: 'pipeline',
          missingPermission: true,
          message:
            'Текущий ELEVENLABS_API_KEY работает в режиме Scribe v2 STT + Streaming TTS. Для включения ElevenLabs Conversational AI Agent добавьте права convai_read и convai_write к ключу.',
          detail: err?.body?.detail?.message || err.message,
          warnings,
        };
      }
      throw err;
    }
  }

  /** Документы базы знаний агента: ключ, имя и текст (текст хешируется). */
  buildKnowledgeDocs(crawledKnowledge) {
    const docs = [{ key: 'sales', name: 'FLAZER AI Sales Manager KB (Verified)', text: buildSalesManagerKnowledgeDoc() }];
    if (crawledKnowledge?.pages?.length) {
      docs.push({ key: 'site', name: 'FLAZER Website Catalog (Crawled)', text: buildWebsiteCatalogKnowledgeDoc(crawledKnowledge) });
    }
    return docs.map((d) => ({ ...d, hash: crypto.createHash('sha256').update(`${d.name}\n${d.text}`).digest('hex').slice(0, 16) }));
  }

  async #syncKnowledgeBase(client, existing, crawledKnowledge, warnings) {
    const previous = Array.isArray(existing.knowledgeBase) ? existing.knowledgeBase.filter((l) => l?.id) : [];
    // Записи из старых версий (без key/hash) считаем устаревшими: заменяем и удаляем.
    const legacyKey = (l) => (/catalog|website|site/i.test(l.name || '') ? 'site' : 'sales');
    const prevByKey = new Map(previous.map((l) => [l.key || legacyKey(l), l]));
    const docs = this.buildKnowledgeDocs(crawledKnowledge);
    const result = { locators: [], superseded: [], uploaded: [], uploadedIds: [], reused: [] };

    for (const doc of docs) {
      const prev = prevByKey.get(doc.key);
      prevByKey.delete(doc.key);
      if (prev && prev.hash === doc.hash) {
        result.locators.push(prev);
        result.reused.push(doc.key);
        continue;
      }
      try {
        const created = await client.conversationalAi.knowledgeBase.documents.createFromText({ name: doc.name, text: doc.text });
        if (!created?.id) throw new Error('empty document id');
        result.locators.push({ type: 'text', id: created.id, name: created.name || doc.name, key: doc.key, hash: doc.hash });
        result.uploaded.push(doc.key);
        result.uploadedIds.push(created.id);
        if (prev) result.superseded.push(prev.id);
      } catch (err) {
        if (isMissingPermissionError(err)) {
          await this.#deleteKnowledgeDocs(client, result.uploadedIds, warnings);
          return { missingPermission: true, detail: err?.body?.detail?.message || err.message };
        }
        warnings.push(`Knowledge base upload warning (${doc.key}): ${err?.body?.detail?.message || err.message}`);
        // Агент остаётся со старой версией документа; хеш не совпадёт — следующая синхронизация повторит загрузку.
        if (prev) result.locators.push(prev);
      }
    }
    // Документы, которых больше нет в наборе (например, сайт сейчас не проиндексирован), оставляем —
    // лучше старый каталог, чем никакого.
    for (const prev of prevByKey.values()) {
      if (!prev.key) result.superseded.push(prev.id);
      else result.locators.push(prev);
    }
    return result;
  }

  /** Удаляет документы базы знаний; не удалённые возвращает, чтобы повторить при следующей синхронизации. */
  async #deleteKnowledgeDocs(client, ids, warnings) {
    const deleted = [];
    const failed = [];
    for (const id of [...new Set(ids)]) {
      try {
        await client.conversationalAi.knowledgeBase.documents.delete(id);
        deleted.push(id);
      } catch (err) {
        if (err?.statusCode === 404) {
          deleted.push(id);
          continue;
        }
        failed.push(id);
        warnings.push(`Knowledge base cleanup warning (${id}): ${err?.body?.detail?.message || err.message}`);
      }
    }
    return { deleted, failed };
  }

  /**
   * Создаёт клиентскую сессию для браузера:
   * - Если настроен ConvAI Agent и ключ имеет права -> выдаёт одноразовый signed WebSocket URL.
   * - Иначе -> возвращает конфигурацию live-конвейера (Scribe v2 STT + Sales Manager + Streaming ElevenLabs TTS).
   */
  async createSession({ lang = 'ru' } = {}) {
    const safeLang = ['az', 'ru', 'en', 'tr'].includes(lang) ? lang : 'ru';
    const state = await this.loadAgentState();
    const agentId = this.cfg?.elevenlabsAgentId || state?.agentId || '';
    const preset = LANGUAGE_VOICE_PRESETS[safeLang] || LANGUAGE_VOICE_PRESETS.ru;

    if (agentId && this.hasApiKey) {
      try {
        const client = this.getClient();
        const signed = await withTimeout(
          client.conversationalAi.conversations.getSignedUrl({ agentId }, ELEVENLABS_REQUEST_OPTIONS.signedUrl),
          'signed URL'
        );
        if (signed?.signedUrl) {
          return {
            mode: 'convai',
            signedUrl: signed.signedUrl,
            agentId,
            voiceId: this.getEffectiveVoiceId(),
            ttsModel: this.getEffectiveTtsModel(),
            sttModel: this.getEffectiveSttModel(),
            speed: this.cfg?.elevenlabsSpeed ?? DEFAULT_TTS_SETTINGS.speed,
            lang: safeLang,
            greeting: preset.firstMessage,
            filler: preset.filler,
            emotions: EMOTION_PROFILES,
          };
        }
      } catch (err) {
        if (!isMissingPermissionError(err)) {
          console.warn(`ConvAI signed URL fallback to pipeline: ${err.message}`);
        }
      }
    }

    return {
      mode: 'pipeline',
      signedUrl: null,
      agentId: agentId || null,
      voiceId: this.getEffectiveVoiceId(),
      ttsModel: this.getEffectiveTtsModel(),
      sttModel: this.getEffectiveSttModel(),
      speed: this.cfg?.elevenlabsSpeed ?? DEFAULT_TTS_SETTINGS.speed,
      lang: safeLang,
      greeting: preset.firstMessage,
      filler: preset.filler,
      emotions: EMOTION_PROFILES,
    };
  }
}
