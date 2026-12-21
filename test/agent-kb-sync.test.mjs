import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../config.mjs';
import { ElevenLabsService } from '../elevenlabs-service.mjs';

/** Подменный клиент ElevenLabs: хранит документы базы знаний и последний payload агента. */
function fakeClient({ failUploadFor = null, failAgentUpdate = false } = {}) {
  let n = 0;
  const docs = new Map();
  const log = { created: [], deleted: [], agentKb: null };
  const client = {
    pronunciationDictionaries: { createFromRules: async () => ({ id: 'dict1', versionId: 'v1' }) },
    conversationalAi: {
      knowledgeBase: {
        documents: {
          createFromText: async ({ name, text }) => {
            if (failUploadFor && name.includes(failUploadFor)) throw Object.assign(new Error('upload failed'), { statusCode: 500 });
            const id = `doc${++n}`;
            docs.set(id, text);
            log.created.push(id);
            return { id, name };
          },
          delete: async (id) => {
            docs.delete(id);
            log.deleted.push(id);
          },
        },
      },
      agents: {
        create: async (payload) => ((log.agentKb = payload.conversationConfig.agent.prompt.knowledgeBase), { agentId: 'agent1' }),
        update: async (id, payload) => {
          if (failAgentUpdate) throw Object.assign(new Error('agent update failed'), { statusCode: 500 });
          log.agentKb = payload.conversationConfig.agent.prompt.knowledgeBase;
          return {};
        },
      },
    },
  };
  return { client, docs, log };
}

const site = (title) => ({
  pages: [{ url: 'https://flazer.az/ru/oktobin', path: '/ru/oktobin', lang: 'ru', title, h1: title, text: `${title}: тяжёлая упаковка.`, description: '' }],
});

async function makeService(fake) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'flazer-agent-'));
  const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { ELEVENLABS_API_KEY: 'test-key-not-real' } });
  return new ElevenLabsService({ config: cfg, client: fake.client, statePath: path.join(dir, 'agent-state.json') });
}

describe('Синхронизация базы знаний агента (CODE_REVIEW M2)', () => {
  it('новый краул — каталог загружается заново, старый документ удаляется; без изменений — ничего не грузится', async () => {
    const fake = fakeClient();
    const svc = await makeService(fake);

    const first = await svc.syncAgent({ crawledKnowledge: site('Октобин') });
    assert.equal(first.ok, true);
    assert.deepEqual(first.knowledgeBaseChanges.uploaded.sort(), ['sales', 'site']);
    const firstSiteId = first.knowledgeBase.find((l) => l.key === 'site').id;

    const same = await svc.syncAgent({ crawledKnowledge: site('Октобин') });
    assert.deepEqual(same.knowledgeBaseChanges.uploaded, []);
    assert.deepEqual(same.knowledgeBaseChanges.reused.sort(), ['sales', 'site']);

    const changed = await svc.syncAgent({ crawledKnowledge: site('Октобин 2.0') });
    assert.deepEqual(changed.knowledgeBaseChanges.uploaded, ['site']);
    assert.deepEqual(changed.knowledgeBaseChanges.deleted, [firstSiteId]);
    const newSiteId = changed.knowledgeBase.find((l) => l.key === 'site').id;
    assert.notEqual(newSiteId, firstSiteId);
    assert.ok(fake.log.agentKb.some((l) => l.id === newSiteId));
    assert.match(fake.docs.get(newSiteId), /Октобин 2\.0/);
    assert.equal(fake.docs.has(firstSiteId), false);
    // в состоянии и в payload агента нет служебных полей
    assert.equal('hash' in fake.log.agentKb[0], false);
  });

  it('документ не загрузился — агент остаётся со старой версией, следующая синхронизация повторяет', async () => {
    const ok = fakeClient();
    const svc = await makeService(ok);
    const first = await svc.syncAgent({ crawledKnowledge: site('Октобин') });
    const oldSite = first.knowledgeBase.find((l) => l.key === 'site');

    svc._client = fakeClient({ failUploadFor: 'Website' }).client;
    Object.assign(svc._client.conversationalAi.knowledgeBase.documents, {
      delete: ok.client.conversationalAi.knowledgeBase.documents.delete,
    });
    const failed = await svc.syncAgent({ crawledKnowledge: site('Октобин 2.0') });
    assert.equal(failed.ok, true);
    assert.match(failed.warnings.join('\n'), /Knowledge base upload warning \(site\)/);
    assert.deepEqual(failed.knowledgeBase.find((l) => l.key === 'site'), oldSite);

    svc._client = ok.client;
    const retried = await svc.syncAgent({ crawledKnowledge: site('Октобин 2.0') });
    assert.deepEqual(retried.knowledgeBaseChanges.uploaded, ['site']);
    assert.deepEqual(retried.knowledgeBaseChanges.deleted, [oldSite.id]);
  });

  it('агент не обновился — свежезагруженные документы удаляются, состояние прежнее', async () => {
    const ok = fakeClient();
    const svc = await makeService(ok);
    const first = await svc.syncAgent({ crawledKnowledge: site('Октобин') });

    const broken = fakeClient({ failAgentUpdate: true });
    svc._client = broken.client;
    await assert.rejects(() => svc.syncAgent({ crawledKnowledge: site('Октобин 3.0') }), /agent update failed/);
    assert.deepEqual(broken.log.deleted, broken.log.created);
    assert.deepEqual((await svc.loadAgentState()).knowledgeBase, first.knowledgeBase);
  });

  it('старое состояние без хешей: документы заменяются и удаляются', async () => {
    const fake = fakeClient();
    const svc = await makeService(fake);
    await svc.saveAgentState({
      agentId: 'agent1',
      knowledgeBase: [
        { type: 'text', id: 'legacy-sales', name: 'FLAZER AI Sales Manager KB (Verified)' },
        { type: 'text', id: 'legacy-site', name: 'FLAZER Website Catalog (Crawled)' },
      ],
    });
    const r = await svc.syncAgent({ crawledKnowledge: site('Октобин') });
    assert.deepEqual(r.knowledgeBaseChanges.uploaded.sort(), ['sales', 'site']);
    assert.deepEqual(r.knowledgeBaseChanges.deleted.sort(), ['legacy-sales', 'legacy-site']);
  });
});

describe('sync-agent: агент общий для всех сред', () => {
  it('находит локальные ссылки в базе знаний', async () => {
    const { knowledgeHosts } = await import('../scripts/sync-agent.mjs');
    assert.deepEqual(
      knowledgeHosts({ pages: [{ url: 'http://127.0.0.1:8084/ru/' }, { url: 'https://flazer.az/' }, { url: 'bad' }] }).sort(),
      ['127.0.0.1:8084', 'flazer.az']
    );
  });
});

describe('POST /api/agent/sync: локальная база в общий агент не уходит', () => {
  it('ссылки на 127.0.0.1 → 409, агент не трогается', async () => {
    const { createAssistantApp } = await import('../server.mjs');
    let synced = 0;
    const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { ADMIN_TOKEN: 'tok-123', PUBLIC_SITE_URL: 'http://127.0.0.1:8084' } });
    const app = createAssistantApp({
      config: cfg,
      initialKnowledge: { pages: [{ url: 'http://127.0.0.1:8084/ru/', lang: 'ru', title: 'Главная', text: 'Гофрокартон' }] },
      leadsPath: path.join(os.tmpdir(), `flazer-sync-${process.pid}-${Date.now()}.json`),
      elevenlabsService: {
        hasApiKey: true,
        getEffectiveVoiceId: () => 'v',
        getEffectiveTtsModel: () => 'm',
        getEffectiveSttModel: () => 's',
        syncAgent: async () => { synced++; return { ok: true }; },
      },
    });
    await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    try {
      const res = await fetch(`${base}/api/agent/sync`, { method: 'POST', headers: { Authorization: 'Bearer tok-123' } });
      assert.equal(res.status, 409);
      assert.equal((await res.json()).code, 'local_knowledge');
      assert.equal(synced, 0);
      const forced = await fetch(`${base}/api/agent/sync?allowLocal=1`, { method: 'POST', headers: { Authorization: 'Bearer tok-123' } });
      assert.equal(forced.status, 200);
      assert.equal(synced, 1);
    } finally {
      await new Promise((r) => app.server.close(r));
    }
  });
});
