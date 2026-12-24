/**
 * Письма менеджеру о заявках через Resend (https://resend.com/docs/api-reference/emails/send-email).
 * Только обычный текст: слова посетителя не могут подделать оформление письма.
 * Содержимое зависит только от заявки: при повторе с тем же Idempotency-Key Resend не отправит второе письмо.
 */
import { formatLeadMessage } from './telegram.mjs';

export const RESEND_API = 'https://api.resend.com/emails';

const oneLine = (s) => String(s || '').replace(/[\s\u0000-\u001f]+/g, ' ').trim();

export function formatLeadEmail(lead, { prefix = '' } = {}) {
  const c = lead.contact || {};
  const s = lead.specification || {};
  const subject = [prefix, `Заявка ${lead.leadId}:`, [c.name, s.product || 'товар не указан', s.quantity ? `${Number(s.quantity).toLocaleString('ru-RU')} шт.` : ''].filter(Boolean).join(', ')]
    .map(oneLine)
    .filter(Boolean)
    .join(' ')
    .slice(0, 200);
  const transcript = (lead.transcript || []).map((m) => `${m.role === 'assistant' ? 'Помощник' : 'Клиент'}: ${m.content}`);
  return { subject, text: [formatLeadMessage(lead), ...(transcript.length ? ['', 'Переписка в чате:', '', transcript.join('\n\n')] : [])].join('\n') };
}

export function emailRequest({ apiKey, from, to, prefix, lead }) {
  const { subject, text } = formatLeadEmail(lead, { prefix });
  return {
    url: RESEND_API,
    init: {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `lead/${lead.leadId}` },
      body: JSON.stringify({ from, to, subject, text, ...(lead.contact?.email ? { reply_to: lead.contact.email } : {}) }),
    },
  };
}
