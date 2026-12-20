/**
 * FLAZER AI — Голосовой профиль, матрица эмоций, словарь произношения и нормализация текста для TTS.
 * Соответствует ТЗ V2.0 (FLAZER_AI_Golosovoy_Assistent_TZ_V2_RU.pdf), разделы 02, 05, 06, 09, 11, 12.
 */

export const DEFAULT_VOICE_ID = '8A0lsaAyqqdOEdqG2HVj'; // Vagif - Warm Azerbaijani Narrator (professional, young, confident, AZ)
export const DEFAULT_TTS_MODEL = 'eleven_v4_turbo';
export const DEFAULT_STT_MODEL = 'scribe_v2';
export const DEFAULT_CONVAI_LLM = 'gemini-2.5-flash';

/**
 * Целевые ориентиры дизайна голоса и общения (ТЗ V2.0, раздел 02).
 */
export const VOICE_DESIGN_TARGETS = Object.freeze({
  energyEnthusiasm: 85,
  confidence: 90,
  friendlinessPositivity: 90,
  emotionality: 85,
  intonation: 85,
  naturalness: 95,
  pragmatism: 90,
  professionalism: 95,
  formality: 50,
  humor: 35,
  monotonyMax: 5,
  speechSpeed: 0.95,
});

/**
 * Базовые стартовые параметры ElevenLabs TTS (откалиброваны под комфортный темп голоса Vagif).
 */
export const DEFAULT_TTS_SETTINGS = Object.freeze({
  stability: 0.4,
  similarityBoost: 0.8,
  style: 0.3,
  speed: 0.95,
  useSpeakerBoost: true,
});

/**
 * Матрица 5 тегов эмоций -> параметры ElevenLabs voice_settings + аудиотеги v3 (ТЗ V2.0, раздел 06).
 */
export const EMOTION_PROFILES = Object.freeze({
  excited: Object.freeze({
    tag: 'excited',
    label: { ru: 'Воодушевление', az: 'Həvəsli', en: 'Excited', tr: 'Heyecanlı' },
    stability: 0.3,
    similarityBoost: 0.8,
    style: 0.45,
    speed: 0.98,
    useSpeakerBoost: true,
    audioTag: '[excited]',
  }),
  warm: Object.freeze({
    tag: 'warm',
    label: { ru: 'Теплота', az: 'Səmimi', en: 'Warm', tr: 'Samimi' },
    stability: 0.4,
    similarityBoost: 0.8,
    style: 0.3,
    speed: 0.94,
    useSpeakerBoost: true,
    audioTag: '[warmly]',
  }),
  neutral: Object.freeze({
    tag: 'neutral',
    label: { ru: 'Уверенно', az: 'İnamlı', en: 'Confident', tr: 'Net' },
    stability: 0.45,
    similarityBoost: 0.8,
    style: 0.15,
    speed: 0.94,
    useSpeakerBoost: true,
    audioTag: '',
  }),
  empathetic: Object.freeze({
    tag: 'empathetic',
    label: { ru: 'Эмпатия', az: 'Empatiya', en: 'Empathetic', tr: 'Empatik' },
    stability: 0.55,
    similarityBoost: 0.8,
    style: 0.1,
    speed: 0.88,
    useSpeakerBoost: true,
    audioTag: '[empathetic]',
  }),
  playful: Object.freeze({
    tag: 'playful',
    label: { ru: 'С улыбкой', az: 'Təbəssümlə', en: 'Playful', tr: 'Neşeli' },
    stability: 0.3,
    similarityBoost: 0.8,
    style: 0.4,
    speed: 0.96,
    useSpeakerBoost: true,
    audioTag: '[laughs]',
  }),
});

export const VALID_EMOTIONS = Object.keys(EMOTION_PROFILES);

/**
 * Приветствия (<= 4 сек, с вопросом в конце) и фразы-заполнители на 4 языках (ТЗ V2.0, разделы 05 и 11).
 */
export const LANGUAGE_VOICE_PRESETS = Object.freeze({
  ru: Object.freeze({
    firstMessage:
      'Здравствуйте! Добро пожаловать в FLAZER! Давайте подберём подходящую упаковку. Что вы планируете упаковывать?',
    filler: 'Секунду, проверяю!',
    extraFillers: ['Минутку, уточняю детали!', 'Уже смотрю по каталогу!'],
    shortReactions: ['Да, понятно!', 'Отлично!', 'Супервыбор!'],
  }),
  az: Object.freeze({
    firstMessage:
      'Salam! FLAZER-ə xoş gəlmisiniz! Gəlin məhsulunuz üçün ən uyğun qablaşdırmanı seçək. Nə qablaşdırmağı planlaşdırırsınız?',
    filler: 'Bir saniyə, yoxlayıram!',
    extraFillers: ['Bir dəqiqə, kataloqa baxıram!', 'İndi dəqiqləşdirirəm!'],
    shortReactions: ['Əla!', 'Super seçim!', 'Çox gözəl!'],
  }),
  en: Object.freeze({
    firstMessage:
      "Hello! Welcome to FLAZER! Let's find the right packaging for your products. What are you planning to pack?",
    filler: 'One second, let me check!',
    extraFillers: ['Just a moment, checking the catalog!', 'Looking that up for you right now!'],
    shortReactions: ['Great choice!', 'Awesome!', 'Got it!'],
  }),
  tr: Object.freeze({
    firstMessage:
      "Merhaba! FLAZER'e hoş geldiniz! Ürününüz için en uygun ambalajı birlikte seçelim. Ne paketlemeyi planlıyorsunuz?",
    filler: 'Bir saniye, kontrol ediyorum!',
    extraFillers: ['Hemen kataloğa bakıyorum!', 'Bir dakika, netleştiriyorum!'],
    shortReactions: ['Harika!', 'Süper seçim!', 'Anladım!'],
  }),
});

/**
 * Ключевые термины для буста ElevenLabs Scribe ASR (ТЗ V2.0, разделы 04 и 12).
 */
export const ASR_KEYWORDS = Object.freeze([
  'FLAZER',
  'FEFCO',
  'SINajet',
  'ECT',
  'BCT',
  'Kraftliner',
  'Testliner',
  'Fluting',
  'гофрокартон',
  'гофроупаковка',
  'термокоробка',
  'Бакиханов',
  'qutu',
  'büzməli karton',
  'qablaşdırma',
  'oluklu mukavva',
]);

/**
 * Словарь произношения для ElevenLabs Pronunciation Dictionary и локальной нормализации (ТЗ V2.0, раздел 12).
 */
export const PRONUNCIATION_RULES = Object.freeze([
  { stringToReplace: 'FLAZER', alias: 'Флейзер', aliasLat: 'Flazer' },
  { stringToReplace: 'FEFCO', alias: 'ФЭФКО', aliasLat: 'FEF-CO' },
  { stringToReplace: 'SINajet', alias: 'Синаджет', aliasLat: 'Sina-jet' },
  { stringToReplace: 'ECT', alias: 'И-Си-Ти', aliasLat: 'E-C-T' },
  { stringToReplace: 'BCT', alias: 'Би-Си-Ти', aliasLat: 'B-C-T' },
  { stringToReplace: 'Kraftliner', alias: 'Крафтлайнер', aliasLat: 'Kraft-liner' },
  { stringToReplace: 'Testliner', alias: 'Тестлайнер', aliasLat: 'Test-liner' },
  { stringToReplace: 'Fluting', alias: 'Флютинг', aliasLat: 'Fluting' },
  { stringToReplace: 'BC', alias: 'Би-Си', aliasLat: 'B-C' },
  { stringToReplace: 'BE', alias: 'Би-И', aliasLat: 'B-E' },
]);

const DIGIT_WORDS = {
  ru: ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'],
  az: ['sıfır', 'bir', 'iki', 'üç', 'dörd', 'beş', 'altı', 'yeddi', 'səkkiz', 'doqquz'],
  en: ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'],
  tr: ['sıfır', 'bir', 'iki', 'üç', 'dört', 'beş', 'altı', 'yedi', 'sekiz', 'dokuz'],
};

const UNIT_PHRASES = {
  ru: {
    gsm: 'граммов на квадратный метр',
    azn: 'манатов',
    mm: 'миллиметров',
    cm: 'сантиметров',
    kg: 'килограммов',
    m2: 'квадратных метров',
    pcs: 'штук',
  },
  az: {
    gsm: 'qram kvadrat metrə',
    azn: 'manat',
    mm: 'millimetr',
    cm: 'santimetr',
    kg: 'kiloqram',
    m2: 'kvadrat metr',
    pcs: 'ədəd',
  },
  en: {
    gsm: 'grams per square meter',
    azn: 'manats',
    mm: 'millimeters',
    cm: 'centimeters',
    kg: 'kilograms',
    m2: 'square meters',
    pcs: 'pieces',
  },
  tr: {
    gsm: 'gram metrekare',
    azn: 'manat',
    mm: 'milimetre',
    cm: 'santimetre',
    kg: 'kilogram',
    m2: 'metrekare',
    pcs: 'adet',
  },
};

export function getEmotionProfile(emotion, overrides = {}) {
  const key = VALID_EMOTIONS.includes(emotion) ? emotion : 'warm';
  const base = EMOTION_PROFILES[key];
  const clamp = (val, min, max, fallback) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Number(n.toFixed(2))));
  };
  return {
    tag: base.tag,
    audioTag: base.audioTag,
    stability: clamp(overrides.stability ?? base.stability, 0.0, 1.0, base.stability),
    similarityBoost: clamp(overrides.similarityBoost ?? base.similarityBoost, 0.0, 1.0, base.similarityBoost),
    style: clamp(overrides.style ?? base.style, 0.0, 1.0, base.style),
    speed: clamp(overrides.speed ?? base.speed, 0.7, 1.2, base.speed),
    useSpeakerBoost:
      overrides.useSpeakerBoost !== undefined ? Boolean(overrides.useSpeakerBoost) : base.useSpeakerBoost,
  };
}

/**
 * Код FEFCO (например, 0201, 0427, 406) читается по цифрам (ТЗ V2.0, раздел 12).
 */
export function spellDigits(code, lang = 'ru') {
  const words = DIGIT_WORDS[lang] || DIGIT_WORDS.ru;
  return String(code)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? words[Number(ch)] : ch))
    .join(' ');
}

/**
 * Нормализация текста перед отправкой в TTS (ТЗ V2.0, раздел 12):
 * - Удаляет Markdown, ссылки, скобки, маркеры списков, эмодзи и технические пометки.
 * - Раскрывает единицы измерения (г/м², мм, см, кг, м², AZN / ₼).
 * - Читает коды FEFCO по цифрам.
 * - Форматирует телефонные номера паузами по группам цифр.
 * - Применяет словарь произношения брендов и терминов.
 */
export function normalizeTextForTts(rawText, lang = 'ru', { modelId = DEFAULT_TTS_MODEL, emotion = 'warm' } = {}) {
  const safeLang = ['ru', 'az', 'en', 'tr'].includes(lang) ? lang : 'ru';
  const u = UNIT_PHRASES[safeLang];

  let text = String(rawText || '');

  // Remove technical tags if any leaked into text
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, ' ');
  // Convert markdown links [Label](URL) -> Label
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+|\/[^)]+)\)/g, '$1');
  // Strip raw URLs so TTS never spells https://...
  text = text.replace(/https?:\/\/\S+/gi, '');
  // Remove code blocks and inline backticks
  text = text.replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]+)`/g, '$1');
  // Strip bold/italic markdown markers
  text = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1').replace(/\*([^*]+)\*/g, '$1');
  // Strip list bullets and markdown headings
  text = text.replace(/^\s*#{1,6}\s+/gm, '').replace(/^\s*[-*•▪▸]\s+/gm, '').replace(/^\s*\d+\.\s+/gm, '');
  // Remove emojis and pictographs
  text = text.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '');
  // Remove parentheses / square brackets (keep inner text cleanly separated)
  text = text.replace(/[()[\]]/g, ' ');

  // FEFCO codes digit-by-digit: "FEFCO 0201" -> "ФЭФКО ноль два ноль один"
  const fefcoWord = safeLang === 'ru' ? 'ФЭФКО' : 'FEFCO';
  text = text.replace(/\bFEFCO\s*[-#№]?\s*(\d{3,4})\b/gi, (_, code) => `${fefcoWord} ${spellDigits(code, safeLang)}`);

  // Units: г/м², g/m², г/м2 (Unicode-aware boundary so Cyrillic and ² match reliably)
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:г\/м²|г\/м2|g\/m²|g\/m2|gsm)(?![\p{L}\p{N}])/giu, `$1 ${u.gsm}`);
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:м²|m²|m2)(?![\p{L}\p{N}])/giu, `$1 ${u.m2}`);
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:мм|mm)(?![\p{L}\p{N}])/giu, `$1 ${u.mm}`);
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:см|cm)(?![\p{L}\p{N}])/giu, `$1 ${u.cm}`);
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:кг|kg)(?![\p{L}\p{N}])/giu, `$1 ${u.kg}`);
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:шт\.?|pcs)(?![\p{L}\p{N}])/giu, `$1 ${u.pcs}`);

  // Currency: "25 AZN", "25 ₼", "₼25"
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*(?:AZN|₼|ман\.?)(?![\p{L}\p{N}])/giu, `$1 ${u.azn}`);
  text = text.replace(/₼\s*(\d+(?:[.,]\d+)?)/g, `$1 ${u.azn}`);

  // Dimensions like 300x300x40 -> "300 на 300 на 40"
  const byWord = safeLang === 'ru' ? ' на ' : safeLang === 'az' ? ' vur ' : safeLang === 'tr' ? ' çarpı ' : ' by ';
  text = text.replace(/(\d+)\s*[xх×]\s*(\d+)(?:\s*[xх×]\s*(\d+))?/gi, (_, a, b, c) =>
    c ? `${a}${byWord}${b}${byWord}${c}` : `${a}${byWord}${b}`
  );

  // Phone numbers: format as rhythmic pauses between digit groups
  text = text.replace(/\+(\d{1,3})[\s-]?(\d{2,3})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})/g, (_, c, a, b, d, e) => {
    const plusWord = safeLang === 'ru' ? 'плюс' : safeLang === 'az' ? 'üstəgəl' : safeLang === 'tr' ? 'artı' : 'plus';
    return `${plusWord} ${c}, ${a}, ${b}, ${d}, ${e}`;
  });

  // Domain pronunciation aliases
  const isRu = safeLang === 'ru';
  for (const rule of PRONUNCIATION_RULES) {
    const re = new RegExp(`\\b${rule.stringToReplace}\\b`, 'g');
    text = text.replace(re, isRu ? rule.alias : rule.aliasLat);
  }
  // Also normalize lowercase/mixed-case "Flazer" / "Sinajet" / "Fefco"
  if (isRu) {
    text = text.replace(/\bFlazer\b/gi, 'Флейзер');
    text = text.replace(/\bSinajet\b/gi, 'Синаджет');
    text = text.replace(/\bFefco\b/gi, 'ФЭФКО');
  }

  // Collapse whitespace & newlines into natural sentence flow
  text = text
    .replace(/\r?\n+/g, '. ')
    .replace(/\s*\.{2,}\s*/g, '. ')
    .replace(/\s+([.,!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // For Eleven v3 expressive models, prepend audio tag if appropriate
  const supportsAudioTags = modelId === 'eleven_v3' || modelId === 'eleven_v3_conversational';
  if (supportsAudioTags && emotion && EMOTION_PROFILES[emotion]?.audioTag) {
    const tag = EMOTION_PROFILES[emotion].audioTag;
    if (!text.startsWith('[')) {
      text = `${tag} ${text}`;
    }
  }

  return text;
}

/**
 * Правила для создания ElevenLabs Pronunciation Dictionary (когда у ключа есть права pronunciation_dictionaries_write).
 */
export function buildElevenLabsPronunciationRules() {
  return PRONUNCIATION_RULES.map((r) => ({
    type: 'alias',
    stringToReplace: r.stringToReplace,
    alias: r.aliasLat,
    caseSensitive: false,
    wordBoundaries: true,
  }));
}
