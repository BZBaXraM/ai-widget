// «Открыть раздел» на сайте (public/widget.js): переход только в пределах сайта;
// data-site-origin переводит ссылки исходного сайта на копию на другом домене.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const SRC = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/widget.js'), 'utf8');

/** Загружает виджет на странице pageUrl и возвращает адрес, на который он перешёл по сообщению navigate (или null). */
function navigate(pageUrl, siteOrigin, targetUrl, opts) {
  return loadWidget(pageUrl, siteOrigin, targetUrl, opts).assigned;
}

/** saved — sessionStorage вкладки; phone — узкий экран; readyState — на каком этапе загрузки страницы запущен виджет. */
function loadWidget(pageUrl, siteOrigin, targetUrl, { saved = {}, phone = false, readyState = 'complete' } = {}) {
  const page = new URL(pageUrl);
  let assigned = null;
  let onMessage = null;
  const element = () => {
    const el = {
      style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, contentWindow: {},
      addEventListener() {}, setAttribute() {}, getAttribute: () => null, appendChild() {}, focus() {},
      querySelector: () => element(), querySelectorAll: () => [],
    };
    el.attachShadow = () => { el.shadow = shadow; return shadow; };
    return el;
  };
  const cache = new Map();
  const shadow = {
    innerHTML: '', appendChild() {}, addEventListener() {}, querySelectorAll: () => [],
    querySelector: (s) => cache.get(s) || cache.set(s, element()).get(s),
    getElementById: (s) => shadow.querySelector(s),
  };
  const location = { href: page.href, origin: page.origin, hostname: page.hostname, pathname: page.pathname, search: page.search, assign: (u) => (assigned = u) };
  const storage = { getItem: (k) => saved[k] ?? null, setItem: (k, v) => (saved[k] = v), removeItem: (k) => delete saved[k] };
  const attrs = { 'data-site-origin': siteOrigin };
  const document = {
    currentScript: { src: 'https://ai.example.test/widget.js', getAttribute: (n) => attrs[n] ?? null },
    readyState, documentElement: { getAttribute: () => 'az' }, body: element(),
    getElementById: () => null, createElement: () => element(), addEventListener() {},
  };
  const window = { location, requestIdleCallback: (fn) => fn(), addEventListener: (t, fn) => { if (t === 'message') onMessage = fn; }, matchMedia: () => ({ matches: phone, addEventListener() {} }) };
  vm.runInNewContext(SRC, {
    window, document, location, navigator: { language: 'az' }, localStorage: storage, sessionStorage: storage,
    URL, URLSearchParams, setTimeout: () => 0, clearTimeout() {}, console, fetch: () => new Promise(() => {}),
  });
  assert.ok(onMessage, 'виджет подписался на сообщения');
  const frameSrc = cache.get('frame').src;
  if (targetUrl) for (const el of cache.values()) onMessage({ origin: 'https://ai.example.test', source: el.contentWindow, data: { type: 'ai-widget:navigate', url: targetUrl } });
  return { assigned, frameSrc, saved };
}

describe('widget.js navigation', () => {
  const copy = 'https://copy.example.test/';
  it('maps source-site links to the copy when data-site-origin is set', () => {
    assert.equal(navigate(copy, 'https://flazer.az', 'https://flazer.az/ru/contacts?a=1#b'), 'https://copy.example.test/ru/contacts?a=1#b');
    assert.equal(navigate(copy, 'https://flazer.az', 'https://www.flazer.az/about'), 'https://copy.example.test/about');
  });
  it('still blocks other sites and non-http links', () => {
    assert.equal(navigate(copy, 'https://flazer.az', 'https://evil.example/x'), null);
    assert.equal(navigate(copy, 'https://flazer.az', 'javascript:alert(1)'), null);
    assert.equal(navigate(copy, null, 'https://flazer.az/about'), null);
  });
  it('keeps same-site navigation unchanged without the attribute', () => {
    assert.equal(navigate('https://flazer.az/', null, 'https://flazer.az/about'), 'https://flazer.az/about');
  });
});

describe('окно чата при переходе между страницами', () => {
  const page = 'https://copy.example.test/ru/';
  it('открытое окно остаётся открытым на следующей странице, закрытое — закрытым', () => {
    assert.match(loadWidget(page, null, null, { saved: { ai_widget_open: '1' } }).frameSrc, /embed=1/);
    assert.equal(loadWidget(page, null, null, { saved: { ai_widget_open: '0' } }).frameSrc, undefined);
    assert.equal(loadWidget(page, null, null).frameSrc, undefined);
  });
  it('кнопка появляется без события load: зависшая картинка на странице не мешает', () => {
    assert.equal(loadWidget(page, null, null, { readyState: 'interactive' }).saved.ai_widget_open, '0');
  });
  it('страница открыта из чата: на компьютере чат остаётся открытым, на телефоне сворачивается', () => {
    const go = (phone) => loadWidget(page, 'https://flazer.az', 'https://flazer.az/ru/kontakty', { phone, saved: { ai_widget_open: '1' } });
    assert.equal(go(false).saved.ai_widget_open, '1');
    assert.equal(go(true).saved.ai_widget_open, '0');
    assert.equal(go(true).assigned, 'https://copy.example.test/ru/kontakty');
  });
  it('чат знает адрес исходного сайта и размер окна', () => {
    const src = new URL(loadWidget(page, 'https://flazer.az', null, { saved: { ai_widget_open: '1', ai_widget_expanded: '1' } }).frameSrc);
    assert.equal(src.searchParams.get('site'), 'https://flazer.az');
    assert.equal(src.searchParams.get('expanded'), '1');
  });
});
