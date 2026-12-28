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
  guard_thanks: {
    ru: 'Пожалуйста! Если появятся вопросы об упаковке FLAZER — пишите.',
    az: 'Buyurun! FLAZER qablaşdırması ilə bağlı sualınız olsa, yazın.',
    en: "You're welcome! If you have more questions about FLAZER packaging, just write.",
    tr: 'Rica ederim! FLAZER ambalajı hakkında sorunuz olursa yazın.',
  },
  guard_identity: {
    ru: 'Я AI-помощник FLAZER, не человек. Подскажу по упаковке и гофрокартону, а если нужен менеджер — оставьте телефон, и он перезвонит.',
    az: 'Mən FLAZER-in AI köməkçisiyəm, insan deyiləm. Qablaşdırma və büzməli karton üzrə kömək edirəm; menecer lazımdırsa, telefonunuzu yazın, sizə zəng etsin.',
    en: "I'm FLAZER's AI assistant, not a person. I can help with packaging and corrugated cardboard; if you need a manager, leave your phone number and they will call you back.",
    tr: "Ben FLAZER'in yapay zekâ asistanıyım, insan değilim. Ambalaj ve oluklu mukavva konusunda yardımcı olurum; yönetici gerekiyorsa telefonunuzu yazın, sizi arasın.",
  },
  // Те же тексты без обещания звонка: заявки никому не отправляются (второе ревью этапа 1, M6).
  guard_identity_no_call: {
    ru: 'Я AI-помощник FLAZER, не человек. Подскажу по упаковке и гофрокартону, а если нужен менеджер — вот его контакты: {phone}, {email}.',
    az: 'Mən FLAZER-in AI köməkçisiyəm, insan deyiləm. Qablaşdırma və büzməli karton üzrə kömək edirəm; menecer lazımdırsa, əlaqə: {phone}, {email}.',
    en: "I'm FLAZER's AI assistant, not a person. I can help with packaging and corrugated cardboard; if you need a manager, here are the contacts: {phone}, {email}.",
    tr: "Ben FLAZER'in yapay zekâ asistanıyım, insan değilim. Ambalaj ve oluklu mukavva konusunda yardımcı olurum; yönetici gerekiyorsa iletişim: {phone}, {email}.",
  },
  daily_limit_no_call: {
    ru: 'На сегодня лимит сообщений исчерпан. Свяжитесь с нами напрямую: {phone}, {email}.',
    az: 'Bu gün üçün mesaj limiti bitib. Bizimlə birbaşa əlaqə saxlayın: {phone}, {email}.',
    en: "You've reached today's message limit. Contact us directly: {phone}, {email}.",
    tr: 'Bugünkü mesaj sınırına ulaşıldı. Bize doğrudan ulaşın: {phone}, {email}.',
  },
  guard_gibberish: {
    ru: 'Не получилось понять сообщение. Напишите вопрос словами — например, какая коробка нужна и для какого товара.',
    az: 'Mesajı başa düşmədim. Sualınızı sözlə yazın — məsələn, hansı məhsul üçün qutu lazımdır.',
    en: "I couldn't understand the message. Please describe it in words — for example, what product you need a box for.",
    tr: 'Mesajı anlayamadım. Lütfen sorunuzu kelimelerle yazın — örneğin hangi ürün için kutu gerekiyor.',
  },
  guard_offtopic: {
    ru: 'С этим не могу помочь: отвечаю только на вопросы об упаковке и гофрокартоне FLAZER. Что подсказать по упаковке?',
    az: 'Bu mövzuda kömək edə bilmirəm: yalnız FLAZER qablaşdırması və büzməli karton haqqında suallara cavab verirəm. Qablaşdırma ilə bağlı nə bilmək istəyirsiniz?',
    en: "I can't help with that: I only answer questions about FLAZER packaging and corrugated cardboard. What would you like to know about packaging?",
    tr: 'Bu konuda yardımcı olamam: yalnızca FLAZER ambalajı ve oluklu mukavva hakkındaki soruları yanıtlıyorum. Ambalajla ilgili ne öğrenmek istersiniz?',
  },
  guard_unverified: {
    ru: 'Точных данных об этом у меня нет — их подтвердит менеджер: {phone}, {email}.',
    az: 'Bu barədə dəqiq məlumatım yoxdur — menecer təsdiqləyəcək: {phone}, {email}.',
    en: "I don't have confirmed data on this — our manager can confirm it: {phone}, {email}.",
    tr: 'Bu konuda kesin bilgim yok — yöneticimiz teyit edebilir: {phone}, {email}.',
  },
  answer_cut: {
    ru: 'Ответ получился слишком длинным. Уточните, что рассказать подробнее?',
    az: 'Cavab çox uzun alındı. Hansı hissəni daha ətraflı izah edim?',
    en: 'The answer was too long. Which part should I explain in more detail?',
    tr: 'Yanıt çok uzun oldu. Hangi kısmı daha ayrıntılı anlatayım?',
  },
  daily_limit: {
    ru: 'На сегодня лимит сообщений исчерпан. Свяжитесь с нами напрямую: {phone}, {email} — или оставьте здесь телефон, и менеджер перезвонит.',
    az: 'Bu gün üçün mesaj limiti bitib. Bizimlə birbaşa əlaqə saxlayın: {phone}, {email} — və ya burada telefonunuzu yazın, menecer zəng edəcək.',
    en: "You've reached today's message limit. Contact us directly: {phone}, {email} — or leave your phone number here and a manager will call you.",
    tr: 'Bugünkü mesaj sınırına ulaşıldı. Bize doğrudan ulaşın: {phone}, {email} — ya da telefonunuzu buraya yazın, yöneticimiz arasın.',
  },
  busy: {
    ru: 'Я ещё отвечаю на предыдущий вопрос. Дождитесь ответа и отправьте снова.',
    az: 'Hələ əvvəlki suala cavab verirəm. Cavabı gözləyin və yenidən göndərin.',
    en: "I'm still answering the previous question. Please wait for the answer and send again.",
    tr: 'Hâlâ önceki soruyu yanıtlıyorum. Yanıtı bekleyip tekrar gönderin.',
  },
  voice_daily_limit: {
    ru: 'Лимит голосовых запросов на сегодня исчерпан. Напишите вопрос текстом или позвоните: {phone}.',
    az: 'Bu gün üçün səsli sorğu limiti bitib. Sualınızı yazın və ya zəng edin: {phone}.',
    en: "Today's voice limit has been reached. Please type your question or call {phone}.",
    tr: 'Bugünkü sesli istek sınırına ulaşıldı. Sorunuzu yazın veya arayın: {phone}.',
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

  // Голос и заявки (CODE_REVIEW L3): посетитель видит текст на своём языке, детали ошибки — только в логе сервера.
  voice_disabled: {
    ru: 'Голосовой режим сейчас недоступен. Напишите вопрос в чат.',
    az: 'Səsli rejim hazırda əlçatan deyil. Sualınızı çata yazın.',
    en: 'Voice mode is unavailable right now. Please type your question.',
    tr: 'Sesli mod şu anda kullanılamıyor. Lütfen sorunuzu yazın.',
  },
  voice_rate_limited: {
    ru: 'Слишком много голосовых запросов. Подождите {sec} с и попробуйте снова.',
    az: 'Çox sayda səsli sorğu göndərildi. {sec} saniyə gözləyin və yenidən cəhd edin.',
    en: 'Too many voice requests. Please wait {sec} s and try again.',
    tr: 'Çok fazla sesli istek gönderildi. {sec} sn bekleyip tekrar deneyin.',
  },
  voice_session_failed: {
    ru: 'Не удалось начать голосовой разговор. Попробуйте ещё раз или напишите в чат.',
    az: 'Səsli söhbəti başlatmaq mümkün olmadı. Yenidən cəhd edin və ya çata yazın.',
    en: 'Could not start the voice conversation. Please try again or use the chat.',
    tr: 'Sesli görüşme başlatılamadı. Tekrar deneyin veya sohbete yazın.',
  },
  service_timeout: {
    ru: 'Голосовой сервис не ответил вовремя. Попробуйте ещё раз.',
    az: 'Səs xidməti vaxtında cavab vermədi. Yenidən cəhd edin.',
    en: 'The voice service did not respond in time. Please try again.',
    tr: 'Ses hizmeti zamanında yanıt vermedi. Lütfen tekrar deneyin.',
  },
  tts_not_allowed: {
    ru: 'Озвучить можно только ответы ассистента. Обновите страницу и попробуйте снова.',
    az: 'Yalnız köməkçinin cavablarını səsləndirmək olar. Səhifəni yeniləyin və yenidən cəhd edin.',
    en: 'Only assistant replies can be read aloud. Please reload the page and try again.',
    tr: 'Yalnızca asistan yanıtları seslendirilebilir. Sayfayı yenileyip tekrar deneyin.',
  },
  tts_budget_exceeded: {
    ru: 'Озвучка на сегодня недоступна — ответы по-прежнему показываются текстом.',
    az: 'Səsləndirmə bu gün əlçatan deyil — cavablar mətn şəklində göstərilməyə davam edir.',
    en: 'Read-aloud is unavailable for today — answers are still shown as text.',
    tr: 'Seslendirme bugün kullanılamıyor — yanıtlar metin olarak gösterilmeye devam ediyor.',
  },
  tts_failed: {
    ru: 'Не удалось озвучить ответ. Попробуйте ещё раз.',
    az: 'Cavabı səsləndirmək mümkün olmadı. Yenidən cəhd edin.',
    en: 'Could not read the answer aloud. Please try again.',
    tr: 'Yanıt seslendirilemedi. Lütfen tekrar deneyin.',
  },
  audio_required: {
    ru: 'Запись не получена. Нажмите на микрофон и скажите вопрос ещё раз.',
    az: 'Səs yazısı alınmadı. Mikrofona basın və sualı yenidən deyin.',
    en: 'No recording received. Press the microphone and say your question again.',
    tr: 'Kayıt alınmadı. Mikrofona basıp sorunuzu tekrar söyleyin.',
  },
  audio_too_short: {
    ru: 'Запись слишком короткая. Скажите вопрос ещё раз.',
    az: 'Səs yazısı çox qısadır. Sualı yenidən deyin.',
    en: 'The recording is too short. Please say your question again.',
    tr: 'Kayıt çok kısa. Lütfen sorunuzu tekrar söyleyin.',
  },
  audio_too_large: {
    ru: 'Запись слишком длинная. Сформулируйте вопрос короче.',
    az: 'Səs yazısı çox uzundur. Sualı daha qısa deyin.',
    en: 'The recording is too long. Please ask a shorter question.',
    tr: 'Kayıt çok uzun. Lütfen sorunuzu daha kısa sorun.',
  },
  transcribe_failed: {
    ru: 'Не удалось распознать речь. Попробуйте ещё раз или напишите вопрос.',
    az: 'Nitqi tanımaq mümkün olmadı. Yenidən cəhd edin və ya sualı yazın.',
    en: 'Could not recognise the speech. Please try again or type your question.',
    tr: 'Konuşma tanınamadı. Tekrar deneyin veya sorunuzu yazın.',
  },
  lead_rate_limited: {
    ru: 'Слишком много заявок подряд. Подождите {sec} с.',
    az: 'Ardıcıl çox müraciət göndərildi. {sec} saniyə gözləyin.',
    en: 'Too many requests in a row. Please wait {sec} s.',
    tr: 'Art arda çok fazla talep gönderildi. {sec} sn bekleyin.',
  },
  lead_token_invalid: {
    ru: 'Не удалось оформить заявку: сессия устарела. Обновите страницу или позвоните нам: {phone}.',
    az: 'Müraciəti rəsmiləşdirmək mümkün olmadı: sessiya köhnəlib. Səhifəni yeniləyin və ya bizə zəng edin: {phone}.',
    en: 'Could not submit the request: the session has expired. Reload the page or call us: {phone}.',
    tr: 'Talep gönderilemedi: oturum sona erdi. Sayfayı yenileyin veya bizi arayın: {phone}.',
  },
  lead_limit: {
    ru: 'Сейчас не можем принять ещё одну заявку. Свяжитесь с менеджером: {phone}, {email}.',
    az: 'Hazırda daha bir müraciət qəbul edə bilmirik. Menecerlə əlaqə saxlayın: {phone}, {email}.',
    en: "We can't accept another request right now. Please contact our manager: {phone}, {email}.",
    tr: 'Şu anda yeni bir talep alamıyoruz. Lütfen yöneticimizle iletişime geçin: {phone}, {email}.',
  },
  lead_contact_required: {
    ru: 'Укажите телефон или email для связи.',
    az: 'Əlaqə üçün telefon və ya e-mail göstərin.',
    en: 'Please provide a phone number or email.',
    tr: 'Lütfen bir telefon numarası veya e-posta belirtin.',
  },
  lead_contact_invalid: {
    ru: 'Телефон или email указан неверно. Пример: +994 50 123 45 67 или name@company.az.',
    az: 'Telefon və ya e-mail səhv göstərilib. Nümunə: +994 50 123 45 67 və ya name@company.az.',
    en: 'The phone or email looks wrong. Example: +994 50 123 45 67 or name@company.az.',
    tr: 'Telefon veya e-posta hatalı. Örnek: +994 50 123 45 67 veya name@company.az.',
  },
  lead_failed: {
    ru: 'Не удалось сохранить заявку. Позвоните нам: {phone} или напишите: {email}.',
    az: 'Müraciəti saxlamaq mümkün olmadı. Bizə zəng edin: {phone} və ya yazın: {email}.',
    en: 'Could not save the request. Please call us: {phone} or write: {email}.',
    tr: 'Talep kaydedilemedi. Bizi arayın: {phone} veya yazın: {email}.',
  },
};

/** Язык посетителя для сообщений об ошибках: явный lang, иначе Accept-Language, иначе fallback. */
export function pickRequestLang({ lang = '', acceptLanguage = '' } = {}, fallback = 'ru') {
  const explicit = String(lang || '').toLowerCase();
  if (['ru', 'az', 'en', 'tr'].includes(explicit)) return explicit;
  const fromHeader = String(acceptLanguage || '')
    .split(',')
    .map((p) => p.trim().slice(0, 2).toLowerCase())
    .find((l) => ['ru', 'az', 'en', 'tr'].includes(l));
  return fromHeader || fallback;
}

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
