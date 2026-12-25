// PO approval in the ERP's WhatsApp group. This app owns the bot number's incoming messages, so it passes on
// what looks like a decision or a one-time code; the ERP reads it, checks the sender and words the answer.

const looksLikeReply = /^\s*(?:po\/\S+[\s:.,-]*)?(?:approve|reject|hold\b|(?:put\s+)?on\s*-?hold|link\s+[0-9a-f]{8}\s*$)/i;

/** The ERP's `approval` body for a group message, or null when it is not one. */
export function approvalReply(payload, text) {
  const { chatId, sender } = payload?.senderData ?? {};
  if (!chatId?.endsWith('@g.us') || !sender || !text || !looksLikeReply.test(text)) return null;
  const data = payload.messageData;
  const quoted = data?.quotedMessage?.stanzaId ?? data?.extendedTextMessageData?.stanzaId ?? null;
  return { chatId, sender, id: payload.idMessage, text, quoted };
}

/** @returns {Promise<string[]>} texts to send to the group; none when the ERP has nothing to say */
export async function forwardApproval(approval, fetchImpl = fetch) {
  const { ERP_REPORTS_URL, ERP_FORWARD_SECRET } = process.env;
  if (!ERP_REPORTS_URL || !ERP_FORWARD_SECRET) return [];
  const response = await fetchImpl(ERP_REPORTS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-wa-forward': ERP_FORWARD_SECRET },
    body: JSON.stringify({ approval }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`ERP approval failed with status ${response.status}.`);
  const { messages } = await response.json();
  return Array.isArray(messages) ? messages.map(String) : [];
}
