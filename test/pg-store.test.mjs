/**
 * PgStore на настоящем PostgreSQL. Запуск: TEST_DATABASE_URL=postgres://… npm test
 * База должна быть отдельной и пустой: тест пишет в неё. Без переменной тесты пропускаются (в CI она задана).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PgStore, runMigrations } from '../store.mjs';

const url = process.env.TEST_DATABASE_URL;
const pages = (n) =>
  Array.from({ length: n }, (_, i) => ({
    url: `https://pg.test/ru/p${i}`,
    path: `/ru/p${i}`,
    lang: 'ru',
    title: `Страница "${i}"`,
    h1: null,
    description: "д'Артаньян \\ {a,b}",
    breadcrumbs: ['Главная', `p${i}`],
    text: `Текст ${i}\nстрока`,
  }));
const later = () => new Date(Date.now() + 3600_000);

describe('PgStore', { skip: url ? false : 'TEST_DATABASE_URL не задан' }, () => {
  let store;
  before(async () => {
    store = new PgStore({ connectionString: url });
    await store.init();
  });
  after(() => store?.close());

  it('миграции повторно не применяются', async () => {
    assert.deepEqual(await runMigrations(store.pool), []);
  });

  it('база знаний сохраняется пакетами, обновляется и удаляет пропавшие страницы', async () => {
    const save = (list) => store.saveKnowledge({ publicUrl: 'https://pg.test', pages: list, crawledAt: new Date().toISOString() });
    await save(pages(450));
    let k = await store.loadKnowledge('https://pg.test');
    assert.equal(k.pageCount, 450);
    assert.equal(k.chunks.length, 450);
    const p7 = k.pages.find((p) => p.path === '/ru/p7');
    assert.deepEqual(p7.breadcrumbs, ['Главная', 'p7']);
    assert.equal(p7.description, "д'Артаньян \\ {a,b}");
    await save([{ ...pages(1)[0], text: 'новый текст' }]);
    k = await store.loadKnowledge('https://pg.test');
    assert.equal(k.pageCount, 1);
    assert.equal(k.pages[0].text, 'новый текст');
    assert.equal(k.chunks.length, 1);
  });

  it('диалог, журнал и расход за день', async () => {
    const id = await store.createConversation({ lang: 'ru', clientHash: 'abc', siteUrl: 'https://pg.test' });
    const conv = await store.getConversation(id);
    assert.equal(conv.clientHash, 'abc');
    assert.ok(conv.site_id);
    const m = await store.addMessage(id, { role: 'user', content: 'Вопрос' });
    await store.addMessage(id, { role: 'assistant', content: 'Ответ', meta: { engine: 'llm' } });
    assert.equal(await store.countMessages(id), 2);
    assert.deepEqual((await store.getMessages(id, { limit: 1 })).map((x) => [x.content, x.meta.engine]), [['Ответ', 'llm']]);
    const before = await store.usageForDay();
    await store.logLlmRequest({ conversationId: id, messageId: m, model: 'x', inputTokens: 100, outputTokens: 20, costUsd: 0.5, ok: true });
    const after = await store.usageForDay();
    assert.equal(after.totalTokens - before.totalTokens, 120);
    assert.ok(Math.abs(after.costUsd - before.costUsd - 0.5) < 1e-6);
  });

  it('счётчики: параллельные списания не превышают лимит, отказ ничего не списывает', async () => {
    const a = `t:a:${Date.now()}`;
    const b = `t:b:${Date.now()}`;
    const item = (key, limit, amount = 1) => ({ key, amount, limit, expiresAt: later() });
    const results = await Promise.all(
      Array.from({ length: 40 }, (_, i) => store.consumeCounters(i % 2 ? [item(a, 10), item(b, 1000)] : [item(b, 1000), item(a, 10)]))
    );
    assert.equal(results.filter((r) => r.ok).length, 10);
    assert.equal(results.find((r) => !r.ok).key, a);
    const value = async (key) => Number((await store.pool.query('SELECT value FROM usage_counters WHERE key = $1', [key])).rows[0].value);
    assert.equal(await value(b), 10);
    await store.adjustCounter({ key: b, delta: -50, expiresAt: later() });
    assert.equal(await value(b), 0);
    assert.equal((await store.consumeCounters([item(`${a}x`, 5, 6)])).ok, false);
  });

  it('очистка удаляет старые диалоги вместе с сообщениями и истёкшие счётчики', async () => {
    const id = await store.createConversation({});
    await store.addMessage(id, { role: 'user', content: 'старое' });
    await store.pool.query("UPDATE conversations SET updated_at = now() - interval '91 days' WHERE id = $1", [id]);
    await store.consumeCounters([{ key: 't:old', amount: 1, limit: 5, expiresAt: new Date(Date.now() - 1000) }]);
    assert.equal((await store.purgeOld({ conversationDays: 90 })).conversations, 1);
    assert.equal(await store.getConversation(id), null);
    assert.equal((await store.pool.query('SELECT 1 FROM messages WHERE conversation_id = $1', [id])).rowCount, 0);
    assert.equal((await store.pool.query("SELECT 1 FROM usage_counters WHERE key = 't:old'")).rowCount, 0);
  });
});
