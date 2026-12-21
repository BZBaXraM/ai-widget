#!/usr/bin/env node
/**
 * CLI-синхронизация ElevenLabs Conversational AI Agent + Pronunciation Dictionary + Knowledge Base.
 * Запуск: bun run sync-agent  (или node scripts/sync-agent.mjs)
 *
 * Агент в ElevenLabs один на все среды (локальная, Render), поэтому база знаний агента должна
 * ссылаться на боевой сайт:
 *   npm run sync-agent -- --site https://flazer.az   # проиндексировать сайт и синхронизировать по нему
 *   npm run sync-agent                               # по data/knowledge.json (если ссылки не локальные)
 *   npm run sync-agent -- --allow-local              # разрешить ссылки на localhost (только для опытов)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { ElevenLabsService } from '../elevenlabs-service.mjs';
import { crawlSite } from '../crawler.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = { site: '', allowLocal: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--site') args.site = String(argv[++i] || '').replace(/\/+$/, '');
    else if (argv[i] === '--allow-local') args.allowLocal = true;
  }
  return args;
}

const isLocalHost = (host) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)(:\d+)?$/i.test(host);

/** Хосты, на которые ссылается база знаний. */
export function knowledgeHosts(knowledge) {
  const hosts = new Set();
  for (const p of knowledge?.pages || []) {
    try {
      hosts.add(new URL(p.url).host);
    } catch {}
  }
  return [...hosts];
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadConfig({ baseDir: ROOT_DIR });
  if (!cfg.elevenlabsApiKey) {
    console.error('ERROR: ELEVENLABS_API_KEY is not set in assistant/.env');
    process.exit(1);
  }

  let crawledKnowledge = null;
  if (args.site) {
    // Отдельный файл: локальная data/knowledge.json (копия сайта для разработки) не меняется.
    const host = new URL(args.site).host;
    const outputPath = path.join(ROOT_DIR, 'data', `knowledge-${host}.json`);
    console.log(`Crawling ${args.site} for the agent knowledge base ...`);
    crawledKnowledge = await crawlSite({
      targetUrl: args.site,
      publicUrl: args.site,
      outputPath,
      maxPages: cfg.crawlMaxPages,
      concurrency: cfg.crawlConcurrency,
      excludePaths: cfg.crawlExcludePaths,
      defaultLang: cfg.defaultLang,
    });
    console.log(`Crawled ${crawledKnowledge.pageCount} pages (${JSON.stringify(crawledKnowledge.byLang)}) -> ${path.relative(ROOT_DIR, outputPath)}`);
    cfg.publicSiteUrl = args.site;
    cfg.targetSiteUrl = args.site;
  } else {
    try {
      const raw = await fs.readFile(path.join(ROOT_DIR, 'data', 'knowledge.json'), 'utf8');
      crawledKnowledge = JSON.parse(raw);
      console.log(`Loaded website catalog: ${crawledKnowledge.pageCount} pages`);
    } catch {
      console.warn('No cached data/knowledge.json found. Syncing with Sales Manager KB only.');
    }
  }

  const localHosts = knowledgeHosts(crawledKnowledge).filter(isLocalHost);
  if (localHosts.length && !args.allowLocal) {
    console.error(
      `ERROR: the knowledge base links to ${localHosts.join(', ')}. The ElevenLabs agent is shared by all environments,\n` +
        'so visitors of the deployed assistant would get local links. Sync against the public site instead:\n' +
        '  npm run sync-agent -- --site https://flazer.az\n' +
        '(or pass --allow-local for an experiment).'
    );
    process.exit(1);
  }

  const service = new ElevenLabsService({
    config: cfg,
    statePath: path.join(ROOT_DIR, 'data', 'agent-state.json'),
  });

  console.log(`Syncing FLAZER Voice Sales Manager (voice=${service.getEffectiveVoiceId()}, tts=${service.getEffectiveTtsModel()})...`);
  const result = await service.syncAgent({ crawledKnowledge });
  console.log(JSON.stringify(result, null, 2));

  if (!result.ok && result.missingPermission) {
    console.log(
      '\nTip: Scribe v2 STT + Streaming TTS pipeline works immediately without convai_write.\n' +
        'To enable ElevenLabs Conversational AI Agents, add convai_read + convai_write to your API key and re-run `bun run sync-agent`.'
    );
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
