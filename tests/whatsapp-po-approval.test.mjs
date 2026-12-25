import assert from 'node:assert/strict';
import test from 'node:test';
import { approvalReply, forwardApproval } from '../modules/whatsapp/po-approval.mjs';

const POST = '*PO/2026-27/0012 needs approval*\nSupplier: ABC\nRef: 41';
const from = (chatId, caption) => ({ idMessage: 'M1', senderData: { chatId, sender: '91@c.us' }, messageData: caption ? { quotedMessage: { stanzaId: 'W1', caption } } : {} });

test('po approval 1: only the exact words about a PO are passed on from a group', () => {
  for (const text of ['APPROVED', 'approve', 'UNAPPROVED: too costly', 'Rejected', 'HOLD', 'on hold']) {
    assert.ok(approvalReply(from('1@g.us', POST), text), text);
    assert.equal(approvalReply(from('1@g.us'), text), null, `not about a PO: ${text}`);
    assert.equal(approvalReply(from('1@g.us', 'Can I take leave?'), text), null, `other chat: ${text}`);
    assert.equal(approvalReply(from('1@c.us', POST), text), null, `private: ${text}`);
  }
  for (const text of ['APPROVED PO/2026-27/0012', 'unapproved po/2026-27/0012: rate']) assert.ok(approvalReply(from('1@g.us'), text), text);
  for (const text of ['good morning', 'please approve', 'approved but call me', 'Hold the delivery', 'LINK 4F7A21C9', '', null]) assert.equal(approvalReply(from('1@g.us', POST), text), null, String(text));
});

test('po approval 2: the text replied to and the sender\'s number go along', () => {
  assert.deepEqual(approvalReply(from('1@g.us', POST), 'APPROVED'), { chatId: '1@g.us', sender: '91@c.us', phone: '91', id: 'M1', text: 'APPROVED', quoted: POST });
  const hidden = (senderPhoneNumber) => approvalReply({ ...from('1@g.us', POST), senderData: { chatId: '1@g.us', sender: '55@lid', senderPhoneNumber } }, 'APPROVED').phone;
  assert.equal(hidden(919876500001), '919876500001');
  assert.equal(hidden(0), null);
});

test('po approval 3: a failure is tried once more, then thrown', async () => {
  process.env.ERP_REPORTS_URL = 'https://erp.example/wa-reports';
  process.env.ERP_FORWARD_SECRET = 's3';
  const calls = [];
  const answers = (...oks) => async (url, init) => (calls.push(init), { ok: oks.shift(), status: 500 });
  await forwardApproval({ id: 'M1' }, answers(false, true));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['x-wa-forward'], 's3');
  assert.deepEqual(JSON.parse(calls[0].body), { approval: { id: 'M1' } });
  await assert.rejects(() => forwardApproval({}, answers(false, false)), /status 500/);
});
