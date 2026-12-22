/**
 * Ответы без языковой модели: переход в раздел и цитата с сайта.
 *
 * Работает, когда модель не настроена, недоступна или исчерпан бюджет. Ничего не сочиняет: переход — только на
 * страницу из базы знаний, ответ — предложения с сайта дословно. Нет уверенного совпадения — возвращает null,
 * и отвечает обычный шаблон (sales-dialogue.mjs).
 */

// Служебные слова вопросов и просьб: по ним нельзя выбирать страницу или предложение.
const FILLER = new Set(
  (
    'и в во на о об по с у к от до из за для не ли же бы а но как какой какая какое какие какую каком каких кто что где когда куда зачем почему чего чем сколько ' +
    'вы вас вам ваш ваша ваше ваши вашего вашей вашу ваших мы нас мне меня я он она они это этот эта эту эти есть был была будет можно можете нужен нужна нужно ' +
    'такое такой пожалуйста расскажите скажите подскажите назовите покажи покажите открой откройте открыть перейди перейдите перейти хочу хотел почитать посмотреть ' +
    'страница страницу странице страницы раздел раздела разделе сайт сайта сайте про или ещё еще подробнее подробно ətraflı отвечает квадратных метров подходит подходят находится общая общий всего ' +
    'və ya bu bir nə hansı kim kimdir necə neçə harada hara nədir üçün ilə olan olar olur var yox mənə mən siz sizin sizdə bizim edirsiniz edir olunur haqqında haqda zəhmət olmasa ' +
    'açın aç açmaq keçin keç göstərin göstər səhifə səhifəsi səhifəsini səhifəni səhifəyə bölmə bölməsi bölməsini bölməsinə saytı saytda məlumat vermək verin verə bilərəm bilərik kvadrat metr metrdir işləyir istəyirəm ' +
    'the a an of to in on for and or is are do does did you your we our i me what which who where when how much many can could please show open go page section about tell it with ' +
    'bir bu ne hangi kim nasıl kaç nerede için ile olan var mı mi mu mü sayfa sayfası sayfasını sayfasına aç açın göster gösterin git hakkında bölüm bölümünü lütfen sizin'
  ).split(' ')
);

// Весь сайт — о компании и фабрике FLAZER: эти слова не отличают одну страницу от другой.
const GENERIC_RE = /^(?:компани|фабрик|завод|flazer|fefco|şirkət|sirket|şirket|fabrik|zavod|compan|factor)/u;

const fold = (s) => String(s || '').normalize('NFC').toLocaleLowerCase('ru').replace(/i̇/g, 'i').replace(/ё/g, 'е');

export function contentWords(text) {
  const words = fold(text).match(/[\p{L}\p{N}]+/gu) || [];
  return [
    ...new Set(
      words
        .filter((w) => (w.length > 1 || /\d/.test(w)) && !FILLER.has(w))
        // «гофроагрегат» и «агрегат» — одно слово: на сайте встречаются оба написания.
        .map((w) => w.replace(/^(?:гофро|gofro|qofro)(?=.{4})/u, ''))
    ),
  ];
}

/** Одно слово в разных формах: общее начало от 4 букв и больше половины длинного слова. */
export function sameWord(a, b) {
  if (a === b) return true;
  if (/\d/.test(a) || /\d/.test(b)) return false;
  const max = Math.max(a.length, b.length);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (i >= 4) return i > max / 2;
  // Короткая основа с окончанием: «qab» — «qabın».
  return i === 3 && Math.min(a.length, b.length) === 3 && max <= 5;
}

const has = (words, w) => words.some((x) => sameWord(x, w));
const clean = (s) => s.replace(/\s+([.,;:!?])/g, '$1').replace(/\s+/g, ' ').trim();
const isHome = (page) => /^\/(?:(?:az|ru|en|tr)\/?)?$/i.test(page.path || '/');
const titleOf = (page) => page.h1 || page.title || '';

/** Страница, которую просят открыть, или null. */
export function findNavigationPage(text, kb, lang) {
  if (!kb) return null;
  const query = contentWords(text).filter((w) => !GENERIC_RE.test(w));
  let best = null;
  let tie = false;
  for (const page of kb.listPages(lang)) {
    if (isHome(page)) continue;
    const title = contentWords(titleOf(page)).filter((w) => !GENERIC_RE.test(w));
    if (!title.length) continue;
    const matched = title.filter((w) => has(query, w)).length;
    if (!matched) continue;
    // Доля совпавшего заголовка и доля понятого запроса: «пицца» важнее общего слова «коробка».
    const score = matched / title.length + matched / query.length + matched * 0.25;
    if (!best || score > best.score + 1e-9) {
      best = { page, score, matched, title: title.length };
      tie = false;
    } else if (Math.abs(score - best.score) < 1e-9) tie = true;
  }
  if (best && !tie && best.matched / best.title >= 0.5) return best.page;
  // «О компании» / «FLAZER haqqında»: заголовок состоит из названия и служебных слов.
  if (!best && /компани|о\s+вас|о\s+фабрик|flazer|şirkət|sirket|şirket|company|about\s+(?:you|us)/iu.test(text)) {
    return kb.listPages(lang).find((p) => /\/kompaniya\/?$/.test(p.path)) || null;
  }
  return null;
}

// Готовые строки сайта («Запросить предложение»), которые повторяются на многих страницах, — не ответ.
const MAX_LINE_REPEAT = 3;

function buildIndex(kb) {
  const units = [];
  const lineCount = new Map();
  for (const page of kb.pages) {
    for (const line of new Set(String(page.text || '').split('\n').map(clean))) lineCount.set(line, (lineCount.get(line) || 0) + 1);
  }
  for (const page of kb.pages) {
    if (isHome(page)) continue;
    const lines = String(page.text || '')
      .split('\n')
      .map(clean)
      .filter((l) => l && lineCount.get(l) < MAX_LINE_REPEAT && l !== clean(titleOf(page)));
    let heading = '';
    for (const line of lines) {
      const isHeading = line.length <= 60 && !/[.!?;:]$|\s[—–-]\s|@|\d{3}|^\d+\./u.test(line);
      if (isHeading) heading = line;
      const parts = isHeading || /^\d+\./.test(line) ? [line] : line.split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u);
      for (const part of parts) units.push({ page, heading: isHeading ? '' : heading, isHeading, text: part, words: contentWords(part), headingWords: contentWords(heading) });
    }
  }
  const df = new Map();
  for (const u of units) for (const w of u.words) df.set(w, (df.get(w) || 0) + 1);
  return { units, df };
}

const indexes = new WeakMap();
function indexOf(kb) {
  if (!indexes.has(kb)) indexes.set(kb, buildIndex(kb));
  return indexes.get(kb);
}

const MORE = {
  ru: (p) => `Подробнее: [${titleOf(p)}](${p.url}).`,
  az: (p) => `Ətraflı: [${titleOf(p)}](${p.url}).`,
  en: (p) => `More: [${titleOf(p)}](${p.url}).`,
  tr: (p) => `Ayrıntılar: [${titleOf(p)}](${p.url}).`,
};
const answer = (page, sentences, lang) => ({ page, reply: `${sentences.map((s) => (/[.!?]$/.test(s) ? s : `${s}.`)).join(' ')} ${(MORE[lang] || MORE.ru)(page)}` });

/** Описание товара по странице, название которой прозвучало в вопросе («Что такое октобин?», «FEFCO 330»). */
function describeProduct(query, kb, lang, units) {
  const found = kb.listPages(lang).filter((page) => {
    if (isHome(page) || String(page.text || '').length > 350) return false;
    const title = contentWords(titleOf(page)).filter((w) => !GENERIC_RE.test(w));
    const code = title.find((w) => /^\d{3,4}$/.test(w));
    if (code && query.includes(code)) return true;
    const words = title.filter((w) => !/^\d+$/.test(w));
    return words.length > 0 && words.every((w) => has(query, w)) && (words.length > 1 || words[0].length >= 6);
  });
  if (found.length !== 1) return null;
  const sentences = units.filter((u) => u.page === found[0] && !u.isHeading).map((u) => u.text);
  return sentences.length ? answer(found[0], sentences.slice(0, 3), lang) : null;
}

// На «сколько» отвечает только предложение с числом, на «кто» — только строка «должность — имя».
const HOW_MANY_RE = /(?<!\p{L})(?:сколько|neçə|how\s+(?:many|much)|kaç)(?!\p{L})/iu;
const WHO_RE = /(?<!\p{L})(?:кто|kim|kimdir|who)(?!\p{L})/iu;

/**
 * Ответ предложением с сайта или null.
 * Предложение должно покрывать больше половины смысла вопроса (по редкости слов), иначе ответ был бы невпопад.
 */
export function findSiteAnswer(text, kb, lang) {
  if (!kb) return null;
  const query = contentWords(text).filter((w) => !GENERIC_RE.test(w));
  if (!query.length || (query.length === 1 && text.trim().split(/\s+/).length === 1)) return null;
  const { units, df } = indexOf(kb);
  const local = units.filter((u) => u.page.lang === lang);
  const product = describeProduct(query, kb, lang, local);
  if (product) return product;

  const weight = new Map(
    query.map((w) => {
      let n = 0;
      for (const [word, count] of df) if (sameWord(word, w)) n += count;
      return [w, Math.log(1 + units.length / (1 + n))];
    })
  );
  const total = query.reduce((sum, w) => sum + weight.get(w), 0);
  const fits = HOW_MANY_RE.test(text) ? (u) => /\d/.test(u.text) : WHO_RE.test(text) ? (u) => /\s[—–-]\s/.test(u.text) : () => true;
  let best = null;
  for (const u of local) {
    if (!fits(u)) continue;
    let score = 0;
    let direct = 0;
    for (const w of query) {
      if (has(u.words, w)) {
        score += weight.get(w);
        direct += 1;
      } else if (has(u.headingWords, w)) score += weight.get(w) * 0.6;
    }
    if (!direct) continue;
    const coverage = score / total;
    // При равном покрытии короткое предложение точнее длинного.
    const rank = coverage - Math.min(u.text.length, 600) / 2000;
    if (!best || rank > best.rank) best = { u, rank, coverage, direct };
  }
  if (!best || best.coverage < 0.5 || (best.direct < 2 && query.length > 2)) return null;
  const { u } = best;
  if (u.text.endsWith(':')) {
    // «Основные показатели контроля:» — ответ в перечислении ниже.
    const list = [];
    for (let i = local.indexOf(u) + 1; i < local.length && local[i].page === u.page && list.length < 8; i += 1) {
      list.push(local[i].text.replace(/[;.]$/, ''));
      if (!local[i].text.endsWith(';')) break;
    }
    return list.length ? answer(u.page, [`${u.text} ${list.join(', ')}`], lang) : null;
  }
  if (!u.isHeading) {
    // Страница товара — два-три предложения; одно без начала непонятно («Подходит для бутылок» — что подходит?).
    const whole = local.filter((x) => x.page === u.page && !x.isHeading).map((x) => x.text);
    return answer(u.page, String(u.page.text || '').length <= 350 && whole.length <= 3 ? whole : [u.text], lang);
  }
  // Совпал подзаголовок («Как оформить заказ») — отвечаем текстом под ним.
  const start = local.indexOf(u) + 1;
  const body = [];
  for (let i = start; i < local.length && local[i].page === u.page && !local[i].isHeading && body.length < 6; i += 1) body.push(local[i].text);
  return body.length ? answer(u.page, body, lang) : null;
}
