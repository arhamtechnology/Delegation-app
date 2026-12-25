import assert from 'node:assert/strict';
import test from 'node:test';
import { approvalReply, forwardApproval } from '../modules/whatsapp/po-approval.mjs';

const from = (chatId, messageData = {}) => ({ idMessage: 'M1', senderData: { chatId, sender: '91@c.us' }, messageData });

test('po approval 1: only group messages that look like a decision or a code are passed on', () => {
  for (const text of ['Approve', 'approved', 'Reject: too costly', 'HOLD', 'on hold', 'PO/2026-27/0012 approve', 'LINK 4F7A21C9']) {
    assert.ok(approvalReply(from('1@g.us'), text), text);
    assert.equal(approvalReply(from('1@c.us'), text), null, `private: ${text}`);
  }
  for (const text of ['good morning', 'please approve', 'holiday tomorrow', 'link https://x.com', '', null]) assert.equal(approvalReply(from('1@g.us'), text), null, String(text));
});

test('po approval 2: the message replied to is passed on in both shapes', () => {
  const want = { chatId: '1@g.us', sender: '91@c.us', id: 'M1', text: 'Approve', quoted: 'W1' };
  assert.deepEqual(approvalReply(from('1@g.us', { quotedMessage: { stanzaId: 'W1' } }), 'Approve'), want);
  assert.deepEqual(approvalReply(from('1@g.us', { extendedTextMessageData: { stanzaId: 'W1' } }), 'Approve'), want);
  assert.equal(approvalReply(from('1@g.us'), 'Approve').quoted, null);
});

test('po approval 3: the ERP answers, and a failure is thrown', async () => {
  process.env.ERP_REPORTS_URL = 'https://erp.example/wa-reports';
  process.env.ERP_FORWARD_SECRET = 's3';
  let seen;
  const ok = async (url, init) => ((seen = init), { ok: true, json: async () => ({ messages: ['done'] }) });
  assert.deepEqual(await forwardApproval({ id: 'M1' }, ok), ['done']);
  assert.equal(seen.headers['x-wa-forward'], 's3');
  assert.deepEqual(JSON.parse(seen.body), { approval: { id: 'M1' } });
  await assert.rejects(() => forwardApproval({}, async () => ({ ok: false, status: 500 })), /status 500/);
});
