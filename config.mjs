import fsSync from 'node:fs';
import path from 'node:path';

export const ALL_SUPPORTED_LANGS = ['ru', 'az', 'en', 'tr'];

export const DEFAULT_UI_COPY = {
  ru: {
    subtitle: 'Онлайн-консультант',
    welcomeTitle: 'Здравствуйте! Чем помочь?',
    welcomeText: 'Задайте вопрос текстом или голосом — я найду точный ответ по материалам сайта.',
    placeholder: 'Задайте вопрос или нажмите на микрофон…',
    sendLabel: 'Отправить',
    stopLabel: 'Остановить',
    clearLabel: 'Новый чат',
    closeLabel: 'Закрыть',
    expandLabel: 'Развернуть окно',
    collapseLabel: 'Свернуть окно',
    soundOnLabel: 'Звук уведомлений: вкл',
    soundOffLabel: 'Звук уведомлений: выкл',
    ttsAutoOnLabel: 'Автоозвучка ответов: вкл',
    ttsAutoOffLabel: 'Автоозвучка ответов: выкл',
    listenLabel: 'Озвучить',
    stopListenLabel: 'Остановить озвучку',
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
    welcomeText: 'Sualınızı yazın və ya səslə soruşun — saytın məlumatları əsasında dəqiq cavab tapım.',
    placeholder: 'Sualınızı yazın və ya mikrofona basın…',
    sendLabel: 'Göndər',
    stopLabel: 'Dayandır',
    clearLabel: 'Yeni söhbət',
    closeLabel: 'Bağla',
    expandLabel: 'Pəncərəni genişləndir',
    collapseLabel: 'Pəncərəni kiçilt',
    soundOnLabel: 'Bildiriş səsi: açıq',
    soundOffLabel: 'Bildiriş səsi: bağlı',
    ttsAutoOnLabel: 'Cavabların səsləndirilməsi: açıq',
    ttsAutoOffLabel: 'Cavabların səsləndirilməsi: bağlı',
    listenLabel: 'Dinlə',
    stopListenLabel: 'Səsləndirməni dayandır',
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
    welcomeText: 'Ask by text or voice — I will find accurate answers directly from this website.',
    placeholder: 'Type your question or tap the mic…',
    sendLabel: 'Send',
    stopLabel: 'Stop',
    clearLabel: 'New chat',
    closeLabel: 'Close',
    expandLabel: 'Expand window',
    collapseLabel: 'Collapse window',
    soundOnLabel: 'Notification sound: on',
    soundOffLabel: 'Notification sound: off',
    ttsAutoOnLabel: 'Auto-read replies: on',
    ttsAutoOffLabel: 'Auto-read replies: off',
    listenLabel: 'Listen',
    stopListenLabel: 'Stop speaking',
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
    welcomeText: 'Sorunuzu yazın veya sesli sorun — web sitesindeki bilgilere göre net yanıt vereyim.',
    placeholder: 'Sorunuzu yazın veya mikrofona basın…',
    sendLabel: 'Gönder',
    stopLabel: 'Durdur',
    clearLabel: 'Yeni sohbet',
    closeLabel: 'Kapat',
    expandLabel: 'Pencereyi genişlet',
    collapseLabel: 'Pencereyi küçült',
    soundOnLabel: 'Bildirim sesi: açık',
    soundOffLabel: 'Bildirim sesi: kapalı',
    ttsAutoOnLabel: 'Yanıtları sesli oku: açık',
    ttsAutoOffLabel: 'Yanıtları sesli oku: kapalı',
    listenLabel: 'Dinle',
    stopListenLabel: 'Okumayı durdur',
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

  const brandName = (env.WIDGET_BRAND_NAME || fileCfg.brandName || 'AI Assistant').trim();
  const badge = (env.WIDGET_BADGE || fileCfg.badge || brandName.slice(0, 2).toUpperCase() || 'AI').trim().slice(0, 3);
  const logoUrl = (env.WIDGET_LOGO_URL || fileCfg.logoUrl || '').trim();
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

    groqApiKey: (env.GROQ_API_KEY || '').trim(),
    groqModel: (env.GROQ_MODEL || 'openai/gpt-oss-120b').trim(),
    groqFallbackModel: (env.GROQ_FALLBACK_MODEL || 'openai/gpt-oss-20b').trim(),
    groqSttModel: (env.GROQ_STT_MODEL || 'whisper-large-v3-turbo').trim(),

    adminToken: (env.ADMIN_TOKEN || '').trim(),
    allowedOrigins,
    trustProxy: parseBool(env.TRUST_PROXY, false),
    rateLimitChatRpm: parsePositiveInt(env.RATE_LIMIT_CHAT_RPM, 20, { min: 1, max: 600 }),
    rateLimitSttRpm: parsePositiveInt(env.RATE_LIMIT_STT_RPM, 10, { min: 1, max: 300 }),
    rateLimitTtsRpm: parsePositiveInt(env.RATE_LIMIT_TTS_RPM, 20, { min: 1, max: 600 }),

    brandName,
    badge,
    logoUrl,
    accentColor: sanitizeColor(env.WIDGET_ACCENT_COLOR || fileCfg.accentColor, '#2563EB'),
    darkColor: sanitizeColor(env.WIDGET_DARK_COLOR || fileCfg.darkColor, '#111827'),
    position,
    greeting: (env.WIDGET_GREETING || fileCfg.greeting || '').trim(),

    companyName: (env.COMPANY_NAME || fileCfg.companyName || brandName).trim(),
    companyDescription: (env.COMPANY_DESCRIPTION || fileCfg.companyDescription || '').trim(),
    systemPromptExtra: (env.SYSTEM_PROMPT_EXTRA || fileCfg.systemPromptExtra || '').trim(),

    supportedLangs,
    defaultLang,

    voiceEnabled: parseBool(env.VOICE_ENABLED, true),
    ttsEnabled: parseBool(env.TTS_ENABLED, true),
    soundEnabled: parseBool(env.SOUND_ENABLED, true),
    voiceMaxSeconds: parsePositiveInt(env.VOICE_MAX_SECONDS, 60, { min: 5, max: 180 }),

    ttsServiceUrl: (env.TTS_SERVICE_URL || fileCfg.ttsServiceUrl || '').trim().replace(/\/$/, ''),
    ttsTimeoutMs: parsePositiveInt(env.TTS_TIMEOUT_MS, 60000, { min: 5000, max: 180000 }),
    ttsLangUrls: {
      az: (env.TTS_AZ_URL || fileCfg.ttsAzUrl || '').trim().replace(/\/$/, ''),
      en: (env.TTS_EN_URL || fileCfg.ttsEnUrl || '').trim().replace(/\/$/, ''),
      tr: (env.TTS_TR_URL || fileCfg.ttsTrUrl || '').trim().replace(/\/$/, ''),
      ru: (env.TTS_RU_URL || fileCfg.ttsRuUrl || '').trim().replace(/\/$/, ''),
    },
    ttsVoices: {
      azSpeed: Number(env.TTS_AZ_SPEED || fileCfg.ttsAzSpeed || 1.0) || 1.0,
      enVoice: (env.TTS_EN_VOICE || fileCfg.ttsEnVoice || 'af_heart').trim(),
      enSpeed: Number(env.TTS_EN_SPEED || fileCfg.ttsEnSpeed || 1.0) || 1.0,
      trSpeaker: (env.TTS_TR_SPEAKER || fileCfg.ttsTrSpeaker || 'fahrettin').trim(),
      trSpeed: Number(env.TTS_TR_SPEED || fileCfg.ttsTrSpeed || 1.0) || 1.0,
      ruSpeaker: (env.TTS_RU_SPEAKER || fileCfg.ttsRuSpeaker || 'xenia').trim(),
      ruSampleRate: parsePositiveInt(env.TTS_RU_SAMPLE_RATE, 24000, { min: 8000, max: 48000 }),
    },

    copy: mergeCopy(fileCfg.copy),
    intentRules,
  };
}

export function hasNeuralTtsConfigured(cfg) {
  if (!cfg || !cfg.ttsEnabled) return false;
  if (cfg.ttsServiceUrl) return true;
  const u = cfg.ttsLangUrls || {};
  return Boolean(u.az || u.en || u.tr || u.ru);
}

export function getPublicConfig(cfg) {
  return {
    brandName: cfg.brandName,
    badge: cfg.badge,
    logoUrl: cfg.logoUrl,
    accentColor: cfg.accentColor,
    darkColor: cfg.darkColor,
    position: cfg.position,
    greeting: cfg.greeting,
    supportedLangs: cfg.supportedLangs,
    defaultLang: cfg.defaultLang,
    features: {
      voice: Boolean(cfg.voiceEnabled),
      serverStt: Boolean(cfg.voiceEnabled && cfg.groqApiKey),
      tts: Boolean(cfg.ttsEnabled),
      serverTts: hasNeuralTtsConfigured(cfg),
      sound: Boolean(cfg.soundEnabled),
      maxRecordSeconds: cfg.voiceMaxSeconds,
    },
    copy: cfg.copy,
  };
}
