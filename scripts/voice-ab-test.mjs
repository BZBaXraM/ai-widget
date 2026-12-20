#!/usr/bin/env node
/**
 * CLI-утилита для слепого A/B/C-прослушивания голосов и эмоций (ТЗ V2.0, раздел 14).
 * Генерирует 5 контрольных фраз (RU + AZ) с профилями эмоций в data/qa-samples/ и манифест manifest.json.
 * Запуск: bun run qa:voices
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.mjs';
import { ElevenLabsService } from '../elevenlabs-service.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'data', 'qa-samples');

const QA_PHRASES = [
  {
    id: '01_greeting_az',
    lang: 'az',
    emotion: 'warm',
    text: 'Salam! FLAZER-ə xoş gəlmisiniz! Gəlin məhsulunuz üçün ən uyğun qablaşdırmanı seçək. Nə qablaşdırmağı planlaşdırırsınız?',
  },
  {
    id: '02_greeting_ru',
    lang: 'ru',
    emotion: 'warm',
    text: 'Здравствуйте! Добро пожаловать в FLAZER! Давайте подберём подходящую упаковку. Что вы планируете упаковывать?',
  },
  {
    id: '03_excited_product',
    lang: 'ru',
    emotion: 'excited',
    text: 'Супервыбор! Пятислойная коробка FEFCO 0201 из гофрокартона плотностью 300 г/м² идеально подойдёт для экспорта яблок!',
  },
  {
    id: '04_empathetic_complaint',
    lang: 'ru',
    emotion: 'empathetic',
    text: 'Понимаю ваше беспокойство. Назовите, пожалуйста, номер заказа — мы сразу всё проверим на фабрике и решим вопрос.',
  },
  {
    id: '05_playful_joke',
    lang: 'ru',
    emotion: 'playful',
    text: 'Ха-ха, точно подмечено! Наши коробки из гофрокартона ещё прочнее — выдержат любые дороги.',
  },
];

async function streamToBuffer(webStream) {
  const chunks = [];
  const reader = webStream.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}

async function main() {
  const cfg = loadConfig({ baseDir: ROOT_DIR });
  const service = new ElevenLabsService({ config: cfg });
  await fs.mkdir(OUT_DIR, { recursive: true });

  const voices = await service.listVoices({ pageSize: 15 });
  const topVoices = voices.slice(0, 3);
  const manifest = [];

  for (const voice of topVoices) {
    for (const phrase of QA_PHRASES) {
      const fileName = `${voice.voiceId}_${phrase.id}.mp3`;
      const outFile = path.join(OUT_DIR, fileName);
      process.stdout.write(`Generating ${voice.name} — ${phrase.id} (${phrase.emotion})... `);
      const synth = await service.synthesizeSpeech({
        text: phrase.text,
        emotion: phrase.emotion,
        lang: phrase.lang,
        voiceId: voice.voiceId,
      });
      const buf = await streamToBuffer(synth.stream);
      await fs.writeFile(outFile, buf);
      manifest.push({
        file: fileName,
        voiceId: voice.voiceId,
        voiceName: voice.name,
        phraseId: phrase.id,
        lang: phrase.lang,
        emotion: phrase.emotion,
        normalizedText: synth.normalizedText,
        voiceSettings: synth.voiceSettings,
        bytes: buf.length,
      });
      console.log(`OK (${buf.length} bytes)`);
    }
  }

  await fs.writeFile(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`\nSaved ${manifest.length} blind QA audio samples in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error('QA sample generation failed:', err);
  process.exit(1);
});
