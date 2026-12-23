#!/usr/bin/env node
/**
 * Подключение Telegram: показывает чаты, которые написали боту, и отправляет пробное сообщение.
 * Токен берётся из .env (TELEGRAM_BOT_TOKEN) и никогда не выводится.
 *
 *   npm run telegram              # чаты и их номера (TELEGRAM_CHAT_ID)
 *   npm run telegram -- --test    # пробное сообщение в TELEGRAM_CHAT_ID
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { TELEGRAM_API, telegramRequest } from '../telegram.mjs';

const cfg = loadConfig({ baseDir: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') });
const fail = (m) => {
  console.error(m);
  process.exit(1);
};
if (!cfg.telegramBotToken) fail('В .env нет TELEGRAM_BOT_TOKEN');
const call = async (url, init) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) }).catch(() => fail('Telegram недоступен'));
  const j = await res.json().catch(() => ({}));
  return j.ok ? j.result : fail(`Telegram: ${res.status} ${j.description || ''}`);
};

if (process.argv.includes('--test')) {
  if (!cfg.telegramChatId) fail('В .env нет TELEGRAM_CHAT_ID');
  const { url, init } = telegramRequest({ token: cfg.telegramBotToken, chatId: cfg.telegramChatId, text: 'Проверка: сюда будут приходить заявки с сайта FLAZER.' });
  await call(url, init);
  console.log('Пробное сообщение отправлено');
} else {
  const base = `${TELEGRAM_API}/bot${cfg.telegramBotToken}`;
  const me = await call(`${base}/getMe`);
  const updates = await call(`${base}/getUpdates`);
  const chats = new Map();
  for (const u of updates) {
    const chat = (u.message || u.my_chat_member || u.channel_post || u.edited_message)?.chat;
    if (chat) chats.set(chat.id, chat);
  }
  console.log(`Бот: @${me.username}`);
  if (!chats.size) console.log('Боту ещё никто не писал. Откройте его в Telegram, нажмите Start и повторите команду.');
  for (const c of chats.values()) console.log(`TELEGRAM_CHAT_ID=${c.id}   (${c.type}: ${c.title || [c.first_name, c.last_name].filter(Boolean).join(' ')})`);
}
