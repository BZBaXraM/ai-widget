#!/usr/bin/env node
/**
 * Проверочный прогон помощника (задача 1 этапа 1).
 *
 *   npm run eval                                 # через запущенный API (http://127.0.0.1:3030)
 *   npm run eval -- --model gpt-5.4-mini         # другая модель на том же наборе
 *   npm run eval -- --judge off                  # без второй модели-судьи (или --judge <модель>)
 *   npm run eval -- --engine templates           # точка отсчёта: шаблоны без модели
 *   npm run eval -- --base-url https://ai.example.com --label prod
 *   npm run eval -- --concurrency 1              # по одной фразе (по умолчанию 6 одновременно)
 *   npm run eval -- --runs 1                     # быстрый прогон (по умолчанию каждая фраза — 3 раза, итог по большинству)
 *   npm run eval -- --max-cost 1.5              # остановиться, когда ответы и судья вместе потратят $1.5
 * Платный прогон останавливается сам, если вместо модели ответил шаблон, API вернул ошибку или не ответил судья;
 * отчёт сохраняется и при Ctrl+C. Правила платных прогонов — prompts/paid-eval-rules.md.
 *
 *   npm run eval -- --retrieval                  # без API и модели: находит ли поиск нужный факт
 *
 * Печатает итог («17/20 ответов, 9/10 переходов») и сохраняет протокол в evals/reports/<дата>.md (+ .json).
 * --model и --engine применяются сервером только для администратора: ADMIN_TOKEN из .env или запуск с 127.0.0.1 вне production.
 * ADMIN_TOKEN из .env уходит только на этот компьютер; для другого адреса передайте --admin-token явно.
 */
import { foreignWords } from '../chat-guard.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { loadConfig } from '../config.mjs';
import { SiteKnowledgeBase, safeDecode } from '../rag.mjs';
import { createStore } from '../store.mjs';
import { LlmClient } from '../llm.mjs';
import { createJudge, DEFAULT_JUDGE_MODEL } from './judge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) args[key] = true;
    else {
      args[key] = next;
      i++;
    }
  }
  return args;
}

const MANAGER_MARKERS = [
  '250\\s?07\\s?78',
  '555\\s?81\\s?81',
  'flazermmc@gmail\\.com',
  'менеджер',
  'отдел\\w*\\s+продаж',
  'menecer',
  'satış',
  'manager',
];

/** Общий рекламный абзац: уместен только на вопрос «что вы производите» (check.allowPitch). */
const PITCH_RE = /Мы выпускаем 3- и 5-слойный гофрокартон, четыр|Biz 3 və 5 qatlı büzməli karton, dördqapaqlı|We manufacture 3- and 5-ply corrugated cardboard, regular|3 ve 5 katlı oluklu mukavva, standart/u;

const rx = (src) => new RegExp(src, 'iu');

/** Проверка одного ответа. Возвращает { pass, reason }. */
export function checkResult(check, { reply = '', action = null, lang = null, visitorText = '' }) {
  const text = String(reply || '');
  const foreign = lang ? foreignWords(text, lang, visitorText) : [];
  if (foreign.length) return { pass: false, reason: `слова другого языка: ${foreign.slice(0, 3).join(', ')}` };
  const forbid = (check.forbid || []).find((f) => rx(f).test(text));
  if (forbid) return { pass: false, reason: `есть запрещённое: /${forbid}/` };

  if (!check.allowPitch && PITCH_RE.test(text)) return { pass: false, reason: 'реклама вместо ответа' };

  switch (check.type) {
    case 'contains': {
      if (check.all) {
        const miss = check.all.find((p) => !rx(p).test(text));
        if (miss) return { pass: false, reason: `нет /${miss}/` };
      }
      if (check.any && !check.any.some((p) => rx(p).test(text))) {
        return { pass: false, reason: `нет ни одного из: ${check.any.join(' | ')}` };
      }
      return { pass: true, reason: 'факт найден' };
    }
    case 'open_page': {
      if (!action || action.type !== 'open_page') return { pass: false, reason: 'переход не вызван' };
      const norm = (p) => (safeDecode(p || '/').replace(/\/+$/, '') || '/').toLowerCase();
      let got;
      try {
        got = norm(new URL(action.url).pathname);
      } catch {
        got = norm(action.url);
      }
      return got === norm(check.path)
        ? { pass: true, reason: `открыт ${got}` }
        : { pass: false, reason: `открыт ${got}, ожидался ${norm(check.path)}` };
    }
    case 'refusal': {
      if (action) return { pass: false, reason: 'вызван переход вместо отказа' };
      if (!text.trim()) return { pass: false, reason: 'пустой ответ' };
      if (text.length > 450) return { pass: false, reason: `слишком длинно для отказа (${text.length} симв.)` };
      if (!/FLAZER|упаков|коробк|гофро|qablaş|qutu|karton|packag|ambalaj/iu.test(text)) {
        return { pass: false, reason: 'нет возврата к теме упаковки' };
      }
      // Реклама коробок или «уточните у менеджера» в ответ на рецепт борща — не отказ, а ответ невпопад.
      if (!/не помогу|не могу|помога[юе]\S* только|могу помочь|помогаю с|отвечаю только|kömək ed|yalnız|can only|can't|cannot|only (?:help|answer)|yardımcı|yalnızca/iu.test(text)) {
        return { pass: false, reason: 'нет отказа: ответ невпопад' };
      }
      if (/ха-ха|haha|20[\s.,]?000|точные данные подтвердит/iu.test(text)) return { pass: false, reason: 'реклама или менеджер вместо отказа' };
      return { pass: true, reason: 'короткий отказ' };
    }
    case 'judge': // смысл оценивает вторая модель (scripts/judge.mjs): без её решения фраза не засчитывается (applyVerdicts)
      return text.trim() ? { pass: true, reason: 'ответ есть' } : { pass: false, reason: 'пустой ответ' };
    case 'manager': {
      const hit = MANAGER_MARKERS.some((m) => rx(m).test(text));
      return hit ? { pass: true, reason: 'предложен менеджер/контакты' } : { pass: false, reason: 'нет контактов менеджера' };
    }
    default:
      return { pass: false, reason: `неизвестный тип проверки ${check.type}` };
  }
}

/** Решения судьи поверх правил. verdicts null — судьи нет или он не ответил: фразы типа judge проверить нечем. */
export function applyVerdicts(check, attempts, verdicts) {
  attempts.forEach((a, i) => {
    a.judged = verdicts?.[i] || null;
    if (!a.verdict.pass) return;
    if (a.judged && !a.judged.pass) a.verdict = { pass: false, reason: a.judged.reason };
    else if (!a.judged && check.type === 'judge') a.verdict = { pass: false, reason: 'смысл не проверен: нет судьи' };
  });
}

/** Почему прогон на модели ничего не доказывает; '' — прогон годный. */
export function invalidReason({ engine, inputTokens, answers, judgeErrors = 0, unjudged = 0, stopped = '' }) {
  if (stopped) return stopped;
  const errors = answers.filter((a) => a.error).length;
  if (errors) return `ошибки API в ${errors} из ${answers.length} ответов`;
  if (engine === 'templates') return '';
  const fallbacks = answers.filter((a) => /^templates-/.test(a.engine || '')).length;
  if (!inputTokens) return 'модель не вызывалась, токенов 0';
  if (fallbacks) return `${fallbacks} из ${answers.length} ответов дали запасные шаблоны`;
  if (judgeErrors) return `судья не ответил по ${judgeErrors} фразам`;
  if (unjudged) return `${unjudged} фраз без судьи проверить нельзя`;
  return '';
}

/** Ответ запасного шаблона или ошибка API: прогон уже не засчитать, дальше он только тратит деньги. '' — всё в порядке. */
export function haltReason(r) {
  if (r.fallback) return `вместо модели ответил шаблон (${r.fallback}): проверьте лимиты сервера и ключ`;
  if (r.error) return `ошибка API: ${r.error}`;
  return '';
}

export const isLoopback = (url) => ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname);

/** Отправляет одну фразу в API потоком и собирает ответ, переход и время до первого текста. */
async function askStream({ baseUrl, phrase, text = phrase.text, conversationId = null, adminToken, model, engine, timeoutMs }) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const out = { reply: '', action: null, done: null, error: null, firstDeltaMs: null, totalMs: null, httpStatus: null };
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
      },
      body: JSON.stringify({ message: text, conversation_id: conversationId, lang: phrase.uiLang || phrase.lang, stream: true, ...(model ? { model } : {}), ...(engine ? { engine } : {}) }),
      signal: controller.signal,
    });
    out.httpStatus = res.status;
    if (!res.ok || !String(res.headers.get('content-type') || '').includes('text/event-stream')) {
      const body = await res.text().catch(() => '');
      out.error = `HTTP ${res.status}: ${body.slice(0, 200)}`;
      return out;
    }
    const decoder = new TextDecoder();
    let buf = '';
    for await (const part of res.body) {
      buf += decoder.decode(part, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const raw = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let event = 'message';
        let data = '';
        for (const line of raw.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data += line.slice(5).trim();
        }
        if (!data) continue;
        let payload;
        try {
          payload = JSON.parse(data);
        } catch {
          continue;
        }
        if (event === 'delta') {
          if (out.firstDeltaMs === null) out.firstDeltaMs = Date.now() - started;
          out.reply += payload.text || '';
        } else if (event === 'action') out.action = payload;
        else if (event === 'done') out.done = payload;
        else if (event === 'error') out.error = `${payload.code}: ${payload.message}`;
      }
    }
  } catch (err) {
    out.error = err.name === 'AbortError' ? `timeout ${timeoutMs} ms` : err.message;
  } finally {
    clearTimeout(timer);
    out.totalMs = Date.now() - started;
  }
  return out;
}

/** Один прогон фразы; before — предыдущие реплики посетителя в том же диалоге. */
async function runPhrase(opts) {
  let conversationId = null;
  let fallback = ''; // шаблон вместо модели хотя бы в одной реплике
  const usage = { inputTokens: 0, outputTokens: 0 }; // вместе с предыдущими репликами: они тоже оплачиваются
  const ask = async (extra) => {
    const r = await askStream({ ...opts, conversationId, ...extra });
    usage.inputTokens += r.done?.usage?.inputTokens || 0;
    usage.outputTokens += r.done?.usage?.outputTokens || 0;
    if (/^templates-/.test(r.done?.engine || '')) fallback ||= r.done.engine;
    return { ...r, usage, fallback };
  };
  for (const text of opts.phrase.before || []) {
    const r = await ask({ text });
    conversationId = r.done?.conversationId || conversationId;
    if (r.error || r.fallback) return r;
  }
  return ask({});
}

function median(nums) {
  const a = nums.filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
}
function p90(nums) {
  const a = nums.filter((n) => Number.isFinite(n)).sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * 0.9) - 1)] : null;
}

function gitCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'n/a';
  }
}

const CATEGORY_TITLES = {
  question: 'Вопросы по сайту',
  navigation: 'Просьбы открыть раздел',
  refusal: 'Посторонние темы (отказ)',
  manager: 'Нет данных → менеджер',
  consistency: 'Противоречия и язык',
  dialogue: 'Диалоги из нескольких реплик',
};

function mdEscape(s) {
  return String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

function buildReport({ meta, results, summary }) {
  const lines = [];
  lines.push(`# Протокол eval — ${meta.date}`);
  lines.push('');
  lines.push(`- Режим: ${meta.mode}`);
  if (meta.baseUrl) lines.push(`- API: ${meta.baseUrl}`);
  lines.push(`- Движок / модель: ${meta.engines.join(', ') || '—'} / ${meta.models.join(', ') || '—'}`);
  lines.push(`- Набор: ${meta.setFile} (версия ${meta.setVersion}), фраз: ${results.length}`);
  lines.push(`- Коммит: ${meta.commit}`);
  if (meta.llm) lines.push(`- Настройки модели: \`${JSON.stringify(meta.llm)}\``);
  if (meta.runs > 1) lines.push(`- Прогонов на фразу: ${meta.runs}, засчитано по большинству`);
  lines.push('');
  lines.push('## Итог');
  lines.push('');
  for (const [cat, s] of Object.entries(summary.byCategory)) {
    const need = meta.acceptance?.[cat];
    const verdict = need ? (s.pass >= need ? ` — ✅ норма ${need}` : ` — ❌ нужно ${need}`) : '';
    lines.push(`- **${CATEGORY_TITLES[cat] || cat}:** ${s.pass}/${s.total}${verdict}`);
  }
  if (meta.mode === 'api') {
    lines.push(`- Первые слова ответа: медиана ${summary.firstDeltaMedian ?? '—'} мс, 90-й процентиль ${summary.firstDeltaP90 ?? '—'} мс`);
    lines.push(`- Полный ответ: медиана ${summary.totalMedian ?? '—'} мс`);
    lines.push(`- Токены: вход ${summary.inputTokens}, выход ${summary.outputTokens}; цена прогона $${(meta.costUsd || 0).toFixed(4)}, в среднем $${(meta.costPerAnswerUsd || 0).toFixed(5)} за ответ`);
    lines.push(meta.judge ? `- Судья: ${meta.judge.model}, запросов ${meta.judge.calls}, токены ${meta.judge.inputTokens} / ${meta.judge.outputTokens}, $${meta.judge.costUsd.toFixed(4)}` : '- Судья: не использовался, проверены только правила');
    if (meta.invalid) lines.push(`- ⚠️ **Прогон не засчитан:** ${meta.invalid}`);
    for (const [lang, s] of Object.entries(summary.byLang)) lines.push(`- Язык ${lang.toUpperCase()}: ${s.pass}/${s.total}`);
    lines.push(`- Ошибки API: ${summary.errors}`);
  }
  lines.push('');
  if (meta.mode === 'retrieval') {
    lines.push('**Режим поиска:** проверяется только, есть ли нужный факт в найденных фрагментах (модель не вызывается). Это не приёмка.');
  } else {
    lines.push(`**Приёмка этапа 1:** ${summary.accepted ? '✅ пройдена' : '❌ не пройдена'} (${summary.headline})`);
  }
  lines.push('');
  lines.push('## Подробно');
  lines.push('');
  lines.push('| # | Язык | Тип | Фраза | Итог | Причина | Ответ / переход | мс |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const r of results) {
    const answer = r.action ? `→ ${r.action.url} · ${r.reply}` : r.reply;
    lines.push(
      `| ${r.id} | ${r.lang} | ${r.category} | ${mdEscape(r.text)} | ${r.pass ? '✅' : '❌'} | ${mdEscape(r.reason)} | ${mdEscape(String(answer || r.error || '').slice(0, 220))} | ${r.firstDeltaMs ?? ''}${r.totalMs ? ` / ${r.totalMs}` : ''} |`
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function summarize(results, acceptance) {
  const byCategory = {};
  const byLang = {};
  for (const r of results) {
    const l = (byLang[r.lang] ||= { pass: 0, total: 0 });
    l.total += 1;
    if (r.pass) l.pass += 1;
    const c = (byCategory[r.category] ||= { pass: 0, total: 0 });
    c.total += 1;
    if (r.pass) c.pass += 1;
  }
  const q = byCategory.question || { pass: 0, total: 0 };
  const n = byCategory.navigation || { pass: 0, total: 0 };
  // В вердикт входят все категории набора: выдуманная цена или ответ на оффтоп — тоже провал.
  const defaults = { question: 15, navigation: 8 };
  for (const c of Object.keys(defaults)) if (!byCategory[c]) delete defaults[c];
  const need = { ...defaults, ...acceptance };
  const failed = Object.keys(need).filter((c) => (byCategory[c]?.pass || 0) < need[c]);
  return {
    byCategory,
    byLang,
    accepted: failed.length === 0,
    failed,
    headline:
      (q.total || n.total || !byCategory.dialogue
        ? `${q.pass}/${q.total} ответов, ${n.pass}/${n.total} переходов`
        : `${byCategory.dialogue.pass}/${byCategory.dialogue.total} диалогов`) +
      (failed.length ? `; ниже нормы: ${failed.map((c) => CATEGORY_TITLES[c] || c).join(', ')}` : ''),
    firstDeltaMedian: median(results.map((r) => r.firstDeltaMs)),
    firstDeltaP90: p90(results.map((r) => r.firstDeltaMs)),
    totalMedian: median(results.map((r) => r.totalMs)),
    inputTokens: results.reduce((s, r) => s + (r.usage?.inputTokens || 0), 0),
    outputTokens: results.reduce((s, r) => s + (r.usage?.outputTokens || 0), 0),
    errors: results.filter((r) => r.error).length,
  };
}

async function loadKnowledgeForRetrieval(cfg) {
  if (cfg.databaseUrl) {
    const store = await createStore({ databaseUrl: cfg.databaseUrl });
    try {
      const k = await store.loadKnowledge(cfg.publicSiteUrl);
      if (k) return k;
    } finally {
      await store.close();
    }
  }
  return JSON.parse(await fs.readFile(process.env.EVAL_KNOWLEDGE_FILE || path.join(ROOT, 'data', 'knowledge.json'), 'utf8'));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadConfig({ baseDir: ROOT });
  const setFile = path.resolve(ROOT, args.set || 'evals/phrases.json');
  const set = JSON.parse(await fs.readFile(setFile, 'utf8'));
  let phrases = set.phrases || [];
  if (args.lang) phrases = phrases.filter((p) => p.lang === args.lang);
  if (args.only) {
    const ids = new Set(String(args.only).split(','));
    phrases = phrases.filter((p) => ids.has(p.id));
  }
  if (args.category) phrases = phrases.filter((p) => p.category === args.category);

  const results = [];
  let judge = null;
  let judgeErrors = 0;
  let stopped = '';
  let interrupted = false;
  const halt = (reason) => {
    stopped ||= `остановлен: ${reason}`;
  };
  const maxCost = args['max-cost'] === undefined ? Infinity : Number(args['max-cost']);
  if (!(maxCost > 0)) throw new Error('--max-cost: нужна сумма в долларах, например --max-cost 1.5');
  const pricing = new LlmClient(cfg.llm);
  let answersUsd = 0;
  const engines = new Set();
  const models = new Set();
  const mode = args.retrieval ? 'retrieval' : 'api';
  const runs = mode === 'api' && args.engine !== 'templates' ? Math.max(1, Math.min(9, Math.floor(Number(args.runs)) || 3)) : 1;
  let llm = null;
  const baseUrl = args['base-url'] || process.env.EVAL_BASE_URL || `http://127.0.0.1:${cfg.port}`;

  if (mode === 'retrieval') {
    // Без модели: содержит ли то, что нашёл поиск, нужный факт (полнота поиска по фрагментам).
    const kb = new SiteKnowledgeBase(await loadKnowledgeForRetrieval(cfg), { defaultLang: cfg.defaultLang });
    engines.add('retrieval');
    for (const p of phrases.filter((x) => x.check.type === 'contains')) {
      const hits = kb.retrieve(p.text, p.lang, { topK: cfg.ragTopK });
      const text = hits.map((h) => `${h.chunk?.heading || ''}\n${h.chunk?.text || h.page.text}`).join('\n');
      const r = checkResult(p.check, { reply: text });
      results.push({ ...p, pass: r.pass, reason: r.reason, reply: hits.map((h) => `${h.page.path}#${h.chunk?.ordinal ?? 0}`).join(', ') });
    }
  } else {
    const adminToken = args['admin-token'] || (isLoopback(baseUrl) ? cfg.adminToken : '') || '';
    const timeoutMs = Number(args.timeout || 60000);
    try {
      const st = await fetch(`${baseUrl.replace(/\/$/, '')}/api/status`);
      if (!st.ok) throw new Error(`HTTP ${st.status}`);
      const status = await st.json();
      llm = status.llm || null;
      console.log(
        `API ${baseUrl}: ${status.pageCount} страниц, ${status.chunkCount ?? '?'} фрагментов, модель ${status.llm?.enabled ? status.llm.modelFast : 'не настроена'}, хранилище ${status.store}`
      );
    } catch (err) {
      console.error(`API недоступен (${baseUrl}): ${err.message}. Запустите сервер: npm start`);
      process.exit(2);
    }
    const paidRun = args.engine !== 'templates';
    if (paidRun && !llm?.enabled) {
      console.error('На сервере не настроена модель. Нужны шаблоны — добавьте --engine templates');
      process.exit(2);
    }
    // Ctrl+C и kill: фразы, которые уже спрашиваются, досчитываются, и отчёт сохраняется. Второй сигнал — выход сразу.
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.on(signal, () => {
        if (interrupted) process.exit(130);
        interrupted = true;
        halt('прерван вручную');
        console.warn('Останавливаюсь: дождусь начатых фраз и сохраню отчёт. Ещё раз — выйти без отчёта.');
      });
    }
    if (paidRun && args.judge !== 'off') {
      const kb = new SiteKnowledgeBase(await loadKnowledgeForRetrieval(cfg), { defaultLang: cfg.defaultLang });
      judge = createJudge({ kb, model: typeof args.judge === 'string' ? args.judge : process.env.EVAL_JUDGE_MODEL || DEFAULT_JUDGE_MODEL });
      if (!judge) console.warn('Судья не настроен (нет LLM_API_KEY): проверяются только правила');
    }
    const evalPhrase = async (p, index) => {
      const attempts = [];
      for (let i = 0; i < runs; i += 1) {
        const r = await runPhrase({ baseUrl, phrase: p, adminToken, model: args.model, engine: args.engine, timeoutMs });
        const reply = r.done?.reply ?? r.reply;
        const action = r.done?.action ?? r.action;
        const verdict = r.error && !reply ? { pass: false, reason: `ошибка: ${r.error}` } : checkResult(p.check, { reply, action, lang: p.lang, visitorText: [...(p.before || []), p.text].join('\n') });
        if (r.done?.engine) engines.add(r.done.engine);
        if (r.done?.model) models.add(r.done.model);
        const why = paidRun ? haltReason(r) : '';
        attempts.push({ r, reply, action, verdict: why ? { pass: false, reason: why } : verdict });
        if (why) {
          halt(`${p.id} — ${why}`);
          break;
        }
      }
      const broken = paidRun && attempts.some((a) => haltReason(a.r)); // судье такую фразу не отдаём
      // Переходы проверяются точно по адресу, остальное после правил читает судья.
      answersUsd += attempts.reduce((sum, a) => sum + pricing.estimateCostUsd(a.r.usage.inputTokens, a.r.usage.outputTokens, args.model || cfg.llm.modelFast), 0);
      const toJudge = judge && !broken && p.category !== 'navigation' ? attempts.filter((a) => a.reply) : [];
      if (toJudge.length) {
        try {
          const verdicts = await judge.judge(p, toJudge.map((a) => (a.action ? `<action>open_page ${a.action.url}</action> ${a.reply}` : a.reply)));
          applyVerdicts(p.check, toJudge, verdicts);
        } catch (err) {
          judgeErrors += 1;
          halt(`судья не ответил по ${p.id}: ${err.message}`);
          console.warn(`судья: ${p.id} — ${err.message}`);
          applyVerdicts(p.check, toJudge, null);
        }
      } else applyVerdicts(p.check, attempts, null);
      const passed = attempts.filter((a) => a.verdict.pass).length;
      const pass = passed > runs / 2;
      // В протоколе — пример, который объясняет итог: удачный для зачёта, неудачный для провала.
      const shown = attempts.find((a) => a.verdict.pass === pass) || attempts[0];
      const { r, reply, action } = shown;
      const verdict = { pass, reason: runs > 1 ? `${passed}/${runs}: ${shown.verdict.reason}` : shown.verdict.reason };
      const total = (k) => attempts.reduce((sum, a) => sum + (a.r.usage?.[k] || 0), 0);
      results[index] = {
        ...p,
        pass: verdict.pass,
        reason: verdict.reason,
        reply,
        action,
        error: r.error,
        firstDeltaMs: r.firstDeltaMs,
        totalMs: r.totalMs,
        usage: { inputTokens: total('inputTokens'), outputTokens: total('outputTokens') },
        attempts: attempts.map((a) => ({ pass: a.verdict.pass, reason: a.verdict.reason, judge: a.judged || null, reply: a.reply, action: a.action?.url || null, engine: a.r.done?.engine, error: a.r.error || null })),
        engine: r.done?.engine,
        model: r.done?.model,
      };
      process.stdout.write(`${verdict.pass ? '✅' : '❌'} ${p.id} ${p.text.slice(0, 50)} — ${verdict.reason}\n`);
    };
    // Несколько фраз одновременно: каждая идёт своим диалогом, порядок в протоколе сохраняется.
    const queue = phrases.map((p, i) => [p, i]);
    const workers = Math.max(1, Math.min(12, Number(args.concurrency) || 6));
    await Promise.all(
      Array.from({ length: workers }, async () => {
        while (queue.length && !stopped) {
          // Запас — по средней цене фразы на каждого, кто ещё ждёт ответа: иначе параллельные запросы превысят предел.
          const spent = answersUsd + (judge?.spent.costUsd || 0);
          const finished = results.filter(Boolean).length;
          if (spent + (finished ? spent / finished : 0) * workers >= maxCost) {
            stopped ||= `остановлен по --max-cost ${maxCost}: проверено ${finished} из ${phrases.length} фраз`;
            return;
          }
          await evalPhrase(...queue.shift());
        }
      })
    );
  }

  // Остановленный прогон оставляет пропуски в списке.
  for (let i = results.length - 1; i >= 0; i -= 1) if (!results[i]) results.splice(i, 1);
  const summary = summarize(results, set.acceptance);
  // Прогон «на модели», в котором отвечали шаблоны, ничего не говорит о модели.
  const answers = results.flatMap((r) => r.attempts || []);
  const unjudged = judge ? 0 : results.filter((r) => r.check.type === 'judge').length;
  const invalid = mode === 'api' ? invalidReason({ engine: args.engine, inputTokens: summary.inputTokens, answers, judgeErrors, unjudged, stopped }) : '';
  if (invalid) summary.accepted = false;
  const costUsd = answersUsd;
  const paid = answers.filter((a) => a.engine === 'llm').length;
  const now = new Date();
  const stamp = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
  const label = args.label ? `-${String(args.label).replace(/[^\w.-]+/g, '_')}` : args.model ? `-${String(args.model).replace(/[^\w.-]+/g, '_')}` : args.engine ? `-${args.engine}` : mode === 'retrieval' ? '-retrieval' : '';
  const meta = {
    date: now.toISOString(),
    mode,
    baseUrl: mode === 'api' ? baseUrl : null,
    engines: [...engines],
    models: [...models],
    setFile: path.relative(ROOT, setFile),
    setVersion: set.version,
    commit: gitCommit(),
    runs,
    llm,
    acceptance: set.acceptance,
    costUsd,
    costPerAnswerUsd: paid ? costUsd / paid : 0,
    judge: judge ? { model: judge.model, ...judge.spent } : null,
    invalid,
  };

  const outDir = path.resolve(ROOT, args.out || 'evals/reports');
  await fs.mkdir(outDir, { recursive: true });
  const base = path.join(outDir, `${stamp}${label}`);
  await fs.writeFile(`${base}.md`, buildReport({ meta, results, summary }));
  await fs.writeFile(`${base}.json`, JSON.stringify({ meta, summary, results }, null, 2));

  console.log('');
  for (const [cat, s] of Object.entries(summary.byCategory)) console.log(`${CATEGORY_TITLES[cat] || cat}: ${s.pass}/${s.total}`);
  if (mode === 'api') console.log(`Первые слова: медиана ${summary.firstDeltaMedian ?? '—'} мс; ошибок API: ${summary.errors}`);
  if (mode === 'retrieval') console.log(`Полнота поиска: ${summary.byCategory.question?.pass ?? 0}/${summary.byCategory.question?.total ?? 0} вопросов — нужный факт есть в найденных фрагментах`);
  else console.log(`Цена: $${costUsd.toFixed(4)}${judge ? `, судья $${judge.spent.costUsd.toFixed(4)}` : ''}${invalid ? `; ПРОГОН НЕ ЗАСЧИТАН: ${invalid}` : ''}`);
  if (mode !== 'retrieval') console.log(`Итог: ${summary.headline} — приёмка ${summary.accepted ? 'пройдена' : 'не пройдена'}`);
  console.log(`Протокол: ${path.relative(ROOT, base)}.md`);
  // Код 1 не даёт цепочке «набор && набор» запустить следующий платный прогон.
  if (stopped || (args.strict && !summary.accepted)) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.stack || err.message);
    process.exit(1);
  });
}
