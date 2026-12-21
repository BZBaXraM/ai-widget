import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { LeadStore } from '../leads.mjs';

async function tmpDir() {
  return fs.mkdtemp(path.join(os.tmpdir(), 'flazer-leads-'));
}
const quietLogger = { error() {}, warn() {}, log() {} };

describe('LeadStore (CODE_REVIEW C2)', () => {
  it('сохраняет все 50 параллельных заявок', async () => {
    const dir = await tmpDir();
    const store = new LeadStore({ filePath: path.join(dir, 'leads.json') });
    const created = await Promise.all(
      Array.from({ length: 50 }, (_, i) => store.create({ phone: `+99450000${String(i).padStart(4, '0')}`, purpose: `заявка ${i}` }))
    );
    const saved = await store.list();
    assert.equal(saved.length, 50);
    assert.equal(new Set(saved.map((l) => l.leadId)).size, 50);
    assert.deepEqual(new Set(saved.map((l) => l.leadId)), new Set(created.map((l) => l.leadId)));
    const leftovers = (await fs.readdir(dir)).filter((f) => f.endsWith('.tmp'));
    assert.deepEqual(leftovers, []);
  });

  it('повреждённый файл: list() сообщает об ошибке, create() откладывает файл и сохраняет заявку', async () => {
    const dir = await tmpDir();
    const file = path.join(dir, 'leads.json');
    await fs.writeFile(file, '[{"leadId":"FLZ-20261221-AAAA"', 'utf8');
    const store = new LeadStore({ filePath: file, logger: quietLogger });
    await assert.rejects(() => store.list());

    const lead = await store.create({ phone: '+994501234567', purpose: 'гофроящик' });
    const saved = await store.list();
    assert.deepEqual(saved.map((l) => l.leadId), [lead.leadId]);
    const backups = (await fs.readdir(dir)).filter((f) => f.startsWith('leads.json.corrupt-'));
    assert.equal(backups.length, 1);
    assert.equal(await fs.readFile(path.join(dir, backups[0]), 'utf8'), '[{"leadId":"FLZ-20261221-AAAA"');
  });

  it('заявки сверх лимита уходят в архив, а не удаляются', async () => {
    const dir = await tmpDir();
    const store = new LeadStore({ filePath: path.join(dir, 'leads.json'), fileLimit: 3 });
    const created = [];
    for (let i = 0; i < 5; i += 1) created.push(await store.create({ phone: `+9945000000${i}`, purpose: `заявка ${i}` }));
    const saved = await store.list();
    assert.deepEqual(saved.map((l) => l.leadId), created.slice(2).reverse().map((l) => l.leadId));
    const archived = (await fs.readFile(store.archivePath, 'utf8')).trim().split('\n').map((l) => JSON.parse(l).leadId);
    assert.deepEqual(new Set(archived), new Set(created.slice(0, 2).map((l) => l.leadId)));
  });
});
