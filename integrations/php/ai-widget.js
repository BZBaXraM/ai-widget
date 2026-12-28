/**
 * FLAZER Products — Same-Origin Shadow DOM Chat Widget. Голос (ElevenLabs) — этап 2: виден, только если сервер включил VOICE_ENABLED.
 * Работает напрямую через PHP-прокси /assets/apps/ai-assistant.php (без CORS и Mixed Content).
 */
(function () {
  'use strict';

  if (window.__flazerAiWidgetLoaded || window.__aiWidgetLoaded) return;
  if (window.FLAZER_AI_DISABLED || window.AI_WIDGET_DISABLED) return;
  window.__flazerAiWidgetLoaded = true;
  window.__aiWidgetLoaded = true;

  var scriptEl = document.currentScript;
  var cfg = window.FLAZER_AI_CONFIG || window.AI_WIDGET_CONFIG || {};
  function readAttr(name) {
    return scriptEl ? scriptEl.getAttribute(name) : null;
  }

  var apiUrl = (cfg.apiUrl || readAttr('data-api-url') || '/assets/apps/ai-assistant.php').replace(/\/$/, '');
  var logoUrl = cfg.logoUrl || readAttr('data-logo-url') || '/assets/apps/img/logo.svg';
  var accentColor = cfg.accentColor || readAttr('data-accent') || '#FFDD00';
  var darkColor = cfg.darkColor || readAttr('data-dark') || '#1B1E23';
  var position = (cfg.position || readAttr('data-position') || 'right').toLowerCase() === 'left' ? 'left' : 'right';
  var headerTitle = cfg.title || readAttr('data-title') || 'Flazer Products';
  var STORAGE_KEY = 'flazer_ai_widget_chat_v3';
  // Состояние окна живёт в этой вкладке: при переходе на другую страницу сайта чат остаётся открытым.
  var OPEN_KEY = 'flazer_ai_widget_open';
  var DRAFT_KEY = 'flazer_ai_widget_draft';
  function wasOpen() {
    try { return sessionStorage.getItem(OPEN_KEY) === '1'; } catch (e) { return false; }
  }

  // Тексты этапа 1: пометка об AI, ошибки и обрывы связи (RU/AZ обязательно).
  var EXTRA_COPY = {
    ru: { leadTitle: 'Заявка FLAZER', leadName: 'Имя', leadPhone: 'Тел.', leadProduct: 'Товар', leadSize: 'Размеры', leadQty: 'Тираж', leadManager: 'Менеджер', newChat: 'Новый чат', close: 'Закрыть', httpsRequired: 'Для микрофона нужен защищённый адрес (https)', voiceConnError: 'Ошибка голосового соединения', speed: 'Скорость', ttsFailed: 'Не удалось озвучить ответ', aiNotice: 'Вы общаетесь с AI-помощником', stopped: '(ответ остановлен)', connectionLost: 'Связь прервалась — ответ получен не полностью. Отправьте вопрос ещё раз.', errorGeneric: 'Не удалось получить ответ. Попробуйте ещё раз.', micDenied: 'Нет доступа к микрофону. Разрешите его в настройках браузера', voiceFailed: 'Не удалось включить голос. Попробуйте ещё раз', opening: 'Открываю страницу…' },
    az: { leadTitle: 'FLAZER müraciəti', leadName: 'Ad', leadPhone: 'Tel.', leadProduct: 'Məhsul', leadSize: 'Ölçülər', leadQty: 'Tiraj', leadManager: 'Menecer', newChat: 'Yeni söhbət', close: 'Bağla', httpsRequired: 'Mikrofon üçün təhlükəsiz ünvan (https) lazımdır', voiceConnError: 'Səsli bağlantı xətası', speed: 'Sürət', ttsFailed: 'Cavabı səsləndirmək mümkün olmadı', aiNotice: 'Siz AI köməkçi ilə danışırsınız', stopped: '(cavab dayandırıldı)', connectionLost: 'Əlaqə kəsildi — cavab tam alınmadı. Sualı yenidən göndərin.', errorGeneric: 'Cavab almaq mümkün olmadı. Yenidən cəhd edin.', micDenied: 'Mikrofona giriş yoxdur. Brauzer ayarlarında icazə verin', voiceFailed: 'Səsi açmaq mümkün olmadı. Yenidən cəhd edin', opening: 'Səhifə açılır…' },
    en: { leadTitle: 'FLAZER request', leadName: 'Name', leadPhone: 'Phone', leadProduct: 'Product', leadSize: 'Size', leadQty: 'Quantity', leadManager: 'Manager', newChat: 'New chat', close: 'Close', httpsRequired: 'The microphone needs a secure (https) address', voiceConnError: 'Voice connection error', speed: 'Speed', ttsFailed: 'Could not read the answer aloud', aiNotice: 'You are chatting with an AI assistant', stopped: '(answer stopped)', connectionLost: 'Connection lost — the answer is incomplete. Please send your question again.', errorGeneric: 'Could not get an answer. Please try again.', micDenied: 'No access to the microphone. Allow it in your browser settings', voiceFailed: 'Could not start voice. Please try again', opening: 'Opening the page…' },
    tr: { leadTitle: 'FLAZER talebi', leadName: 'Ad', leadPhone: 'Tel.', leadProduct: 'Ürün', leadSize: 'Ölçüler', leadQty: 'Adet', leadManager: 'Yönetici', newChat: 'Yeni sohbet', close: 'Kapat', httpsRequired: 'Mikrofon için güvenli (https) adres gerekir', voiceConnError: 'Sesli bağlantı hatası', speed: 'Hız', ttsFailed: 'Yanıt seslendirilemedi', aiNotice: 'Bir AI asistanıyla konuşuyorsunuz', stopped: '(yanıt durduruldu)', connectionLost: 'Bağlantı kesildi — yanıt tamamlanmadı. Lütfen sorunuzu tekrar gönderin.', errorGeneric: 'Yanıt alınamadı. Lütfen tekrar deneyin.', micDenied: 'Mikrofona erişim yok. Tarayıcı ayarlarından izin verin', voiceFailed: 'Ses başlatılamadı. Lütfen tekrar deneyin', opening: 'Sayfa açılıyor…' },
  };

  // «Открыть раздел»: только http(s)-страницы этого же сайта (www. не учитывается).
  // Копия сайта на другом домене: data-site-origin="https://flazer.az" — ссылки на этот сайт тоже свои
  // и открываются на текущем домене по тому же пути. На самом flazer.az атрибут не нужен.
  var siteOrigin = cfg.siteOrigin || readAttr('data-site-origin') || '';
  function isSameSiteUrl(raw) {
    try {
      var u = new URL(raw, window.location.href);
      var strip = function (h) { return h.replace(/^www\./i, '').toLowerCase(); };
      if (!/^https?:$/.test(u.protocol)) return false;
      return strip(u.hostname) === strip(window.location.hostname) || Boolean(siteOrigin && strip(u.host) === strip(new URL(siteOrigin).host));
    } catch (e) {
      return false;
    }
  }

  function detectLang() {
    var forced = cfg.lang || readAttr('data-lang');
    if (forced && /^(az|ru|en|tr)$/i.test(forced)) return forced.toLowerCase();
    var htmlLang = (document.documentElement.getAttribute('lang') || '').slice(0, 2).toLowerCase();
    if (/^(az|ru|en|tr)$/.test(htmlLang)) return htmlLang;
    var m = (window.location.pathname || '').match(/^\/(ru|en|tr|az)(?:\/|$)/i);
    if (m) return m[1].toLowerCase();
    return 'az';
  }

  var COPY = {
    ru: {
      fab: 'Flazer AI',
      ready: 'Готов к диалогу',
      connecting: 'Подключаю голос…',
      listening: 'Слушаю вас (можно перебивать)…',
      thinking: 'Секунду, проверяю…',
      speaking: 'Говорю… (нажмите или заговорите)',
      startVoice: 'Поговорить голосом',
      stopVoice: 'Завершить голос',
      bargeIn: 'Перебить',
      speakBtn: 'Озвучить',
      copyBtn: 'Копировать',
      copied: 'Скопировано',
      autoOn: 'Голос: ВКЛ',
      autoOff: 'Голос: ВЫКЛ',
      welcomeTitle: 'Здравствуйте! Добро пожаловать в FLAZER!',
      welcomeText: 'Напишите вопрос — подберу упаковку и оформлю заявку.',
      placeholder: 'Задайте вопрос…',
      welcomeTextVoice: 'Говорите голосом или пишите текстом — подберу упаковку и оформлю заявку.',
      placeholderVoice: 'Задайте вопрос или нажмите на микрофон…',
      chips: [
        { label: 'Коробки для яблок / экспорта', q: 'Нужны коробки для яблок на экспорт' },
        { label: 'Тираж от 20 000 и образец', q: 'Какой минимальный тираж и можно ли получить образец?' },
        { label: 'Печать и дизайн', q: 'Делаете ли печать логотипа и разработку конструкции?' },
        { label: 'Контакты фабрики', q: 'Какие контакты, адрес и график работы?' },
      ],
    },
    az: {
      fab: 'Flazer AI',
      ready: 'Söhbətə hazıram',
      connecting: 'Səs qoşulur…',
      listening: 'Sizi dinləyirəm…',
      thinking: 'Bir saniyə, yoxlayıram…',
      speaking: 'Danışıram… (kəsmək üçün klikləyin)',
      startVoice: 'Səslə danış',
      stopVoice: 'Səsi dayandır',
      bargeIn: 'Sözünü kəs',
      speakBtn: 'Səsləndir',
      copyBtn: 'Kopyala',
      copied: 'Kopyalandı',
      autoOn: 'Səs: AÇIQ',
      autoOff: 'Səs: BAĞLI',
      welcomeTitle: 'Salam! FLAZER-ə xoş gəlmisiniz!',
      welcomeText: 'Sualınızı yazın — uyğun qablaşdırma seçib müraciət kartı yaradım.',
      placeholder: 'Sualınızı yazın…',
      welcomeTextVoice: 'Səslə danışın və ya yazın — uyğun qablaşdırma seçib müraciət kartı yaradım.',
      placeholderVoice: 'Sualınızı yazın və ya mikrofona basın…',
      chips: [
        { label: 'İxrac meyvə qutuları', q: 'İxrac üçün alma qutuları lazımdır' },
        { label: 'Minimum tiraj və nümunə', q: 'Minimum tiraj nə qədərdir və pulsuz nümunə varmı?' },
        { label: 'Çap və dizayn', q: 'Loqo çapı və konstruksiya hazırlanması varmı?' },
        { label: 'Əlaqə və ünvan', q: 'Ünvan, telefon nömrəsi və iş saatları hansılardır?' },
      ],
    },
    en: {
      fab: 'Flazer AI',
      ready: 'Ready to talk',
      connecting: 'Connecting voice…',
      listening: 'Listening (barge-in active)…',
      thinking: 'One second, checking…',
      speaking: 'Speaking… (tap or speak to interrupt)',
      startVoice: 'Start voice chat',
      stopVoice: 'End voice',
      bargeIn: 'Interrupt',
      speakBtn: 'Play voice',
      copyBtn: 'Copy',
      copied: 'Copied',
      autoOn: 'Voice: ON',
      autoOff: 'Voice: OFF',
      welcomeTitle: 'Hello! Welcome to FLAZER!',
      welcomeText: 'Type your question — I will help choose packaging and create your quote card.',
      placeholder: 'Type your question…',
      welcomeTextVoice: 'Talk by voice or type below — I will help choose packaging and create your quote card.',
      placeholderVoice: 'Type your question or tap the mic…',
      chips: [
        { label: 'Export fruit boxes', q: 'We need corrugated boxes for exporting apples' },
        { label: 'MOQ & free sample', q: 'What is the minimum order quantity and can we get a sample?' },
        { label: 'Printing & design', q: 'Do you offer logo printing and custom box engineering?' },
        { label: 'Factory contacts', q: 'What are your address, phone number, and working hours?' },
      ],
    },
    tr: {
      fab: 'Flazer AI',
      ready: 'Konuşmaya hazır',
      connecting: 'Ses bağlanıyor…',
      listening: 'Sizi dinliyorum…',
      thinking: 'Bir saniye, kontrol ediyorum…',
      speaking: 'Konuşuyorum… (bölmek için dokunun)',
      startVoice: 'Sesli görüşme',
      stopVoice: 'Sesi kapat',
      bargeIn: 'Sözünü kes',
      speakBtn: 'Seslendir',
      copyBtn: 'Kopyala',
      copied: 'Kopyalandı',
      autoOn: 'Ses: AÇIK',
      autoOff: 'Ses: KAPALI',
      welcomeTitle: "Merhaba! FLAZER'e hoş geldiniz!",
      welcomeText: 'Sorunuzu yazın — en uygun oluklu ambalajı seçip teklif kartı açalım.',
      placeholder: 'Sorunuzu yazın…',
      welcomeTextVoice: 'Sesli konuşun veya yazın — en uygun oluklu ambalajı seçip teklif kartı açalım.',
      placeholderVoice: 'Sorunuzu yazın veya mikrofona basın…',
      chips: [
        { label: 'İhracat meyve kutuları', q: 'İhracat için elma kutuları arıyoruz' },
        { label: 'Minimum adet ve numune', q: 'Minimum sipariş adedi nedir, ücretsiz numune var mı?' },
        { label: 'Baskı ve tasarım', q: 'Logo baskısı ve özel kutu tasarımı yapıyor musunuz?' },
        { label: 'Adres ve iletişim', q: 'Fabrika adresi, telefon ve çalışma saatleri nedir?' },
      ],
    },
  };

  var EMOTION_LABELS = {
    excited: { ru: 'Воодушевление', az: 'Həvəsli', en: 'Excited', tr: 'Heyecanlı' },
    warm: { ru: 'Теплота', az: 'Səmimi', en: 'Warm', tr: 'Samimi' },
    neutral: { ru: 'Уверенно', az: 'İnamlı', en: 'Confident', tr: 'Net' },
    empathetic: { ru: 'Эмпатия', az: 'Empatiya', en: 'Empathetic', tr: 'Empatik' },
    playful: { ru: 'С улыбкой', az: 'Təbəssümlə', en: 'Playful', tr: 'Neşeli' },
  };

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderMarkdown(text) {
    var safe = escapeHtml(text);
    safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/(?!\/)[^\s)]*)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return safe
      .split(/\n{2,}/)
      .map(function (p) { return '<p>' + p.replace(/\n/g, '<br>') + '</p>'; })
      .join('');
  }

  function base64ToUint8(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function uint8ToBase64(bytes) {
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  /**
   * Захват микрофона: AudioWorklet в отдельном потоке (нет щелчков на слабых телефонах), а где его нет
   * или страница запрещает blob-скрипты (CSP) — прежний ScriptProcessor. onSamples получает Float32Array.
   * isLive() — разговор ещё идёт; onNode(node) — узел, который нужно отключить при остановке.
   */
  function captureMic(ctx, src, sink, isLive, onNode, onSamples) {
    var legacy = function () {
      var node = ctx.createScriptProcessor(4096, 1, 1);
      onNode(node);
      node.onaudioprocess = function (ev) {
        onSamples(ev.inputBuffer.getChannelData(0));
      };
      src.connect(node);
      node.connect(sink);
    };
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return legacy();
    var code =
      'class MicCapture extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(4096);this.n=0}' +
      'process(i){var c=i[0]&&i[0][0];if(c){for(var k=0;k<c.length;k++){this.b[this.n++]=c[k];' +
      'if(this.n===4096){this.port.postMessage(this.b.slice(0));this.n=0}}}return true}}' +
      "registerProcessor('flazer-mic-capture',MicCapture)";
    var url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    ctx.audioWorklet
      .addModule(url)
      .then(function () {
        if (!isLive()) return;
        var node = new AudioWorkletNode(ctx, 'flazer-mic-capture');
        onNode(node);
        node.port.onmessage = function (ev) {
          onSamples(ev.data);
        };
        src.connect(node);
        node.connect(sink);
      })
      .catch(function () {
        if (isLive()) legacy();
      })
      .then(function () {
        URL.revokeObjectURL(url);
      });
  }

  function downsampleFloatToPcm16(float32, inRate, outRate) {
    if (outRate >= inRate) {
      var d = new Int16Array(float32.length);
      for (var i = 0; i < float32.length; i++) {
        var s = Math.max(-1, Math.min(1, float32[i]));
        d[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return d;
    }
    var ratio = inRate / outRate;
    var outLen = Math.round(float32.length / ratio);
    var res = new Int16Array(outLen);
    var outIdx = 0;
    var inIdx = 0;
    while (outIdx < res.length) {
      var nextIn = Math.round((outIdx + 1) * ratio);
      var sum = 0;
      var cnt = 0;
      for (var j = inIdx; j < nextIn && j < float32.length; j++) {
        sum += float32[j];
        cnt++;
      }
      var val = cnt > 0 ? Math.max(-1, Math.min(1, sum / cnt)) : 0;
      res[outIdx] = val < 0 ? val * 0x8000 : val * 0x7fff;
      outIdx++;
      inIdx = nextIn;
    }
    return res;
  }

  function mount() {
    if (!document.body || document.getElementById('flazer-ai-widget-host')) return;

    var uiLang = detectLang();
    var isOpen = false;
    var voiceOn = false; // включает только сервер: ?action=config → features.voice
    var voiceChecked = false;
    var autoSpeak = false;
    var busy = false;
    var activeAbort = null;
    var partialAnswer = ''; // уже показанная часть ответа, пока он печатается
    var activeRequest = null; // запрос, ответ на который ещё идёт; saved — часть ответа уже сохранил обработчик pagehide
    var toastTimer = null;

    // Voice runtime state
    var voiceActive = false;
    var voiceMode = 'pipeline';
    var voiceState = 'idle';
    var currentAudio = null;
    var currentAudioUrl = null;
    var ttsAbort = null;
    var ws = null;
    var mediaStream = null;
    var audioCtx = null;
    var processor = null;
    var analyser = null;
    var rafId = null;
    var playQueue = [];
    var nextPlayTime = 0;
    var sampleRate = 16000;
    // CODE_REVIEW M5: номер запуска голоса; stopLiveVoice() его увеличивает, и всё, что вернулось
    // от старого запуска после await (микрофон, ответ сервера, сокет), сразу закрывается.
    var voiceGen = 0;
    // CODE_REVIEW M6: аудио прерванного ответа агента отбрасывается по event_id (как в официальном SDK).
    var convInterruptId = 0;
    var convLastAudioId = 0;

    // Push-to-talk recorder state
    var pttRec = null;
    var pttStream = null;
    var pttChunks = [];
    var pttRecording = false;
    var pttStarting = false;

    function releaseStream(stream) {
      if (!stream) return;
      try { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    }

    /** Ошибка микрофона или запуска — понятным текстом на языке посетителя, без технических сообщений браузера. */
    function voiceErrorText(err) {
      var name = err && err.name;
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'NotFoundError' || name === 'NotReadableError') return x().micDenied;
      return (err && err.fromServer && err.message) || x().voiceFailed;
    }

    // Диалог переживает переход между страницами: conversation_id (история на сервере) + сообщения для показа.
    var conversationId = null;
    var leadToken = null; // разрешение сервера на заявку: из ответа чата или голосовой сессии
    var savedMessages = [];
    function loadHistory() {
      try {
        var saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
        if (saved && typeof saved === 'object') {
          conversationId = typeof saved.conversationId === 'string' ? saved.conversationId : null;
          savedMessages = Array.isArray(saved.messages) ? saved.messages.filter(function (m) { return m && typeof m.content === 'string'; }) : [];
        }
      } catch (e) {}
    }
    loadHistory();

    function saveHistory() {
      try {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ conversationId: conversationId, messages: savedMessages.slice(-40) }));
      } catch (e) {}
    }
    /** Имя, телефон и e-mail из карточки заявки в хранилище браузера не попадают. */
    function storedLeadCard(card) {
      return card ? Object.assign({}, card, { contact: {} }) : null;
    }
    function rememberMessage(role, content, meta) {
      meta = meta || {};
      savedMessages.push({ role: role, content: content, emotion: meta.emotion, sources: meta.sources || [], detectedLang: meta.detectedLang, leadCard: storedLeadCard(meta.leadCard), ttsText: meta.ttsText || null, ttsToken: meta.ttsToken || null });
      saveHistory();
    }

    var host = document.createElement('div');
    host.id = 'flazer-ai-widget-host';
    var shadow = host.attachShadow({ mode: 'open' });

    var ICON_CHAT = '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    var ICON_CLOSE = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    var ICON_SEND = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></svg>';
    var ICON_MIC = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';
    var ICON_STOP = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
    var ICON_WAVE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M2 12h2M6 8v8M10 4v16M14 7v10M18 9v6M22 12h-2"/></svg>';
    var ICON_SPEAKER = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
    var ICON_CLEAR = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';

    shadow.innerHTML = [
      '<style>',
      ':host { all: initial; --accent: ' + accentColor + '; --dark: ' + darkColor + '; --bg: #f6f5f2; --surface: #ffffff; --alt: #efeee9; --border: #e3e0d8; --ink: #181c22; --muted: #5c6570; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; }',
      '* { box-sizing: border-box; }',
      '.fab { position: fixed; ' + position + ': 20px; bottom: 20px; z-index: 99990; height: 54px; min-width: 54px; padding: 0 18px 0 14px; border-radius: 999px; border: 2px solid var(--accent); background: var(--dark); color: #fff; display: inline-flex; align-items: center; justify-content: center; gap: 9px; font: 800 14px/1 inherit; cursor: pointer; box-shadow: 0 12px 30px rgba(0,0,0,0.28); transition: transform .16s ease, box-shadow .16s ease; }',
      '.fab:hover { transform: translateY(-2px); box-shadow: 0 16px 36px rgba(0,0,0,0.34); }',
      '.fab.open { width: 54px; padding: 0; }',
      '.fab.open .fab-lbl { display: none; }',
      '.fab-ico { color: var(--accent); display: inline-flex; }',
      '.panel { position: fixed; ' + position + ': 20px; bottom: 84px; z-index: 99991; width: min(420px, calc(100vw - 24px)); height: min(650px, calc(100dvh - 104px)); border-radius: 18px; overflow: hidden; background: var(--bg); color: var(--ink); border: 1px solid rgba(0,0,0,0.12); box-shadow: 0 24px 64px rgba(0,0,0,0.28); display: none; flex-direction: column; }',
      '.panel.open { display: flex; animation: awIn .18s ease; }',
      '.panel.open.restored { animation: none; }',
      '@keyframes awIn { from { opacity: 0; transform: translateY(8px) scale(.98); } to { opacity: 1; transform: none; } }',
      '.hdr { background: var(--dark); color: #fff; border-bottom: 3px solid var(--accent); padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-shrink: 0; }',
      '.hdr-left { display: flex; align-items: center; gap: 8px; min-width: 0; }',
      '.mark { width: 28px; height: 28px; border-radius: 8px; background: var(--accent); color: #181c22; font-weight: 900; font-size: 14px; display: grid; place-items: center; flex-shrink: 0; }',
      '.hdr-title { font-size: 13.5px; font-weight: 800; line-height: 1.15; white-space: nowrap; }',
      '.hdr-sub { font-size: 10.5px; color: #cbd5e1; display: flex; align-items: center; gap: 5px; margin-top: 1px; }',
      '.dot { width: 6px; height: 6px; border-radius: 50%; background: #22c55e; display: inline-block; }',
      '.dot.live { background: var(--accent); }',
      '.hdr-ctrls { display: flex; align-items: center; gap: 4px; }',
      '.hdr-sel, .hdr-btn { font: inherit; font-size: 11px; height: 26px; border-radius: 7px; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.08); color: #f1f5f9; cursor: pointer; }',
      '.hdr-sel { padding: 0 4px; }',
      '.hdr-sel option { color: #111827; background: #fff; }',
      '.hdr-btn { padding: 0 7px; display: inline-flex; align-items: center; justify-content: center; }',
      '.hdr-btn.active { background: var(--accent); color: #181c22; border-color: var(--accent); font-weight: 700; }',
      '.body { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; }',
      '.hero { background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 14px 12px 12px; display: flex; flex-direction: column; align-items: center; text-align: center; }',
      '.orb { width: 124px; height: 124px; border-radius: 50%; background: radial-gradient(circle at 50% 45%, #fff 55%, #f8f6ee 100%); border: 3px solid var(--border); display: grid; place-items: center; cursor: pointer; box-shadow: 0 8px 24px rgba(24,28,34,0.08); transition: transform .18s, border-color .18s, box-shadow .18s; }',
      '.orb:hover { border-color: var(--accent); transform: translateY(-1px); }',
      '.orb.listening { border-color: #22c55e; box-shadow: 0 0 0 8px rgba(34,197,94,0.16); }',
      '.orb.speaking { border-color: var(--accent); box-shadow: 0 0 0 10px rgba(255,221,0,0.28); }',
      '.orb img { width: 88px; height: auto; display: block; pointer-events: none; }',
      '.orb-badge { margin-top: 9px; padding: 3px 10px; border-radius: 999px; background: var(--alt); border: 1px solid var(--border); font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; gap: 6px; }',
      '.orb-eq { margin-top: 7px; height: 18px; display: flex; align-items: center; gap: 3px; }',
      '.orb-bar { width: 3.5px; height: 5px; border-radius: 999px; background: #cbd5e1; transition: height .08s ease; }',
      '.orb-eq.listening .orb-bar { background: #22c55e; }',
      '.orb-eq.speaking .orb-bar { background: #eab308; }',
      '.hero-h { margin: 7px 0 3px; font-size: 14.5px; font-weight: 800; }',
      '.hero-p { margin: 0 0 10px; font-size: 12px; color: var(--muted); line-height: 1.4; }',
      '.v-row { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; margin-bottom: 10px; }',
      '.v-btn { height: 34px; padding: 0 14px; border-radius: 999px; border: 2px solid var(--dark); background: var(--dark); color: #fff; font: 700 12.5px/1 inherit; display: inline-flex; align-items: center; gap: 7px; cursor: pointer; }',
      '.v-btn:hover { background: var(--accent); color: #181c22; border-color: var(--accent); }',
      '.v-btn.active { background: #dc2626; border-color: #dc2626; color: #fff; }',
      '.v-btn.sec { background: #fff; color: var(--ink); border: 1px solid var(--border); }',
      '.v-btn.hidden { display: none; }',
      // Голос — этап 2: без разрешения сервера его элементов не видно.
      '.panel:not(.voice-on) #speedSel, .panel:not(.voice-on) #autoBtn, .panel:not(.voice-on) .orb-badge, .panel:not(.voice-on) .orb-eq, .panel:not(.voice-on) .v-row, .panel:not(.voice-on) #micBtn { display: none !important; }',
      '.panel:not(.voice-on) .orb { cursor: default; pointer-events: none; }',
      '.chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; }',
      '.chip { font: 600 11.5px/1.2 inherit; padding: 5px 9px; border-radius: 999px; background: var(--alt); border: 1px solid var(--border); color: var(--ink); cursor: pointer; }',
      '.chip:hover { background: var(--accent); border-color: var(--accent); }',
      '.chat { display: flex; flex-direction: column; gap: 9px; }',
      '.msg { display: flex; flex-direction: column; max-width: 90%; }',
      '.msg.user { align-self: flex-end; align-items: flex-end; }',
      '.msg.assistant { align-self: flex-start; align-items: flex-start; }',
      '.bbl { padding: 9px 12px; border-radius: 13px; font-size: 13px; line-height: 1.46; word-wrap: break-word; overflow-wrap: anywhere; }',
      '.msg.user .bbl { background: var(--dark); color: #fff; border-bottom-right-radius: 4px; }',
      '.msg.assistant .bbl { background: var(--surface); border: 1px solid var(--border); border-bottom-left-radius: 4px; }',
      '.bbl p { margin: 0 0 5px; } .bbl p:last-child { margin-bottom: 0; }',
      '.bbl a { color: #0f172a; font-weight: 700; text-decoration: underline; text-decoration-color: var(--accent); }',
      '.srcs { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }',
      '.src { font-size: 11px; color: var(--ink); text-decoration: none; background: #fff; border: 1px solid var(--border); padding: 2px 8px; border-radius: 999px; }',
      '.src:hover { background: var(--accent); border-color: var(--accent); }',
      '.lead { margin-top: 6px; width: 100%; background: #fffdf2; border: 1.5px solid #eab308; border-radius: 11px; padding: 8px 10px; font-size: 11.5px; line-height: 1.42; }',
      '.lead-id { background: var(--dark); color: var(--accent); padding: 1px 7px; border-radius: 999px; font-weight: 800; font-size: 11px; }',
      '.acts { display: flex; align-items: center; gap: 5px; margin-top: 4px; flex-wrap: wrap; }',
      '.act { font: 600 11px/1 inherit; padding: 3px 7px; border-radius: 999px; border: 1px solid var(--border); background: #fff; color: var(--muted); cursor: pointer; display: inline-flex; align-items: center; gap: 3px; }',
      '.act:hover { color: var(--ink); border-color: var(--dark); }',
      '.emo { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: var(--alt); color: var(--muted); }',
      '.ftr { background: var(--surface); border-top: 1px solid var(--border); padding: 8px 10px; flex-shrink: 0; }',
      '.form { display: flex; gap: 6px; align-items: flex-end; }',
      '.inp { flex: 1; font: inherit; font-size: 13px; padding: 8px 10px; border: 1px solid var(--border); border-radius: 10px; resize: none; min-height: 38px; max-height: 100px; background: var(--bg); color: var(--ink); }',
      '.inp:focus { outline: none; border-color: var(--dark); background: #fff; }',
      '.ibtn { width: 38px; height: 38px; border-radius: 10px; border: 1px solid var(--border); background: var(--alt); color: var(--ink); display: grid; place-items: center; cursor: pointer; flex-shrink: 0; }',
      '.ibtn.pri { background: var(--accent); color: #181c22; border-color: var(--accent); }',
      '.ibtn.rec { background: #dc2626; color: #fff; border-color: #dc2626; }',
      '.toast { position: absolute; left: 50%; bottom: 60px; transform: translateX(-50%); background: var(--dark); color: #fff; padding: 6px 12px; border-radius: 999px; font-size: 11.5px; opacity: 0; pointer-events: none; transition: opacity .18s; max-width: 90%; text-align: center; }',
      '.toast.show { opacity: 1; }',
      '@media (max-width: 520px) { .fab { ' + position + ': 14px; bottom: 14px; } .panel { right: 0; bottom: 0; left: 0; top: 0; width: 100vw; height: 100dvh; border-radius: 0; border: none; } .inp { font-size: 16px; } }',
      // 16px на телефоне: при меньшем шрифте iOS Safari увеличивает страницу при фокусе на поле ввода
      '</style>',
      '<div class="panel" id="panel">',
      '  <div class="hdr">',
      '    <div class="hdr-left">',
      '      <div class="mark">F</div>',
      '      <div>',
      '        <div class="hdr-title" id="hdrTitle">' + escapeHtml(headerTitle) + '</div>',
      '        <div class="hdr-sub"><span class="dot" id="hdrDot"></span><span id="hdrSub">AI</span></div>',
      '      </div>',
      '    </div>',
      '    <div class="hdr-ctrls">',
      '      <select class="hdr-sel" id="langSel" aria-label="Language"><option value="az">AZ</option><option value="ru">RU</option><option value="en">EN</option><option value="tr">TR</option></select>',
      '      <select class="hdr-sel" id="speedSel" aria-label="Speed"><option value="0.85">0.85×</option><option value="0.90">0.90×</option><option value="0.95" selected>0.95×</option><option value="1.00">1.00×</option><option value="1.05">1.05×</option></select>',
      '      <button type="button" class="hdr-btn active" id="autoBtn">Голос</button>',
      '      <button type="button" class="hdr-btn" id="clrBtn" title="Новый чат">' + ICON_CLEAR + '</button>',
      '      <button type="button" class="hdr-btn" id="clsBtn" title="Закрыть">' + ICON_CLOSE + '</button>',
      '    </div>',
      '  </div>',
      '  <div class="body" id="body">',
      '    <div class="hero">',
      '      <div class="orb" id="orb"><img src="' + escapeHtml(logoUrl) + '" alt="FLAZER"></div>',
      '      <div class="orb-badge"><span class="dot" id="orbDot"></span><span id="orbTxt"></span></div>',
      '      <div class="orb-eq" id="orbEq"></div>',
      '      <div class="hero-h" id="heroH"></div>',
      '      <div class="hero-p" id="heroP"></div>',
      '      <div class="v-row">',
      '        <button type="button" class="v-btn" id="liveBtn">' + ICON_WAVE + '<span id="liveLbl"></span></button>',
      '        <button type="button" class="v-btn sec hidden" id="bargeBtn"></button>',
      '      </div>',
      '      <div class="chips" id="chips"></div>',
      '    </div>',
      '    <div class="chat" id="chat" role="log" aria-live="polite"></div>',
      '  </div>',
      '  <div class="toast" id="toast"></div>',
      '  <div class="ftr">',
      '    <form class="form" id="form">',
      '      <textarea class="inp" id="inp" rows="1"></textarea>',
      '      <button type="button" class="ibtn" id="micBtn" aria-label="Mic">' + ICON_MIC + '</button>',
      '      <button type="submit" class="ibtn pri" id="sendBtn" aria-label="Send">' + ICON_SEND + '</button>',
      '    </form>',
      '  </div>',
      '</div>',
      '<button type="button" class="fab" id="fab" aria-expanded="false"><span class="fab-ico" id="fabIco">' + ICON_CHAT + '</span><span class="fab-lbl" id="fabLbl">' + escapeHtml(headerTitle) + '</span></button>',
    ].join('');

    document.body.appendChild(host);

    var panel = shadow.getElementById('panel');
    var fab = shadow.getElementById('fab');
    var fabIco = shadow.getElementById('fabIco');
    var langSel = shadow.getElementById('langSel');
    var speedSel = shadow.getElementById('speedSel');
    var autoBtn = shadow.getElementById('autoBtn');
    var clrBtn = shadow.getElementById('clrBtn');
    var clsBtn = shadow.getElementById('clsBtn');
    var bodyEl = shadow.getElementById('body');
    var orb = shadow.getElementById('orb');
    var orbDot = shadow.getElementById('orbDot');
    var orbTxt = shadow.getElementById('orbTxt');
    var orbEq = shadow.getElementById('orbEq');
    var heroH = shadow.getElementById('heroH');
    var heroP = shadow.getElementById('heroP');
    var liveBtn = shadow.getElementById('liveBtn');
    var liveLbl = shadow.getElementById('liveLbl');
    var bargeBtn = shadow.getElementById('bargeBtn');
    var chipsEl = shadow.getElementById('chips');
    var chatEl = shadow.getElementById('chat');
    var toastEl = shadow.getElementById('toast');
    var form = shadow.getElementById('form');
    var inp = shadow.getElementById('inp');
    var micBtn = shadow.getElementById('micBtn');
    var sendBtn = shadow.getElementById('sendBtn');

    var eqBars = [];
    for (var i = 0; i < 12; i++) {
      var bar = document.createElement('span');
      bar.className = 'orb-bar';
      orbEq.appendChild(bar);
      eqBars.push(bar);
    }

    function c() {
      return COPY[uiLang] || COPY.ru;
    }
    function x() {
      return EXTRA_COPY[uiLang] || EXTRA_COPY.ru;
    }

    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3000);
    }

    function setVoiceState(next) {
      voiceState = next;
      var t = c();
      orb.classList.remove('listening', 'speaking');
      orbEq.classList.remove('listening', 'speaking');
      orbDot.className = 'dot';
      if (next === 'connecting') {
        orbTxt.textContent = t.connecting;
        orbDot.className = 'dot live';
      } else if (next === 'listening') {
        orb.classList.add('listening');
        orbEq.classList.add('listening');
        orbTxt.textContent = t.listening;
      } else if (next === 'thinking') {
        orbTxt.textContent = t.thinking;
        orbDot.className = 'dot live';
      } else if (next === 'speaking') {
        orb.classList.add('speaking');
        orbEq.classList.add('speaking');
        orbTxt.textContent = t.speaking;
        orbDot.className = 'dot live';
      } else {
        orbTxt.textContent = t.ready;
        eqBars.forEach(function (b) { b.style.height = '5px'; });
      }
      liveBtn.classList.toggle('active', voiceActive);
      liveLbl.textContent = voiceActive ? t.stopVoice : t.startVoice;
      bargeBtn.classList.toggle('hidden', next !== 'speaking');
    }

    function applyCopy() {
      var t = c();
      heroH.textContent = t.welcomeTitle;
      heroP.textContent = voiceOn ? t.welcomeTextVoice : t.welcomeText;
      inp.placeholder = voiceOn ? t.placeholderVoice : t.placeholder;
      bargeBtn.textContent = t.bargeIn;
      var sub = shadow.getElementById('hdrSub');
      if (sub) sub.textContent = x().aiNotice;
      clrBtn.title = x().newChat;
      clsBtn.title = x().close;
      autoBtn.textContent = autoSpeak ? t.autoOn : t.autoOff;
      autoBtn.classList.toggle('active', autoSpeak);
      setVoiceState(voiceState);
      chipsEl.innerHTML = '';
      t.chips.forEach(function (item) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = item.label;
        b.addEventListener('click', function () { sendMessage(item.q); });
        chipsEl.appendChild(b);
      });
    }

    function interruptVoice() {
      if (ttsAbort) {
        try { ttsAbort.abort(); } catch (e) {}
        ttsAbort = null;
      }
      if (currentAudio) {
        try { currentAudio.pause(); currentAudio.currentTime = 0; currentAudio.src = ''; } catch (e) {}
        currentAudio = null;
      }
      if (currentAudioUrl) {
        try { URL.revokeObjectURL(currentAudioUrl); } catch (e) {}
        currentAudioUrl = null;
      }
      if (playQueue.length) {
        for (var j = 0; j < playQueue.length; j++) {
          try { playQueue[j].stop(); } catch (e) {}
        }
        playQueue = [];
        if (audioCtx) nextPlayTime = audioCtx.currentTime;
      }
      setVoiceState(voiceActive ? 'listening' : 'idle');
    }

    // ttsToken — подпись сервера: озвучить можно только ответ, который выдал сам ассистент.
    async function speakViaTts(text, emotion, lang, skipNorm, ttsToken) {
      var clean = String(text || '').trim();
      if (!clean) return;
      interruptVoice();
      var ctrl = new AbortController();
      ttsAbort = ctrl;
      try {
        var res = await fetch(apiUrl + '?action=tts', {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            emotion: emotion || 'warm',
            lang: lang || uiLang,
            speed: Number(speedSel.value || 0.95),
            skipNormalization: Boolean(skipNorm),
            ttsToken: ttsToken || '',
          }),
        });
        if (!res.ok) {
          // Текст ошибки от сервера уже на языке посетителя (CODE_REVIEW L3).
          var ttsErr = {};
          try { ttsErr = await res.json(); } catch (e) {}
          throw new Error(ttsErr.error || x().ttsFailed);
        }
        var blob = await res.blob();
        if (ctrl.signal.aborted) return;
        var url = URL.createObjectURL(blob);
        currentAudioUrl = url;
        var audio = new Audio(url);
        currentAudio = audio;
        setVoiceState('speaking');
        await new Promise(function (resolve) {
          var done = function () {
            if (currentAudio === audio) currentAudio = null;
            if (currentAudioUrl === url) { URL.revokeObjectURL(url); currentAudioUrl = null; }
            setVoiceState(voiceActive ? 'listening' : 'idle');
            resolve();
          };
          audio.onended = done;
          audio.onerror = done;
          var p = audio.play();
          if (p && p.catch) p.catch(done);
        });
      } catch (err) {
        if (err && err.name !== 'AbortError') showToast(err.message || x().ttsFailed);
        setVoiceState(voiceActive ? 'listening' : 'idle');
      } finally {
        if (ttsAbort === ctrl) ttsAbort = null;
      }
    }

    function appendMessage(role, content, meta) {
      meta = meta || {};
      var wrap = document.createElement('div');
      wrap.className = 'msg ' + role;
      var bbl = document.createElement('div');
      bbl.className = 'bbl';
      bbl.innerHTML = role === 'assistant' ? renderMarkdown(content) : escapeHtml(content);
      wrap.appendChild(bbl);

      if (meta.leadCard && meta.leadCard.leadId) {
        var lc = meta.leadCard;
        var spec = lc.specification || {};
        var leadRow = function (items) {
          var shown = items.filter(function (i) { return i[1]; }).map(function (i) {
            return escapeHtml(i[0]) + ': <strong>' + escapeHtml(String(i[1])) + '</strong>';
          });
          return shown.length ? '<div>' + shown.join(' · ') + '</div>' : '';
        };
        var card = document.createElement('div');
        card.className = 'lead';
        card.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;"><strong>' + escapeHtml(x().leadTitle) + '</strong><span class="lead-id">' +
          escapeHtml(lc.leadId) +
          '</span></div>' +
          leadRow([[x().leadName, lc.contact && lc.contact.name], [x().leadPhone, lc.contact && lc.contact.phone], ['E-mail', lc.contact && lc.contact.email]]) +
          leadRow([[x().leadProduct, spec.product || spec.construction]]) +
          leadRow([[x().leadSize, spec.dimensions], [x().leadQty, spec.quantity ? Number(spec.quantity).toLocaleString('ru-RU') : '']]) +
          '<div style="color:#5c6570;">' + escapeHtml(x().leadManager) + ': ' +
          escapeHtml((lc.managerContacts && lc.managerContacts.phone) || '') +
          ' · ' +
          escapeHtml((lc.managerContacts && lc.managerContacts.email) || '') +
          '</div>';
        wrap.appendChild(card);
      }

      if (Array.isArray(meta.sources) && meta.sources.length) {
        var sWrap = document.createElement('div');
        sWrap.className = 'srcs';
        meta.sources.slice(0, 3).forEach(function (s) {
          var a = document.createElement('a');
          a.className = 'src';
          a.href = s.url;
          a.target = '_blank';
          a.rel = 'noopener';
          a.textContent = s.title || s.url;
          sWrap.appendChild(a);
        });
        wrap.appendChild(sWrap);
      }

      if (role === 'assistant' && voiceOn) {
        var acts = document.createElement('div');
        acts.className = 'acts';
        if (meta.emotion && EMOTION_LABELS[meta.emotion]) {
          var em = document.createElement('span');
          em.className = 'emo';
          em.textContent = EMOTION_LABELS[meta.emotion][uiLang] || EMOTION_LABELS[meta.emotion].ru;
          acts.appendChild(em);
        }
        var sp = document.createElement('button');
        sp.type = 'button';
        sp.className = 'act';
        sp.innerHTML = ICON_SPEAKER + '<span>' + escapeHtml(c().speakBtn) + '</span>';
        sp.addEventListener('click', function () {
          speakViaTts(meta.ttsText || content, meta.emotion || 'warm', meta.detectedLang || uiLang, Boolean(meta.ttsText), meta.ttsToken);
        });
        acts.appendChild(sp);
        wrap.appendChild(acts);
      }

      chatEl.appendChild(wrap);
      bodyEl.scrollTop = bodyEl.scrollHeight;
    }

    function playConvPcm(b64, rate) {
      if (!voiceActive || !audioCtx || audioCtx.state === 'closed') return;
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
      setVoiceState('speaking');
      var bytes = base64ToUint8(b64);
      var int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
      var buf = audioCtx.createBuffer(1, int16.length, rate || 16000);
      var ch = buf.getChannelData(0);
      for (var k = 0; k < int16.length; k++) ch[k] = int16[k] / 32768;
      var src = audioCtx.createBufferSource();
      src.buffer = buf;
      src.connect(audioCtx.destination);
      var startAt = Math.max(audioCtx.currentTime, nextPlayTime);
      src.start(startAt);
      nextPlayTime = startAt + buf.duration;
      playQueue.push(src);
      src.onended = function () {
        var idx = playQueue.indexOf(src);
        if (idx !== -1) playQueue.splice(idx, 1);
        if (playQueue.length === 0 && voiceActive) setVoiceState('listening');
      };
    }

    function stopLiveVoice() {
      voiceActive = false;
      voiceGen++;
      interruptVoice();
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (ws) { var oldWs = ws; ws = null; try { oldWs.close(); } catch (e) {} }
      if (processor) { try { processor.disconnect(); } catch (e) {} processor = null; }
      if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
      releaseStream(mediaStream);
      mediaStream = null;
      analyser = null;
      setVoiceState('idle');
    }

    /** Посетитель перебил агента (текстом или кнопкой): остаток того же ответа не доигрываем (M6). */
    function interruptConvAi() {
      if (convLastAudioId) convInterruptId = Math.max(convInterruptId, convLastAudioId + 1);
      interruptVoice();
    }

    async function startLiveVoice() {
      if (!voiceOn) return;
      if (voiceActive) { stopLiveVoice(); return; }
      if (window.isSecureContext === false) {
        showToast(x().httpsRequired);
        return;
      }
      voiceActive = true;
      var gen = ++voiceGen;
      var current = function () { return voiceActive && gen === voiceGen; };
      setVoiceState('connecting');
      try {
        var sRes = await fetch(apiUrl + '?action=session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang: uiLang }),
        });
        var sess = await sRes.json();
        if (!current()) return; // нажали «стоп» или закрыли панель, пока ждали сервер
        if (sess && sess.leadToken && !leadToken) leadToken = sess.leadToken;
        if (!sRes.ok) {
          var se = new Error(sess.error || '');
          se.fromServer = Boolean(sess.error);
          throw se;
        }
        voiceMode = sess.mode || 'pipeline';

        if (voiceMode !== 'convai' || !sess.signedUrl) {
          // Живого агента нет: только приветствие голосом, микрофон не включаем.
          stopLiveVoice();
          if (sess.greeting) {
            rememberMessage('assistant', sess.greeting, { emotion: 'warm' });
            appendMessage('assistant', sess.greeting, { emotion: 'warm', detectedLang: uiLang });
            await speakViaTts(sess.greeting, 'warm', uiLang, false, sess.greetingTtsToken);
          }
          return;
        }

        var stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (!current()) { releaseStream(stream); return; } // остановили, пока браузер спрашивал разрешение
        mediaStream = stream;
        var AC = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AC();
        if (audioCtx.state === 'suspended') { try { await audioCtx.resume(); } catch (e) {} }
        if (!current()) return; // stopLiveVoice() уже всё закрыл
        nextPlayTime = audioCtx.currentTime;
        sampleRate = 16000;
        convInterruptId = 0;
        convLastAudioId = 0;

        var sock = new WebSocket(sess.signedUrl);
        ws = sock;
        // События старого сокета (после стопа или нового запуска) игнорируются.
        var live = function () { return ws === sock && current(); };
        ws.onopen = function () {
          if (!live()) return;
          // Только язык и скорость (CODE_REVIEW M4): голос и приветствие задаёт сервер.
          var ov = {
            agent: {},
            tts: { speed: Number(speedSel.value || 0.95) },
          };
          if (uiLang === 'ru' || uiLang === 'en' || uiLang === 'tr') ov.agent.language = uiLang;
          ws.send(JSON.stringify({ type: 'conversation_initiation_client_data', conversation_config_override: ov }));
          setVoiceState('listening');

          var src = audioCtx.createMediaStreamSource(mediaStream);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);

          var freq = new Uint8Array(analyser.frequencyBinCount);
          var loop = function () {
            if (!voiceActive || !analyser) return;
            analyser.getByteFrequencyData(freq);
            var step = Math.max(1, Math.floor(freq.length / 12));
            for (var n = 0; n < 12; n++) {
              var v = freq[Math.min(freq.length - 1, n * step)] || 0;
              eqBars[n].style.height = Math.max(4, Math.round((v / 200) * 18)) + 'px';
            }
            rafId = requestAnimationFrame(loop);
          };
          rafId = requestAnimationFrame(loop);

          var silent = audioCtx.createGain();
          silent.gain.value = 0;
          silent.connect(audioCtx.destination);
          var ctx = audioCtx;
          captureMic(ctx, src, silent, live, function (node) { processor = node; }, function (input) {
            if (!voiceActive || !live() || sock.readyState !== 1) return;
            var pcm = downsampleFloatToPcm16(input, ctx.sampleRate, 16000);
            sock.send(JSON.stringify({ user_audio_chunk: uint8ToBase64(new Uint8Array(pcm.buffer)) }));
          });
        };

        ws.onmessage = async function (ev) {
          if (!live()) return;
          var msg;
          try { msg = JSON.parse(ev.data); } catch (e) { return; }
          if (msg.type === 'conversation_initiation_metadata' && msg.conversation_initiation_metadata_event) {
            var fm = String(msg.conversation_initiation_metadata_event.agent_output_audio_format || 'pcm_16000').match(/pcm_(\d+)/i);
            if (fm) sampleRate = Number(fm[1]) || 16000;
          } else if (msg.type === 'ping' && msg.ping_event) {
            ws.send(JSON.stringify({ type: 'pong', event_id: msg.ping_event.event_id }));
          } else if (msg.type === 'interruption') {
            // Всё аудио с event_id меньше этого — от прерванного ответа.
            var cut = Number(msg.interruption_event && msg.interruption_event.event_id);
            if (isFinite(cut)) convInterruptId = Math.max(convInterruptId, cut);
            interruptVoice();
          } else if (msg.type === 'user_transcript' && msg.user_transcription_event && msg.user_transcription_event.user_transcript) {
            var ut = msg.user_transcription_event.user_transcript;
            rememberMessage('user', ut);
            appendMessage('user', ut);
          } else if (msg.type === 'agent_response' && msg.agent_response_event && msg.agent_response_event.agent_response) {
            var at = msg.agent_response_event.agent_response;
            rememberMessage('assistant', at, { emotion: 'warm' });
            appendMessage('assistant', at, { emotion: 'warm', detectedLang: uiLang });
          } else if (msg.type === 'audio' && msg.audio_event && msg.audio_event.audio_base_64) {
            var audioId = Number(msg.audio_event.event_id);
            if (isFinite(audioId)) {
              if (audioId < convInterruptId) return; // хвост прерванного ответа (CODE_REVIEW M6)
              convLastAudioId = Math.max(convLastAudioId, audioId);
            }
            playConvPcm(msg.audio_event.audio_base_64, sampleRate);
          } else if (msg.type === 'client_tool_call' && msg.client_tool_call) {
            var call = msg.client_tool_call;
            var p = call.parameters || {};
            var out = { ok: false };
            try {
              if (call.tool_name === 'search_catalog') {
                out = await (await fetch(apiUrl + '?action=catalog&q=' + encodeURIComponent(p.query || '') + '&lang=' + encodeURIComponent(p.lang || uiLang))).json();
              } else if (call.tool_name === 'get_company_contacts') {
                out = await (await fetch(apiUrl + '?action=catalog&intent=contacts&lang=' + encodeURIComponent(p.lang || uiLang))).json();
              } else if (call.tool_name === 'open_page') {
                out = await (await fetch(apiUrl + '?action=resolve&url=' + encodeURIComponent(p.url || ''))).json();
                if (out && out.ok && isSameSiteUrl(out.url)) {
                  var vt = new URL(out.url, window.location.href);
                  var vdest = window.location.origin + vt.pathname + vt.search + vt.hash;
                  setTimeout(function () { goToPage(vdest); }, 1200);
                }
              } else if (call.tool_name === 'submit_order_lead') {
                var leadBody = Object.assign({}, p, { leadToken: leadToken || '' });
                delete leadBody.transcript;
                out = await (await fetch(apiUrl + '?action=leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(leadBody) })).json();
              }
            } catch (err) {
              out = { error: err.message };
            }
            if (live() && ws.readyState === 1) {
              ws.send(JSON.stringify({ type: 'client_tool_result', tool_call_id: call.tool_call_id, result: JSON.stringify(out), is_error: Boolean(out.error) }));
            }
          }
        };

        ws.onerror = function () { if (live()) showToast(x().voiceConnError); };
        ws.onclose = function () { if (live()) stopLiveVoice(); };
      } catch (err) {
        if (gen !== voiceGen) return; // запуск уже отменён — ошибку не показываем
        // Отказ в микрофоне или ошибка AudioContext/сокета: всё освобождаем, иначе
        // voiceActive остаётся true и голос не перезапустить без перезагрузки (CODE_REVIEW M5).
        stopLiveVoice();
        showToast(voiceErrorText(err));
      }
    }

    async function sendMessage(text) {
      var message = String(text || '').trim();
      if (!message || busy) return;

      if (voiceActive && voiceMode === 'convai' && ws && ws.readyState === 1) {
        inp.value = '';
        rememberMessage('user', message);
        appendMessage('user', message);
        interruptConvAi();
        ws.send(JSON.stringify({ type: 'user_message', text: message }));
        setVoiceState('thinking');
        return;
      }

      interruptVoice();
      busy = true;
      sendBtn.innerHTML = ICON_STOP;
      inp.value = '';
      rememberMessage('user', message);
      appendMessage('user', message);

      // Пузырь ответа, который дописывается по мере прихода текста.
      var pending = document.createElement('div');
      pending.className = 'msg assistant';
      pending.setAttribute('aria-busy', 'true'); // скринридер прочитает готовый ответ, а не каждую часть
      var pendingBbl = document.createElement('div');
      pendingBbl.className = 'bbl';
      pendingBbl.textContent = '…';
      pending.appendChild(pendingBbl);
      chatEl.appendChild(pending);
      bodyEl.scrollTop = bodyEl.scrollHeight;

      var answer = '';
      partialAnswer = '';
      var action = null;
      var done = null;
      var streamError = null;
      var aborted = false;
      // Не чаще одного раза за кадр: иначе каждая часть заново разбирает весь ответ.
      var renderQueued = false;
      var scheduleRender = function () {
        if (renderQueued) return;
        renderQueued = true;
        requestAnimationFrame(function () {
          renderQueued = false;
          if (!pending.isConnected) return;
          pendingBbl.innerHTML = renderMarkdown(answer);
          bodyEl.scrollTop = bodyEl.scrollHeight;
        });
      };
      activeAbort = new AbortController();
      var request = { saved: false };
      activeRequest = request;
      try {
        var res = await fetch(apiUrl + '?stream=1', {
          method: 'POST',
          signal: activeAbort.signal,
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({ message: message, conversation_id: conversationId, lang: uiLang, stream: true }),
        });
        var ctype = res.headers.get('content-type') || '';
        if (!res.ok || ctype.indexOf('text/event-stream') === -1) {
          var errData = {};
          try { errData = await res.json(); } catch (e) {}
          throw new Error(errData.error || x().errorGeneric);
        }
        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buf = '';
        while (true) {
          var step = await reader.read();
          if (step.done) break;
          buf += decoder.decode(step.value, { stream: true });
          var idx;
          while ((idx = buf.indexOf('\n\n')) !== -1) {
            var raw = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            var ev = 'message';
            var data = '';
            raw.split('\n').forEach(function (line) {
              if (line.indexOf('event:') === 0) ev = line.slice(6).trim();
              else if (line.indexOf('data:') === 0) data += line.slice(5).trim();
            });
            if (!data) continue;
            var payload;
            try { payload = JSON.parse(data); } catch (e) { continue; }
            if (ev === 'meta' && payload.conversationId) {
              conversationId = payload.conversationId;
              saveHistory();
            } else if (ev === 'delta') {
              answer += payload.text || '';
              partialAnswer = answer;
              scheduleRender();
            } else if (ev === 'action') {
              action = payload;
            } else if (ev === 'done') {
              done = payload;
            } else if (ev === 'error') {
              streamError = payload.message || x().errorGeneric;
              // Диалог достиг предела — следующий вопрос начнёт новый.
              if (payload.code === 'conversation_too_long') conversationId = null;
            }
          }
        }
        if (!done && !streamError) streamError = x().connectionLost;
      } catch (err) {
        if (err && err.name === 'AbortError') aborted = true;
        else streamError = answer ? x().connectionLost : (err && err.message) || x().errorGeneric;
      } finally {
        busy = false;
        activeAbort = null;
        sendBtn.innerHTML = ICON_SEND;
      }
      if (request.saved) return;

      pending.remove();
      var finalText = (done && done.reply) || answer;
      if (!finalText) {
        // Остановлено до первых слов или ошибка без текста — под вопросом всё равно видно, что произошло.
        var notice = aborted ? x().stopped : streamError || x().errorGeneric;
        appendMessage('assistant', notice, {});
        rememberMessage('assistant', notice, {});
        if (streamError && !aborted) showToast(streamError);
        return;
      }
      var shown = aborted ? finalText + '\n\n' + x().stopped : streamError ? finalText + '\n\n' + streamError : finalText;
      var meta = done || {};
      if (meta.leadToken) leadToken = meta.leadToken;
      appendMessage('assistant', shown, meta);
      rememberMessage('assistant', shown, meta);
      if (streamError) showToast(streamError);

      if (action && action.type === 'open_page' && isSameSiteUrl(action.url)) {
        showToast(x().opening);
        var target = new URL(action.url, window.location.href);
        // Ссылки ассистента строятся от PUBLIC_SITE_URL; открываем тот же путь на текущем домене.
        var dest = window.location.origin + target.pathname + target.search + target.hash;
        if (dest !== window.location.href) {
          setTimeout(function () { goToPage(dest); }, 350);
          return;
        }
      }

      if (voiceOn && autoSpeak && finalText && !aborted) {
        speakViaTts(meta.ttsText || finalText, meta.emotion || 'warm', meta.detectedLang || uiLang, Boolean(meta.ttsText), meta.ttsToken);
      }
    }

    /** Остановить запись «нажми и говори». discard — без распознавания (панель закрыли). */
    function stopPtt(discard) {
      pttRecording = false;
      micBtn.classList.remove('rec');
      var rec = pttRec;
      if (rec) {
        if (discard) rec.onstop = null;
        try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
      }
      // При обычной остановке поток закроет onstop, когда запись будет дописана.
      if (discard || !rec) {
        releaseStream(pttStream);
        pttStream = null;
        pttRec = null;
      }
    }

    async function togglePttMic() {
      if (!voiceOn) return;
      if (pttRecording && pttRec) {
        stopPtt(false);
        return;
      }
      if (pttStarting) return; // браузер ещё спрашивает разрешение — второй поток не открываем
      if (window.isSecureContext === false) {
        showToast(x().httpsRequired);
        return;
      }
      interruptVoice();
      pttStarting = true;
      try {
        var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        pttStarting = false;
        if (!isOpen) { releaseStream(stream); return; } // панель закрыли, пока ждали разрешение
        pttStream = stream;
        pttChunks = [];
        var rec = new MediaRecorder(stream);
        pttRec = rec;
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) pttChunks.push(ev.data); };
        rec.onstop = async function () {
          releaseStream(stream);
          if (pttStream === stream) pttStream = null;
          if (pttRec === rec) pttRec = null;
          var blob = new Blob(pttChunks, { type: rec.mimeType || 'audio/webm' });
          if (blob.size < 400) return;
          try {
            var res = await fetch(apiUrl + '?action=transcribe&lang=' + encodeURIComponent(uiLang), {
              method: 'POST',
              headers: { 'Content-Type': blob.type || 'audio/webm' },
              body: blob,
            });
            var stt = await res.json();
            if (!res.ok) {
              var sttErr = new Error(stt.error || '');
              sttErr.fromServer = Boolean(stt.error);
              throw sttErr;
            }
            if (stt.text) await sendMessage(stt.text);
          } catch (err) {
            showToast(voiceErrorText(err));
          }
        };
        pttRecording = true;
        micBtn.classList.add('rec');
        rec.start();
      } catch (err) {
        pttStarting = false;
        stopPtt(true);
        showToast(voiceErrorText(err));
      }
    }

    function renderSavedMessages() {
      chatEl.innerHTML = '';
      savedMessages.forEach(function (m) {
        if (m && m.content) appendMessage(m.role === 'user' ? 'user' : 'assistant', m.content, m.role === 'user' ? {} : m);
      });
    }

    /** Голос включается флагом сервера; проверяем один раз, при первом открытии. Без ответа — текстовый чат. */
    async function enableVoiceIfAllowed() {
      if (voiceChecked) return;
      voiceChecked = true;
      try {
        var res = await fetch(apiUrl + '?action=config');
        var remote = res.ok ? await res.json() : null;
        if (!remote || !remote.features || !remote.features.voice) return;
      } catch (e) {
        return;
      }
      voiceOn = true;
      autoSpeak = true;
      panel.classList.add('voice-on');
      orb.setAttribute('role', 'button');
      orb.setAttribute('tabindex', '0');
      applyCopy();
      if (!busy) renderSavedMessages();
    }

    function setOpen(next) {
      isOpen = Boolean(next);
      try { sessionStorage.setItem(OPEN_KEY, isOpen ? '1' : '0'); } catch (e) {}
      panel.classList.remove('restored');
      panel.classList.toggle('open', isOpen);
      fab.classList.toggle('open', isOpen);
      fab.setAttribute('aria-expanded', String(isOpen));
      fabIco.innerHTML = isOpen ? ICON_CLOSE : ICON_CHAT;
      if (isOpen) enableVoiceIfAllowed();
      if (!isOpen && voiceActive) stopLiveVoice();
      if (!isOpen && (pttRecording || pttStream)) stopPtt(true); // закрытие панели гасит микрофон
    }

    /** Открыть страницу сайта. На телефоне чат занимает весь экран и закрыл бы её — там он сворачивается в кнопку. */
    function goToPage(url) {
      setOpen(!window.matchMedia('(max-width: 520px)').matches);
      if (url !== window.location.href) window.location.assign(url);
    }

    // Ссылки в ответах на страницы сайта открываются в этой же вкладке, и чат остаётся с посетителем.
    // Файлы, чужие сайты и щелчок с Ctrl/⌘ — в новой вкладке, как обычно.
    chatEl.addEventListener('click', function (e) {
      var link = e.target.closest && e.target.closest('a[href]');
      if (!link || !isSameSiteUrl(link.href) || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      var u = new URL(link.href);
      if (/\.(pdf|docx?|xlsx?|pptx?|zip|rar|jpe?g|png|webp|svg)$/i.test(u.pathname)) return;
      e.preventDefault();
      goToPage(window.location.origin + u.pathname + u.search + u.hash);
    });

    // Посетитель ушёл на другую страницу: сохраняем недописанный вопрос и уже полученную часть ответа.
    window.addEventListener('pagehide', function () {
      if (busy && activeRequest && !activeRequest.saved) {
        activeRequest.saved = true;
        rememberMessage('assistant', [partialAnswer, x().stopped].filter(Boolean).join('\n\n'), {});
        if (activeAbort) activeAbort.abort();
      }
      try { sessionStorage.setItem(DRAFT_KEY, inp.value); } catch (e) {}
    });
    // Кнопка «Назад» может вернуть страницу из памяти браузера: окно и диалог там старые — обновляем.
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      loadHistory();
      renderSavedMessages();
      restoreWindow();
    });

    fab.addEventListener('click', function () { setOpen(!isOpen); });
    clsBtn.addEventListener('click', function () { setOpen(false); });
    liveBtn.addEventListener('click', startLiveVoice);
    bargeBtn.addEventListener('click', interruptVoice);
    orb.addEventListener('click', function () {
      if (voiceState === 'speaking') interruptVoice();
      else startLiveVoice();
    });
    micBtn.addEventListener('click', togglePttMic);

    // Safari до версии 16 не знает requestSubmit.
    function submitForm() {
      if (form.requestSubmit) form.requestSubmit();
      else form.dispatchEvent(new Event('submit', { cancelable: true }));
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy && activeAbort) { activeAbort.abort(); return; }
      sendMessage(inp.value);
    });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitForm(); }
    });

    langSel.value = uiLang;
    langSel.addEventListener('change', function () {
      uiLang = langSel.value;
      applyCopy();
      if (voiceActive) { stopLiveVoice(); startLiveVoice(); }
    });
    speedSel.addEventListener('change', function () {
      showToast(x().speed + ': ' + speedSel.value + '×');
      if (voiceActive) { stopLiveVoice(); startLiveVoice(); }
    });
    autoBtn.addEventListener('click', function () {
      autoSpeak = !autoSpeak;
      if (!autoSpeak) interruptVoice();
      applyCopy();
    });
    clrBtn.addEventListener('click', function () {
      interruptVoice();
      if (activeAbort) activeAbort.abort();
      savedMessages = [];
      conversationId = null;
      saveHistory();
      chatEl.innerHTML = '';
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) setOpen(false);
    });

    // Restore prior session messages
    renderSavedMessages();
    applyCopy();

    // Чат был открыт на прошлой странице — сразу показываем его снова, без анимации.
    function restoreWindow() {
      setOpen(wasOpen());
      panel.classList.toggle('restored', isOpen);
      if (isOpen) bodyEl.scrollTop = bodyEl.scrollHeight;
      try {
        if (!inp.value) inp.value = sessionStorage.getItem(DRAFT_KEY) || '';
        sessionStorage.removeItem(DRAFT_KEY);
      } catch (e) {}
    }
    restoreWindow();
  }

  // Кнопка появляется, как только готова разметка страницы. Событие load не ждём: одна зависшая картинка
  // или карта на странице — и чата не было бы.
  function start() {
    if (wasOpen()) mount();
    else if ('requestIdleCallback' in window) window.requestIdleCallback(mount, { timeout: 1000 });
    else setTimeout(mount, 200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
