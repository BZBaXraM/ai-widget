import fsSync from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CONVAI_LLM,
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_TTS_SETTINGS,
  DEFAULT_VOICE_ID,
  VOICE_DESIGN_TARGETS,
} from './voice-profile.mjs';
import { loadLlmConfig, MODEL_PRICES } from './llm.mjs';

export const ALL_SUPPORTED_LANGS = ['ru', 'az', 'en', 'tr'];

export const DEFAULT_UI_COPY = {
  ru: {
    subtitle: 'Онлайн-консультант',
    welcomeTitle: 'Здравствуйте! Чем помочь?',
    welcomeText: 'Задайте вопрос — я найду точный ответ по материалам сайта.',
    placeholder: 'Задайте вопрос…',
    sendLabel: 'Отправить',
    stopLabel: 'Остановить',
    clearLabel: 'Новый чат',
    closeLabel: 'Закрыть',
    expandLabel: 'Развернуть окно',
    collapseLabel: 'Свернуть окно',
    soundOnLabel: 'Звук уведомлений: вкл',
    soundOffLabel: 'Звук уведомлений: выкл',
    copyLabel: 'Копировать',
    copiedLabel: 'Скопировано',
    retryLabel: 'Повторить',
    micLabel: 'Записать голос',
    micStopLabel: 'Отправить голос',
    micCancelLabel: 'Отменить запись',
    recordingHint: 'Идёт запись…',
    transcribingHint: 'Распознаю речь…',
    thinking: 'Ищу информацию на сайте…',
    errorPrefix: 'Ошибка: ',
    offlineError: 'AI-ассистент временно недоступен. Попробуйте чуть позже или свяжитесь с нами через контакты на сайте.',
    micHttpsError: 'Запись голоса доступна только по HTTPS (или на localhost).',
    micDeniedError: 'Нет доступа к микрофону. Разрешите использование микрофона в настройках браузера.',
    micEmptyError: 'Речь не распознана. Попробуйте сказать чуть громче и чётче.',
    chips: [
      { label: 'О компании', q: 'Расскажите подробнее о компании' },
      { label: 'Продукция и услуги', q: 'Какую продукцию и услуги вы предлагаете?' },
      { label: 'Условия работы', q: 'Как сделать заказ и какие условия сотрудничества?' },
      { label: 'Контакты', q: 'Какие контакты, адрес и график работы?' },
    ],
  },
  az: {
    subtitle: 'Onlayn məsləhətçi',
    welcomeTitle: 'Salam! Necə kömək edə bilərəm?',
    welcomeText: 'Sualınızı yazın — saytın məlumatları əsasında dəqiq cavab tapım.',
    placeholder: 'Sualınızı yazın…',
    sendLabel: 'Göndər',
    stopLabel: 'Dayandır',
    clearLabel: 'Yeni söhbət',
    closeLabel: 'Bağla',
    expandLabel: 'Pəncərəni genişləndir',
    collapseLabel: 'Pəncərəni kiçilt',
    soundOnLabel: 'Bildiriş səsi: açıq',
    soundOffLabel: 'Bildiriş səsi: bağlı',
    copyLabel: 'Kopyala',
    copiedLabel: 'Kopyalandı',
    retryLabel: 'Yenidən cəhd et',
    micLabel: 'Səs yaz',
    micStopLabel: 'Səsi göndər',
    micCancelLabel: 'Ləğv et',
    recordingHint: 'Səs yazılır…',
    transcribingHint: 'Nitq tanınır…',
    thinking: 'Cavab hazırlanır…',
    errorPrefix: 'Xəta: ',
    offlineError: 'AI köməkçi müvəqqəti əlçatan deyil. Zəhmət olmasa bir az sonra yenidən cəhd edin.',
    micHttpsError: 'Səs yazmaq yalnız HTTPS bağlantısında (və ya localhost-da) işləyir.',
    micDeniedError: 'Mikrofona icazə verilmədi. Brauzer ayarlarından mikrofona icazə verin.',
    micEmptyError: 'Nitq tanınmadı. Zəhmət olmasa daha aydın danışın.',
    chips: [
      { label: 'Şirkət haqqında', q: 'Şirkət haqqında ətraflı məlumat verin' },
      { label: 'Məhsullar və xidmətlər', q: 'Hansı məhsul və xidmətləri təklif edirsiniz?' },
      { label: 'Əməkdaşlıq', q: 'Sifariş və əməkdaşlıq şərtləri necədir?' },
      { label: 'Əlaqə və ünvan', q: 'Ünvan, telefon nömrəsi və iş saatları hansılardır?' },
    ],
  },
  en: {
    subtitle: 'Online assistant',
    welcomeTitle: 'Hello! How can I help?',
    welcomeText: 'Ask a question — I will find accurate answers directly from this website.',
    placeholder: 'Type your question…',
    sendLabel: 'Send',
    stopLabel: 'Stop',
    clearLabel: 'New chat',
    closeLabel: 'Close',
    expandLabel: 'Expand window',
    collapseLabel: 'Collapse window',
    soundOnLabel: 'Notification sound: on',
    soundOffLabel: 'Notification sound: off',
    copyLabel: 'Copy',
    copiedLabel: 'Copied',
    retryLabel: 'Retry',
    micLabel: 'Record voice',
    micStopLabel: 'Send voice',
    micCancelLabel: 'Cancel recording',
    recordingHint: 'Recording…',
    transcribingHint: 'Transcribing…',
    thinking: 'Searching website…',
    errorPrefix: 'Error: ',
    offlineError: 'AI assistant is temporarily unavailable. Please try again later or reach out via our contacts.',
    micHttpsError: 'Voice recording requires HTTPS (or localhost).',
    micDeniedError: 'Microphone access denied. Please allow microphone permission in your browser.',
    micEmptyError: 'Could not recognize speech. Please try speaking a bit louder and clearer.',
    chips: [
      { label: 'About us', q: 'Tell me about the company' },
      { label: 'Products & services', q: 'What products and services do you offer?' },
      { label: 'How to order', q: 'How can I place an order or contact sales?' },
      { label: 'Contacts & hours', q: 'What are your address, phone numbers, and working hours?' },
    ],
  },
  tr: {
    subtitle: 'Çevrimiçi asistan',
    welcomeTitle: 'Merhaba! Nasıl yardımcı olabilirim?',
    welcomeText: 'Sorunuzu yazın — web sitesindeki bilgilere göre net yanıt vereyim.',
    placeholder: 'Sorunuzu yazın…',
    sendLabel: 'Gönder',
    stopLabel: 'Durdur',
    clearLabel: 'Yeni sohbet',
    closeLabel: 'Kapat',
    expandLabel: 'Pencereyi genişlet',
    collapseLabel: 'Pencereyi küçült',
    soundOnLabel: 'Bildirim sesi: açık',
    soundOffLabel: 'Bildirim sesi: kapalı',
    copyLabel: 'Kopyala',
    copiedLabel: 'Kopyalandı',
    retryLabel: 'Tekrar dene',
    micLabel: 'Ses kaydet',
    micStopLabel: 'Sesi gönder',
    micCancelLabel: 'İptal',
    recordingHint: 'Kaydediliyor…',
    transcribingHint: 'Ses metne dönüştürülüyor…',
    thinking: 'Web sitesinde aranıyor…',
    errorPrefix: 'Hata: ',
    offlineError: 'AI asistan geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.',
    micHttpsError: 'Ses kaydı yalnızca HTTPS (veya localhost) üzerinde çalışır.',
    micDeniedError: 'Mikrofon izni reddedildi. Lütfen tarayıcı ayarlarından izin verin.',
    micEmptyError: 'Konuşma algılanamadı. Lütfen daha net konuşarak tekrar deneyin.',
    chips: [
      { label: 'Hakkımızda', q: 'Şirket hakkında bilgi verir misiniz?' },
      { label: 'Ürünler ve hizmetler', q: 'Hangi ürün ve hizmetleri sunuyorsunuz?' },
      { label: 'Sipariş süreci', q: 'Sipariş ve çalışma koşulları nelerdir?' },
      { label: 'İletişim ve adres', q: 'Adres, telefon numarası ve çalışma saatleri nedir?' },
    ],
  },
};

export function loadDotEnv(filePath, targetEnv = process.env) {
  if (!filePath || !fsSync.existsSync(filePath)) return;
  const content = fsSync.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in targetEnv)) {
      targetEnv[key] = val;
    }
  }
}

function parseBool(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const s = String(val).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  return fallback;
}

function parsePositiveInt(val, fallback, { min = 0, max = 100000 } = {}) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function parseFloatClamped(val, fallback, { min = 0, max = 2 } = {}) {
  if (val === undefined || val === null || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
}

function sanitizeColor(val, fallback) {
  const s = String(val || '').trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  return fallback;
}

function mergeCopy(fileCopy) {
  const merged = {};
  for (const lang of ALL_SUPPORTED_LANGS) {
    const base = DEFAULT_UI_COPY[lang];
    const override = fileCopy && typeof fileCopy[lang] === 'object' ? fileCopy[lang] : null;
    merged[lang] = {
      ...base,
      ...(override || {}),
      chips: Array.isArray(override?.chips) && override.chips.length > 0 ? override.chips : base.chips,
    };
  }
  return merged;
}

export function loadConfig({ baseDir, env = process.env, skipDotEnv = false } = {}) {
  if (!skipDotEnv && baseDir) {
    loadDotEnv(path.join(baseDir, '.env'), env);
  }

  let fileCfg = {};
  if (baseDir) {
    const cfgPath = env.WIDGET_CONFIG_PATH
      ? path.resolve(baseDir, env.WIDGET_CONFIG_PATH)
      : path.join(baseDir, 'widget.config.json');
    if (fsSync.existsSync(cfgPath)) {
      try {
        const parsed = JSON.parse(fsSync.readFileSync(cfgPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          fileCfg = parsed;
        }
      } catch (err) {
        console.warn(`Warning: failed to parse ${cfgPath}: ${err.message}`);
      }
    }
  }

  const targetSiteUrl = env.TARGET_SITE_URL || fileCfg.targetSiteUrl || 'http://127.0.0.1:8084';
  const publicSiteUrl = env.PUBLIC_SITE_URL || fileCfg.publicSiteUrl || targetSiteUrl;

  const rawLangs = (env.SUPPORTED_LANGS || (Array.isArray(fileCfg.supportedLangs) ? fileCfg.supportedLangs.join(',') : 'ru,az,en,tr'))
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s) => ALL_SUPPORTED_LANGS.includes(s));
  const supportedLangs = rawLangs.length > 0 ? [...new Set(rawLangs)] : [...ALL_SUPPORTED_LANGS];

  const defaultLangRaw = (env.DEFAULT_LANG || fileCfg.defaultLang || supportedLangs[0] || 'ru').toLowerCase();
  const defaultLang = supportedLangs.includes(defaultLangRaw) ? defaultLangRaw : supportedLangs[0];

  const allowedOriginsRaw = (env.ALLOWED_ORIGINS || fileCfg.allowedOrigins || '*').trim();
  const allowedOrigins =
    allowedOriginsRaw === '*'
      ? ['*']
      : allowedOriginsRaw
          .split(',')
          .map((s) => s.trim().replace(/\/$/, ''))
          .filter(Boolean);

  const excludePaths = (env.CRAWL_EXCLUDE_PATHS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const brandName = (env.WIDGET_BRAND_NAME || fileCfg.brandName || 'Flazer Products').trim();
  const headerBrand = (env.WIDGET_HEADER_BRAND || fileCfg.headerBrand || 'Flazer Products').trim();
  const badge = (env.WIDGET_BADGE || fileCfg.badge || brandName.slice(0, 2).toUpperCase() || 'F').trim().slice(0, 3);
  const logoUrl = (env.WIDGET_LOGO_URL || fileCfg.logoUrl || '/assets/flazer-logo.svg').trim();
  const position = (env.WIDGET_POSITION || fileCfg.position || 'right').toLowerCase() === 'left' ? 'left' : 'right';

  const intentRules = Array.isArray(fileCfg.intentRules) ? fileCfg.intentRules : [];

  return {
    host: env.ASSISTANT_HOST || '127.0.0.1',
    port: parsePositiveInt(env.ASSISTANT_PORT, 3030, { min: 1, max: 65535 }),
    targetSiteUrl,
    publicSiteUrl,
    autoCrawlOnStart: parseBool(env.AUTO_CRAWL_ON_START, true),
    autoCrawlIntervalHours: parsePositiveInt(env.AUTO_CRAWL_INTERVAL_HOURS, 0, { min: 0, max: 720 }),
    crawlMaxPages: parsePositiveInt(env.CRAWL_MAX_PAGES, 200, { min: 1, max: 2000 }),
    crawlConcurrency: parsePositiveInt(env.CRAWL_CONCURRENCY, 6, { min: 1, max: 20 }),
    crawlExcludePaths: excludePaths,

    elevenlabsApiKey: (env.ELEVENLABS_API_KEY || '').trim(),
    elevenlabsAgentId: (env.ELEVENLABS_AGENT_ID || '').trim(),
    elevenlabsVoiceId: (env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID).trim(),
    elevenlabsTtsModel: (env.ELEVENLABS_TTS_MODEL || DEFAULT_TTS_MODEL).trim(),
    elevenlabsSttModel: (env.ELEVENLABS_STT_MODEL || DEFAULT_STT_MODEL).trim(),
    elevenlabsLlm: (env.ELEVENLABS_LLM || DEFAULT_CONVAI_LLM).trim(),
    elevenlabsSpeed: parseFloatClamped(env.ELEVENLABS_SPEED, DEFAULT_TTS_SETTINGS.speed, { min: 0.7, max: 1.2 }),
    elevenlabsStability: parseFloatClamped(env.ELEVENLABS_STABILITY, DEFAULT_TTS_SETTINGS.stability, { min: 0, max: 1 }),
    elevenlabsSimilarityBoost: parseFloatClamped(
      env.ELEVENLABS_SIMILARITY_BOOST,
      DEFAULT_TTS_SETTINGS.similarityBoost,
      { min: 0, max: 1 }
    ),
    elevenlabsStyle: parseFloatClamped(env.ELEVENLABS_STYLE, DEFAULT_TTS_SETTINGS.style, { min: 0, max: 1 }),
    leadWebhookUrl: (env.LEAD_WEBHOOK_URL || '').trim(),
    // Подпись тела вебхука: X-Flazer-Signature: sha256=HMAC(секрет, "<X-Flazer-Timestamp>.<тело>")
    leadWebhookSecret: (env.LEAD_WEBHOOK_SECRET || '').trim(),
    telegramBotToken: (env.TELEGRAM_BOT_TOKEN || '').trim(),
    telegramChatId: (env.TELEGRAM_CHAT_ID || '').trim(),
    // Письма о заявках через Resend; адресов получателей может быть несколько, через запятую
    leadEmail: {
      apiKey: (env.RESEND_API_KEY || '').trim(),
      from: (env.LEAD_EMAIL_FROM || '').trim(),
      to: (env.LEAD_EMAIL_TO || '').split(',').map((s) => s.trim()).filter(Boolean),
      prefix: (env.LEAD_EMAIL_PREFIX || '').trim(),
    },

    appEnv: String(env.APP_ENV || (env.NODE_ENV === 'production' ? 'production' : 'development')).trim().toLowerCase(),
    databaseUrl: (env.DATABASE_URL || '').trim(),
    llm: loadLlmConfig(env),
    dailyTokenLimit: parsePositiveInt(env.DAILY_TOKEN_LIMIT, 0, { min: 0, max: 1_000_000_000 }),
    dailyBudgetUsd: parseFloatClamped(env.DAILY_BUDGET_USD, 0, { min: 0, max: 100000 }),
    usageUtcOffsetHours: parsePositiveInt(env.USAGE_UTC_OFFSET_HOURS, 4, { min: 0, max: 14 }),
    historyMaxMessages: parsePositiveInt(env.HISTORY_MAX_MESSAGES, 10, { min: 0, max: 50 }),
    maxConversationMessages: parsePositiveInt(env.MAX_CONVERSATION_MESSAGES, 100, { min: 4, max: 5000 }),
    maxMessageChars: parsePositiveInt(env.MAX_MESSAGE_CHARS, 1000, { min: 50, max: 10000 }),
    ragTopK: parsePositiveInt(env.RAG_TOP_K, 20, { min: 1, max: 40 }),
    siteDataMaxTokens: parsePositiveInt(env.SITE_DATA_MAX_TOKENS, 5000, { min: 500, max: 20_000 }),
    clientHashSalt: (env.CLIENT_HASH_SALT || 'flazer').trim(),

    // Дневные лимиты посетителя и подсети и общий потолок запросов к модели (usage-limits.mjs). 0 — без лимита.
    chatMaxConcurrent: parsePositiveInt(env.CHAT_MAX_CONCURRENT, 4, { min: 0, max: 100 }),
    chatMessagesPerDay: parsePositiveInt(env.CHAT_MESSAGES_PER_DAY, 60, { min: 0, max: 1_000_000 }),
    chatMessagesPerDaySubnet: parsePositiveInt(env.CHAT_MESSAGES_PER_DAY_SUBNET, 600, { min: 0, max: 10_000_000 }),
    // Сообщения с телефоном или e-mail, жалобы: считаются отдельно, чтобы заявка не терялась из-за лимита вопросов.
    contactMessagesPerDay: parsePositiveInt(env.CONTACT_MESSAGES_PER_DAY, 20, { min: 0, max: 1_000_000 }),
    chatTokensPerDay: parsePositiveInt(env.CHAT_TOKENS_PER_DAY, 400_000, { min: 0, max: 1_000_000_000 }),
    conversationsPerDay: parsePositiveInt(env.CONVERSATIONS_PER_DAY, 15, { min: 0, max: 1_000_000 }),
    conversationsPerDaySubnet: parsePositiveInt(env.CONVERSATIONS_PER_DAY_SUBNET, 150, { min: 0, max: 10_000_000 }),
    llmRequestsPerMinute: parsePositiveInt(env.LLM_REQUESTS_PER_MINUTE, 60, { min: 0, max: 100_000 }),
    llmRequestsPerHour: parsePositiveInt(env.LLM_REQUESTS_PER_HOUR, 600, { min: 0, max: 1_000_000 }),
    voiceSessionsPerDay: parsePositiveInt(env.VOICE_SESSIONS_PER_DAY, 3, { min: 0, max: 10_000 }),
    voiceSessionsPerDayTotal: parsePositiveInt(env.VOICE_SESSIONS_PER_DAY_TOTAL, 40, { min: 0, max: 100_000 }),
    sttRequestsPerDay: parsePositiveInt(env.STT_REQUESTS_PER_DAY, 40, { min: 0, max: 100_000 }),
    sttRequestsPerDayTotal: parsePositiveInt(env.STT_REQUESTS_PER_DAY_TOTAL, 600, { min: 0, max: 1_000_000 }),
    ttsCharsPerDay: parsePositiveInt(env.TTS_CHARS_PER_DAY, 30_000, { min: 0, max: 100_000_000 }),
    // Предупреждения о расходе (50, 80, 100 %): POST JSON на этот адрес. Пусто — только лог.
    alertWebhookUrl: (env.ALERT_WEBHOOK_URL || '').trim(),
    // Общий секрет с PHP-прокси: подпись настоящего IP посетителя (X-Visitor-IP).
    visitorIpSecret: (env.VISITOR_IP_SECRET || '').trim(),
    allowMemoryStore: parseBool(env.ALLOW_MEMORY_STORE, false),
    // Диалоги старше этого срока удаляются раз в сутки; журнал модели (без текста сообщений) — позже. 0 — хранить.
    conversationRetentionDays: parsePositiveInt(env.CONVERSATION_RETENTION_DAYS, 90, { min: 0, max: 3650 }),
    llmJournalRetentionDays: parsePositiveInt(env.LLM_JOURNAL_RETENTION_DAYS, 365, { min: 0, max: 3650 }),

    // Заявки в leads.json и архиве; переписка внутри заявки живёт столько же, сколько диалоги. 0 — хранить всегда.
    leadRetentionDays: parsePositiveInt(env.LEAD_RETENTION_DAYS, 365, { min: 0, max: 3650 }),

    adminToken: (env.ADMIN_TOKEN || '').trim(),
    allowedOrigins,
    trustProxy: parseBool(env.TRUST_PROXY, false),
    // Заголовок с IP посетителя, который ставит доверенный прокси и не может подделать клиент
    // (например true-client-ip или cf-connecting-ip за Cloudflare). Пусто — X-Real-IP / X-Forwarded-For.
    clientIpHeader: (env.CLIENT_IP_HEADER || '').trim().toLowerCase(),
    rateLimitChatRpm: parsePositiveInt(env.RATE_LIMIT_CHAT_RPM, 8, { min: 1, max: 600 }),
    rateLimitSttRpm: parsePositiveInt(env.RATE_LIMIT_STT_RPM, 10, { min: 1, max: 300 }),
    rateLimitTtsRpm: parsePositiveInt(env.RATE_LIMIT_TTS_RPM, 30, { min: 1, max: 600 }),
    // Защита заявок (CODE_REVIEW H2): leadToken от сервера, лимиты, повторы за сутки.
    leadTokenSecret: (env.LEAD_TOKEN_SECRET || env.TTS_TOKEN_SECRET || '').trim(),
    leadsPerClientPerDay: parsePositiveInt(env.LEADS_PER_CLIENT_DAY, 5, { min: 0, max: 10_000 }),
    leadsPerConversation: parsePositiveInt(env.LEADS_PER_CONVERSATION, 3, { min: 0, max: 1000 }),
    leadDedupHours: parsePositiveInt(env.LEAD_DEDUP_HOURS, 24, { min: 0, max: 720 }),
    rateLimitLeadsRpm: parsePositiveInt(env.RATE_LIMIT_LEADS_RPM, 3, { min: 1, max: 600 }),
    // Защита /api/tts (CODE_REVIEW H1): озвучивается только текст с подписью сервера.
    ttsTokenSecret: (env.TTS_TOKEN_SECRET || '').trim(),
    ttsTokenTtlSec: parsePositiveInt(env.TTS_TOKEN_TTL_SEC, 7200, { min: 60, max: 7 * 24 * 3600 }),
    dailyTtsCharLimit: parsePositiveInt(env.DAILY_TTS_CHAR_LIMIT, 200000, { min: 0, max: 100_000_000 }),
    ttsAllowedVoiceIds: new Set(
      [env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_ID, ...String(env.TTS_ALLOWED_VOICE_IDS || '').split(',')]
        .map((v) => v.trim())
        .filter(Boolean)
    ),
    ttsAllowedModels: new Set(
      [env.ELEVENLABS_TTS_MODEL || DEFAULT_TTS_MODEL, ...String(env.TTS_ALLOWED_MODELS || '').split(',')]
        .map((v) => v.trim())
        .filter(Boolean)
    ),

    brandName,
    headerBrand,
    badge,
    logoUrl,
    accentColor: sanitizeColor(env.WIDGET_ACCENT_COLOR || fileCfg.accentColor, '#FFDD00'),
    darkColor: sanitizeColor(env.WIDGET_DARK_COLOR || fileCfg.darkColor, '#1B1E23'),
    position,
    greeting: (env.WIDGET_GREETING || fileCfg.greeting || '').trim(),

    companyName: (env.COMPANY_NAME || fileCfg.companyName || brandName).trim(),
    companyDescription: (env.COMPANY_DESCRIPTION || fileCfg.companyDescription || '').trim(),
    systemPromptExtra: (env.SYSTEM_PROMPT_EXTRA || fileCfg.systemPromptExtra || '').trim(),

    supportedLangs,
    defaultLang,

    // Голос (разговор, озвучка, распознавание) — этап 2. Выключен, пока VOICE_ENABLED=true не задан явно.
    voiceEnabled: parseBool(env.VOICE_ENABLED, false),
    soundEnabled: parseBool(env.SOUND_ENABLED, true),
    voiceMaxSeconds: parsePositiveInt(env.VOICE_MAX_SECONDS, 60, { min: 5, max: 180 }),
    // Предел длительности одного голосового разговора ConvAI (минуты тарифицируются)
    convaiMaxConcurrent: parsePositiveInt(env.CONVAI_MAX_CONCURRENT, 5, { min: 0, max: 1000 }),
    convaiMaxDurationSeconds: parsePositiveInt(env.CONVAI_MAX_DURATION_SEC, 180, { min: 60, max: 3600 }),

    copy: mergeCopy(fileCfg.copy),
    intentRules,
  };
}

const MIN_SECRET_LENGTH = 32;

/** Причины, по которым с такими настройками запускаться нельзя (ревью этапа 1: M2, M5, M8). */
export function configProblems(cfg) {
  const problems = [];
  const llmOn = Boolean(cfg.llm?.apiKey);
  if (llmOn && cfg.dailyBudgetUsd > 0 && !(cfg.llm.priceInputPerM > 0 && cfg.llm.priceOutputPerM > 0)) {
    problems.push('DAILY_BUDGET_USD is set, but LLM_PRICE_INPUT_PER_M / LLM_PRICE_OUTPUT_PER_M are not: the limit would never trigger');
  }
  if (cfg.appEnv !== 'production') return problems;

  const secrets = [
    ['ADMIN_TOKEN', cfg.adminToken, true],
    ['CLIENT_HASH_SALT', cfg.clientHashSalt === 'flazer' ? '' : cfg.clientHashSalt, true],
    ['TTS_TOKEN_SECRET', cfg.ttsTokenSecret, false],
    ['LEAD_TOKEN_SECRET', cfg.leadTokenSecret, false],
    ['LEAD_WEBHOOK_SECRET', cfg.leadWebhookSecret, false],
    ['VISITOR_IP_SECRET', cfg.visitorIpSecret, false],
  ];
  for (const [name, value, required] of secrets) {
    if (!value) {
      if (required) problems.push(`${name} is required`);
    } else if (/^change-?me/i.test(value)) problems.push(`${name} still has the placeholder value from the example file`);
    else if (value.length < MIN_SECRET_LENGTH) problems.push(`${name} is shorter than ${MIN_SECRET_LENGTH} characters (generate: openssl rand -hex 32)`);
  }
  if (/change-?me/i.test(cfg.databaseUrl)) problems.push('DATABASE_URL contains the placeholder password');
  if (!cfg.databaseUrl && !cfg.allowMemoryStore) {
    problems.push('DATABASE_URL is required: dialogues, limits and the budget would be lost on restart (ALLOW_MEMORY_STORE=1 to override)');
  }
  if (llmOn && !cfg.dailyTokenLimit && !cfg.dailyBudgetUsd) problems.push('set DAILY_TOKEN_LIMIT or DAILY_BUDGET_USD: model spending is unlimited');
  if (cfg.allowedOrigins === '*' || cfg.allowedOrigins?.has?.('*') || cfg.allowedOrigins?.includes?.('*')) problems.push('ALLOWED_ORIGINS is *: list the sites that may embed the chat');
  problems.push(...leadChannelProblems(cfg));
  return problems;
}

/** Канал заявок настроен наполовину: владелец думает, что заявки приходят, а они не отправляются (второе ревью этапа 1, M11). */
export function leadChannelProblems(cfg) {
  const problems = [];
  if (Boolean(cfg.telegramBotToken) !== Boolean(cfg.telegramChatId)) problems.push('Telegram is off: set both TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID');
  const mail = cfg.leadEmail || {};
  // LEAD_EMAIL_FROM и LEAD_EMAIL_TO без ключа — тоже половина настройки.
  const parts = [mail.apiKey, mail.from, mail.to?.length].filter(Boolean).length;
  if (parts > 0 && parts < 3) problems.push('Lead e-mail is off: set RESEND_API_KEY, LEAD_EMAIL_FROM and LEAD_EMAIL_TO');
  return problems;
}

/** Предупреждения при запуске: работать можно, но настройка подозрительна. */
export function configWarnings(cfg) {
  const out = cfg.appEnv === 'production' ? [] : leadChannelProblems(cfg);
  const llm = cfg.llm || {};
  if (!llm.apiKey || !llm.pricesFromEnv) return out;
  for (const model of new Set([llm.modelFast, llm.modelStrong, llm.modelFallback].filter(Boolean))) {
    const known = MODEL_PRICES[model];
    if (known && (llm.priceInputPerM < known[0] || llm.priceOutputPerM < known[1])) {
      out.push(`LLM_PRICE_* is below the known price of ${model} ($${known[0]} / $${known[1]} per 1M tokens): DAILY_BUDGET_USD would undercount spending`);
    }
  }
  return out;
}

export function getPublicConfig(cfg) {
  return {
    brandName: cfg.brandName,
    headerBrand: cfg.headerBrand,
    badge: cfg.badge,
    logoUrl: cfg.logoUrl,
    accentColor: cfg.accentColor,
    darkColor: cfg.darkColor,
    position: cfg.position,
    greeting: cfg.greeting,
    supportedLangs: cfg.supportedLangs,
    defaultLang: cfg.defaultLang,
    voiceProfile: {
      voiceId: cfg.elevenlabsVoiceId,
      ttsModel: cfg.elevenlabsTtsModel,
      sttModel: cfg.elevenlabsSttModel,
      speed: cfg.elevenlabsSpeed,
      targets: VOICE_DESIGN_TARGETS,
    },
    features: {
      voice: Boolean(cfg.voiceEnabled),
      serverStt: Boolean(cfg.voiceEnabled && cfg.elevenlabsApiKey),
      serverTts: Boolean(cfg.voiceEnabled && cfg.elevenlabsApiKey),
      liveVoice: Boolean(cfg.voiceEnabled && cfg.elevenlabsApiKey),
      sound: Boolean(cfg.soundEnabled),
      streaming: true,
      llm: Boolean(cfg.llm?.apiKey),
      maxRecordSeconds: cfg.voiceMaxSeconds,
      maxMessageChars: cfg.maxMessageChars,
    },
    copy: cfg.copy,
  };
}
