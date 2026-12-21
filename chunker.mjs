/**
 * Нарезка страниц на фрагменты (задача 6 этапа 1).
 * Фрагменты ~500–800 токенов, границы — по заголовкам и абзацам (строкам текста краулера),
 * с небольшим перекрытием. У каждого фрагмента есть ссылка на страницу.
 */
import crypto from 'node:crypto';
import { estimateTokens } from './llm.mjs';

export const CHUNK_DEFAULTS = Object.freeze({
  minTokens: 500,
  maxTokens: 800,
  overlapTokens: 80,
});

/** Короткая строка без точки в конце — вероятный заголовок раздела. */
function looksLikeHeading(line) {
  const s = line.trim();
  return s.length > 0 && s.length <= 70 && !/[.!?:;,]$/.test(s) && !/^\d/.test(s);
}

/** Режет слишком длинный абзац по предложениям. */
function splitLongLine(line, maxTokens) {
  if (estimateTokens(line) <= maxTokens) return [line];
  const sentences = line.match(/[^.!?]+[.!?]+["»)]?\s*|[^.!?]+$/g) || [line];
  const out = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && estimateTokens(cur + s) > maxTokens) {
      out.push(cur.trim());
      cur = '';
    }
    cur += s;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function hashText(text) {
  return crypto.createHash('sha256').update(String(text || '')).digest('hex').slice(0, 32);
}

/**
 * @param {object} page  страница из краулера {url, path, lang, title, h1, text, ...}
 * @returns {Array<{id:string, pageUrl:string, lang:string, ordinal:number, heading:string, text:string, tokens:number}>}
 */
export function chunkPage(page, opts = {}) {
  const { minTokens, maxTokens, overlapTokens } = { ...CHUNK_DEFAULTS, ...opts };
  const title = page.h1 || page.title || page.path || page.url;
  const lines = String(page.text || '')
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .flatMap((l) => splitLongLine(l, maxTokens));

  if (lines.length === 0) {
    const text = [title, page.description].filter(Boolean).join('\n');
    return text
      ? [{ id: `${hashText(page.url)}:0`, pageUrl: page.url, lang: page.lang, ordinal: 0, heading: title, text, tokens: estimateTokens(text) }]
      : [];
  }

  const chunks = [];
  let cur = [];
  let curTokens = 0;
  let heading = title;
  let curHeading = title;

  const flush = () => {
    if (cur.length === 0) return;
    const text = cur.join('\n');
    chunks.push({ heading: curHeading, text });
    // перекрытие: хвостовые строки (или последние предложения длинной строки) переходят в следующий фрагмент
    const tail = [];
    let tailTokens = 0;
    for (let i = cur.length - 1; i >= 0; i--) {
      const t = estimateTokens(cur[i]);
      if (tailTokens + t > overlapTokens) {
        if (tail.length === 0) {
          const sentences = cur[i].match(/[^.!?]+[.!?]+["»)]?\s*|[^.!?]+$/g) || [];
          let piece = '';
          for (let j = sentences.length - 1; j >= 0; j--) {
            if (estimateTokens(sentences[j] + piece) > overlapTokens) break;
            piece = sentences[j] + piece;
          }
          if (piece.trim()) {
            tail.unshift(piece.trim());
            tailTokens += estimateTokens(piece);
          }
        }
        break;
      }
      tail.unshift(cur[i]);
      tailTokens += t;
    }
    cur = tail;
    curTokens = tailTokens;
    curHeading = heading;
  };

  let fresh = true; // в текущем фрагменте пока только перекрытие с предыдущим
  for (const line of lines) {
    const t = estimateTokens(line);
    const isHeading = looksLikeHeading(line);
    // Заголовок открывает новый фрагмент, если текущий уже достаточно большой.
    if (isHeading && curTokens >= minTokens) {
      flush();
      fresh = true;
    } else if (curTokens + t > maxTokens && !fresh) {
      flush();
      fresh = true;
    }
    if (isHeading) {
      heading = line;
      if (fresh && chunks.length > 0) curHeading = line;
    }
    cur.push(line);
    curTokens += t;
    fresh = false;
  }
  // Последний фрагмент: если он состоит только из перекрытия — не дублируем.
  if (cur.length > 0) {
    const text = cur.join('\n');
    const prev = chunks[chunks.length - 1];
    if (!prev || !prev.text.endsWith(text)) chunks.push({ heading: curHeading, text });
  }

  return chunks.map((c, i) => ({
    id: `${hashText(page.url)}:${i}`,
    pageUrl: page.url,
    lang: page.lang,
    ordinal: i,
    heading: c.heading === title ? title : `${title} — ${c.heading}`,
    text: c.text,
    tokens: estimateTokens(c.text),
  }));
}

export function chunkPages(pages, opts = {}) {
  const all = [];
  for (const p of pages || []) all.push(...chunkPage(p, opts));
  return all;
}
