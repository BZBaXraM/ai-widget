/**
 * Уведомления менеджеру о заявках в Telegram.
 * Текст отправляется без разметки: слова посетителя не могут подделать оформление или ссылку-текст.
 */
const LANG = { ru: 'русский', az: 'азербайджанский', en: 'английский', tr: 'турецкий' };
export const TELEGRAM_API = 'https://api.telegram.org';

export function formatLeadMessage(lead) {
  const c = lead.contact || {};
  const s = lead.specification || {};
  const row = (label, value) => (value ? `${label}: ${value}` : null);
  // Дата в файле могла испортиться: заявку всё равно нужно отправить.
  const created = Number.isNaN(Date.parse(lead.createdAt)) ? new Date() : new Date(lead.createdAt);
  const when = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Baku', dateStyle: 'short', timeStyle: 'short' }).format(created);
  return [
    `Новая заявка ${lead.leadId}`,
    '',
    row('Телефон', c.phone),
    row('E-mail', c.email),
    row('Имя', c.name),
    row('Компания', c.company),
    // Товар не распознан — показываем слова посетителя, иначе менеджер получит один телефон без повода.
    s.product ? row('Товар', s.product) : row('Из переписки', s.purpose),
    row('Конструкция', s.construction),
    row('Размеры', s.dimensions),
    row('Тираж', s.quantity ? `${Number(s.quantity).toLocaleString('ru-RU')} шт.` : ''),
    row('Печать', s.printing),
    row('Желаемый срок', s.desiredDeadline),
    ...(lead.warnings || []).map((w) => `⚠️ ${w}`),
    row('Уточнить', (lead.openQuestions || []).join('; ')),
    '',
    `Язык клиента: ${LANG[lead.lang] || lead.lang}. Время: ${when} (Баку)`,
  ]
    .filter((x) => x !== null)
    .join('\n')
    .slice(0, 4000);
}

export function telegramRequest({ token, chatId, text }) {
  return {
    url: `${TELEGRAM_API}/bot${token}/sendMessage`,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } }),
    },
  };
}
