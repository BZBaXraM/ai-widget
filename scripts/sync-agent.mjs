#!/usr/bin/env node
/**
 * CLI-синхронизация ElevenLabs Conversational AI Agent + Pronunciation Dictionary + Knowledge Base.
 * Запуск: bun run sync-agent  (или node scripts/sync-agent.mjs)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { ElevenLabsService } from '../elevenlabs-service.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

async function main() {
  const cfg = loadConfig({ baseDir: ROOT_DIR });
  if (!cfg.elevenlabsApiKey) {
    console.error('ERROR: ELEVENLABS_API_KEY is not set in assistant/.env');
    process.exit(1);
  }

  let crawledKnowledge = null;
  try {
    const raw = await fs.readFile(path.join(ROOT_DIR, 'data', 'knowledge.json'), 'utf8');
    crawledKnowledge = JSON.parse(raw);
    console.log(`Loaded website catalog: ${crawledKnowledge.pageCount} pages`);
  } catch {
    console.warn('No cached data/knowledge.json found. Syncing with Sales Manager KB only.');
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

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
