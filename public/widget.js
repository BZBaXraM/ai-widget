(() => {
  if (window.__aiWidgetLoaded || window.__flazerAssistantLoaded) return;
  if (window.AI_WIDGET_DISABLED || window.FLAZER_AI_DISABLED) return;

  const scriptEl = document.currentScript;

  // Показ до публикации: <script … data-preview="ai"> — кнопка видна только тем, кто открыл сайт по ссылке ?ai=1
  // (браузер это запомнит; ?ai=0 — снова скрыть). Остальные посетители виджета не видят.
  const previewKey = scriptEl && scriptEl.getAttribute('data-preview');
  if (previewKey) {
    let enabled = false;
    try {
      const flag = new URLSearchParams(window.location.search).get(previewKey);
      if (flag !== null) localStorage.setItem('ai_widget_preview', flag === '1' ? '1' : '0');
      enabled = flag !== null ? flag === '1' : localStorage.getItem('ai_widget_preview') === '1';
    } catch {}
    if (!enabled) return;
  }
  window.__aiWidgetLoaded = true;
  window.__flazerAssistantLoaded = true;

  // Состояние окна живёт в этой вкладке: при переходе на другую страницу сайта чат остаётся открытым.
  const OPEN_KEY = 'ai_widget_open';
  const EXPANDED_KEY = 'ai_widget_expanded';
  function readFlag(key) {
    try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
  }
  function writeFlag(key, on) {
    try { sessionStorage.setItem(key, on ? '1' : '0'); } catch { /* хранилище недоступно */ }
  }
  const userCfg = window.AI_WIDGET_CONFIG || window.FLAZER_AI_CONFIG || {};
  const baseUrl = (
    userCfg.baseUrl ||
    (scriptEl && scriptEl.getAttribute('data-base-url')) ||
    (scriptEl ? new URL('.', scriptEl.src).href : 'http://127.0.0.1:3030')
  ).replace(/\/$/, '');

  function readAttr(name) {
    return scriptEl ? scriptEl.getAttribute(name) : null;
  }

  function detectLang() {
    const forced = userCfg.lang || readAttr('data-lang');
    if (forced && /^(az|ru|en|tr)$/i.test(forced)) return forced.toLowerCase();
    const htmlLang = (document.documentElement.getAttribute('lang') || '').slice(0, 2).toLowerCase();
    if (/^(az|ru|en|tr)$/.test(htmlLang)) return htmlLang;
    const m = (window.location.pathname || '').match(/^\/(ru|en|tr|az)(?:\/|$)/i);
    if (m) return m[1].toLowerCase();
    const nav = (navigator.language || '').slice(0, 2).toLowerCase();
    if (/^(az|ru|en|tr)$/.test(nav)) return nav;
    return 'ru';
  }

  function safeColor(val, fallback) {
    const s = String(val || '').trim();
    return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ? s : fallback;
  }

  function mount() {
    if (!document.body || document.getElementById('ai-widget-host')) return;

    const lang = detectLang();
    const initAccent = safeColor(userCfg.accentColor || readAttr('data-accent'), '#FFDD00');
    const initDark = safeColor(userCfg.darkColor || readAttr('data-dark'), '#1B1E23');
    const initTitle = userCfg.title || readAttr('data-title') || 'Flazer Products';
    const initPosition = (userCfg.position || readAttr('data-position') || 'right').toLowerCase() === 'left' ? 'left' : 'right';
    const initGreeting = userCfg.greeting || readAttr('data-greeting') || '';
    const voiceAttr = userCfg.voice ?? readAttr('data-voice');
    const soundAttr = userCfg.sound ?? readAttr('data-sound');

    const params = new URLSearchParams({ embed: '1', lang, parent: window.location.origin });
    if (voiceAttr !== null && voiceAttr !== undefined) params.set('voice', String(voiceAttr));
    if (soundAttr !== null && soundAttr !== undefined) params.set('sound', String(soundAttr));
    if (userCfg.accentColor || readAttr('data-accent')) params.set('accent', initAccent);
    if (userCfg.darkColor || readAttr('data-dark')) params.set('dark', initDark);
    if (userCfg.title || readAttr('data-title')) params.set('title', initTitle);

    const assistantOrigin = new URL(baseUrl, window.location.href).origin;

    // Копия сайта на другом домене: data-site-origin="https://flazer.az" — страницы этого сайта открываются
    // на текущем домене по тому же пути. На самом flazer.az атрибут не нужен.
    const siteOrigin = userCfg.siteOrigin || readAttr('data-site-origin');
    if (siteOrigin) params.set('site', siteOrigin); // чат узнаёт по нему ссылки на страницы сайта
    function iframeUrl() {
      params.set('expanded', readFlag(EXPANDED_KEY) ? '1' : '0');
      return `${baseUrl}/?${params.toString()}`;
    }
    function toCurrentSite(rawUrl) {
      try {
        const u = new URL(rawUrl, window.location.href);
        const strip = (h) => h.replace(/^www\./i, '').toLowerCase();
        if (!siteOrigin || !/^https?:$/.test(u.protocol) || strip(u.host) !== strip(new URL(siteOrigin).host)) return rawUrl;
        return window.location.origin + u.pathname + u.search + u.hash;
      } catch {
        return rawUrl;
      }
    }

    // «Открыть раздел»: только http(s)-страницы этого же сайта (www. не учитывается) или доменов из allowedHosts.
    function isAllowedNavigation(rawUrl) {
      try {
        const u = new URL(rawUrl, window.location.href);
        if (!/^https?:$/.test(u.protocol)) return false;
        const strip = (h) => h.replace(/^www\./i, '').toLowerCase();
        const allowed = [window.location.hostname, ...(Array.isArray(userCfg.allowedHosts) ? userCfg.allowedHosts : [])].map(strip);
        return allowed.includes(strip(u.hostname));
      } catch {
        return false;
      }
    }

    const host = document.createElement('div');
    host.id = 'ai-widget-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const ICON_CHAT =
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 10h.01M12 10h.01M16 10h.01"/></svg>';
    const ICON_CLOSE =
      '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          --aw-accent: ${initAccent};
          --aw-dark: ${initDark};
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        }
        * { box-sizing: border-box; }
        .fab {
          position: fixed;
          ${initPosition}: 22px;
          bottom: 22px;
          z-index: 2147483000;
          height: 54px;
          min-width: 54px;
          padding: 0 18px 0 14px;
          border-radius: 999px;
          border: 2px solid var(--aw-accent);
          background: var(--aw-dark);
          color: #FFFFFF;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          font: 700 14px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          cursor: pointer;
          box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
          transition: transform 0.18s ease, box-shadow 0.18s ease, background 0.18s ease;
        }
        .fab:hover {
          transform: translateY(-2px);
          box-shadow: 0 14px 34px rgba(0, 0, 0, 0.32);
        }
        .fab:focus-visible { outline: 3px solid var(--aw-accent); outline-offset: 2px; }
        .fab.is-open { width: 54px; padding: 0; }
        .fab.is-open .lbl { display: none; }
        .ico { color: var(--aw-accent); display: inline-flex; align-items: center; justify-content: center; }
        .lbl { white-space: nowrap; }
        .unread {
          position: absolute;
          top: -5px;
          right: -4px;
          min-width: 20px;
          height: 20px;
          padding: 0 5px;
          border-radius: 999px;
          background: #EF4444;
          color: #FFFFFF;
          font-size: 11px;
          font-weight: 800;
          display: none;
          align-items: center;
          justify-content: center;
          box-shadow: 0 2px 8px rgba(239, 68, 68, 0.45);
        }
        .unread.show { display: inline-flex; }

        .greeting {
          position: fixed;
          ${initPosition}: 22px;
          bottom: 86px;
          z-index: 2147482999;
          max-width: 260px;
          padding: 10px 30px 10px 13px;
          border-radius: 13px;
          background: #FFFFFF;
          color: #111827;
          border: 1px solid #E5E7EB;
          box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
          font-size: 13px;
          line-height: 1.4;
          cursor: pointer;
          display: none;
          animation: awFadeUp 0.22s ease;
        }
        .greeting.show { display: block; }
        .greeting-x {
          position: absolute;
          top: 6px;
          right: 7px;
          width: 20px;
          height: 20px;
          border: none;
          background: transparent;
          color: #6B7280;
          font-size: 15px;
          line-height: 1;
          cursor: pointer;
          border-radius: 50%;
        }
        .greeting-x:hover { background: #F3F4F6; color: #111827; }

        .panel {
          position: fixed;
          ${initPosition}: 22px;
          bottom: 88px;
          z-index: 2147483000;
          width: min(408px, calc(100vw - 28px));
          height: min(610px, calc(100dvh - 112px));
          border-radius: 18px;
          overflow: hidden;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.28);
          border: 1px solid rgba(0, 0, 0, 0.1);
          background: #F7F6F2;
          display: none;
          transition: width 0.2s ease, height 0.2s ease;
        }
        .panel.open { display: block; animation: awFadeUp 0.18s ease; }
        .panel.open.restored { animation: none; transition: none; }
        .panel.expanded {
          width: min(560px, calc(100vw - 36px));
          height: min(760px, calc(100dvh - 110px));
        }
        iframe {
          width: 100%;
          height: 100%;
          border: none;
          display: block;
        }
        @keyframes awFadeUp {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @media (max-width: 520px) {
          .fab { ${initPosition}: 14px; bottom: 14px; height: 50px; min-width: 50px; padding: 0 14px 0 12px; }
          .fab.is-open { width: 50px; padding: 0; }
          .greeting { ${initPosition}: 14px; bottom: 74px; }
          .panel, .panel.expanded {
            right: 0; bottom: 0; left: 0; top: 0;
            width: 100vw; height: 100dvh;
            border-radius: 0; border: none;
            z-index: 2147483010;
          }
        }
      </style>
      <div class="greeting" id="greeting">
        <span id="greetingText"></span>
        <button type="button" class="greeting-x" id="greetingClose" aria-label="Close">×</button>
      </div>
      <div class="panel" id="panel">
        <iframe
          id="frame"
          title="${initTitle.replace(/"/g, '&quot;')}"
          allow="microphone; autoplay; clipboard-write"
        ></iframe>
      </div>
      <button type="button" class="fab" id="fab" aria-expanded="false" aria-label="${initTitle.replace(/"/g, '&quot;')}">
        <span class="ico" id="ico" aria-hidden="true">${ICON_CHAT}</span>
        <span class="lbl" id="lbl"></span>
        <span class="unread" id="unread">0</span>
      </button>
    `;

    document.body.appendChild(host);
    const fab = shadow.getElementById('fab');
    const ico = shadow.getElementById('ico');
    const lbl = shadow.getElementById('lbl');
    const unreadEl = shadow.getElementById('unread');
    const panel = shadow.getElementById('panel');
    const frame = shadow.getElementById('frame');
    const greetingEl = shadow.getElementById('greeting');
    const greetingText = shadow.getElementById('greetingText');
    const greetingClose = shadow.getElementById('greetingClose');

    lbl.textContent = initTitle;

    let frameLoaded = false;
    let isOpen = false;
    let unreadCount = 0;

    function updateUnread(n) {
      unreadCount = Math.max(0, n);
      unreadEl.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
      unreadEl.classList.toggle('show', unreadCount > 0 && !isOpen);
    }

    function showGreeting(text) {
      if (!text || isOpen) return;
      try {
        if (sessionStorage.getItem('ai_widget_greeting_dismissed') === '1') return;
      } catch {}
      greetingText.textContent = text;
      setTimeout(() => {
        if (!isOpen) greetingEl.classList.add('show');
      }, 2500);
    }

    function setOpen(open) {
      isOpen = Boolean(open);
      writeFlag(OPEN_KEY, isOpen);
      panel.classList.remove('restored');
      if (isOpen && !frameLoaded) {
        frame.src = iframeUrl();
        frameLoaded = true;
      }
      if (isOpen) {
        greetingEl.classList.remove('show');
        updateUnread(0);
      }
      panel.classList.toggle('open', isOpen);
      fab.classList.toggle('is-open', isOpen);
      fab.setAttribute('aria-expanded', String(isOpen));
      ico.innerHTML = isOpen ? ICON_CLOSE : ICON_CHAT;

      if (frameLoaded && frame.contentWindow) {
        try {
          frame.contentWindow.postMessage({ type: 'ai-widget:visibility', open: isOpen }, assistantOrigin);
        } catch {}
      }
    }

    // Чат был открыт на прошлой странице — сразу показываем его снова, без анимации.
    // Сам диалог iframe восстанавливает из своего sessionStorage.
    function restoreWindow() {
      panel.classList.toggle('expanded', readFlag(EXPANDED_KEY));
      setOpen(readFlag(OPEN_KEY));
      panel.classList.toggle('restored', isOpen);
    }
    restoreWindow();

    // Кнопка «Назад» может вернуть страницу из памяти браузера: окно и диалог там старые — обновляем.
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      if (frameLoaded) frame.src = iframeUrl();
      restoreWindow();
    });

    // Fetch public branding config so FAB matches server white-label settings automatically
    fetch(`${baseUrl}/api/config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((remote) => {
        if (!remote) return;
        if (!userCfg.title && !readAttr('data-title') && remote.brandName) {
          lbl.textContent = remote.brandName;
          fab.setAttribute('aria-label', remote.brandName);
          frame.title = remote.brandName;
        }
        if (!userCfg.accentColor && !readAttr('data-accent') && remote.accentColor) {
          host.style.setProperty('--aw-accent', safeColor(remote.accentColor, initAccent));
        }
        if (!userCfg.darkColor && !readAttr('data-dark') && remote.darkColor) {
          host.style.setProperty('--aw-dark', safeColor(remote.darkColor, initDark));
        }
        if (!initGreeting && remote.greeting) {
          showGreeting(remote.greeting);
        }
      })
      .catch(() => {});

    if (initGreeting) showGreeting(initGreeting);

    fab.addEventListener('click', () => setOpen(!isOpen));
    greetingEl.addEventListener('click', (e) => {
      if (e.target === greetingClose) return;
      setOpen(true);
    });
    greetingClose.addEventListener('click', (e) => {
      e.stopPropagation();
      greetingEl.classList.remove('show');
      try {
        sessionStorage.setItem('ai_widget_greeting_dismissed', '1');
      } catch {}
    });

    window.addEventListener('message', (e) => {
      // Принимаем сообщения только от нашего iframe (CODE_REVIEW L4).
      if (e.origin !== assistantOrigin || e.source !== frame.contentWindow) return;
      const data = e.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'ai-widget:navigate') {
        const url = toCurrentSite(data.url);
        if (!isAllowedNavigation(url)) return;
        // На телефоне чат занимает весь экран и закрыл бы открытую страницу — там сворачиваем его в кнопку.
        setOpen(!window.matchMedia('(max-width: 520px)').matches);
        const target = new URL(url, window.location.href);
        if (target.href === window.location.href) return;
        window.location.assign(target.href);
        return;
      }
      if (data.type === 'ai-widget:close' || data.type === 'flazer-ai-close') {
        setOpen(false);
      } else if (data.type === 'ai-widget:expand') {
        panel.classList.remove('restored');
        panel.classList.toggle('expanded', Boolean(data.expanded));
        writeFlag(EXPANDED_KEY, Boolean(data.expanded));
      } else if (data.type === 'ai-widget:unread' && !isOpen) {
        updateUnread(unreadCount + 1);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen) setOpen(false);
    });
  }

  // Кнопка появляется, как только готова разметка страницы. Событие load не ждём: одна зависшая картинка
  // или карта на странице — и чата не было бы. Сам чат (iframe) грузится только при открытии.
  function start() {
    if (readFlag(OPEN_KEY)) mount();
    else if ('requestIdleCallback' in window) window.requestIdleCallback(mount, { timeout: 1000 });
    else setTimeout(mount, 200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
