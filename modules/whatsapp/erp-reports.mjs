// Director asks for an ERP report (check-in, weekly or monthly sales): forwarded to the ERP's
// wa-reports edge function, which answers with the message text. The ERP decides who may ask.

const reportCommands = new Set(['raw material stock', 'production plans', 'shortages', 'bom', 'what can we make', 'production report']);

// Green API documents a button tap as templateButtonsReplyMessage; the other reply shapes are kept too.
const buttonReplies = ['interactiveButtonsResponse', 'templateButtonReplyMessage', 'buttonsResponseMessage'];

export function erpButtonText(messageData) {
  const id = buttonReplies.map(key => messageData?.[key]?.selectedId ?? messageData?.[key]?.selectedButtonId).find(v => typeof v === 'string');
  if (typeof id !== 'string' || !id.startsWith('erp:')) return null;
  const command = id.slice(4);
  return reportCommands.has(command) ? command : null;
}

const subject = /\b(check ?-?ins?|attendance|hazri|sales)\b/;
const reportWord = /\b(report|summary|weekly|monthly|week|month|hafte|mahine)\b/;
// Task wording means this is a Delegation request, not a report request.
const taskWord = /\b(task|assign|remind|create|add|due|tomorrow|delete|close|cancel)\b|#\d/;

/** Short, whole-message requests only: a wrong forward costs more than one extra model call. */
export function isErpReportRequest(text) {
  const t = String(text || '').toLowerCase().replace(/[^a-z0-9\s#-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 300 || taskWord.test(t)) return false;
  if (/\b[a-z]{2,6}-(pp|sf|rm)-\d+\b/.test(t) || /^erp\s/.test(t) || /\b(production|inventory|stock|raw materials?|bom|shortages?|what can we (make|manufacture)|kya bana sakte)\b/.test(t)) return true;
  if (t.length > 60) return false;
  if (/^(erp )?reports?$/.test(t)) return true;
  return subject.test(t) && (reportWord.test(t) || /^(check ?-?ins?|attendance)( (today|yesterday|kal))?$/.test(t));
}

/** @returns {Promise<string[]>} message texts to send back */
export async function fetchErpReport({ chatId, text }, fetchImpl = fetch) {
  const { ERP_REPORTS_URL, ERP_FORWARD_SECRET } = process.env;
  if (!ERP_REPORTS_URL || !ERP_FORWARD_SECRET) return ['ERP reports are not configured.'];
  const response = await fetchImpl(ERP_REPORTS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-wa-forward': ERP_FORWARD_SECRET },
    body: JSON.stringify({ chatId, text }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`ERP reports failed with status ${response.status}.`);
  const body = await response.json();
  if (body.menuSent === true) return [];
  return Array.isArray(body.messages) && body.messages.length ? body.messages.map(String) : ['No report returned.'];
}
