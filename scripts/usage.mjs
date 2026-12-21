#!/usr/bin/env node
/**
 * Расход модели за день (задача 4): npm run usage [-- --day 2026-12-21] [-- --conversation <uuid>]
 * Без DATABASE_URL — спрашивает запущенный сервер (GET /api/admin/usage).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { createStore } from '../store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = loadConfig({ baseDir: ROOT });
const argv = process.argv.slice(2);
const arg = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : null;
};
const day = arg('day');
const conversation = arg('conversation');

function print(u) {
  console.log(`Day ${u.day}: ${u.requests} LLM requests (${u.errors} errors), ${u.conversations} conversations`);
  console.log(`Tokens: input ${u.inputTokens}, output ${u.outputTokens}, total ${u.totalTokens}; est. cost $${u.costUsd}`);
  if (cfg.dailyTokenLimit) console.log(`Daily token limit: ${cfg.dailyTokenLimit} (${Math.round((u.totalTokens / cfg.dailyTokenLimit) * 100)}% used)`);
  if (cfg.dailyBudgetUsd) console.log(`Daily budget: $${cfg.dailyBudgetUsd}`);
  for (const [model, m] of Object.entries(u.byModel || {})) {
    console.log(`  ${model}: ${m.requests} req, in ${m.inputTokens}, out ${m.outputTokens}, errors ${m.errors}`);
  }
}

if (cfg.databaseUrl) {
  const store = await createStore({ databaseUrl: cfg.databaseUrl, utcOffsetHours: cfg.usageUtcOffsetHours });
  try {
    if (conversation) {
      console.log(JSON.stringify(await store.getTranscript(conversation), null, 2));
    } else {
      print(await store.usageForDay(day));
    }
  } finally {
    await store.close();
  }
} else {
  const base = arg('base-url') || `http://127.0.0.1:${cfg.port}`;
  const headers = cfg.adminToken ? { Authorization: `Bearer ${cfg.adminToken}` } : {};
  const url = conversation ? `${base}/api/admin/conversations/${conversation}` : `${base}/api/admin/usage${day ? `?day=${day}` : ''}`;
  const res = await fetch(url, { headers });
  const data = await res.json();
  if (!res.ok) {
    console.error(`HTTP ${res.status}: ${data.error}`);
    process.exit(1);
  }
  if (conversation) console.log(JSON.stringify(data, null, 2));
  else print(data);
}
