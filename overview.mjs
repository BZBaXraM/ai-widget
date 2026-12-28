/**
 * «Расскажи всё, что знаешь»: короткий обзор, а дальше рассказ по частям.
 *
 * Какая часть сейчас, решает сервер по репликам посетителя, а не модель: сама она то открывала страницу сайта,
 * то выдавала всё сразу (проверка живого чата 29.12.2026). Состояние не хранится, как и заказ в order-flow.mjs.
 */
import { isAffirmation } from './order-flow.mjs';

const full = (body) => new RegExp(`^[\\s\\p{P}]*(?:${body})[\\s\\p{P}]*$`, 'iu');

// Только просьба целиком: «расскажи всё, что знаешь о FEFCO 330» — обычный вопрос, он уходит модели.
const OVERVIEW = full(
  '(?:(?:расскаж|дай|скаж|напиш|выда)\\p{L}*\\s+)?(?:(?:мне|нам)\\s+)?(?:вообще\\s+)?(?:' +
    'вс[её],?\\s+что\\s+(?:(?:ты|вы)\\s+)?(?:знае\\p{L}*|(?:у\\s+(?:тебя|вас)\\s+)?есть)|всю\\s+информаци\\p{L}*' +
    ')(?:\\s+(?:о|об|про)\\s+(?:себе|вас|компании|компанию|фабрике|фабрику|flazer))?|' +
    '(?:mənə\\s+)?(?:(?:flazer|şirkət|fabrik)\\s+(?:haqqında|haqda|barədə)\\s+)?(?:bütün|butun|hər\\s+şeyi?)\\s+(?:nə\\s+)?(?:bildiy\\p{L}*|bilirsən\\p{L}*|məlumat\\p{L}*)(?:\\s+(?:məlumat\\p{L}*|hər\\s+şeyi?|nə|varsa|var))*(?:\\s+(?:ver|de|danış|yaz|söylə|göndər)\\p{L}*)?|' +
    '(?:(?:please\\s+)?(?:tell|give)\\s+me\\s+)?(?:everything|all)\\s+(?:that\\s+)?(?:you\\s+(?:know|have)|(?:the\\s+)?information)(?:\\s+about\\s+(?:you|yourself|flazer|the\\s+(?:company|factory)))?|' +
    '(?:bana\\s+)?(?:bildiğin(?:iz)?\\s+her\\s+şeyi?|(?:tüm|bütün)\\s+bilgi\\p{L}*)(?:\\s+(?:anlat|ver|söyle|yaz)\\p{L}*)?'
);
// Слова вокруг перечислены: «оплатить по частям» и «partiyanı hissə-hissə götürmək» — вопросы о заказе.
const TELL =
  '(?:расскаж|рассказыв|дай|дава|отве[тч]|пиш|напиш|говор|скаж|объясн|информаци|вс[её]|мне|пожалуйста|лучше|cavab|məlumat|ver|de(?!\\p{L})|deyin|danış|yaz|izah|et|mənə|bunu|zəhmət|olmasa|hamısını|answer|tell|give|explain|write|information|me|it|please|the|your|cevap|bilgi|anlat|söyle|bana|lütfen)\\p{L}*';
const IN_PARTS = full(
  `(?:${TELL}\\s+){0,4}(?:по\\s+частям|частями|hissə[\\s-]+hissə|hisse[\\s-]+hisse|(?:in|by)\\s+parts|part\\s+by\\s+part|(?:parça|bölüm)[\\s-]+(?:parça|bölüm))(?:[\\s,]+${TELL}){0,3}`
);
const CONTINUE = full(
  '(?:(?:ну|да|bəli|hə|yes|evet)[\\s,]+)?(?:aha|дальше|далее|ещ[её]|продолж\\p{L}*|davam(?:\\s+(?:et|edin|elə|eləyin))?|sonra|növbəti|next|continue|go\\s+on|more|devam(?:\\s+(?:et|edin))?)'
);

export const isOverviewRequest = (text) => OVERVIEW.test(String(text || '').replace(/İ/g, 'i'));

/** Части рассказа: topic — что в неё входит (для модели), title — заголовок на языке ответа. */
export const PARTS = Object.freeze([
  { topic: 'продукция: гофрокартон, виды коробок, профили, марки, печать', title: { ru: 'продукция', az: 'məhsullar', en: 'products', tr: 'ürünler' } },
  { topic: 'условия заказа: минимальный тираж, чертёж и образец, расчёт, срок, оплата', title: { ru: 'условия заказа', az: 'sifariş şərtləri', en: 'order terms', tr: 'sipariş koşulları' } },
  { topic: 'производство: годы основания и запуска, площадь, выпуск в день, контроль качества', title: { ru: 'производство', az: 'istehsal', en: 'production', tr: 'üretim' } },
  { topic: 'контакты: самовывоз с фабрики, адрес, часы работы, телефоны и e-mail', title: { ru: 'контакты', az: 'əlaqə', en: 'contacts', tr: 'iletişim' } },
]);

/**
 * Что сейчас просит посетитель: { kind: 'overview' } — короткий обзор, { kind: 'part', index } — очередная часть,
 * { kind: 'done' } — все части уже рассказаны, null — обычный вопрос. Любая другая реплика рассказ прерывает.
 */
export function overviewStep({ message, history = [] }) {
  let step = null;
  const said = history.filter((m) => m.role === 'user').map((m) => m.content);
  for (const raw of [...said, message]) {
    const text = String(raw || '').replace(/İ/g, 'i');
    const overview = isOverviewRequest(text);
    const inParts = IN_PARTS.test(text);
    if (!overview && !inParts && !(step && (isAffirmation(text) || CONTINUE.test(text)))) step = null;
    else if (!step || step.kind === 'done') step = overview ? { kind: 'overview' } : inParts ? { kind: 'part', index: 0 } : step;
    // Обзор только что был, а просят ещё — рассказываем по частям.
    else {
      const index = step.kind === 'part' ? step.index + 1 : 0;
      step = index < PARTS.length ? { kind: 'part', index } : { kind: overview ? 'overview' : 'done' };
    }
  }
  return step;
}

const HEADING = {
  ru: (n, title) => `Часть ${n} — ${title}:`,
  az: (n, title) => `${n}-${['ci', 'ci', 'cü', 'cü'][n - 1]} hissə — ${title}:`,
  en: (n, title) => `Part ${n} — ${title}:`,
  tr: (n, title) => `${n}. bölüm — ${title}:`,
};
const GO_ON = { ru: 'Продолжить?', az: 'Davam edim?', en: 'Shall I go on?', tr: 'Devam edeyim mi?' };
const WHAT_ELSE = { ru: 'О чём рассказать подробнее?', az: 'Hansı mövzunu ətraflı danışım?', en: 'What would you like to know more about?', tr: 'Hangi konuyu ayrıntılı anlatayım?' };

/** Строка для модели перед вопросом посетителя (prompt.mjs#buildChatMessages). */
export function overviewLine(step, lang) {
  const pick = (map) => map[lang] || map.ru;
  if (step?.kind === 'done')
    return `Все части рассказа о фабрике посетитель уже получил. Новую часть не начинай и ничего не пересказывай: одной фразой спроси, о чём рассказать подробнее (${PARTS.map((p) => pick(p.title)).join(', ')}).\n\n`;
  if (step?.kind !== 'part') return '';
  const { topic, title } = PARTS[step.index];
  const last = step.index === PARTS.length - 1;
  return (
    `Посетитель слушает рассказ о фабрике по частям. Сейчас часть ${step.index + 1} из ${PARTS.length} — ${topic}. ` +
    `Напиши только её: начни с «**${pick(HEADING)(step.index + 1, pick(title))}**», затем 2–4 предложения; другие части не пересказывай, страницу не открывай. ` +
    `Последняя фраза — «${pick(last ? WHAT_ELSE : GO_ON)}»\n\n`
  );
}
