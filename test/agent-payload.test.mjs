import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../config.mjs';
import { ElevenLabsService } from '../elevenlabs-service.mjs';

describe('ConvAI agent payload (CODE_REVIEW M4)', () => {
  const cfg = loadConfig({ baseDir: null, skipDotEnv: true, env: { CONVAI_MAX_DURATION_SEC: '480' } });
  const payload = new ElevenLabsService({ config: cfg }).buildAgentPayload({ voiceId: 'voice-default' });
  const ov = payload.platformSettings.overrides.conversationConfigOverride;

  it('из браузера можно менять только язык и скорость речи', () => {
    assert.equal(ov.agent.language, true);
    assert.equal(ov.tts.speed, true);
    for (const [group, keys] of Object.entries({ agent: ['firstMessage', 'maxConversationDurationMessage'], tts: ['voiceId', 'modelId', 'stability', 'similarityBoost', 'supportedVoices'] })) {
      for (const k of keys) assert.equal(ov[group][k], false, `${group}.${k}`);
    }
    assert.equal(ov.agent.prompt.prompt, false);
    assert.equal(ov.conversation.maxDurationSeconds, false);
  });

  it('разговор ограничен по длительности', () => {
    assert.equal(payload.conversationConfig.conversation.maxDurationSeconds, 480);
    assert.ok(payload.conversationConfig.conversation.maxDurationWarningSeconds < 480);
  });

  it('у каждого языка своё приветствие от сервера', () => {
    for (const [code, preset] of Object.entries(payload.conversationConfig.languagePresets)) {
      assert.ok(preset.overrides.agent.firstMessage, code);
    }
  });
});

describe('ConvAI agent access', () => {
  const platform = (cfg) => new ElevenLabsService({ config: cfg }).buildAgentPayload({ voiceId: 'v' }).platformSettings;

  it('requires a signed URL and caps conversations on the ElevenLabs side', () => {
    assert.equal(platform({}).auth.enableAuth, true);
    assert.deepEqual(platform({}).callLimits, { agentConcurrencyLimit: 5, dailyLimit: 40 });
    assert.deepEqual(platform({ convaiMaxConcurrent: 2, voiceSessionsPerDayTotal: 10 }).callLimits, { agentConcurrencyLimit: 2, dailyLimit: 10 });
    assert.deepEqual(platform({ convaiMaxConcurrent: 0, voiceSessionsPerDayTotal: 0 }).callLimits, { agentConcurrencyLimit: -1, dailyLimit: -1 });
  });
});
