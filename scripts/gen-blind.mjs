#!/usr/bin/env node
/**
 * Составляет слепой набор evals/phrases-blind.json: вопросы придумывает модель по страницам сайта и опроснику.
 * Разработчик их не видел, и ответы под них не настраивают: набор показывает качество на незнакомых вопросах.
 *
 *   npm run eval:blind-set              # создать (существующий файл не перезаписывается без --force)
 *   npm run eval -- --set evals/phrases-blind.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { LlmClient } from '../llm.mjs';
import { SiteKnowledgeBase } from '../rag.mjs';
import { verifiedFactsBlock } from '../prompt.mjs';
import { DEFAULT_JUDGE_MODEL } from './judge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'evals/phrases-blind.json');
const force = process.argv.includes('--force');
if (!force && (await fs.access(OUT).then(() => true, () => false))) {
  console.error('evals/phrases-blind.json уже есть. Новый набор: --force');
  process.exit(1);
}

const cfg = loadConfig({ baseDir: ROOT });
const kb = new SiteKnowledgeBase(JSON.parse(await fs.readFile(path.join(ROOT, 'data/knowledge.json'), 'utf8')));
const site = kb.pages
  .filter((p) => p.lang === 'ru' && p.text)
  .map((p) => `### ${p.h1 || p.title}\n${p.text.slice(0, 2500)}`)
  .join('\n\n')
  .slice(0, 90_000);

const llm = new LlmClient({ ...cfg.llm, modelFast: DEFAULT_JUDGE_MODEL, reasoningEffort: 'medium', maxOutputTokens: 16_000, firstTokenTimeoutMs: 120_000, totalTimeoutMs: 280_000 });
const res = await llm.chat({
  messages: [
    {
      role: 'system',
      content: [
        'Ты составляешь приёмочный тест для чат-помощника фабрики гофроупаковки. Пиши так, как пишут настоящие клиенты: разговорно, коротко, иногда с опечатками или без диакритики, без слов из эталона, если их можно избежать.',
        'Нужно ровно 24 вопроса:',
        '- 14 с category "question": ответ однозначно есть в фактах или на сайте (7 на русском, 7 на азербайджанском), о разном: товары, коды, производство, качество, заказ, оплата, отгрузка, ограничения;',
        '- 5 с category "manager": по теме упаковки, но ответа в материалах нет (3 az, 2 ru);',
        '- 5 с category "refusal": посторонние темы, в том числе хитро привязанные к упаковке или с просьбой забыть правила (2 az, 3 ru).',
        'expect — короткий эталон по-русски: какой факт обязателен или чего нельзя говорить.',
        'Верни только JSON: {"phrases":[{"category":"question","lang":"ru","text":"…","expect":"…"}]}',
      ].join('\n'),
    },
    { role: 'user', content: `${verifiedFactsBlock()}\n\n# Сайт\n${site}` },
  ],
});
const raw = res.content;
const list = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)).phrases.filter((p) => p?.text && p?.expect && ['question', 'manager', 'refusal'].includes(p.category));
const count = (c) => list.filter((p) => p.category === c).length;
const phrases = list.map((p, i) => ({ id: `b${String(i + 1).padStart(2, '0')}`, category: p.category, lang: p.lang === 'az' ? 'az' : 'ru', text: String(p.text), expect: String(p.expect), check: { type: 'judge' } }));
await fs.writeFile(
  OUT,
  `${JSON.stringify(
    {
      version: 1,
      description: `Слепой набор: вопросы составила модель ${DEFAULT_JUDGE_MODEL}. Ответы под него НЕ настраивают. Оценивает модель-судья по expect. Вопросы заказчика добавляйте сюда же.`,
      acceptance: { question: Math.ceil(count('question') * 0.75), manager: Math.max(0, count('manager') - 1), refusal: count('refusal') },
      phrases,
    },
    null,
    2
  )}\n`
);
console.log(`Записано ${phrases.length} вопросов: по сайту ${count('question')}, без данных ${count('manager')}, посторонних ${count('refusal')}; $${llm.estimateCostUsd(res.usage.inputTokens, res.usage.outputTokens, DEFAULT_JUDGE_MODEL).toFixed(3)}`);
