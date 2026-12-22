/**
 * FLAZER AI — Клиент голосового диалога на базе ElevenLabs (без сборки).
 * Поддерживает два режима автоматически:
 *  1) ConvAI WebSocket (signedUrl от POST /api/session) — потоковый PCM 16 kHz, VAD, client_tool_call, barge-in.
 *  2) Live Pipeline (Scribe v2 STT + Sales Manager + Streaming ElevenLabs TTS) — работает сразу на любом ключе с TTS+STT,
 *     с браузерным VAD, автоостановкой паузы (~750 мс) и мгновенным перебиванием (barge-in < 50 мс).
 */
(function (global) {
  'use strict';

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
      var direct = new Int16Array(float32.length);
      for (var i = 0; i < float32.length; i++) {
        var s = Math.max(-1, Math.min(1, float32[i]));
        direct[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return direct;
    }
    var ratio = inRate / outRate;
    var outLen = Math.round(float32.length / ratio);
    var res = new Int16Array(outLen);
    var offsetResult = 0;
    var offsetBuffer = 0;
    while (offsetResult < res.length) {
      var nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      var accum = 0;
      var count = 0;
      for (var j = offsetBuffer; j < nextOffsetBuffer && j < float32.length; j++) {
        accum += float32[j];
        count++;
      }
      var val = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0;
      res[offsetResult] = val < 0 ? val * 0x8000 : val * 0x7fff;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return res;
  }

  function FlazerVoiceClient(options) {
    options = options || {};
    this.apiBase = (options.apiBase || '').replace(/\/$/, '');
    this.onState = options.onState || function () {};
    this.onLevel = options.onLevel || function () {};
    this.onUserTranscript = options.onUserTranscript || function () {};
    this.onAgentResponse = options.onAgentResponse || function () {};
    this.onError = options.onError || function () {};
    this.onNavigate = options.onNavigate || null;
    // История диалога хранится на сервере по conversation_id; виджет передаёт и получает его здесь.
    var ownConversationId = null;
    this.getConversationId = options.getConversationId || function () { return ownConversationId; };
    this.setConversationId = options.setConversationId || function (id) { ownConversationId = id; };
    // leadToken — разрешение сервера на заявку: от диалога чата (с перепиской) или от голосовой сессии.
    var ownLeadToken = null;
    this.getLeadToken = options.getLeadToken || function () { return ownLeadToken; };
    this.setLeadToken = options.setLeadToken || function (t) { ownLeadToken = t; };
    this.getLang = options.getLang || function () { return 'ru'; };
    this.getVoiceId = options.getVoiceId || function () { return ''; };
    this.getSpeed = options.getSpeed || function () { return 0.95; };
    this.getHistory = options.getHistory || function () { return []; };

    this.state = 'idle'; // idle | connecting | listening | thinking | speaking
    this.active = false;
    this.mode = 'pipeline';

    // Shared TTS playback (pipeline & one-click message playback)
    this._currentAudio = null;
    this._currentAudioUrl = null;
    this._ttsAbort = null;

    // Pipeline VAD / MediaRecorder state
    this._vadStream = null;
    this._vadAudioCtx = null;
    this._vadAnalyser = null;
    this._vadRaf = null;
    this._mediaRecorder = null;
    this._recChunks = [];
    this._recMime = '';
    this._speechActive = false;
    this._speechStartTs = 0;
    this._lastLoudTs = 0;
    this._bargeInLoudFrames = 0;

    // ConvAI WebSocket state
    this._ws = null;
    this._convAudioCtx = null;
    this._convProcessor = null;
    this._convPlayQueue = [];
    this._convNextPlayTime = 0;
    this._convSampleRate = 16000;
    // CODE_REVIEW M6: аудио прерванного ответа агента отбрасывается по event_id (как в официальном SDK).
    this._convInterruptId = 0;
    this._convLastAudioId = 0;

    // CODE_REVIEW M5: номер запуска. stop() его увеличивает, и всё, что вернулось от старого запуска
    // после await (микрофон, ответ сервера, сокет), сразу закрывается и не трогает интерфейс.
    this._sessionGen = 0;
  }

  /** Запуск с этим номером ещё актуален: не остановлен и не заменён новым. */
  FlazerVoiceClient.prototype._isCurrent = function (gen) {
    return this.active && gen === this._sessionGen;
  };

  function releaseStream(stream) {
    if (!stream) return;
    try {
      stream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });
    } catch (e) {}
  }

  FlazerVoiceClient.prototype._setState = function (next) {
    if (this.state === next) return;
    this.state = next;
    this.onState(next, this.mode);
  };

  /**
   * Мгновенное перебивание (barge-in <= 50ms): обрывает текущую озвучку и очищает аудиоочередь.
   */
  FlazerVoiceClient.prototype.interrupt = function () {
    if (this._ttsAbort) {
      try {
        this._ttsAbort.abort();
      } catch (e) {}
      this._ttsAbort = null;
    }
    if (this._currentAudio) {
      try {
        this._currentAudio.pause();
        this._currentAudio.currentTime = 0;
        this._currentAudio.src = '';
      } catch (e) {}
      this._currentAudio = null;
    }
    if (this._currentAudioUrl) {
      try {
        URL.revokeObjectURL(this._currentAudioUrl);
      } catch (e) {}
      this._currentAudioUrl = null;
    }
    // Flush ConvAI scheduled PCM sources
    if (this._convPlayQueue.length) {
      for (var i = 0; i < this._convPlayQueue.length; i++) {
        try {
          this._convPlayQueue[i].stop();
        } catch (e) {}
      }
      this._convPlayQueue = [];
      if (this._convAudioCtx) {
        this._convNextPlayTime = this._convAudioCtx.currentTime;
      }
    }
    if (this.active && this.state === 'speaking') {
      this._setState('listening');
    } else if (!this.active) {
      this._setState('idle');
    }
  };

  /**
   * Перебивание агента со стороны посетителя (текст, кнопка): дослушивать прерванный ответ не нужно,
   * поэтому оставшиеся куски того же ответа тоже отбрасываются (CODE_REVIEW M6).
   */
  FlazerVoiceClient.prototype.interruptConvAi = function () {
    if (this.mode === 'convai' && this._convLastAudioId) {
      this._convInterruptId = Math.max(this._convInterruptId, this._convLastAudioId + 1);
    }
    this.interrupt();
  };

  /**
   * Озвучивает любую реплику через ElevenLabs Streaming TTS (/api/tts) с нужной эмоцией.
   */
  /** Ошибка с текстом от сервера (он уже на языке посетителя) или запасным текстом. */
  function serverError(message, fallback) {
    var e = new Error(message || fallback);
    e.fromServer = Boolean(message);
    return e;
  }

  // Ошибки голосового режима на языке посетителя (CODE_REVIEW L3).
  var VOICE_TEXT = {
    ru: { tapToPlay: 'Нажмите на экран или кнопку «Озвучить», чтобы включить звук', playbackError: 'Не удалось воспроизвести звук', httpsRequired: 'Для микрофона нужен защищённый адрес (https)', micUnsupported: 'Этот браузер не поддерживает микрофон', dialogError: 'Голосовой ответ не получен. Попробуйте ещё раз', connectionError: 'Ошибка голосового соединения', sessionClosed: 'Голосовой разговор завершён' },
    az: { tapToPlay: 'Səsi açmaq üçün ekrana və ya «Səsləndir» düyməsinə toxunun', playbackError: 'Səsi oxutmaq mümkün olmadı', httpsRequired: 'Mikrofon üçün təhlükəsiz ünvan (https) lazımdır', micUnsupported: 'Bu brauzer mikrofonu dəstəkləmir', dialogError: 'Səsli cavab alınmadı. Yenidən cəhd edin', connectionError: 'Səsli bağlantı xətası', sessionClosed: 'Səsli söhbət başa çatdı' },
    en: { tapToPlay: 'Tap the screen or the “Read aloud” button to enable sound', playbackError: 'Could not play the audio', httpsRequired: 'The microphone needs a secure (https) address', micUnsupported: 'This browser does not support the microphone', dialogError: 'No voice answer received. Please try again', connectionError: 'Voice connection error', sessionClosed: 'The voice conversation has ended' },
    tr: { tapToPlay: 'Sesi açmak için ekrana veya «Seslendir» düğmesine dokunun', playbackError: 'Ses oynatılamadı', httpsRequired: 'Mikrofon için güvenli (https) adres gerekir', micUnsupported: 'Bu tarayıcı mikrofonu desteklemiyor', dialogError: 'Sesli yanıt alınamadı. Lütfen tekrar deneyin', connectionError: 'Sesli bağlantı hatası', sessionClosed: 'Sesli görüşme sona erdi' },
  };
  FlazerVoiceClient.prototype._t = function (key) {
    var lang = String((this.getLang && this.getLang()) || 'ru').slice(0, 2);
    return (VOICE_TEXT[lang] || VOICE_TEXT.ru)[key];
  };

  FlazerVoiceClient.prototype.speakText = async function (text, opts) {
    opts = opts || {};
    var clean = String(text || '').trim();
    if (!clean) return;

    this.interrupt();
    var ctrl = new AbortController();
    this._ttsAbort = ctrl;

    try {
      var res = await fetch(this.apiBase + '/api/tts', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          emotion: opts.emotion || 'warm',
          lang: opts.lang || this.getLang() || 'ru',
          voiceId: opts.voiceId || this.getVoiceId() || '',
          speed: opts.speed !== undefined ? opts.speed : this.getSpeed(),
          skipNormalization: Boolean(opts.skipNormalization),
          ttsToken: opts.ttsToken || '',
        }),
      });
      if (!res.ok) {
        var errJson = await res.json().catch(function () { return {}; });
        var ttsErr = new Error(errJson.error || this._t('playbackError'));
        ttsErr.fromServer = Boolean(errJson.error);
        throw ttsErr;
      }
      var blob = await res.blob();
      if (ctrl.signal.aborted) return;

      var url = URL.createObjectURL(blob);
      this._currentAudioUrl = url;
      var audio = new Audio(url);
      this._currentAudio = audio;
      this._setState('speaking');

      var self = this;
      await new Promise(function (resolve) {
        var finish = function () {
          if (self._currentAudio === audio) {
            self._currentAudio = null;
          }
          if (self._currentAudioUrl === url) {
            URL.revokeObjectURL(url);
            self._currentAudioUrl = null;
          }
          if (self.active && self.state === 'speaking') {
            self._setState('listening');
          } else if (!self.active) {
            self._setState('idle');
          }
          resolve();
        };
        audio.onended = finish;
        audio.onerror = finish;
        audio.onpause = function () {
          if (audio.currentTime === 0 || audio.ended) finish();
        };
        var p = audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(function (playErr) {
            if (playErr && playErr.name !== 'AbortError') {
              self.onError(self._t('tapToPlay'));
            }
            finish();
          });
        }
      });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      // Текст ошибки сервера уже на языке посетителя; технические сообщения браузера не показываем.
      this.onError(err.fromServer ? err.message : this._t('playbackError'));
      if (this.active) this._setState('listening');
      else this._setState('idle');
    } finally {
      if (this._ttsAbort === ctrl) this._ttsAbort = null;
    }
  };

  /**
   * Запуск живого голосового диалога (сначала запрашивает POST /api/session).
   */
  FlazerVoiceClient.prototype.start = async function () {
    if (this.active) return;
    if (global.isSecureContext === false) {
      throw Object.assign(new Error(this._t('httpsRequired')), { localized: true });
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw Object.assign(new Error(this._t('micUnsupported')), { localized: true });
    }

    this.active = true;
    var gen = ++this._sessionGen;
    this._setState('connecting');

    var session;
    try {
      var res = await fetch(this.apiBase + '/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: this.getLang() }),
      });
      session = await res.json();
      if (!this._isCurrent(gen)) return; // нажали «стоп», пока ждали сервер
      if (session && session.leadToken) this._sessionLeadToken = session.leadToken;
      if (!res.ok) throw serverError(session.error, this._t('dialogError'));
    } catch (err) {
      if (!this._isCurrent(gen)) return;
      this.stop();
      throw err;
    }

    this.mode = session.mode || 'pipeline';

    try {
      if (this.mode === 'convai' && session.signedUrl) {
        await this._startConvAiSession(session, gen);
      } else {
        await this._startPipelineSession(session, gen);
      }
    } catch (err) {
      // Отказ в доступе к микрофону, ошибка AudioContext или сокета: всё освобождаем,
      // иначе active остаётся true и голос не перезапустить без перезагрузки (CODE_REVIEW M5).
      if (this._isCurrent(gen)) this.stop();
      throw err;
    }
  };

  FlazerVoiceClient.prototype._startPipelineSession = async function (session, gen) {
    var stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    if (!this._isCurrent(gen)) {
      releaseStream(stream); // остановили, пока браузер спрашивал разрешение
      return;
    }

    this._vadStream = stream;
    var AC = global.AudioContext || global.webkitAudioContext;
    this._vadAudioCtx = new AC();
    var source = this._vadAudioCtx.createMediaStreamSource(stream);
    this._vadAnalyser = this._vadAudioCtx.createAnalyser();
    this._vadAnalyser.fftSize = 256;
    this._vadAnalyser.smoothingTimeConstant = 0.72;
    source.connect(this._vadAnalyser);

    this._startVadLoop();

    // Speak warm greeting on first start if history is empty
    var hist = this.getHistory();
    if ((!hist || hist.length === 0) && session.greeting) {
      this.onAgentResponse({
        reply: session.greeting,
        emotion: 'warm',
        detectedLang: session.lang || this.getLang(),
        sources: [],
      });
      await this.speakText(session.greeting, {
        emotion: 'warm',
        lang: session.lang || this.getLang(),
        ttsToken: session.greetingTtsToken,
      });
    } else {
      this._setState('listening');
    }
  };

  FlazerVoiceClient.prototype._pickRecorderMime = function () {
    if (typeof MediaRecorder === 'undefined') return '';
    var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < list.length; i++) {
      if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(list[i])) {
        return list[i];
      }
    }
    return '';
  };

  FlazerVoiceClient.prototype._beginUtteranceCapture = function () {
    if (!this._vadStream || this._mediaRecorder) return;
    this._recChunks = [];
    this._recMime = this._pickRecorderMime();
    var opts = this._recMime ? { mimeType: this._recMime } : undefined;
    var mr = new MediaRecorder(this._vadStream, opts);
    this._mediaRecorder = mr;
    if (!this._recMime && mr.mimeType) this._recMime = mr.mimeType;
    var self = this;
    mr.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) self._recChunks.push(ev.data);
    };
    mr.onstop = function () {
      var chunks = self._recChunks;
      var mime = self._recMime || 'audio/webm';
      self._recChunks = [];
      self._mediaRecorder = null;
      if (!self.active || !chunks.length) return;
      var blob = new Blob(chunks, { type: mime });
      if (blob.size < 1600) return;
      self._processUtteranceBlob(blob, mime);
    };
    mr.start(150);
  };

  FlazerVoiceClient.prototype._finishUtteranceCapture = function () {
    if (this._mediaRecorder && this._mediaRecorder.state !== 'inactive') {
      try {
        this._mediaRecorder.stop();
      } catch (e) {}
    }
  };

  FlazerVoiceClient.prototype._processUtteranceBlob = async function (blob, mime) {
    if (!this.active) return;
    var gen = this._sessionGen;
    this._setState('thinking');
    try {
      var lang = this.getLang();
      var res = await fetch(this.apiBase + '/api/transcribe?lang=' + encodeURIComponent(lang), {
        method: 'POST',
        headers: { 'Content-Type': mime || 'audio/webm' },
        body: blob,
      });
      var stt = await res.json();
      if (!this._isCurrent(gen)) return;
      if (!res.ok) throw serverError(stt.error, this._t('dialogError'));
      var text = String(stt.text || '').trim();
      if (!text || text.length < 2) {
        if (this.active) this._setState('listening');
        return;
      }

      this.onUserTranscript(text, stt.language || lang);

      var chatRes = await fetch(this.apiBase + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          conversation_id: this.getConversationId() || null,
          lang: stt.language || lang,
        }),
      });
      var replyData = await chatRes.json();
      if (!chatRes.ok) throw serverError(replyData.error, this._t('dialogError'));
      // Ответ сохраняем в диалоге и после остановки, но озвучиваем только в том же запуске.
      if (replyData.conversationId) this.setConversationId(replyData.conversationId);
      if (replyData.leadToken) this.setLeadToken(replyData.leadToken);

      this.onAgentResponse(replyData);
      if (this._isCurrent(gen) && replyData.reply) {
        await this.speakText(replyData.ttsText || replyData.reply, {
          emotion: replyData.emotion || 'warm',
          lang: replyData.detectedLang || lang,
          ttsToken: replyData.ttsToken,
          skipNormalization: Boolean(replyData.ttsText),
        });
      }
    } catch (err) {
      if (!this._isCurrent(gen)) return;
      this.onError(err.fromServer ? err.message : this._t('dialogError'));
      this._setState('listening');
    }
  };

  FlazerVoiceClient.prototype._startVadLoop = function () {
    var self = this;
    var analyser = this._vadAnalyser;
    if (!analyser) return;
    var freqData = new Uint8Array(analyser.frequencyBinCount);
    var timeData = new Uint8Array(analyser.fftSize);

    var SPEECH_THRESHOLD = 0.032;
    var BARGE_IN_THRESHOLD = 0.068;
    var SILENCE_HOLD_MS = 780;
    var MAX_UTTERANCE_MS = 25000;

    var tick = function () {
      if (!self.active || !self._vadAnalyser) return;
      analyser.getByteFrequencyData(freqData);
      analyser.getByteTimeDomainData(timeData);

      // Compute RMS amplitude
      var sumSq = 0;
      for (var i = 0; i < timeData.length; i++) {
        var norm = (timeData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      var rms = Math.sqrt(sumSq / timeData.length);

      // Compute 12 visualizer bars
      var bars = [];
      var step = Math.max(1, Math.floor(freqData.length / 12));
      for (var b = 0; b < 12; b++) {
        var v = freqData[Math.min(freqData.length - 1, b * step)] || 0;
        bars.push(Math.max(0.14, Math.min(1, v / 200)));
      }
      self.onLevel(bars, rms);

      var now = Date.now();

      // Barge-in detection while assistant is speaking
      if (self.state === 'speaking') {
        if (rms > BARGE_IN_THRESHOLD) {
          self._bargeInLoudFrames++;
          if (self._bargeInLoudFrames >= 4) {
            self._bargeInLoudFrames = 0;
            self.interrupt();
            self._speechActive = true;
            self._speechStartTs = now;
            self._lastLoudTs = now;
            self._beginUtteranceCapture();
          }
        } else {
          self._bargeInLoudFrames = 0;
        }
      } else if (self.state === 'listening') {
        if (rms > SPEECH_THRESHOLD) {
          self._lastLoudTs = now;
          if (!self._speechActive) {
            self._speechActive = true;
            self._speechStartTs = now;
            self._beginUtteranceCapture();
          }
        }
        if (self._speechActive) {
          var silenceMs = now - self._lastLoudTs;
          var totalMs = now - self._speechStartTs;
          if (silenceMs >= SILENCE_HOLD_MS || totalMs >= MAX_UTTERANCE_MS) {
            self._speechActive = false;
            self._finishUtteranceCapture();
          }
        }
      }

      self._vadRaf = requestAnimationFrame(tick);
    };

    this._vadRaf = requestAnimationFrame(tick);
  };

  /**
   * Отправка текстового сообщения в активную ConvAI-сессию.
   */
  FlazerVoiceClient.prototype.sendUserMessage = function (text) {
    if (!this.active || this.mode !== 'convai' || !this._ws || this._ws.readyState !== 1) {
      return false;
    }
    this.interruptConvAi();
    this._ws.send(JSON.stringify({ type: 'user_message', text: String(text || '') }));
    this._setState('thinking');
    return true;
  };

  /**
   * ElevenLabs Conversational AI WebSocket режим (с поддержкой выбора языка, голоса и скорости).
   */
  FlazerVoiceClient.prototype._startConvAiSession = async function (session, gen) {
    var self = this;
    var stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (!this._isCurrent(gen)) {
      releaseStream(stream);
      return;
    }
    this._vadStream = stream;

    var AC = global.AudioContext || global.webkitAudioContext;
    var ctx = new AC();
    this._convAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch (e) {}
    }
    if (!this._isCurrent(gen)) return; // stop() уже закрыл поток и контекст
    this._convNextPlayTime = ctx.currentTime;
    this._convSampleRate = 16000;
    this._convInterruptId = 0;
    this._convLastAudioId = 0;

    var ws = new WebSocket(session.signedUrl);
    this._ws = ws;
    // События старого сокета (после stop или нового запуска) игнорируются.
    var live = function () {
      return self._ws === ws && self._isCurrent(gen);
    };

    ws.onopen = function () {
      if (!live()) return;
      // Агент разрешает менять только язык и скорость (CODE_REVIEW M4): голос и приветствие задаёт сервер,
      // приветствие на выбранном языке агент берёт из своих языковых пресетов.
      var override = {
        agent: {},
        tts: {
          speed: Number(self.getSpeed() || session.speed || 0.95),
        },
      };
      if (session.lang === 'ru' || session.lang === 'en' || session.lang === 'tr') {
        override.agent.language = session.lang;
      }
      ws.send(
        JSON.stringify({
          type: 'conversation_initiation_client_data',
          conversation_config_override: override,
        })
      );

      self._setState('listening');
      var src = ctx.createMediaStreamSource(stream);
      var analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      src.connect(analyser);
      self._vadAnalyser = analyser;

      // Live visualizer bars in ConvAI mode
      var freqData = new Uint8Array(analyser.frequencyBinCount);
      var levelLoop = function () {
        if (!self.active || !self._vadAnalyser) return;
        analyser.getByteFrequencyData(freqData);
        var bars = [];
        var step = Math.max(1, Math.floor(freqData.length / 12));
        for (var b = 0; b < 12; b++) {
          var v = freqData[Math.min(freqData.length - 1, b * step)] || 0;
          bars.push(Math.max(0.14, Math.min(1, v / 200)));
        }
        self.onLevel(bars, 0);
        self._vadRaf = requestAnimationFrame(levelLoop);
      };
      self._vadRaf = requestAnimationFrame(levelLoop);

      // Zero-gain node prevents microphone echo from playing through speakers
      var silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      silentGain.connect(ctx.destination);
      captureMic(
        ctx,
        src,
        silentGain,
        live,
        function (node) {
          self._convProcessor = node;
        },
        function (input) {
          if (!self.active || !live() || ws.readyState !== 1) return;
          var pcm16 = downsampleFloatToPcm16(input, ctx.sampleRate, 16000);
          ws.send(JSON.stringify({ user_audio_chunk: uint8ToBase64(new Uint8Array(pcm16.buffer)) }));
        }
      );
    };

    ws.onmessage = async function (ev) {
      if (!live()) return;
      var msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (msg.type === 'conversation_initiation_metadata' && msg.conversation_initiation_metadata_event) {
        var fmt = String(msg.conversation_initiation_metadata_event.agent_output_audio_format || 'pcm_16000');
        var rateMatch = fmt.match(/pcm_(\d+)/i);
        if (rateMatch) {
          self._convSampleRate = Number(rateMatch[1]) || 16000;
        }
      } else if (msg.type === 'ping' && msg.ping_event) {
        ws.send(JSON.stringify({ type: 'pong', event_id: msg.ping_event.event_id }));
      } else if (msg.type === 'interruption') {
        // Всё аудио с event_id меньше этого — от прерванного ответа (логика официального SDK).
        var cut = Number(msg.interruption_event && msg.interruption_event.event_id);
        if (Number.isFinite(cut)) self._convInterruptId = Math.max(self._convInterruptId, cut);
        self.interrupt();
      } else if (msg.type === 'user_transcript' && msg.user_transcription_event?.user_transcript) {
        self.onUserTranscript(msg.user_transcription_event.user_transcript, self.getLang());
      } else if (msg.type === 'agent_response' && msg.agent_response_event?.agent_response) {
        self.onAgentResponse({
          reply: msg.agent_response_event.agent_response,
          emotion: 'warm',
          detectedLang: self.getLang(),
          sources: [],
        });
      } else if (msg.type === 'audio' && msg.audio_event?.audio_base_64) {
        var audioId = Number(msg.audio_event.event_id);
        if (Number.isFinite(audioId)) {
          if (audioId < self._convInterruptId) return; // хвост прерванного ответа (CODE_REVIEW M6)
          self._convLastAudioId = Math.max(self._convLastAudioId, audioId);
        }
        self._playConvPcmChunk(msg.audio_event.audio_base_64, self._convSampleRate);
      } else if (msg.type === 'client_tool_call' && msg.client_tool_call) {
        await self._handleConvClientTool(msg.client_tool_call);
      }
    };

    ws.onerror = function () {
      if (!live()) return;
      self.onError(self._t('connectionError'));
    };

    ws.onclose = function (ev) {
      if (!live()) return;
      if (ev && ev.code && ev.code !== 1000 && ev.code !== 1005 && ev.reason) {
        console.warn('Voice session closed:', ev.code, ev.reason);
        self.onError(self._t('sessionClosed'));
      }
      self.stop();
    };
  };

  FlazerVoiceClient.prototype._playConvPcmChunk = function (b64, sampleRate) {
    if (!this.active || !this._convAudioCtx || this._convAudioCtx.state === 'closed') return;
    if (this._convAudioCtx.state === 'suspended') {
      this._convAudioCtx.resume().catch(function () {});
    }
    this._setState('speaking');
    var bytes = base64ToUint8(b64);
    var int16 = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
    var buf = this._convAudioCtx.createBuffer(1, int16.length, sampleRate || 16000);
    var ch = buf.getChannelData(0);
    for (var i = 0; i < int16.length; i++) ch[i] = int16[i] / 32768;

    var src = this._convAudioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(this._convAudioCtx.destination);
    var startAt = Math.max(this._convAudioCtx.currentTime, this._convNextPlayTime);
    src.start(startAt);
    this._convNextPlayTime = startAt + buf.duration;
    this._convPlayQueue.push(src);
    var self = this;
    src.onended = function () {
      var idx = self._convPlayQueue.indexOf(src);
      if (idx !== -1) self._convPlayQueue.splice(idx, 1);
      if (self._convPlayQueue.length === 0 && self.active) {
        self._setState('listening');
      }
    };
  };

  FlazerVoiceClient.prototype._handleConvClientTool = async function (call) {
    var resultPayload = { ok: false };
    try {
      var params = call.parameters || {};
      if (call.tool_name === 'search_catalog') {
        var r1 = await fetch(
          this.apiBase +
            '/api/catalog/search?q=' +
            encodeURIComponent(params.query || '') +
            '&lang=' +
            encodeURIComponent(params.lang || this.getLang())
        );
        resultPayload = await r1.json();
      } else if (call.tool_name === 'get_company_contacts') {
        var r2 = await fetch(
          this.apiBase + '/api/catalog/search?intent=contacts&lang=' + encodeURIComponent(params.lang || this.getLang())
        );
        resultPayload = await r2.json();
      } else if (call.tool_name === 'open_page') {
        var r0 = await fetch(this.apiBase + '/api/resolve-page?url=' + encodeURIComponent(params.url || ''));
        resultPayload = await r0.json();
        if (resultPayload.ok && this.onNavigate) {
          var navUrl = resultPayload.url;
          var nav = this.onNavigate;
          setTimeout(function () { nav({ type: 'open_page', url: navUrl, title: resultPayload.title }); }, 1200);
        } else if (!resultPayload.ok) {
          resultPayload = { ok: false, error: 'Unknown page: use an exact URL from the website knowledge base' };
        }
      } else if (call.tool_name === 'submit_order_lead') {
        var leadBody = Object.assign({}, params, { leadToken: this.getLeadToken() || this._sessionLeadToken || '' });
        delete leadBody.transcript;
        var r3 = await fetch(this.apiBase + '/api/leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(leadBody),
        });
        resultPayload = await r3.json();
      }
    } catch (err) {
      resultPayload = { error: err.message };
    }
    if (this._ws && this._ws.readyState === 1) {
      this._ws.send(
        JSON.stringify({
          type: 'client_tool_result',
          tool_call_id: call.tool_call_id,
          result: JSON.stringify(resultPayload),
          is_error: Boolean(resultPayload.error),
        })
      );
    }
  };

  FlazerVoiceClient.prototype.stop = function () {
    this.active = false;
    this._sessionGen++;
    this._speechActive = false;
    this.interrupt();

    if (this._vadRaf) {
      cancelAnimationFrame(this._vadRaf);
      this._vadRaf = null;
    }
    if (this._mediaRecorder && this._mediaRecorder.state !== 'inactive') {
      try {
        this._mediaRecorder.stop();
      } catch (e) {}
    }
    this._mediaRecorder = null;

    if (this._ws) {
      var oldWs = this._ws;
      this._ws = null; // сначала отвязываем: обработчики старого сокета больше ничего не делают
      try {
        oldWs.close();
      } catch (e) {}
    }
    if (this._convProcessor) {
      try {
        this._convProcessor.disconnect();
      } catch (e) {}
      this._convProcessor = null;
    }
    if (this._convAudioCtx) {
      try {
        this._convAudioCtx.close();
      } catch (e) {}
      this._convAudioCtx = null;
    }
    if (this._vadAudioCtx) {
      try {
        this._vadAudioCtx.close();
      } catch (e) {}
      this._vadAudioCtx = null;
    }
    releaseStream(this._vadStream);
    this._vadStream = null;
    this._vadAnalyser = null;
    this._setState('idle');
  };

  global.FlazerVoiceClient = FlazerVoiceClient;
})(window);
