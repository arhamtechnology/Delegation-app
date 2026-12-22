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

/** Deadlines live in the FMS, not in the ERP's stock and plan figures. Short, whole-message requests only: a wrong forward costs more than one extra model call. */
export function isErpReportRequest(text) {
  const t = String(text || '').toLowerCase().replace(/[^a-z0-9\s#-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 300 || taskWord.test(t) || /\b(fms|overdue|late|delayed)\b/.test(t)) return false;
  if (/\b[a-z]{2,6}-(pp|sf|rm)-\d+\b/.test(t) || /^erp\s/.test(t) || /\b(production|inventory|stock|raw materials?|bom|shortages?|what can we (make|manufacture)|kya bana sakte)\b/.test(t)) return true;
  if (/\b(?:can (?:we|i) (?:make|assemble|produce|manufacture)|can (?:be )?(?:made|assembled|produced|manufactured)|can .+ be (?:made|assembled|produced|manufactured)|\d+\s*(?:pcs?|pieces|units)\b.*(?:possible|feasible|ban sakte))\b/.test(t)) return true;
  // Models can start with a size, brand number or SKU. Leave bare quantities
  // and "what about 500 pcs" to recent-thread routing.
  if (/\b(?:how many|how much)\b.*\b(?:make|produce|assemble|manufacture)\b/.test(t)) return true;
  if (!/^(?:what about|how about|and|for) /.test(t) && (
    /^(?=.*[a-z].* )[a-z0-9 -]+ \d+\s*(?:pcs?|pieces?|units?)$/.test(t) ||
    /^\d+\s*(?:pcs?|pieces?|units?) (?:of )?.*[a-z]/.test(t)
  )) return true;
  if (t.length > 60) return false;
  if (/^(erp )?reports?$/.test(t)) return true;
  return subject.test(t) && (reportWord.test(t) || /^(check ?-?ins?|attendance)( (today|yesterday|kal))?$/.test(t));
}

// Only consult the previous reply for standalone variant, quantity or pagination answers.
export async function routesToErp(text, lastOutgoing) {
  if (isErpReportRequest(text)) return true;
  const value = String(text).trim().toLowerCase().replace(/[?!.]+$/, '').trim();
  if (!value || value.length > 160 || taskWord.test(value)) return false;
  const previous = await lastOutgoing();
  return previous?.sender === 'bot-erp' && Date.now() - Date.parse(previous.created_at) < 86400000;
}

/** Loop keeps no transcript in wa_messages: the client's last reply shows whether an ERP exchange is open. */
export function lastLoopReply(history) {
  const last = history.findLast((line) => line.direction === 'out');
  return last && { sender: /(^Morning figures|\nStock as of )/.test(last.body) ? 'bot-erp' : 'bot', created_at: new Date().toISOString() };
}

export function needsVariantMatch(text) {
  return !isErpReportRequest(text) && !/^(?:(?:what about|how about|and|for)\s+)?(?:next(?: 8)?|[0-9][0-9,]*(?:\s*(?:pcs?|pieces|units))?)[?!.]*$/i.test(text.trim());
}

/** @returns {Promise<string[]>} message texts to send back */
export async function fetchErpReport({ chatId, text, variantOnly = false, loopThread, onDocument }, fetchImpl = fetch) {
  const { ERP_REPORTS_URL, ERP_FORWARD_SECRET } = process.env;
  if (!ERP_REPORTS_URL || !ERP_FORWARD_SECRET) return ['ERP reports are not configured.'];
  const response = await fetchImpl(ERP_REPORTS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-wa-forward': ERP_FORWARD_SECRET },
    body: JSON.stringify({ ...(loopThread ? { loopRecipient: chatId, loopThread } : { chatId }), text, ...(variantOnly ? { variantOnly } : {}) }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(`ERP reports failed with status ${response.status}.`);
  const body = await response.json();
  if (variantOnly && body.handled === false) return null;
  if (body.documentSent === true || (loopThread && body.document)) {
    await onDocument?.(body.document ?? { caption: body.messages[0] });
    return [];
  }
  if (body.menuSent === true) return [];
  return Array.isArray(body.messages) && body.messages.length ? body.messages.map(String) : ['No report returned.'];
}

/**
 * Emergency lockout lives in the ERP's erp-lockout function, which checks the sender itself.
 * @returns {Promise<string[] | null>} reply texts, or null when the ERP did not handle the text or could not be reached
 */
export async function fetchErpLockout({ chatId, text, loopThread }, fetchImpl = fetch) {
  const { ERP_LOCKOUT_URL, ERP_FORWARD_SECRET } = process.env;
  if (!ERP_LOCKOUT_URL || !ERP_FORWARD_SECRET) return null;
  try {
    const response = await fetchImpl(ERP_LOCKOUT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-wa-forward': ERP_FORWARD_SECRET },
      body: JSON.stringify({ ...(loopThread ? { loopRecipient: chatId, loopThread } : { chatId }), text }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) return null;
    const body = await response.json();
    return body.handled === true && Array.isArray(body.messages) && body.messages.length ? body.messages.map(String) : null;
  } catch {
    return null;
  }
}

/**
 * Production report pages WhatsApp has confirmed, oldest first, from wa_report_log rows.
 * A page at next_message may be mid-send, so only pages before it count. `at` is when the day's run began.
 * @param {{ period_start: string, sent_at: string, messages: string[] | null, next_message: number }[]} rows
 */
export function deliveredReportPages(rows) {
  return [...rows].sort((a, b) => a.period_start.localeCompare(b.period_start)).flatMap(row =>
    (row.messages ?? []).slice(0, row.next_message).map((body, page) => {
      const document = body.startsWith('{"caption":') ? JSON.parse(body) : null;
      return { id: `${row.period_start}:${page}`, period: row.period_start, at: new Date(row.sent_at).toISOString(),
        ...(document ? { body: document.caption, pdf: document.pdf, fileName: document.fileName } : { body }) };
    }));
}
