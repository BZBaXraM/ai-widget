/**
 * Сообщения для посетителя о лимитах и ошибках (задачи 9, 10): RU и AZ обязательно, EN/TR — для полноты.
 */
const TEXTS = {
  empty: {
    ru: 'Напишите, пожалуйста, ваш вопрос.',
    az: 'Zəhmət olmasa, sualınızı yazın.',
    en: 'Please type your question.',
    tr: 'Lütfen sorunuzu yazın.',
  },
  too_long: {
    ru: 'Сообщение слишком длинное — сократите его до {max} символов.',
    az: 'Mesaj çox uzundur — onu {max} simvola qədər qısaldın.',
    en: 'The message is too long — please keep it under {max} characters.',
    tr: 'Mesaj çok uzun — lütfen {max} karakterin altında tutun.',
  },
  rate_limited: {
    ru: 'Слишком много сообщений подряд. Подождите {sec} с и попробуйте снова.',
    az: 'Çox sayda mesaj göndərildi. {sec} saniyə gözləyin və yenidən cəhd edin.',
    en: 'Too many messages in a row. Please wait {sec} s and try again.',
    tr: 'Çok fazla mesaj gönderildi. {sec} sn bekleyip tekrar deneyin.',
  },
  budget_exceeded: {
    ru: 'Сегодня помощник временно недоступен. Свяжитесь с нами напрямую: {phone}, {email}.',
    az: 'Köməkçi bu gün müvəqqəti əlçatan deyil. Bizimlə birbaşa əlaqə saxlayın: {phone}, {email}.',
    en: 'The assistant is temporarily unavailable today. Please contact us directly: {phone}, {email}.',
    tr: 'Asistan bugün geçici olarak kullanılamıyor. Bize doğrudan ulaşın: {phone}, {email}.',
  },
  conversation_too_long: {
    ru: 'Диалог стал слишком длинным. Начните, пожалуйста, новый диалог.',
    az: 'Söhbət çox uzandı. Zəhmət olmasa, yeni söhbətə başlayın.',
    en: 'This conversation is too long. Please start a new one.',
    tr: 'Bu sohbet çok uzadı. Lütfen yeni bir sohbet başlatın.',
  },
  stream_failed: {
    ru: 'Ответ прервался из-за ошибки. Попробуйте отправить вопрос ещё раз.',
    az: 'Cavab xəta səbəbindən kəsildi. Sualı yenidən göndərməyə çalışın.',
    en: 'The answer was interrupted by an error. Please try sending your question again.',
    tr: 'Yanıt bir hata nedeniyle kesildi. Lütfen sorunuzu tekrar gönderin.',
  },
  server_error: {
    ru: 'Не удалось получить ответ. Попробуйте ещё раз чуть позже.',
    az: 'Cavab almaq mümkün olmadı. Bir az sonra yenidən cəhd edin.',
    en: 'Could not get an answer. Please try again a bit later.',
    tr: 'Yanıt alınamadı. Lütfen biraz sonra tekrar deneyin.',
  },
  opening_page: {
    ru: 'Открываю страницу [{title}]({url}).',
    az: '[{title}]({url}) səhifəsini açıram.',
    en: 'Opening [{title}]({url}).',
    tr: '[{title}]({url}) sayfasını açıyorum.',
  },
};

export function t(key, lang = 'ru', vars = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const tpl = entry[lang] || entry.ru;
  return tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ''));
}

export function normalizeLang(lang, fallback = 'ru') {
  const l = String(lang || '').toLowerCase();
  return ['ru', 'az', 'en', 'tr'].includes(l) ? l : fallback;
}
