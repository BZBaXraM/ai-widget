/** Защита платного eval (prompts/paid-eval-rules.md): настоящий scripts/eval.mjs против подставных API и судьи. Ключи и деньги не нужны. */
import { after, before, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let dir;
let server;
let base;
let scenario; // { reply(n) → {engine, status}, judgeStatus, delay, llm }
let asked;
let judged;

const sse = (res, chunks) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  res.end(chunks.join(''));
};

before(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'flazer-eval-'));
  const phrases = Array.from({ length: 10 }, (_, i) => ({ id: `t${i + 1}`, category: 'question', lang: 'ru', text: `Вопрос ${i + 1}`, check: { type: 'contains', any: ['коробк'] } }));
  await fs.writeFile(path.join(dir, 'set.json'), JSON.stringify({ version: 1, acceptance: { question: 10 }, phrases }));
  await fs.writeFile(path.join(dir, 'knowledge.json'), JSON.stringify({ crawledAt: new Date().toISOString(), pages: [{ url: 'https://flazer.az/ru/', path: '/ru/', lang: 'ru', title: 'Коробки', h1: 'Коробки', text: 'Производим коробки из гофрокартона.' }] }));
  server = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    if (req.url === '/api/status') return res.end(JSON.stringify({ pageCount: 1, llm: { enabled: scenario.llm !== false, modelFast: 'fake' }, store: 'memory' }));
    if (req.url === '/api/chat') {
      asked += 1;
      const { engine = 'llm', status = 200 } = scenario.reply?.(asked) || {};
      if (scenario.delay) await new Promise((r) => setTimeout(r, scenario.delay));
      if (status !== 200) return res.writeHead(status).end('{}');
      return sse(res, [`event: done\ndata: ${JSON.stringify({ reply: 'Делаем коробки.', engine, model: 'fake', conversationId: 'c', usage: { inputTokens: engine === 'llm' ? 100 : 0, outputTokens: 5 } })}\n\n`]);
    }
    judged += 1;
    if (scenario.judgeStatus) return res.writeHead(scenario.judgeStatus).end('{}');
    const n = (JSON.parse(body).messages.at(-1).content.match(/<answer n=/g) || []).length;
    const content = JSON.stringify({ verdicts: Array.from({ length: n }, (_, i) => ({ n: i + 1, correct: true, grounded: true, language: true, reason: 'верно' })) });
    return sse(res, [`data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5 } })}\n\n`, 'data: [DONE]\n\n']);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await fs.rm(dir, { recursive: true, force: true });
});

async function run(next, { args = [], onOutput } = {}) {
  scenario = next;
  asked = 0;
  judged = 0;
  const out = await fs.mkdtemp(path.join(dir, 'out-'));
  const child = spawn(process.execPath, ['scripts/eval.mjs', '--base-url', base, '--set', path.join(dir, 'set.json'), '--out', out, '--concurrency', '1', ...args], {
    cwd: ROOT,
    env: { ...process.env, LLM_PROVIDER: 'openai', LLM_API_KEY: 'test', LLM_BASE_URL: base, ADMIN_TOKEN: 'test', DATABASE_URL: '', EVAL_KNOWLEDGE_FILE: path.join(dir, 'knowledge.json') },
  });
  let text = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { text += d; onOutput?.(text, child); });
  const code = await new Promise((r) => child.on('close', r));
  const file = (await fs.readdir(out)).find((f) => f.endsWith('.json'));
  return { code, text, report: file ? JSON.parse(await fs.readFile(path.join(out, file), 'utf8')) : null };
}

it('обычный прогон проходит до конца', async () => {
  const { code, report, text } = await run({});
  assert.equal(code, 0, text);
  assert.equal(report.results.length, 10);
  assert.equal(report.meta.invalid, '');
  assert.equal(asked, 30);
  assert.equal(judged, 10);
});

it('шаблон вместо модели: стоп сразу, судье эта фраза не уходит, отчёт сохранён', async () => {
  const { code, report } = await run({ reply: (n) => ({ engine: n >= 8 ? 'templates-limit' : 'llm' }) });
  assert.equal(code, 1);
  assert.equal(asked, 8, 'после первого шаблона вопросов больше нет');
  assert.equal(judged, 2);
  assert.match(report.meta.invalid, /t3 — вместо модели ответил шаблон \(templates-limit\)/);
  assert.deepEqual(report.results.map((r) => r.pass), [true, true, false]);
});

it('ошибка API и отказ судьи тоже останавливают прогон', async () => {
  const api = await run({ reply: (n) => ({ status: n === 4 ? 429 : 200 }) });
  assert.equal(api.code, 1);
  assert.equal(asked, 4);
  assert.match(api.report.meta.invalid, /ошибка API: HTTP 429/);
  const judge = await run({ judgeStatus: 401 });
  assert.equal(judge.code, 1);
  assert.equal(asked, 3);
  assert.match(judge.report.meta.invalid, /судья не ответил по t1/);
});

it('модель на сервере не настроена: платный прогон не начинается', async () => {
  const { code, text, report } = await run({ llm: false });
  assert.equal(code, 2);
  assert.match(text, /--engine templates/);
  assert.equal(asked + judged, 0);
  assert.equal(report, null);
});

it('прогон на шаблонах защита не трогает', async () => {
  const { code, report } = await run({ llm: false, reply: () => ({ engine: 'templates' }) }, { args: ['--engine', 'templates'] });
  assert.equal(code, 0);
  assert.equal(report.results.length, 10);
});

it('прерванный прогон досчитывает начатую фразу и сохраняет отчёт', async () => {
  let sent = false;
  const { code, report } = await run({ delay: 30 }, {
    onOutput: (text, child) => {
      if (!sent && /✅ t2/.test(text)) { sent = true; child.kill('SIGTERM'); }
    },
  });
  assert.equal(code, 1);
  assert.match(report.meta.invalid, /прерван вручную/);
  assert.ok(report.results.length >= 2 && report.results.length <= 4, `фраз в отчёте: ${report.results.length}`);
  assert.ok(report.results.every((r) => r.attempts.length === 3));
});
