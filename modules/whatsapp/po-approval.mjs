// PO approval in the ERP's WhatsApp group. The ERP sends from another number that cannot receive, so this app's bot number
// sits in the group only to read. It passes on the exact approval words about a PO, and never writes there:
// the ERP checks the sender and answers from its own number.

const PO = 'PO\\/\\d{4}-\\d{2}\\/\\d{4,}';
const command = new RegExp(`^(?:approved?|unapproved?|reject(?:ed)?|(?:on\\s+)?hold)(\\s+${PO})?\\s*(?:[.!]|:[\\s\\S]*)?$`, 'i');
const aboutPo = new RegExp(`^\\*?${PO} `, 'i');

/** The ERP's `approval` body for a group message, or null when it is not one. */
export function approvalReply(payload, text) {
  const { chatId, sender, senderPhoneNumber } = payload?.senderData ?? {};
  if (!chatId?.endsWith('@g.us') || !sender || !text) return null;
  const said = command.exec(text.trim());
  const reply = payload.messageData?.quotedMessage;
  const quoted = reply?.caption || reply?.textMessage || null;
  if (!said || !(said[1] || aboutPo.test(quoted ?? ''))) return null;
  // WhatsApp may give a hidden id (…@lid) as the sender; the number then comes on its own, or 0 when it is hidden too.
  const phone = senderPhoneNumber ? String(senderPhoneNumber) : (/^(\d+)@c\.us$/.exec(sender)?.[1] ?? null);
  return { chatId, sender, phone, id: payload.idMessage, text, quoted };
}

/** Tried twice: the ERP counts a message only once, by its id. */
export async function forwardApproval(approval, fetchImpl = fetch) {
  const { ERP_REPORTS_URL, ERP_FORWARD_SECRET } = process.env;
  if (!ERP_REPORTS_URL || !ERP_FORWARD_SECRET) return;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetchImpl(ERP_REPORTS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-wa-forward': ERP_FORWARD_SECRET },
        body: JSON.stringify({ approval }),
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw new Error(`ERP approval failed with status ${response.status}.`);
      return;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}
