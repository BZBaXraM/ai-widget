(function () {
  'use strict';

  if (window.__aiWidgetLoaded || window.__flazerAiWidgetLoaded) return;
  if (window.AI_WIDGET_DISABLED || window.FLAZER_AI_DISABLED) return;
  window.__aiWidgetLoaded = true;
  window.__flazerAiWidgetLoaded = true;

  var scriptEl = document.currentScript;
  var cfg = window.AI_WIDGET_CONFIG || window.FLAZER_AI_CONFIG || {};

  function attr(name) {
    return scriptEl ? scriptEl.getAttribute(name) : null;
  }

  var apiUrl = cfg.apiUrl || attr('data-api-url') || '/assets/apps/ai-assistant.php';
  var isPhpProxy = /\.php(\?|$)/i.test(apiUrl);
  var transcribeUrl = cfg.transcribeUrl || attr('data-transcribe-url') || (isPhpProxy ? apiUrl + '?action=transcribe' : apiUrl.replace(/\/chat\/?$/, '/transcribe'));
  var ttsUrl = cfg.ttsUrl || attr('data-tts-url') || (isPhpProxy ? apiUrl + '?action=tts' : apiUrl.replace(/\/chat\/?$/, '/tts'));
  var configUrl = cfg.configUrl || attr('data-config-url') || (isPhpProxy ? apiUrl + '?action=config' : apiUrl.replace(/\/chat\/?$/, '/config'));

  var STORAGE_KEY = 'ai_widget_history_v2';
  var SOUND_KEY = 'ai_widget_sound_muted_v1';
  var TTS_AUTO_KEY = 'ai_widget_tts_auto_v1';

  function detectSiteLang() {
    var forced = cfg.lang || attr('data-lang');
    if (forced && /^(az|ru|en|tr)$/i.test(forced)) return forced.toLowerCase();
    var htmlLang = (document.documentElement.getAttribute('lang') || '').slice(0, 2).toLowerCase();
    if (/^(az|ru|en|tr)$/.test(htmlLang)) return htmlLang;
    var m = (window.location.pathname || '').match(/^\/(ru|en|tr|az)(?:\/|$)/i);
    if (m) return m[1].toLowerCase();
    var nav = (navigator.language || '').slice(0, 2).toLowerCase();
    return /^(az|ru|en|tr)$/.test(nav) ? nav : 'ru';
  }

  var DEFAULT_I18N = {
    ru: {
      subtitle: 'Онлайн-консультант',
      fabLabel: 'Открыть AI-ассистента',
      closeLabel: 'Закрыть',
      clearLabel: 'Новый чат',
      expandLabel: 'Развернуть',
      collapseLabel: 'Свернуть',
      soundOnLabel: 'Звук уведомлений: вкл',
      soundOffLabel: 'Звук уведомлений: выкл',
      ttsAutoOnLabel: 'Автоозвучка: вкл',
      ttsAutoOffLabel: 'Автоозвучка: выкл',
      listenLabel: 'Озвучить',
      stopListenLabel: 'Стоп',
      copyLabel: 'Копировать',
      copiedLabel: 'Скопировано',
      retryLabel: 'Повторить',
      micLabel: 'Записать голос',
      micStopLabel: 'Отправить голос',
      micCancelLabel: 'Отменить',
      recordingHint: 'Идёт запись…',
      transcribingHint: 'Распознаю речь…',
      placeholder: 'Задайте вопрос или нажмите на микрофон…',
      sendLabel: 'Отправить',
      stopLabel: 'Остановить',
      welcomeTitle: 'Здравствуйте! Чем помочь?',
      welcomeText: 'Задайте вопрос текстом или голосом — я найду точный ответ по материалам сайта.',
      thinking: 'Ищу информацию на сайте…',
      errorPrefix: 'Ошибка: ',
      offlineError: 'AI-ассистент временно недоступен. Попробуйте чуть позже.',
      micHttpsError: 'Запись голоса работает только по HTTPS (или localhost).',
      micDeniedError: 'Нет доступа к микрофону. Разрешите доступ в браузере.',
      micEmptyError: 'Речь не распознана. Попробуйте сказать чуть громче.',
      chips: [
        { label: 'О компании', q: 'Расскажите подробнее о компании' },
        { label: 'Продукция и услуги', q: 'Какую продукцию и услуги вы предлагаете?' },
        { label: 'Контакты', q: 'Какие контакты, адрес и график работы?' }
      ]
    },
    az: {
      subtitle: 'Onlayn məsləhətçi',
      fabLabel: 'AI köməkçisini aç',
      closeLabel: 'Bağla',
      clearLabel: 'Yeni söhbət',
      expandLabel: 'Genişləndir',
      collapseLabel: 'Kiçilt',
      soundOnLabel: 'Bildiriş səsi: açıq',
      soundOffLabel: 'Bildiriş səsi: bağlı',
      ttsAutoOnLabel: 'Avto-səsləndirmə: açıq',
      ttsAutoOffLabel: 'Avto-səsləndirmə: bağlı',
      listenLabel: 'Dinlə',
      stopListenLabel: 'Dayandır',
      copyLabel: 'Kopyala',
      copiedLabel: 'Kopyalandı',
      retryLabel: 'Yenidən cəhd et',
      micLabel: 'Səs yaz',
      micStopLabel: 'Səsi göndər',
      micCancelLabel: 'Ləğv et',
      recordingHint: 'Səs yazılır…',
      transcribingHint: 'Nitq tanınır…',
      placeholder: 'Sualınızı yazın və ya mikrofona basın…',
      sendLabel: 'Göndər',
      stopLabel: 'Dayandır',
      welcomeTitle: 'Salam! Necə kömək edə bilərəm?',
      welcomeText: 'Sualınızı yazın və ya səslə soruşun — saytın məlumatları əsasında cavab verim.',
      thinking: 'Cavab hazırlanır…',
      errorPrefix: 'Xəta: ',
      offlineError: 'AI köməkçi müvəqqəti əlçatan deyil. Bir az sonra yenidən cəhd edin.',
      micHttpsError: 'Səs yazmaq yalnız HTTPS bağlantısında işləyir.',
      micDeniedError: 'Mikrofona icazə verilmədi.',
      micEmptyError: 'Nitq tanınmadı. Zəhmət olmasa yenidən cəhd edin.',
      chips: [
        { label: 'Şirkət haqqında', q: 'Şirkət haqqında məlumat verin' },
        { label: 'Məhsullar və xidmətlər', q: 'Hansı məhsul və xidmətləri təklif edirsiniz?' },
        { label: 'Əlaqə və ünvan', q: 'Ünvan, telefon və iş saatları hansılardır?' }
      ]
    },
    en: {
      subtitle: 'Online assistant',
      fabLabel: 'Open AI assistant',
      closeLabel: 'Close',
      clearLabel: 'New chat',
      expandLabel: 'Expand',
      collapseLabel: 'Collapse',
      soundOnLabel: 'Sound: on',
      soundOffLabel: 'Sound: off',
      ttsAutoOnLabel: 'Auto-read: on',
      ttsAutoOffLabel: 'Auto-read: off',
      listenLabel: 'Listen',
      stopListenLabel: 'Stop',
      copyLabel: 'Copy',
      copiedLabel: 'Copied',
      retryLabel: 'Retry',
      micLabel: 'Record voice',
      micStopLabel: 'Send voice',
      micCancelLabel: 'Cancel',
      recordingHint: 'Recording…',
      transcribingHint: 'Transcribing…',
      placeholder: 'Ask a question or tap the mic…',
      sendLabel: 'Send',
      stopLabel: 'Stop',
      welcomeTitle: 'Hello! How can I help?',
      welcomeText: 'Ask by text or voice — I will find accurate answers directly from this website.',
      thinking: 'Searching website…',
      errorPrefix: 'Error: ',
      offlineError: 'AI assistant is temporarily unavailable. Please try again later.',
      micHttpsError: 'Voice recording requires HTTPS (or localhost).',
      micDeniedError: 'Microphone permission denied.',
      micEmptyError: 'Could not recognize speech. Please try again.',
      chips: [
        { label: 'About us', q: 'Tell me about the company' },
        { label: 'Products & services', q: 'What products and services do you offer?' },
        { label: 'Contacts', q: 'What are your address, phone numbers, and hours?' }
      ]
    },
    tr: {
      subtitle: 'Çevrimiçi asistan',
      fabLabel: 'AI asistanını aç',
      closeLabel: 'Kapat',
      clearLabel: 'Yeni sohbet',
      expandLabel: 'Genişlet',
      collapseLabel: 'Küçült',
      soundOnLabel: 'Ses: açık',
      soundOffLabel: 'Ses: kapalı',
      ttsAutoOnLabel: 'Sesli okuma: açık',
      ttsAutoOffLabel: 'Sesli okuma: kapalı',
      listenLabel: 'Dinle',
      stopListenLabel: 'Durdur',
      copyLabel: 'Kopyala',
      copiedLabel: 'Kopyalandı',
      retryLabel: 'Tekrar dene',
      micLabel: 'Ses kaydet',
      micStopLabel: 'Gönder',
      micCancelLabel: 'İptal',
      recordingHint: 'Kaydediliyor…',
      transcribingHint: 'Ses metne dönüştürülüyor…',
      placeholder: 'Sorunuzu yazın veya mikrofona basın…',
      sendLabel: 'Gönder',
      stopLabel: 'Durdur',
      welcomeTitle: 'Merhaba! Nasıl yardımcı olabilirim?',
      welcomeText: 'Sorunuzu yazın veya sesli sorun — web sitesindeki bilgilere göre yanıt vereyim.',
      thinking: 'Sitede aranıyor…',
      errorPrefix: 'Hata: ',
      offlineError: 'AI asistan geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.',
      micHttpsError: 'Ses kaydı yalnızca HTTPS üzerinde çalışır.',
      micDeniedError: 'Mikrofon izni reddedildi.',
      micEmptyError: 'Konuşma algılanamadı. Lütfen tekrar deneyin.',
      chips: [
        { label: 'Hakkımızda', q: 'Şirket hakkında bilgi verir misiniz?' },
        { label: 'Ürünler ve hizmetler', q: 'Hangi ürün ve hizmetleri sunuyorsunuz?' },
        { label: 'İletişim', q: 'Adres, telefon ve çalışma saatleri nedir?' }
      ]
    }
  };

  var ICONS = {
    chat: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    clear: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>',
    send: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></svg>',
    stop: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    mic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>',
    check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    trash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
    soundOn: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    soundOff: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><line x1="2" x2="22" y1="2" y2="22"/></svg>',
    ttsOn: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>',
    ttsOff: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>',
    expand: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" x2="14" y1="3" y2="10"/><line x1="3" x2="10" y1="21" y2="14"/></svg>',
    collapse: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" x2="21" y1="10" y2="3"/><line x1="3" x2="10" y1="21" y2="14"/></svg>',
    copy: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    retry: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>'
  };

  function readFlag(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : v === '1';
    } catch (e) { return fallback; }
  }
  function writeFlag(key, val) {
    try { localStorage.setItem(key, val ? '1' : '0'); } catch (e) {}
  }

  function safeColor(val, fallback) {
    var s = String(val || '').trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ? s : fallback;
  }

  function contrastInk(hex) {
    var c = String(hex || '').replace('#', '');
    if (c.length !== 6) return '#FFFFFF';
    var r = parseInt(c.slice(0, 2), 16);
    var g = parseInt(c.slice(2, 4), 16);
    var b = parseInt(c.slice(4, 6), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.65 ? '#1B1E23' : '#FFFFFF';
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function safeHref(url) {
    var s = String(url || '').trim();
    return /^(https?:\/\/|\/|mailto:|tel:)/i.test(s) ? s : '';
  }

  function stripMarkdown(md) {
    return String(md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/[*_~>|]/g, ' ')
      .replace(/^\s*[-•]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function renderMarkdown(md) {
    var codeBlocks = [];
    var prepared = String(md || '').replace(/```[a-z]*\n([\s\S]*?)```/gi, function (_, code) {
      var idx = codeBlocks.length;
      codeBlocks.push('<pre><code>' + escapeHtml(code.trim()) + '</code></pre>');
      return '\n@@CB_' + idx + '@@\n';
    });
    var escaped = escapeHtml(prepared);
    var inline = function (line) {
      return line
        .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|mailto:|tel:)[^\s)]+)\)/gi, function (_, label, href) {
          var clean = safeHref(href.replace(/&amp;/g, '&'));
          if (!clean) return label;
          var ext = /^https?:\/\//i.test(clean) ? ' target="_blank" rel="noopener noreferrer"' : '';
          return '<a href="' + escapeHtml(clean) + '"' + ext + '>' + label + '</a>';
        })
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
    };

    var lines = escaped.split('\n');
    var html = '';
    var inUl = false;
    var inOl = false;
    var tableRows = [];

    var flushLists = function () {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (inOl) { html += '</ol>'; inOl = false; }
    };
    var flushTable = function () {
      if (!tableRows.length) return;
      var rows = tableRows.filter(function (r) { return !/^\|?[\s:|-]+\|?$/.test(r); });
      if (rows.length) {
        html += '<div class="tbl-wrap"><table>';
        rows.forEach(function (row, idx) {
          var cells = row.replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
          var tag = idx === 0 ? 'th' : 'td';
          html += '<tr>' + cells.map(function (c) { return '<' + tag + '>' + inline(c) + '</' + tag + '>'; }).join('') + '</tr>';
        });
        html += '</table></div>';
      }
      tableRows = [];
    };

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) { flushLists(); flushTable(); continue; }
      var cb = line.match(/^@@CB_(\d+)@@$/);
      if (cb) { flushLists(); flushTable(); html += codeBlocks[Number(cb[1])] || ''; continue; }
      if (line.charAt(0) === '|' && line.indexOf('|', 1) !== -1) { flushLists(); tableRows.push(line); continue; }
      flushTable();
      if (/^---+$/.test(line)) { flushLists(); html += '<hr>'; continue; }
      var h = line.match(/^#{1,4}\s+(.*)$/);
      if (h) { flushLists(); html += '<h4>' + inline(h[1]) + '</h4>'; continue; }
      var ul = line.match(/^[-*•]\s+(.*)$/);
      if (ul) { if (inOl) { html += '</ol>'; inOl = false; } if (!inUl) { html += '<ul>'; inUl = true; } html += '<li>' + inline(ul[1]) + '</li>'; continue; }
      var ol = line.match(/^\d+[.)]\s+(.*)$/);
      if (ol) { if (inUl) { html += '</ul>'; inUl = false; } if (!inOl) { html += '<ol>'; inOl = true; } html += '<li>' + inline(ol[1]) + '</li>'; continue; }
      flushLists();
      html += '<p>' + inline(line) + '</p>';
    }
    flushLists();
    flushTable();
    return html || '<p></p>';
  }

  // Lightweight Web Audio SoundFX
  function createSoundFX(enabled) {
    var ctx = null;
    var muted = readFlag(SOUND_KEY, false);
    var isEnabled = enabled !== false;
    function getCtx() {
      if (!isEnabled || muted) return null;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!ctx) { try { ctx = new AC(); } catch (e) { return null; } }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return ctx;
    }
    function tone(freq, offset, dur, peak, type, endFreq) {
      var c = getCtx();
      if (!c) return;
      var now = c.currentTime + (offset || 0);
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, now);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak || 0.055, now + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g); g.connect(c.destination);
      o.start(now); o.stop(now + dur + 0.02);
    }
    return {
      setEnabled: function (v) { isEnabled = Boolean(v); },
      unlock: function () { var AC = window.AudioContext || window.webkitAudioContext; if (isEnabled && AC) { if (!ctx) { try { ctx = new AC(); } catch (e) {} } if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); } },
      isMuted: function () { return !isEnabled || muted; },
      toggle: function () { muted = !muted; writeFlag(SOUND_KEY, muted); if (!muted) tone(520, 0, 0.08, 0.05, 'sine', 680); return muted; },
      send: function () { tone(480, 0, 0.09, 0.05, 'sine', 660); },
      receive: function () { tone(523.25, 0, 0.14, 0.055, 'sine'); tone(659.25, 0.09, 0.18, 0.055, 'sine'); },
      recStart: function () { tone(587.33, 0, 0.08, 0.055, 'triangle', 783.99); },
      recStop: function () { tone(659.25, 0, 0.09, 0.05, 'triangle', 493.88); },
      error: function () { tone(280, 0, 0.14, 0.055, 'triangle', 210); }
    };
  }

  // Neural-first TTS controller (POST ttsUrl -> WAV) with browser SpeechSynthesis fallback
  function createTTS(enabled, endpointUrl) {
    var isEnabled = enabled !== false;
    var useServer = Boolean(endpointUrl);
    var autoRead = readFlag(TTS_AUTO_KEY, false);
    var speakingId = null;
    var onEndCb = null;
    var voices = [];
    var audioEl = null;
    var abortCtrl = null;
    var blobCache = new Map();

    function hasBrowserSpeech() {
      return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
    }
    function supported() {
      return isEnabled && (useServer || hasBrowserSpeech());
    }
    if (hasBrowserSpeech()) {
      var refreshVoices = function () { try { voices = window.speechSynthesis.getVoices() || []; } catch (e) {} };
      refreshVoices();
      if (window.speechSynthesis.addEventListener) window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    }
    function pickVoice(lang) {
      if (!voices.length && hasBrowserSpeech()) voices = window.speechSynthesis.getVoices() || [];
      var prefs = { ru: ['ru-ru', 'ru'], az: ['az-az', 'az', 'tr-tr', 'tr'], tr: ['tr-tr', 'tr'], en: ['en-us', 'en-gb', 'en'] };
      var targets = prefs[lang] || ['en-us', 'en'];
      for (var t = 0; t < targets.length; t++) {
        for (var i = 0; i < voices.length; i++) {
          var vl = String(voices[i].lang || '').toLowerCase();
          if (vl === targets[t] || vl.indexOf(targets[t] + '-') === 0) return voices[i];
        }
      }
      return null;
    }
    function splitChunks(text) {
      if (text.length <= 220) return [text];
      var parts = text.match(/[^.!?…\n]+[.!?…\n]*/g) || [text];
      var out = [], cur = '';
      for (var i = 0; i < parts.length; i++) {
        var seg = parts[i].trim();
        if (!seg) continue;
        if ((cur + ' ' + seg).trim().length <= 220) cur = (cur + ' ' + seg).trim();
        else { if (cur) out.push(cur); cur = seg.slice(0, 220); }
      }
      if (cur) out.push(cur);
      return out;
    }
    function finish(id) {
      if (speakingId !== id) return;
      speakingId = null; audioEl = null;
      var cb = onEndCb; onEndCb = null;
      if (cb) cb();
    }
    function stop() {
      if (abortCtrl) { try { abortCtrl.abort(); } catch (e) {} abortCtrl = null; }
      if (audioEl) { try { audioEl.onended = null; audioEl.onerror = null; audioEl.pause(); audioEl.currentTime = 0; } catch (e) {} audioEl = null; }
      if (hasBrowserSpeech()) { try { window.speechSynthesis.cancel(); } catch (e) {} }
      speakingId = null;
      if (onEndCb) { var cb = onEndCb; onEndCb = null; cb(); }
    }
    function playUrl(url, id, onStart) {
      if (speakingId !== id) return;
      var a = new Audio(url);
      audioEl = a;
      a.onended = function () { finish(id); };
      a.onerror = function () { finish(id); };
      if (onStart) onStart();
      var p = a.play();
      if (p && p.catch) p.catch(function () { finish(id); });
    }
    function speakBrowser(clean, lang, id, onStart) {
      if (speakingId !== id) return;
      if (!hasBrowserSpeech()) { finish(id); return; }
      var chunks = splitChunks(clean), voice = pickVoice(lang), langMap = { ru: 'ru-RU', az: 'az-AZ', en: 'en-US', tr: 'tr-TR' }, idx = 0;
      if (onStart) onStart();
      var next = function () {
        if (speakingId !== id) return;
        if (idx >= chunks.length) { finish(id); return; }
        var u = new SpeechSynthesisUtterance(chunks[idx++]);
        u.lang = (voice && voice.lang) || langMap[lang] || 'ru-RU';
        if (voice) u.voice = voice;
        u.rate = 1.02; u.onend = next;
        u.onerror = function () { finish(id); };
        try { window.speechSynthesis.speak(u); } catch (e) { stop(); }
      };
      next();
    }
    return {
      setEnabled: function (v) { isEnabled = Boolean(v); if (!isEnabled) stop(); },
      setUseServer: function (v) { useServer = Boolean(v && endpointUrl); },
      isSupported: supported,
      isAutoRead: function () { return supported() && autoRead; },
      toggleAutoRead: function () { autoRead = !autoRead; writeFlag(TTS_AUTO_KEY, autoRead); if (!autoRead) stop(); return autoRead; },
      stop: stop,
      speak: function (mdText, lang, onEnd, onLoading, onStart) {
        if (!supported()) { if (onEnd) onEnd(); return false; }
        var clean = stripMarkdown(mdText);
        if (!clean) { if (onEnd) onEnd(); return false; }
        stop();
        var id = String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6);
        speakingId = id;
        onEndCb = onEnd || null;
        if (useServer && endpointUrl) {
          var key = (lang || 'auto') + '|' + clean;
          var cached = blobCache.get(key);
          if (cached) { playUrl(cached, id, onStart); return true; }
          if (onLoading) onLoading();
          abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          fetch(endpointUrl, {
            method: 'POST', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json', Accept: 'audio/wav' },
            signal: abortCtrl ? abortCtrl.signal : undefined,
            body: JSON.stringify({ text: clean.slice(0, 2500), lang: lang || 'auto' })
          }).then(function (r) {
            var ct = String(r.headers.get('content-type') || '').toLowerCase();
            if (!r.ok || ct.indexOf('audio/') === -1) throw new Error('Neural TTS unavailable');
            return r.blob();
          }).then(function (blob) {
            abortCtrl = null;
            if (speakingId !== id) return;
            var objUrl = URL.createObjectURL(blob);
            blobCache.set(key, objUrl);
            if (blobCache.size > 20) {
              var k0 = blobCache.keys().next().value;
              try { URL.revokeObjectURL(blobCache.get(k0)); } catch (e) {}
              blobCache.delete(k0);
            }
            playUrl(objUrl, id, onStart);
          }).catch(function (err) {
            abortCtrl = null;
            if (speakingId !== id) return;
            if (err && err.name === 'AbortError') { finish(id); return; }
            speakBrowser(clean, lang, id, onStart);
          });
          return true;
        }
        speakBrowser(clean, lang, id, onStart);
        return true;
      }
    };
  }

  function pickAudioMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
    for (var i = 0; i < list.length; i++) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    }
    return '';
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onloadend = function () {
        var s = String(r.result || '');
        var idx = s.indexOf(',');
        resolve(idx !== -1 ? s.slice(idx + 1) : s);
      };
      r.onerror = function () { reject(new Error('Audio encoding failed')); };
      r.readAsDataURL(blob);
    });
  }

  function loadSavedChat() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(-20) : [];
    } catch (e) { return []; }
  }

  function saveChat(items) {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-20))); } catch (e) {}
  }

  function mount() {
    if (!document.body || document.getElementById('ai-widget-host')) return;

    var siteLang = detectSiteLang();
    var brandName = cfg.title || attr('data-title') || 'AI Assistant';
    var badgeText = cfg.badge || attr('data-badge') || brandName.slice(0, 2).toUpperCase();
    var accentColor = safeColor(cfg.accentColor || attr('data-accent'), '#2563EB');
    var darkColor = safeColor(cfg.darkColor || attr('data-dark'), '#111827');
    var position = (cfg.position || attr('data-position') || 'right').toLowerCase() === 'left' ? 'left' : 'right';
    var voiceEnabled = cfg.voice !== false && attr('data-voice') !== 'false';
    var soundEnabled = cfg.sound !== false && attr('data-sound') !== 'false';
    var ttsEnabled = cfg.tts !== false && attr('data-tts') !== 'false';
    var maxRecordSeconds = Number(cfg.maxRecordSeconds || 60);

    var remoteCopy = {};
    function getT() {
      var base = DEFAULT_I18N[siteLang] || DEFAULT_I18N.ru;
      var ov = remoteCopy[siteLang];
      if (!ov) return base;
      return Object.assign({}, base, ov, { chips: Array.isArray(ov.chips) && ov.chips.length ? ov.chips : base.chips });
    }

    var soundFx = createSoundFX(soundEnabled);
    var tts = createTTS(ttsEnabled, ttsUrl);

    var host = document.createElement('div');
    host.id = 'ai-widget-host';
    var shadow = host.attachShadow({ mode: 'open' });

    shadow.innerHTML = [
      '<style>',
      ':host { all: initial; --aw-accent: ' + accentColor + '; --aw-accent-ink: ' + contrastInk(accentColor) + '; --aw-dark: ' + darkColor + '; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; }',
      '* { box-sizing: border-box; }',
      '.fab { position: fixed; ' + position + ': 22px; bottom: 22px; z-index: 1035; height: 54px; min-width: 54px; padding: 0 18px 0 14px; border-radius: 999px; border: 2px solid var(--aw-accent); background: var(--aw-dark); color: #FFFFFF; display: inline-flex; align-items: center; justify-content: center; gap: 9px; font: 700 14px/1 inherit; cursor: pointer; box-shadow: 0 10px 28px rgba(0,0,0,0.24); transition: transform 0.18s ease, box-shadow 0.18s ease; }',
      '.fab:hover { transform: translateY(-2px); box-shadow: 0 14px 32px rgba(0,0,0,0.3); }',
      '.fab.is-open { width: 54px; padding: 0; }',
      '.fab.is-open .fab-label { display: none; }',
      '.fab-icon { color: var(--aw-accent); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }',
      '.unread { position: absolute; top: -5px; right: -4px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 999px; background: #EF4444; color: #FFF; font-size: 11px; font-weight: 800; display: none; align-items: center; justify-content: center; }',
      '.unread.show { display: inline-flex; }',

      '.panel { position: fixed; ' + position + ': 22px; bottom: 88px; z-index: 1035; width: min(408px, calc(100vw - 28px)); height: min(600px, calc(100dvh - 112px)); border-radius: 16px; overflow: hidden; background: #F7F6F2; border: 1px solid #E3E0D6; box-shadow: 0 22px 60px rgba(0,0,0,0.26); display: none; flex-direction: column; transition: width 0.2s ease, height 0.2s ease; }',
      '.panel.open { display: flex; }',
      '.panel.expanded { width: min(560px, calc(100vw - 36px)); height: min(740px, calc(100dvh - 110px)); }',

      '.head { background: var(--aw-dark); color: #FFF; padding: 11px 12px; display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 3px solid var(--aw-accent); }',
      '.brand { display: flex; align-items: center; gap: 9px; min-width: 0; }',
      '.badge { width: 32px; height: 32px; border-radius: 9px; background: var(--aw-accent); color: var(--aw-accent-ink); font-weight: 800; font-size: 14px; display: grid; place-items: center; flex-shrink: 0; overflow: hidden; }',
      '.badge img { width: 100%; height: 100%; object-fit: cover; }',
      '.title { margin: 0; font-size: 14.5px; font-weight: 700; line-height: 1.2; color: #FFF; }',
      '.sub { font-size: 11.5px; color: #C5CBD3; margin-top: 2px; display: flex; align-items: center; gap: 5px; }',
      '.dot { width: 7px; height: 7px; border-radius: 50%; background: #22C55E; display: inline-block; }',
      '.head-actions { display: flex; align-items: center; gap: 4px; }',
      '.lang-sel { height: 28px; padding: 0 5px; border-radius: 7px; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.08); color: #FFF; font: 600 11.5px/1 inherit; cursor: pointer; }',
      '.lang-sel option { color: #111827; background: #FFF; }',
      '.icon-btn { width: 28px; height: 28px; border-radius: 7px; border: 1px solid rgba(255,255,255,0.16); background: transparent; color: #E5E7EB; cursor: pointer; display: grid; place-items: center; transition: background 0.15s, color 0.15s, border-color 0.15s; }',
      '.icon-btn:hover { background: rgba(255,255,255,0.14); border-color: var(--aw-accent); }',
      '.icon-btn.active { background: var(--aw-accent); color: var(--aw-accent-ink); border-color: var(--aw-accent); }',

      '.body { flex: 1; overflow-y: auto; padding: 13px; display: flex; flex-direction: column; gap: 11px; position: relative; }',
      '.welcome { background: #FFF; border: 1px solid #E6E3DA; border-radius: 13px; padding: 14px; }',
      '.welcome h3 { margin: 0 0 5px; font-size: 15px; color: #1B1E23; }',
      '.welcome p { margin: 0 0 11px; font-size: 13px; color: #5B626B; line-height: 1.45; }',
      '.chips { display: flex; flex-wrap: wrap; gap: 6px; }',
      '.chip { font: 600 12.5px/1.25 inherit; padding: 6px 10px; border-radius: 999px; background: #F1EFE8; border: 1px solid #DFDCD1; color: #1B1E23; cursor: pointer; transition: background 0.14s, color 0.14s, border-color 0.14s; }',
      '.chip:hover { background: var(--aw-accent); color: var(--aw-accent-ink); border-color: var(--aw-accent); }',

      '.msg { display: flex; flex-direction: column; max-width: 88%; }',
      '.msg.user { align-self: flex-end; align-items: flex-end; }',
      '.msg.assistant { align-self: flex-start; align-items: flex-start; }',
      '.bubble { padding: 10px 13px; border-radius: 13px; font-size: 13.8px; line-height: 1.5; word-wrap: break-word; overflow-wrap: anywhere; }',
      '.msg.user .bubble { background: var(--aw-dark); color: #FFF; border-bottom-right-radius: 4px; white-space: pre-wrap; }',
      '.msg.assistant .bubble { background: #FFF; color: #1B1E23; border: 1px solid #E6E3DA; border-bottom-left-radius: 4px; }',
      '.bubble p { margin: 0 0 7px; } .bubble p:last-child { margin-bottom: 0; }',
      '.bubble h4 { margin: 8px 0 5px; font-size: 13.8px; }',
      '.bubble ul, .bubble ol { margin: 5px 0 7px; padding-left: 18px; } .bubble li { margin: 3px 0; }',
      '.bubble a { color: var(--aw-accent); font-weight: 600; text-decoration: underline; }',
      '.bubble code { background: #F1EFE8; padding: 1px 5px; border-radius: 4px; font-size: 12.5px; }',
      '.bubble pre { background: #1B1E23; color: #F8FAFC; padding: 8px 10px; border-radius: 8px; overflow-x: auto; font-size: 12px; }',
      '.bubble pre code { background: transparent; color: inherit; padding: 0; }',
      '.bubble hr { border: none; border-top: 1px solid #E6E3DA; margin: 8px 0; }',
      '.tbl-wrap { overflow-x: auto; margin: 6px 0; }',
      '.bubble table { width: 100%; border-collapse: collapse; font-size: 12.5px; }',
      '.bubble th, .bubble td { border: 1px solid #E6E3DA; padding: 5px 7px; text-align: left; }',
      '.bubble th { background: #F3F1EA; font-weight: 700; }',

      '.sources { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }',
      '.src-link { font-size: 11.5px; color: #4B5563; text-decoration: none; background: #FFF; border: 1px solid #DDD9CE; padding: 3px 8px; border-radius: 999px; }',
      '.src-link:hover { color: #111827; border-color: var(--aw-accent); }',

      '.msg-actions { display: flex; align-items: center; gap: 5px; margin-top: 5px; flex-wrap: wrap; }',
      '.act-btn { font: 500 11px/1 inherit; display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; border: 1px solid #DDD9CE; background: #FFF; color: #4B5563; cursor: pointer; }',
      '.act-btn:hover { color: #111827; border-color: var(--aw-accent); }',
      '.act-btn.speaking { background: var(--aw-accent); color: var(--aw-accent-ink); border-color: var(--aw-accent); }',
      '.msg-time { font-size: 10.5px; color: #6B7280; }',

      '.typing-dots { display: inline-flex; gap: 4px; align-items: center; }',
      '.typing-dots span { width: 6px; height: 6px; border-radius: 50%; background: #6B7280; animation: awBounce 1.2s infinite ease-in-out; }',
      '.typing-dots span:nth-child(2) { animation-delay: 0.16s; } .typing-dots span:nth-child(3) { animation-delay: 0.32s; }',
      '.typing-lbl { font-size: 12.5px; color: #6B7280; margin-left: 6px; }',
      '@keyframes awBounce { 0%,80%,100% { transform: scale(0.7); opacity: 0.45; } 40% { transform: scale(1.05); opacity: 1; } }',

      '.toast { position: absolute; left: 12px; right: 12px; bottom: 70px; background: #1F2937; color: #FFF; padding: 8px 12px; border-radius: 10px; font-size: 12px; text-align: center; opacity: 0; pointer-events: none; transition: opacity 0.2s; z-index: 20; }',
      '.toast.show { opacity: 0.96; }',

      '.foot { background: #FFF; border-top: 1px solid #E6E3DA; padding: 9px 11px; }',
      '.composer { display: flex; gap: 7px; align-items: flex-end; }',
      '.composer.hidden { display: none; }',
      'textarea { flex: 1; font: 400 13.8px/1.4 inherit; padding: 9px 11px; border: 1px solid #D9D5C9; border-radius: 11px; resize: none; min-height: 40px; max-height: 120px; background: #F9F8F5; color: #1B1E23; }',
      'textarea:focus { outline: none; border-color: var(--aw-accent); background: #FFF; }',
      '.cbtn { height: 40px; width: 40px; border-radius: 11px; border: 1px solid #D9D5C9; background: #F4F3EE; color: #1B1E23; cursor: pointer; flex-shrink: 0; display: grid; place-items: center; }',
      '.cbtn:hover:not(:disabled) { border-color: var(--aw-accent); color: var(--aw-accent); }',
      '.cbtn.primary { background: var(--aw-accent); color: var(--aw-accent-ink); border-color: var(--aw-accent); }',
      '.cbtn.primary:hover:not(:disabled) { filter: brightness(0.94); color: var(--aw-accent-ink); }',
      '.cbtn.danger { background: #FEF2F2; color: #DC2626; border-color: #FECACA; }',
      '.cbtn.danger:hover { background: #DC2626; color: #FFF; }',
      '.cbtn:disabled { opacity: 0.45; cursor: not-allowed; }',

      '.rec-bar { display: none; align-items: center; gap: 8px; background: #FEF2F2; border: 1px solid #FECACA; border-radius: 11px; padding: 5px 7px 5px 11px; min-height: 40px; }',
      '.rec-bar.show { display: flex; }',
      '.rec-dot { width: 9px; height: 9px; border-radius: 50%; background: #EF4444; flex-shrink: 0; animation: awPulse 1.1s infinite; }',
      '@keyframes awPulse { 0%,100% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.35); opacity: 0.5; } }',
      '.rec-time { font-size: 12.5px; font-weight: 700; color: #991B1B; font-variant-numeric: tabular-nums; min-width: 34px; }',
      '.eq { flex: 1; height: 24px; display: flex; align-items: center; gap: 2.5px; }',
      '.eq-b { flex: 1; max-width: 5px; height: 18%; border-radius: 99px; background: #EF4444; transition: height 0.08s ease; }',
      '.rec-status { flex: 1; font-size: 12.5px; color: #1F2937; font-weight: 500; display: none; }',
      '.rec-bar.transcribing { background: #F4F3EE; border-color: #DDD9CE; }',
      '.rec-bar.transcribing .rec-dot, .rec-bar.transcribing .rec-time, .rec-bar.transcribing .eq, .rec-bar.transcribing .rec-ctrl { display: none; }',
      '.rec-bar.transcribing .rec-status { display: block; }',
      '.rec-ctrl { display: flex; gap: 5px; }',
      '.rec-mini { width: 32px; height: 32px; border-radius: 9px; }',

      '@media (max-width: 520px) {',
      '  .fab { ' + position + ': 14px; bottom: 14px; height: 50px; min-width: 50px; padding: 0 14px 0 12px; }',
      '  .fab.is-open { width: 50px; padding: 0; }',
      '  #expandBtn { display: none; }',
      '  .panel, .panel.expanded { right: 0; bottom: 0; left: 0; top: 0; width: 100vw; height: 100dvh; border-radius: 0; border: none; z-index: 1060; }',
      '}',
      '</style>',

      '<section class="panel" id="panel" role="dialog">',
      '  <header class="head">',
      '    <div class="brand">',
      '      <div class="badge" id="badge" aria-hidden="true"></div>',
      '      <div><h2 class="title" id="title"></h2><div class="sub"><span class="dot"></span><span id="sub"></span></div></div>',
      '    </div>',
      '    <div class="head-actions">',
      '      <select class="lang-sel" id="langSel" aria-label="Language"><option value="auto">Auto</option><option value="ru">RU</option><option value="az">AZ</option><option value="en">EN</option><option value="tr">TR</option></select>',
      '      <button type="button" class="icon-btn" id="soundBtn"></button>',
      '      <button type="button" class="icon-btn" id="ttsBtn"></button>',
      '      <button type="button" class="icon-btn" id="expandBtn">' + ICONS.expand + '</button>',
      '      <button type="button" class="icon-btn" id="clearBtn">' + ICONS.clear + '</button>',
      '      <button type="button" class="icon-btn" id="closeBtn">' + ICONS.close + '</button>',
      '    </div>',
      '  </header>',
      '  <div class="body" id="body">',
      '    <div class="welcome" id="welcome"><h3 id="wTitle"></h3><p id="wText"></p><div class="chips" id="chips"></div></div>',
      '  </div>',
      '  <div class="toast" id="toast" role="status"></div>',
      '  <footer class="foot">',
      '    <div class="rec-bar" id="recBar"><span class="rec-dot"></span><span class="rec-time" id="recTime">0:00</span><div class="eq" id="eq"></div><span class="rec-status" id="recStatus"></span><div class="rec-ctrl"><button type="button" class="cbtn rec-mini danger" id="recCancel">' + ICONS.trash + '</button><button type="button" class="cbtn rec-mini primary" id="recSend">' + ICONS.check + '</button></div></div>',
      '    <form class="composer" id="form">',
      '      <textarea id="input" rows="1"></textarea>',
      '      <button type="button" class="cbtn" id="micBtn">' + ICONS.mic + '</button>',
      '      <button type="submit" class="cbtn primary" id="sendBtn">' + ICONS.send + '</button>',
      '    </form>',
      '  </footer>',
      '</section>',
      '<button type="button" class="fab" id="fab" aria-expanded="false">',
      '  <span class="fab-icon" id="fabIcon" aria-hidden="true">' + ICONS.chat + '</span>',
      '  <span class="fab-label" id="fabLabel"></span>',
      '  <span class="unread" id="unread">0</span>',
      '</button>'
    ].join('');

    document.body.appendChild(host);

    var $ = function (id) { return shadow.getElementById(id); };
    var fab = $('fab'), fabIcon = $('fabIcon'), fabLabel = $('fabLabel'), unreadEl = $('unread');
    var panel = $('panel'), badge = $('badge'), titleEl = $('title'), subEl = $('sub');
    var langSel = $('langSel'), soundBtn = $('soundBtn'), ttsBtn = $('ttsBtn'), expandBtn = $('expandBtn'), clearBtn = $('clearBtn'), closeBtn = $('closeBtn');
    var bodyEl = $('body'), wTitle = $('wTitle'), wText = $('wText'), chipsEl = $('chips'), toastEl = $('toast');
    var form = $('form'), input = $('input'), micBtn = $('micBtn'), sendBtn = $('sendBtn');
    var recBar = $('recBar'), recTime = $('recTime'), eqEl = $('eq'), recStatus = $('recStatus'), recCancel = $('recCancel'), recSend = $('recSend');

    var eqBars = [];
    for (var b = 0; b < 12; b++) {
      var sp = document.createElement('span');
      sp.className = 'eq-b';
      eqEl.appendChild(sp);
      eqBars.push(sp);
    }

    var storedItems = loadSavedChat();
    var busy = false, isOpen = false, isExpanded = false, unread = 0;
    var activeAbort = null, activeSpeakBtn = null, toastTimer = null;
    var recState = 'idle', mediaRecorder = null, mediaStream = null, recChunks = [], recAudioCtx = null, recRaf = null, recTimer = null, recStartTs = 0, recCancelFlag = false, recMime = '';

    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3000);
    }

    function updateAudioBtns() {
      var t = getT();
      var muted = soundFx.isMuted();
      soundBtn.innerHTML = muted ? ICONS.soundOff : ICONS.soundOn;
      soundBtn.title = muted ? t.soundOffLabel : t.soundOnLabel;
      soundBtn.classList.toggle('active', !muted);

      var auto = tts.isAutoRead();
      ttsBtn.innerHTML = auto ? ICONS.ttsOn : ICONS.ttsOff;
      ttsBtn.title = auto ? t.ttsAutoOnLabel : t.ttsAutoOffLabel;
      ttsBtn.classList.toggle('active', auto);
    }

    function applyUI() {
      var t = getT();
      host.style.setProperty('--aw-accent', accentColor);
      host.style.setProperty('--aw-accent-ink', contrastInk(accentColor));
      host.style.setProperty('--aw-dark', darkColor);

      titleEl.textContent = brandName;
      fabLabel.textContent = brandName;
      fab.setAttribute('aria-label', t.fabLabel);
      panel.setAttribute('aria-label', brandName);
      badge.textContent = badgeText;
      subEl.textContent = t.subtitle;
      wTitle.textContent = t.welcomeTitle;
      wText.textContent = t.welcomeText;
      input.placeholder = t.placeholder;
      sendBtn.title = busy ? t.stopLabel : t.sendLabel;
      micBtn.title = t.micLabel;
      recCancel.title = t.micCancelLabel;
      recSend.title = t.micStopLabel;
      recStatus.textContent = t.transcribingHint;
      clearBtn.title = t.clearLabel;
      closeBtn.title = t.closeLabel;
      expandBtn.title = isExpanded ? t.collapseLabel : t.expandLabel;

      chipsEl.innerHTML = '';
      (t.chips || []).forEach(function (c) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.textContent = c.label;
        btn.addEventListener('click', function () { sendMessage(c.q); });
        chipsEl.appendChild(btn);
      });

      micBtn.style.display = voiceEnabled ? 'grid' : 'none';
      soundBtn.style.display = soundEnabled ? 'grid' : 'none';
      ttsBtn.style.display = ttsEnabled && tts.isSupported() ? 'grid' : 'none';
      updateAudioBtns();
    }

    function scrollToBottom() { bodyEl.scrollTop = bodyEl.scrollHeight; }

    function renderMessage(role, content, sources, opts) {
      opts = opts || {};
      var t = getT();
      var wrap = document.createElement('div');
      wrap.className = 'msg ' + role;

      var bubble = document.createElement('div');
      bubble.className = 'bubble';
      if (role === 'assistant') bubble.innerHTML = renderMarkdown(content);
      else bubble.textContent = content;
      wrap.appendChild(bubble);

      if (Array.isArray(sources) && sources.length > 0) {
        var srcWrap = document.createElement('div');
        srcWrap.className = 'sources';
        sources.slice(0, 4).forEach(function (s) {
          var href = safeHref(s && s.url);
          if (!href) return;
          var a = document.createElement('a');
          a.className = 'src-link';
          a.href = href;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = '↗ ' + (s.title || href);
          srcWrap.appendChild(a);
        });
        if (srcWrap.children.length > 0) wrap.appendChild(srcWrap);
      }

      var act = document.createElement('div');
      act.className = 'msg-actions';

      if (role === 'assistant' && !opts.retryQuery) {
        if (ttsEnabled && tts.isSupported()) {
          var lBtn = document.createElement('button');
          lBtn.type = 'button';
          lBtn.className = 'act-btn';
          lBtn.innerHTML = ICONS.ttsOn + '<span>' + escapeHtml(t.listenLabel) + '</span>';
          lBtn.addEventListener('click', function () {
            soundFx.unlock();
            if (activeSpeakBtn === lBtn) { tts.stop(); return; }
            if (activeSpeakBtn) {
              activeSpeakBtn.classList.remove('speaking');
              activeSpeakBtn.innerHTML = ICONS.ttsOn + '<span>' + escapeHtml(getT().listenLabel) + '</span>';
            }
            activeSpeakBtn = lBtn;
            lBtn.classList.add('speaking');
            lBtn.innerHTML = ICONS.stop + '<span>' + escapeHtml(getT().stopListenLabel) + '</span>';
            tts.speak(content, opts.lang || siteLang, function () {
              if (activeSpeakBtn === lBtn) activeSpeakBtn = null;
              lBtn.classList.remove('speaking');
              lBtn.innerHTML = ICONS.ttsOn + '<span>' + escapeHtml(getT().listenLabel) + '</span>';
            }, function () {
              lBtn.innerHTML = ICONS.stop + '<span>…</span>';
            }, function () {
              lBtn.innerHTML = ICONS.stop + '<span>' + escapeHtml(getT().stopListenLabel) + '</span>';
            });
          });
          act.appendChild(lBtn);
        }

        var cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = 'act-btn';
        cBtn.innerHTML = ICONS.copy + '<span>' + escapeHtml(t.copyLabel) + '</span>';
        cBtn.addEventListener('click', function () {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(content).catch(function () {});
          }
          cBtn.innerHTML = ICONS.check + '<span>' + escapeHtml(getT().copiedLabel) + '</span>';
          setTimeout(function () { cBtn.innerHTML = ICONS.copy + '<span>' + escapeHtml(getT().copyLabel) + '</span>'; }, 1500);
        });
        act.appendChild(cBtn);
      }

      if (opts.retryQuery) {
        var rBtn = document.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'act-btn';
        rBtn.innerHTML = ICONS.retry + '<span>' + escapeHtml(t.retryLabel) + '</span>';
        rBtn.addEventListener('click', function () { wrap.remove(); sendMessage(opts.retryQuery); });
        act.appendChild(rBtn);
      }

      var tsSpan = document.createElement('span');
      tsSpan.className = 'msg-time';
      tsSpan.textContent = new Date(opts.ts || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      act.appendChild(tsSpan);
      wrap.appendChild(act);

      bodyEl.appendChild(wrap);
      scrollToBottom();
      return wrap;
    }

    function setOpen(next) {
      isOpen = Boolean(next);
      panel.classList.toggle('open', isOpen);
      fab.classList.toggle('is-open', isOpen);
      fab.setAttribute('aria-expanded', String(isOpen));
      fabIcon.innerHTML = isOpen ? ICONS.close : ICONS.chat;
      if (isOpen) {
        unread = 0;
        unreadEl.classList.remove('show');
        scrollToBottom();
        setTimeout(function () { input.focus(); }, 40);
      } else {
        tts.stop();
        cancelRecording();
      }
    }

    function setBusy(next) {
      busy = next;
      sendBtn.innerHTML = busy ? ICONS.stop : ICONS.send;
      sendBtn.title = busy ? getT().stopLabel : getT().sendLabel;
      micBtn.disabled = busy;
    }

    function pickRequestLang(message) {
      if (langSel.value !== 'auto') return langSel.value;
      if (/^[\d\s.,\-/#+]+$/.test(message) || /^\s*fefco\s*\d+\s*$/i.test(message)) return siteLang;
      return 'auto';
    }

    async function sendMessage(rawText) {
      var message = String(rawText || '').trim();
      if (!message || busy) return;

      soundFx.unlock();
      tts.stop();
      soundFx.send();
      setBusy(true);
      input.value = '';
      input.style.height = 'auto';

      var historyForApi = storedItems
        .filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant'); })
        .slice(-10)
        .map(function (m) { return { role: m.role, content: m.content }; });

      var nowTs = Date.now();
      renderMessage('user', message, [], { ts: nowTs });
      var pending = document.createElement('div');
      pending.className = 'msg assistant';
      pending.innerHTML = '<div class="bubble"><span class="typing-dots"><span></span><span></span><span></span></span><span class="typing-lbl">' + escapeHtml(getT().thinking) + '</span></div>';
      bodyEl.appendChild(pending);
      scrollToBottom();

      activeAbort = new AbortController();
      var timer = setTimeout(function () { if (activeAbort) activeAbort.abort(); }, 45000);

      try {
        var res = await fetch(apiUrl, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          signal: activeAbort.signal,
          body: JSON.stringify({ message: message, history: historyForApi, lang: pickRequestLang(message) })
        });
        var data = await res.json().catch(function () { return {}; });
        pending.remove();

        if (!res.ok || !data.reply) {
          soundFx.error();
          var errMsg = data && data.error ? (getT().errorPrefix + data.error) : getT().offlineError;
          renderMessage('assistant', errMsg, [], { retryQuery: message });
        } else {
          var rLang = data.detectedLang || siteLang;
          var rTs = Date.now();
          storedItems.push({ role: 'user', content: message, ts: nowTs });
          storedItems.push({ role: 'assistant', content: data.reply, sources: data.sources || [], lang: rLang, ts: rTs });
          saveChat(storedItems);
          renderMessage('assistant', data.reply, data.sources || [], { lang: rLang, ts: rTs });
          soundFx.receive();
          if (!isOpen) {
            unread += 1;
            unreadEl.textContent = unread > 9 ? '9+' : String(unread);
            unreadEl.classList.add('show');
          }
          if (tts.isAutoRead()) tts.speak(data.reply, rLang);
        }
      } catch (err) {
        pending.remove();
        if (!(err && err.name === 'AbortError')) {
          soundFx.error();
          renderMessage('assistant', getT().offlineError, [], { retryQuery: message });
        }
      } finally {
        clearTimeout(timer);
        activeAbort = null;
        setBusy(false);
        if (isOpen) input.focus();
      }
    }

    // Voice Recording
    function setRecUI(mode) {
      recState = mode;
      form.classList.toggle('hidden', mode !== 'idle');
      recBar.classList.toggle('show', mode !== 'idle');
      recBar.classList.toggle('transcribing', mode === 'transcribing');
    }

    function cleanupRecorder() {
      if (recRaf) { cancelAnimationFrame(recRaf); recRaf = null; }
      if (recTimer) { clearInterval(recTimer); recTimer = null; }
      if (mediaStream) { mediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); mediaStream = null; }
      if (recAudioCtx) { try { recAudioCtx.close(); } catch (e) {} recAudioCtx = null; }
      mediaRecorder = null;
    }

    function cancelRecording() {
      if (recState !== 'recording') { cleanupRecorder(); setRecUI('idle'); return; }
      recCancelFlag = true;
      soundFx.recStop();
      try { if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop(); else cleanupRecorder(); } catch (e) { cleanupRecorder(); }
      setRecUI('idle');
    }

    async function startRecording() {
      if (busy || recState !== 'idle') return;
      soundFx.unlock();
      tts.stop();
      var t = getT();

      if (window.isSecureContext === false) {
        soundFx.error();
        showToast(t.micHttpsError);
        return;
      }

      var hasMedia = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined');
      if (!hasMedia) {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { showToast(t.micDeniedError); return; }
        setRecUI('transcribing');
        recStatus.textContent = t.recordingHint;
        soundFx.recStart();
        var rec = new SR();
        var map = { ru: 'ru-RU', az: 'az-AZ', en: 'en-US', tr: 'tr-TR' };
        rec.lang = map[langSel.value === 'auto' ? siteLang : langSel.value] || 'ru-RU';
        rec.onresult = function (ev) {
          soundFx.recStop();
          setRecUI('idle');
          var txt = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
          if (txt && txt.trim()) sendMessage(txt.trim());
          else showToast(t.micEmptyError);
        };
        rec.onerror = function () { soundFx.error(); setRecUI('idle'); showToast(t.micDeniedError); };
        rec.start();
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (e) {
        soundFx.error();
        showToast(t.micDeniedError);
        return;
      }

      recChunks = [];
      recCancelFlag = false;
      recMime = pickAudioMime();
      mediaRecorder = new MediaRecorder(mediaStream, recMime ? { mimeType: recMime } : undefined);
      if (!recMime && mediaRecorder.mimeType) recMime = mediaRecorder.mimeType;

      mediaRecorder.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) recChunks.push(ev.data); };
      mediaRecorder.onstop = async function () {
        var cancelled = recCancelFlag;
        var blob = cancelled ? null : new Blob(recChunks, { type: recMime || 'audio/webm' });
        recChunks = [];
        cleanupRecorder();
        if (cancelled) return;
        if (!blob || blob.size < 256) { setRecUI('idle'); showToast(getT().micEmptyError); return; }

        try {
          var b64 = await blobToBase64(blob);
          var res = await fetch(transcribeUrl, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: b64, mimeType: recMime || 'audio/webm', lang: langSel.value === 'auto' ? '' : langSel.value })
          });
          var data = await res.json().catch(function () { return {}; });
          setRecUI('idle');
          if (!res.ok) { soundFx.error(); showToast(data.error || getT().offlineError); return; }
          var txt = String(data.text || '').trim();
          if (!txt) { showToast(getT().micEmptyError); return; }
          sendMessage(txt);
        } catch (err) {
          soundFx.error();
          setRecUI('idle');
          showToast(getT().offlineError);
        }
      };

      recStartTs = Date.now();
      mediaRecorder.start(200);
      soundFx.recStart();
      setRecUI('recording');
      recTime.textContent = '0:00';

      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          recAudioCtx = new AC();
          var src = recAudioCtx.createMediaStreamSource(mediaStream);
          var an = recAudioCtx.createAnalyser();
          an.fftSize = 64;
          an.smoothingTimeConstant = 0.72;
          src.connect(an);
          var bins = new Uint8Array(an.frequencyBinCount);
          var loop = function () {
            if (recState !== 'recording') return;
            an.getByteFrequencyData(bins);
            var step = Math.max(1, Math.floor(bins.length / 12));
            for (var i = 0; i < 12; i++) {
              var v = bins[Math.min(bins.length - 1, i * step)] || 0;
              eqBars[i].style.height = Math.round(Math.max(14, Math.min(100, (v / 200) * 100))) + '%';
            }
            recRaf = requestAnimationFrame(loop);
          };
          recRaf = requestAnimationFrame(loop);
        } catch (e) {}
      }

      recTimer = setInterval(function () {
        var s = Math.floor((Date.now() - recStartTs) / 1000);
        var m = Math.floor(s / 60), r = s % 60;
        recTime.textContent = m + ':' + (r < 10 ? '0' : '') + r;
        if (s >= maxRecordSeconds && recState === 'recording') finishRecording();
      }, 300);
    }

    function finishRecording() {
      if (recState !== 'recording' || !mediaRecorder) return;
      soundFx.recStop();
      setRecUI('transcribing');
      recStatus.textContent = getT().transcribingHint;
      try { if (mediaRecorder.state !== 'inactive') mediaRecorder.stop(); } catch (e) { cleanupRecorder(); setRecUI('idle'); }
    }

    applyUI();

    // Load white-label config from server if available
    if (cfg.fetchRemoteConfig !== false) {
      fetch(configUrl, { credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (rc) {
          if (!rc || typeof rc !== 'object') return;
          if (!cfg.title && !attr('data-title') && rc.brandName) brandName = rc.brandName;
          if (!cfg.badge && !attr('data-badge') && rc.badge) badgeText = rc.badge;
          if (!cfg.accentColor && !attr('data-accent') && rc.accentColor) accentColor = safeColor(rc.accentColor, accentColor);
          if (!cfg.darkColor && !attr('data-dark') && rc.darkColor) darkColor = safeColor(rc.darkColor, darkColor);
          if (rc.features) {
            if (cfg.voice === undefined && attr('data-voice') === null) voiceEnabled = Boolean(rc.features.voice);
            if (cfg.sound === undefined && attr('data-sound') === null) { soundEnabled = Boolean(rc.features.sound); soundFx.setEnabled(soundEnabled); }
            if (cfg.tts === undefined && attr('data-tts') === null) { ttsEnabled = Boolean(rc.features.tts); tts.setEnabled(ttsEnabled); }
            if (rc.features.serverTts !== undefined) { tts.setUseServer(Boolean(rc.features.serverTts)); }
            if (rc.features.maxRecordSeconds) maxRecordSeconds = rc.features.maxRecordSeconds;
          }
          if (rc.copy && typeof rc.copy === 'object') remoteCopy = rc.copy;
          applyUI();
        })
        .catch(function () {});
    }

    storedItems.forEach(function (item) {
      if (item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string') {
        renderMessage(item.role, item.content, item.sources || [], { lang: item.lang || siteLang, ts: item.ts });
      }
    });

    fab.addEventListener('click', function () { setOpen(!isOpen); });
    closeBtn.addEventListener('click', function () { setOpen(false); fab.focus(); });
    expandBtn.addEventListener('click', function () {
      isExpanded = !isExpanded;
      panel.classList.toggle('expanded', isExpanded);
      expandBtn.innerHTML = isExpanded ? ICONS.collapse : ICONS.expand;
      expandBtn.title = isExpanded ? getT().collapseLabel : getT().expandLabel;
    });
    soundBtn.addEventListener('click', function () { soundFx.unlock(); soundFx.toggle(); updateAudioBtns(); });
    ttsBtn.addEventListener('click', function () { soundFx.unlock(); tts.toggleAutoRead(); updateAudioBtns(); });
    langSel.addEventListener('change', function () { if (langSel.value !== 'auto') { siteLang = langSel.value; applyUI(); } });
    clearBtn.addEventListener('click', function () {
      tts.stop();
      storedItems = [];
      saveChat(storedItems);
      bodyEl.querySelectorAll('.msg').forEach(function (el) { el.remove(); });
      input.focus();
    });
    micBtn.addEventListener('click', startRecording);
    recSend.addEventListener('click', finishRecording);
    recCancel.addEventListener('click', cancelRecording);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy && activeAbort) { activeAbort.abort(); return; }
      sendMessage(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!busy) sendMessage(input.value); }
    });
    input.addEventListener('input', function () {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen) { setOpen(false); fab.focus(); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
