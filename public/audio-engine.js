(function (global) {
  'use strict';

  var SOUND_KEY = 'ai_widget_sound_muted_v1';
  var TTS_AUTO_KEY = 'ai_widget_tts_auto_v1';

  function readFlag(key, fallback) {
    try {
      var val = localStorage.getItem(key);
      if (val === null) return fallback;
      return val === '1';
    } catch (e) {
      return fallback;
    }
  }

  function writeFlag(key, val) {
    try {
      localStorage.setItem(key, val ? '1' : '0');
    } catch (e) {
      // ignore storage restrictions
    }
  }

  function SoundFX(options) {
    options = options || {};
    this.enabled = options.enabled !== false;
    this.muted = readFlag(SOUND_KEY, false);
    this.ctx = null;
  }

  SoundFX.prototype._ensureCtx = function () {
    if (!this.enabled || this.muted) return null;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
    return this.ctx;
  };

  SoundFX.prototype.unlock = function () {
    if (!this.enabled) return;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch (e) {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(function () {});
    }
  };

  SoundFX.prototype.isMuted = function () {
    return !this.enabled || this.muted;
  };

  SoundFX.prototype.setMuted = function (muted) {
    this.muted = Boolean(muted);
    writeFlag(SOUND_KEY, this.muted);
  };

  SoundFX.prototype.toggleMute = function () {
    this.setMuted(!this.muted);
    if (!this.muted) this.playSend();
    return this.muted;
  };

  SoundFX.prototype._tone = function (freq, startOffset, duration, gainPeak, type, freqEnd) {
    var ctx = this._ensureCtx();
    if (!ctx) return;
    var now = ctx.currentTime + (startOffset || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak || 0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  };

  SoundFX.prototype.playSend = function () {
    this._tone(480, 0, 0.09, 0.05, 'sine', 660);
  };

  SoundFX.prototype.playReceive = function () {
    this._tone(523.25, 0, 0.14, 0.055, 'sine');
    this._tone(659.25, 0.09, 0.18, 0.055, 'sine');
  };

  SoundFX.prototype.playRecStart = function () {
    this._tone(587.33, 0, 0.08, 0.055, 'triangle', 783.99);
  };

  SoundFX.prototype.playRecStop = function () {
    this._tone(659.25, 0, 0.09, 0.05, 'triangle', 493.88);
  };

  SoundFX.prototype.playError = function () {
    this._tone(280, 0, 0.14, 0.055, 'triangle', 210);
  };

  function pickSupportedMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    var candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/ogg;codecs=opus',
      'audio/ogg',
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onloadend = function () {
        var result = String(reader.result || '');
        var idx = result.indexOf(',');
        resolve(idx !== -1 ? result.slice(idx + 1) : result);
      };
      reader.onerror = function () {
        reject(new Error('Failed to encode audio'));
      };
      reader.readAsDataURL(blob);
    });
  }

  function VoiceRecorder(options) {
    options = options || {};
    this.maxSeconds = options.maxSeconds || 60;
    this.onLevel = options.onLevel || null;
    this.onTick = options.onTick || null;
    this.onAutoStop = options.onAutoStop || null;

    this.mediaRecorder = null;
    this.stream = null;
    this.chunks = [];
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.tickId = null;
    this.startedAt = 0;
    this.recording = false;
    this.mimeType = '';
    this._cancelFlag = false;
    this._stopResolver = null;
  }

  VoiceRecorder.isMediaSupported = function () {
    return Boolean(
      navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === 'function' &&
        typeof MediaRecorder !== 'undefined'
    );
  };

  VoiceRecorder.isSpeechApiSupported = function () {
    return Boolean(global.SpeechRecognition || global.webkitSpeechRecognition);
  };

  VoiceRecorder.prototype._cleanup = function () {
    this.recording = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.tickId) {
      clearInterval(this.tickId);
      this.tickId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(function (t) {
        try {
          t.stop();
        } catch (e) {}
      });
      this.stream = null;
    }
    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch (e) {}
      this.audioCtx = null;
    }
    this.analyser = null;
    this.mediaRecorder = null;
  };

  VoiceRecorder.prototype._startMeter = function (stream) {
    if (!this.onLevel) return;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      this.audioCtx = new AC();
      var source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      this.analyser.smoothingTimeConstant = 0.72;
      source.connect(this.analyser);
      var bins = new Uint8Array(this.analyser.frequencyBinCount);
      var self = this;

      var loop = function () {
        if (!self.recording || !self.analyser) return;
        self.analyser.getByteFrequencyData(bins);
        var bars = [];
        var barCount = 12;
        var step = Math.max(1, Math.floor(bins.length / barCount));
        for (var i = 0; i < barCount; i++) {
          var val = bins[Math.min(bins.length - 1, i * step)] || 0;
          bars.push(Math.max(0.12, Math.min(1, val / 210)));
        }
        self.onLevel(bars);
        self.rafId = requestAnimationFrame(loop);
      };
      this.rafId = requestAnimationFrame(loop);
    } catch (e) {
      // meter is purely visual
    }
  };

  VoiceRecorder.prototype.start = async function () {
    if (this.recording) return;
    if (global.isSecureContext === false) {
      var errSec = new Error('HTTPS required for microphone');
      errSec.code = 'INSECURE_CONTEXT';
      throw errSec;
    }
    if (!VoiceRecorder.isMediaSupported()) {
      var errUnsup = new Error('MediaRecorder not supported');
      errUnsup.code = 'UNSUPPORTED';
      throw errUnsup;
    }

    var stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (e) {
      var errPerm = new Error(e && e.message ? e.message : 'Microphone access denied');
      errPerm.code = 'PERMISSION_DENIED';
      throw errPerm;
    }

    this.stream = stream;
    this.chunks = [];
    this._cancelFlag = false;
    this.mimeType = pickSupportedMime();

    var opts = this.mimeType ? { mimeType: this.mimeType } : undefined;
    var mr = new MediaRecorder(stream, opts);
    this.mediaRecorder = mr;
    if (!this.mimeType && mr.mimeType) {
      this.mimeType = mr.mimeType;
    }

    var self = this;
    mr.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) {
        self.chunks.push(ev.data);
      }
    };
    mr.onstop = function () {
      var cancelled = self._cancelFlag;
      var durationSec = Math.max(0.1, (Date.now() - self.startedAt) / 1000);
      var mime = self.mimeType || 'audio/webm';
      var blob = cancelled ? null : new Blob(self.chunks, { type: mime });
      var resolve = self._stopResolver;
      self._stopResolver = null;
      self.chunks = [];
      self._cleanup();
      if (resolve) {
        resolve(cancelled ? null : { blob: blob, mimeType: mime, durationSec: durationSec });
      }
    };

    this.startedAt = Date.now();
    this.recording = true;
    mr.start(200);
    this._startMeter(stream);

    if (this.onTick) this.onTick(0, this.maxSeconds);
    this.tickId = setInterval(function () {
      var elapsed = Math.floor((Date.now() - self.startedAt) / 1000);
      if (self.onTick) self.onTick(elapsed, self.maxSeconds);
      if (elapsed >= self.maxSeconds && self.recording) {
        if (self.onAutoStop) {
          self.onAutoStop();
        } else {
          self.stop();
        }
      }
    }, 300);
  };

  VoiceRecorder.prototype.stop = function () {
    var self = this;
    if (!this.recording || !this.mediaRecorder) return Promise.resolve(null);
    return new Promise(function (resolve) {
      self._cancelFlag = false;
      self._stopResolver = resolve;
      try {
        if (self.mediaRecorder.state !== 'inactive') {
          self.mediaRecorder.stop();
        } else {
          self._cleanup();
          resolve(null);
        }
      } catch (e) {
        self._cleanup();
        resolve(null);
      }
    });
  };

  VoiceRecorder.prototype.cancel = function () {
    if (!this.recording || !this.mediaRecorder) {
      this._cleanup();
      return;
    }
    this._cancelFlag = true;
    this._stopResolver = null;
    try {
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      } else {
        this._cleanup();
      }
    } catch (e) {
      this._cleanup();
    }
  };

  function recognizeWithBrowserSpeech(lang) {
    return new Promise(function (resolve, reject) {
      var SR = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!SR) {
        reject(new Error('Web Speech API is not supported'));
        return;
      }
      var map = { ru: 'ru-RU', az: 'az-AZ', en: 'en-US', tr: 'tr-TR' };
      var rec = new SR();
      rec.lang = map[lang] || 'ru-RU';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      var done = false;
      rec.onresult = function (e) {
        done = true;
        var transcript = e.results && e.results[0] && e.results[0][0] ? e.results[0][0].transcript : '';
        resolve({ text: String(transcript || '').trim(), engine: 'web-speech' });
      };
      rec.onerror = function (e) {
        if (done) return;
        done = true;
        reject(new Error(e && e.error ? e.error : 'speech_error'));
      };
      rec.onend = function () {
        if (!done) {
          done = true;
          resolve({ text: '', engine: 'web-speech' });
        }
      };
      try {
        rec.start();
      } catch (err) {
        reject(err);
      }
    });
  }

  function stripMarkdownForSpeech(md) {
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

  function splitSpeechChunks(text, maxLen) {
    maxLen = maxLen || 220;
    if (text.length <= maxLen) return [text];
    var parts = text.match(/[^.!?…\n]+[.!?…\n]*/g) || [text];
    var chunks = [];
    var current = '';
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i].trim();
      if (!seg) continue;
      if ((current + ' ' + seg).trim().length <= maxLen) {
        current = (current + ' ' + seg).trim();
      } else {
        if (current) chunks.push(current);
        current = seg.length > maxLen ? seg.slice(0, maxLen) : seg;
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  function SpeechTTS(options) {
    options = options || {};
    this.enabled = options.enabled !== false;
    this.useServer = Boolean(options.useServer);
    this.serverUrl = options.serverUrl || '/api/tts';
    this.credentials = options.credentials || 'same-origin';
    this.autoRead = readFlag(TTS_AUTO_KEY, false);
    this.speakingId = null;
    this.voices = [];
    this._onStopCallback = null;
    this._audio = null;
    this._abort = null;
    this._blobCache = new Map();

    var self = this;
    if (this._hasBrowserSpeech()) {
      var loadVoices = function () {
        try {
          self.voices = global.speechSynthesis.getVoices() || [];
        } catch (e) {
          self.voices = [];
        }
      };
      loadVoices();
      if (typeof global.speechSynthesis.addEventListener === 'function') {
        global.speechSynthesis.addEventListener('voiceschanged', loadVoices);
      }
    }
  }

  SpeechTTS.prototype._hasBrowserSpeech = function () {
    return typeof global.speechSynthesis !== 'undefined' && typeof global.SpeechSynthesisUtterance !== 'undefined';
  };

  SpeechTTS.prototype.isSupported = function () {
    return this.enabled && (this.useServer || this._hasBrowserSpeech());
  };

  SpeechTTS.prototype.isAutoRead = function () {
    return this.isSupported() && this.autoRead;
  };

  SpeechTTS.prototype.setAutoRead = function (val) {
    this.autoRead = Boolean(val);
    writeFlag(TTS_AUTO_KEY, this.autoRead);
    if (!this.autoRead) this.stop();
  };

  SpeechTTS.prototype.toggleAutoRead = function () {
    this.setAutoRead(!this.autoRead);
    return this.autoRead;
  };

  SpeechTTS.prototype._pickVoice = function (lang) {
    if (!this.voices.length && this._hasBrowserSpeech()) {
      this.voices = global.speechSynthesis.getVoices() || [];
    }
    var prefs = {
      ru: ['ru-ru', 'ru'],
      az: ['az-az', 'az', 'tr-tr', 'tr'],
      tr: ['tr-tr', 'tr'],
      en: ['en-us', 'en-gb', 'en'],
    };
    var targets = prefs[lang] || ['en-us', 'en'];
    for (var t = 0; t < targets.length; t++) {
      var prefix = targets[t];
      for (var i = 0; i < this.voices.length; i++) {
        var vLang = String(this.voices[i].lang || '').toLowerCase();
        if (vLang === prefix || vLang.indexOf(prefix + '-') === 0) {
          return this.voices[i];
        }
      }
    }
    return null;
  };

  SpeechTTS.prototype._cachePut = function (key, url) {
    this._blobCache.set(key, url);
    if (this._blobCache.size > 20) {
      var oldest = this._blobCache.keys().next().value;
      var oldUrl = this._blobCache.get(oldest);
      this._blobCache.delete(oldest);
      if (oldUrl && global.URL && global.URL.revokeObjectURL) {
        try { global.URL.revokeObjectURL(oldUrl); } catch (e) {}
      }
    }
  };

  SpeechTTS.prototype.stop = function () {
    if (this._abort) {
      try { this._abort.abort(); } catch (e) {}
      this._abort = null;
    }
    if (this._audio) {
      try {
        this._audio.onended = null;
        this._audio.onerror = null;
        this._audio.pause();
        this._audio.currentTime = 0;
      } catch (e) {}
      this._audio = null;
    }
    if (this._hasBrowserSpeech()) {
      try {
        global.speechSynthesis.cancel();
      } catch (e) {}
    }
    this.speakingId = null;
    if (this._onStopCallback) {
      var cb = this._onStopCallback;
      this._onStopCallback = null;
      cb();
    }
  };

  SpeechTTS.prototype._finish = function (id) {
    if (this.speakingId !== id) return;
    this.speakingId = null;
    this._audio = null;
    var cb = this._onStopCallback;
    this._onStopCallback = null;
    if (cb) cb();
  };

  SpeechTTS.prototype._playObjectUrl = function (objectUrl, id, opts) {
    if (this.speakingId !== id) return;
    var self = this;
    var audio = new global.Audio(objectUrl);
    this._audio = audio;
    audio.onended = function () { self._finish(id); };
    audio.onerror = function () { self._finish(id); };
    if (opts.onStart) opts.onStart();
    var p = audio.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function () { self._finish(id); });
    }
  };

  SpeechTTS.prototype._speakBrowser = function (clean, lang, id, opts) {
    if (this.speakingId !== id) return false;
    if (!this._hasBrowserSpeech()) {
      this._finish(id);
      return false;
    }
    var chunks = splitSpeechChunks(clean, 220);
    var voice = this._pickVoice(lang);
    var langMap = { ru: 'ru-RU', az: 'az-AZ', en: 'en-US', tr: 'tr-TR' };
    var self = this;

    if (opts.onStart) opts.onStart();

    var idx = 0;
    var speakNext = function () {
      if (self.speakingId !== id) return;
      if (idx >= chunks.length) {
        self._finish(id);
        return;
      }
      var utt = new global.SpeechSynthesisUtterance(chunks[idx++]);
      utt.lang = (voice && voice.lang) || langMap[lang] || 'ru-RU';
      if (voice) utt.voice = voice;
      utt.rate = 1.02;
      utt.onend = speakNext;
      utt.onerror = function () { self._finish(id); };
      try {
        global.speechSynthesis.speak(utt);
      } catch (e) {
        self.stop();
      }
    };
    speakNext();
    return true;
  };

  SpeechTTS.prototype.speak = function (text, lang, opts) {
    opts = opts || {};
    if (!this.isSupported()) {
      if (opts.onEnd) opts.onEnd();
      return false;
    }
    var clean = stripMarkdownForSpeech(text);
    if (!clean) {
      if (opts.onEnd) opts.onEnd();
      return false;
    }

    this.stop();
    var id = opts.id || String(Date.now()) + '_' + Math.random().toString(36).slice(2, 6);
    this.speakingId = id;
    this._onStopCallback = opts.onEnd || null;

    var self = this;
    if (this.useServer && this.serverUrl) {
      var cacheKey = (lang || 'auto') + '|' + clean;
      var cachedUrl = this._blobCache.get(cacheKey);
      if (cachedUrl) {
        this._playObjectUrl(cachedUrl, id, opts);
        return true;
      }

      if (opts.onLoading) opts.onLoading();
      else if (opts.onStart) opts.onStart();

      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      this._abort = ctrl;

      fetch(this.serverUrl, {
        method: 'POST',
        credentials: this.credentials,
        headers: { 'Content-Type': 'application/json', Accept: 'audio/wav' },
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ text: clean.slice(0, 2500), lang: lang || 'auto' }),
      })
        .then(function (res) {
          var ct = String(res.headers.get('content-type') || '').toLowerCase();
          if (!res.ok || ct.indexOf('audio/') === -1) {
            throw new Error('Neural TTS unavailable');
          }
          return res.blob();
        })
        .then(function (blob) {
          self._abort = null;
          if (self.speakingId !== id) return;
          var url = global.URL.createObjectURL(blob);
          self._cachePut(cacheKey, url);
          self._playObjectUrl(url, id, opts);
        })
        .catch(function (err) {
          self._abort = null;
          if (self.speakingId !== id) return;
          if (err && err.name === 'AbortError') {
            self._finish(id);
            return;
          }
          // Seamless fallback to browser SpeechSynthesis if neural TTS node is offline
          self._speakBrowser(clean, lang, id, opts);
        });
      return true;
    }

    return this._speakBrowser(clean, lang, id, opts);
  };

  global.AIWidgetAudio = {
    SoundFX: SoundFX,
    VoiceRecorder: VoiceRecorder,
    SpeechTTS: SpeechTTS,
    blobToBase64: blobToBase64,
    stripMarkdownForSpeech: stripMarkdownForSpeech,
    recognizeWithBrowserSpeech: recognizeWithBrowserSpeech,
  };
})(window);
