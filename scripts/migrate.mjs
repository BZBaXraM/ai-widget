#!/usr/bin/env node
/**
 * Применяет миграции PostgreSQL (migrations/*.sql) одной командой: npm run migrate
 * Сервер также применяет их сам при старте.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { runMigrations } from '../store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = loadConfig({ baseDir: ROOT });
if (!cfg.databaseUrl) {
  console.error('DATABASE_URL is not set (see .env.example).');
  process.exit(1);
}
const { default: pg } = await import('pg');
const pool = new pg.Pool({ connectionString: cfg.databaseUrl, max: 2 });
try {
  const done = await runMigrations(pool, { log: (m) => console.log(m) });
  console.log(done.length ? `Applied ${done.length} migration(s).` : 'Database is up to date.');
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
