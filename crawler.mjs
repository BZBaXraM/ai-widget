import fs from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUTPUT = path.join(__dirname, 'data', 'knowledge.json');

const SKIP_PATH_RE = /^\/(manager|wp-admin|wp-login|admin|connectors|core|assets|setup|_qa|search)(\/|$)/i;
const SKIP_EXT_RE =
  /\.(png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|map|pdf|zip|tar|gz|mp3|mp4|webm|ogg|wav|woff2?|ttf|eot|xml|json)$/i;

const NAMED_ENTITIES = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  mdash: '—',
  ndash: '–',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  bull: '•',
  middot: '·',
  times: '×',
};

export function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m);
}

/**
 * Removes balanced HTML elements matching tagName and optional attribute predicate.
 * Handles nested tags of the same tagName safely.
 */
function stripBalancedBlocks(html, tagName, attrMatchRe = null) {
  const openRe = new RegExp(`<${tagName}\\b([^>]*)>`, 'gi');
  const tokenRe = new RegExp(`<(\\/?)${tagName}\\b[^>]*>`, 'gi');
  let result = '';
  let cursor = 0;

  while (cursor < html.length) {
    openRe.lastIndex = cursor;
    const match = openRe.exec(html);
    if (!match) {
      result += html.slice(cursor);
      break;
    }
    const attrs = match[1] || '';
    if (attrMatchRe && !attrMatchRe.test(attrs)) {
      result += html.slice(cursor, match.index + match[0].length);
      cursor = match.index + match[0].length;
      continue;
    }

    result += html.slice(cursor, match.index);
    let depth = 1;
    tokenRe.lastIndex = match.index + match[0].length;
    let endPos = html.length;
    let tok;
    while ((tok = tokenRe.exec(html)) !== null) {
      if (tok[1] === '/') {
        depth -= 1;
        if (depth === 0) {
          endPos = tok.index + tok[0].length;
          break;
        }
      } else if (!tok[0].endsWith('/>')) {
        depth += 1;
      }
    }
    cursor = endPos;
  }
  return result;
}

function stripTagsToText(html) {
  if (!html) return '';
  let s = html;
  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of ['script', 'style', 'noscript', 'svg', 'iframe', 'template']) {
    s = stripBalancedBlocks(s, tag);
  }
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/(p|div|li|tr|h[1-6]|section|article|blockquote|dt|dd|figcaption)>/gi, '\n');
  s = s.replace(/<(td|th)\b[^>]*>/gi, ' | ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = decodeHtmlEntities(s);
  s = s
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return s;
}

function detectPageLang(html, pathname, defaultLang = 'ru') {
  const htmlLang = html.match(/<html\b[^>]*\blang=["']?([a-z]{2})/i)?.[1]?.toLowerCase();
  if (htmlLang && ['az', 'en', 'ru', 'tr'].includes(htmlLang)) return htmlLang;
  const seg = pathname.split('/').filter(Boolean)[0]?.toLowerCase();
  if (seg && ['az', 'en', 'ru', 'tr'].includes(seg)) return seg;
  return defaultLang;
}

function extractMeta(html, targetOrigin) {
  const titleRaw = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
  const title = stripTagsToText(titleRaw).replace(/\s+/g, ' ').trim();

  const descRaw =
    html.match(/<meta\b[^>]*\bname=["']description["'][^>]*\bcontent=["']([^"']*)["']/i)?.[1] ||
    html.match(/<meta\b[^>]*\bcontent=["']([^"']*)["'][^>]*\bname=["']description["']/i)?.[1] ||
    '';
  const description = decodeHtmlEntities(descRaw).replace(/\s+/g, ' ').trim();

  const canonicalRaw =
    html.match(/<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']*)["']/i)?.[1] || '';
  let canonical = '';
  if (canonicalRaw) {
    try {
      canonical = new URL(canonicalRaw, targetOrigin).href;
    } catch {
      canonical = '';
    }
  }

  const h1Raw = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '';
  const h1 = stripTagsToText(h1Raw).replace(/\s+/g, ' ').trim();

  const breadcrumbsHtml =
    html.match(/<(?:ul|ol|nav)\b[^>]*class=["'][^"']*breadcrumb[^"']*["'][^>]*>([\s\S]*?)<\/(?:ul|ol|nav)>/i)?.[1] || '';
  const breadcrumbs = [];
  if (breadcrumbsHtml) {
    const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let m;
    while ((m = liRe.exec(breadcrumbsHtml)) !== null) {
      const item = stripTagsToText(m[1]).replace(/\s+/g, ' ').trim();
      if (item) breadcrumbs.push(item);
    }
  }

  return { title, description, canonical, h1, breadcrumbs };
}

export function extractMainContent(html) {
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let body = bodyMatch ? bodyMatch[1] : html;

  body = body.replace(/<!--[\s\S]*?-->/g, ' ');
  for (const tag of ['script', 'style', 'noscript', 'svg', 'iframe', 'header', 'footer', 'nav', 'form']) {
    body = stripBalancedBlocks(body, tag);
  }
  body = stripBalancedBlocks(
    body,
    'div',
    /\bclass=["'][^"']*\b(mob-header|yform-bg|modal|cookie-banner|mouse-parallax\d*)\b[^"']*["']/i
  );
  body = stripBalancedBlocks(body, 'ul', /\bclass=["'][^"']*\bbreadcrumb\w*\b[^"']*["']/i);
  body = stripBalancedBlocks(body, 'button', /\bclass=["'][^"']*\b(scrolled-menu|header-close)\b[^"']*["']/i);

  const text = stripTagsToText(body);
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .join('\n');
}

function shouldSkipPath(pathname, excludePaths = []) {
  if (SKIP_PATH_RE.test(pathname)) return true;
  if (SKIP_EXT_RE.test(pathname)) return true;
  for (const prefix of excludePaths) {
    if (!prefix) continue;
    const norm = prefix.startsWith('/') ? prefix : `/${prefix}`;
    if (pathname === norm || pathname.startsWith(`${norm}/`)) return true;
  }
  return false;
}

function extractInternalLinks(html, currentUrl, targetOrigin, excludePaths = []) {
  const links = new Set();
  const baseHref = html.match(/<base\b[^>]*\bhref=["']([^"']+)["']/i)?.[1] || currentUrl;
  const hrefRe = /<a\b[^>]*\bhref=["']([^"'#]+)["']/gi;
  let m;
  while ((m = hrefRe.exec(html)) !== null) {
    const raw = decodeHtmlEntities(m[1]).trim();
    if (!raw || /^(mailto:|tel:|javascript:|data:)/i.test(raw)) continue;
    try {
      const resolved = new URL(raw, baseHref);
      if (resolved.origin !== targetOrigin) continue;
      if (resolved.search) continue;
      if (shouldSkipPath(resolved.pathname, excludePaths)) continue;
      resolved.hash = '';
      links.add(resolved.href);
    } catch {
      // ignore invalid URLs
    }
  }
  return [...links];
}

async function fetchText(url, { timeoutMs = 15000, hostHeader = null, redirects = 5 } = {}) {
  if (!hostHeader) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'AIWidgetCrawler/1.0 (+rag)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      });
      const contentType = res.headers.get('content-type') || '';
      const text = await res.text();
      return { status: res.status, finalUrl: res.url, contentType, text };
    } finally {
      clearTimeout(timer);
    }
  }

  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(
      parsed,
      {
        method: 'GET',
        timeout: timeoutMs,
        headers: {
          Host: hostHeader,
          'User-Agent': 'AIWidgetCrawler/1.0 (+rag)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location && redirects > 0) {
          res.resume();
          const next = new URL(res.headers.location, url);
          const mapped = new URL(next.pathname + next.search, parsed.origin).href;
          fetchText(mapped, { timeoutMs, hostHeader, redirects: redirects - 1 }).then(resolve, reject);
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status,
            finalUrl: url,
            contentType: String(res.headers['content-type'] || ''),
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error(`Timeout fetching ${url}`)));
    req.on('error', reject);
    req.end();
  });
}

async function discoverFromSitemap(targetOrigin, hostHeader = null, excludePaths = []) {
  const urls = new Set();
  const visitedSitemaps = new Set();
  const queue = [`${targetOrigin}/sitemap.xml`];

  while (queue.length > 0) {
    const smUrl = queue.shift();
    if (visitedSitemaps.has(smUrl)) continue;
    visitedSitemaps.add(smUrl);

    try {
      const res = await fetchText(smUrl, { hostHeader });
      if (res.status !== 200 || !res.text.includes('<loc>')) continue;
      const locRe = /<loc>([\s\S]*?)<\/loc>/gi;
      let m;
      while ((m = locRe.exec(res.text)) !== null) {
        const raw = decodeHtmlEntities(m[1]).trim();
        try {
          const parsed = new URL(raw);
          const mapped = new URL(parsed.pathname + parsed.search, targetOrigin);
          if (mapped.pathname.endsWith('.xml')) {
            queue.push(mapped.href);
          } else if (!shouldSkipPath(mapped.pathname, excludePaths)) {
            mapped.hash = '';
            urls.add(mapped.href);
          }
        } catch {
          // ignore
        }
      }
    } catch {
      // sitemap optional; BFS from root still runs
    }
  }
  return [...urls];
}

function toPublicUrl(crawlUrl, targetOrigin, publicOrigin) {
  if (targetOrigin === publicOrigin) return crawlUrl;
  try {
    const u = new URL(crawlUrl);
    return new URL(u.pathname + u.search, publicOrigin).href;
  } catch {
    return crawlUrl;
  }
}

export async function crawlSite({
  targetUrl = process.env.TARGET_SITE_URL || 'http://127.0.0.1:8084',
  publicUrl = process.env.PUBLIC_SITE_URL || targetUrl,
  outputPath = DEFAULT_OUTPUT,
  previousPageCount = null,
  force = false,
  maxPages = 200,
  concurrency = 6,
  excludePaths = [],
  defaultLang = 'ru',
  onProgress = null,
} = {}) {
  const startedAt = Date.now();
  const targetOrigin = new URL(targetUrl).origin;
  const publicParsed = new URL(publicUrl);
  const publicOrigin = publicParsed.origin;
  const hostHeader = targetOrigin !== publicOrigin ? publicParsed.host : null;

  const sitemapUrls = await discoverFromSitemap(targetOrigin, hostHeader, excludePaths);
  const queue = [...new Set([`${targetOrigin}/`, ...sitemapUrls])];
  const queued = new Set(queue);
  const visited = new Set();
  const pagesByPath = new Map();
  const errors = [];

  async function worker() {
    while (queue.length > 0 && visited.size < maxPages) {
      const url = queue.shift();
      if (!url || visited.has(url)) continue;
      visited.add(url);

      try {
        const res = await fetchText(url, { hostHeader });
        if (res.status !== 200) {
          errors.push({ url, status: res.status });
          continue;
        }
        if (!res.contentType.includes('text/html')) continue;

        const finalParsed = new URL(res.finalUrl);
        if (finalParsed.origin !== targetOrigin) continue;
        if (shouldSkipPath(finalParsed.pathname, excludePaths)) continue;

        const html = res.text;
        const meta = extractMeta(html, targetOrigin);
        const canonicalPath = meta.canonical ? new URL(meta.canonical).pathname : finalParsed.pathname;

        const lang = detectPageLang(html, canonicalPath, defaultLang);
        const text = extractMainContent(html);

        const discovered = extractInternalLinks(html, res.finalUrl, targetOrigin, excludePaths);
        for (const link of discovered) {
          if (!queued.has(link) && queued.size < maxPages * 2) {
            queued.add(link);
            queue.push(link);
          }
        }

        const page = {
          url: toPublicUrl(new URL(canonicalPath, targetOrigin).href, targetOrigin, publicOrigin),
          path: canonicalPath,
          lang,
          title: meta.title || meta.h1 || canonicalPath,
          h1: meta.h1 || meta.title || '',
          description: meta.description,
          breadcrumbs: meta.breadcrumbs,
          text,
          charCount: text.length,
          crawledAt: new Date().toISOString(),
        };

        pagesByPath.set(canonicalPath, page);
        if (onProgress) onProgress(pagesByPath.size, queue.length);
      } catch (err) {
        errors.push({ url, error: err.message });
      }
    }
  }

  const workers = Array.from({ length: Math.max(1, concurrency) }, () => worker());
  await Promise.all(workers);

  const pages = [...pagesByPath.values()].sort((a, b) => a.path.localeCompare(b.path));
  const byLang = {};
  let totalChars = 0;
  for (const p of pages) {
    byLang[p.lang] = (byLang[p.lang] || 0) + 1;
    totalChars += p.charCount;
  }

  const knowledge = {
    version: 2,
    targetUrl: targetOrigin,
    publicUrl: publicOrigin,
    crawledAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
    sitemapSeedCount: sitemapUrls.length,
    pageCount: pages.length,
    byLang,
    totalChars,
    errors,
    pages,
  };

  if (outputPath) {
    if (!force) assertUsableCrawl(knowledge, previousPageCount ?? (await snapshotPageCount(outputPath)));
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
    await fs.writeFile(outputPath, JSON.stringify(knowledge, null, 2), 'utf8');
  }
  return knowledge;
}

async function snapshotPageCount(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')).pages?.length || 0;
  } catch {
    return 0;
  }
}

/**
 * Пустой или резко поредевший обход (сайт недоступен, ошибка разметки) не заменяет рабочую базу знаний:
 * ни файл, ни PostgreSQL (ревью этапа 1, H2). Осознанная замена — force.
 */
export function assertUsableCrawl(knowledge, previousPageCount = 0) {
  const n = knowledge?.pageCount || 0;
  if (n === 0 || (previousPageCount > 0 && n < previousPageCount * 0.5)) {
    throw new Error(`Crawl returned ${n} pages (was ${previousPageCount}); keeping the current knowledge base. Use force to replace it`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cfg = loadConfig({ baseDir: __dirname });
  const args = process.argv.slice(2).filter((a) => a !== '--force');
  const targetUrl = args[0] || cfg.targetSiteUrl;
  const publicUrl = args[1] || cfg.publicSiteUrl;
  console.log(`Crawling ${targetUrl} ...`);
  crawlSite({
    targetUrl,
    publicUrl,
    maxPages: cfg.crawlMaxPages,
    concurrency: cfg.crawlConcurrency,
    excludePaths: cfg.crawlExcludePaths,
    defaultLang: cfg.defaultLang,
    force: process.argv.includes('--force'),
  })
    .then((k) => {
      console.log(
        `Done in ${k.durationMs}ms: ${k.pageCount} pages indexed (${JSON.stringify(k.byLang)}), ${k.totalChars} chars, ${k.errors.length} errors.`
      );
      console.log(`Saved to ${DEFAULT_OUTPUT}`);
    })
    .catch((err) => {
      console.error('Crawl failed:', err);
      process.exit(1);
    });
}
