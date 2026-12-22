import assert from 'node:assert/strict';
import test from 'node:test';
import { deliveredReportPages, erpButtonText, fetchErpLockout, fetchErpReport, isErpReportRequest, lastLoopReply, routesToErp } from '../modules/whatsapp/erp-reports.mjs';

test('erp reports 1: report requests are forwarded, task wording is not', () => {
  for (const text of ['check-in report', 'Checkin report yesterday', 'weekly sales report', 'sales report this month', 'monthly sales', 'attendance', 'reports', 'production plans', 'ERP TV-104', 'what can we make?', 'motor ka stock kitna hai?']) {
    assert.equal(isErpReportRequest(text), true, text);
  }
  for (const text of ['create task sales report for Ravi due friday', '#12 done', 'overdue tasks', 'assign stock count to Ravi', 'mis report', 'remind Varun to send the sales report', '']) {
    assert.equal(isErpReportRequest(text), false, text);
  }
});

test('erp reports 2: the forward carries the secret and returns the messages', async () => {
  process.env.ERP_REPORTS_URL = 'https://erp.example/functions/v1/wa-reports';
  process.env.ERP_FORWARD_SECRET = 's3';
  let seen;
  const fake = async (url, init) => {
    seen = { url, init };
    return { ok: true, json: async () => ({ ok: true, messages: ['hello'] }) };
  };
  assert.deepEqual(await fetchErpReport({ chatId: '1@c.us', text: 'check-in report' }, fake), ['hello']);
  assert.equal(seen.init.headers['x-wa-forward'], 's3');
  assert.deepEqual(JSON.parse(seen.init.body), { chatId: '1@c.us', text: 'check-in report' });
  const failing = async () => ({ ok: false, status: 500 });
  await assert.rejects(() => fetchErpReport({ chatId: '1@c.us', text: 'x' }, failing), /status 500/);
});

test('Green API button selections route only to predefined read-only ERP commands', () => {
  const button = selectedId => erpButtonText({ typeMessage: 'interactiveButtonsResponse', interactiveButtonsResponse: { selectedId, selectedDisplayText: 'cancel' } });
  for (const command of ['raw material stock', 'production plans', 'shortages', 'bom', 'what can we make', 'production report']) {
    assert.equal(button('erp:' + command), command);
    assert.equal(isErpReportRequest(command), true);
  }
  assert.equal(button('erp:cancel'), null);
  assert.equal(button('1'), null);
  const tap = { typeMessage: 'templateButtonsReplyMessage', templateButtonReplyMessage: { stanzaId: 'B', selectedIndex: 0, selectedId: 'erp:bom', selectedDisplayText: 'Bill of materials' } };
  assert.equal(erpButtonText(tap), 'bom');
  assert.equal(erpButtonText({ typeMessage: 'textMessage', textMessageData: { textMessage: 'erp:bom' } }), null);
});

test('erp lockout: only a handled ERP answer is relayed; anything else lets Delegation go on', async () => {
  process.env.ERP_LOCKOUT_URL = 'https://erp.example/functions/v1/erp-lockout';
  process.env.ERP_FORWARD_SECRET = 's3';
  let seen;
  const answer = (body, ok = true) => async (url, init) => { seen = { url, init }; return { ok, status: ok ? 200 : 500, json: async () => body }; };
  assert.deepEqual(await fetchErpLockout({ chatId: '1@c.us', text: 'lockout' }, answer({ handled: true, messages: ['Reply YES'] })), ['Reply YES']);
  assert.equal(seen.url, process.env.ERP_LOCKOUT_URL);
  assert.equal(seen.init.headers['x-wa-forward'], 's3');
  assert.equal(await fetchErpLockout({ chatId: '1@c.us', text: 'yes' }, answer({ handled: false, messages: [] })), null);
  assert.equal(await fetchErpLockout({ chatId: '1@c.us', text: 'yes' }, answer({}, false)), null);
  assert.equal(await fetchErpLockout({ chatId: '1@c.us', text: 'yes' }, async () => { throw new Error('down'); }), null);
  delete process.env.ERP_LOCKOUT_URL;
  assert.equal(await fetchErpLockout({ chatId: '1@c.us', text: 'yes' }, answer({ handled: true, messages: ['x'] })), null);
});

test('director production follow-ups stay with ERP only during a recent ERP exchange', async () => {
  const recent = { sender: 'bot-erp', created_at: new Date().toISOString() };
  for (const text of ['white','what about 500 pcs?']) {
    assert.equal(await routesToErp(text, async () => recent), true);
    for (const previous of [null, { ...recent, sender: 'bot' }, { ...recent, created_at: '2020-01-01' }]) {
      assert.equal(await routesToErp(text, async () => previous), false);
    }
  }
  assert.equal(await routesToErp('assign a task', async () => recent), false);
});

test('Loop forwards the ERP recipient separately from the thread for reports and lockout confirmations', async () => {
  process.env.ERP_REPORTS_URL = 'https://erp.example/reports';
  process.env.ERP_LOCKOUT_URL = 'https://erp.example/lockout';
  process.env.ERP_FORWARD_SECRET = 'test';
  for (const [forward, assistant, text] of [
    [fetchErpReport, 'production-master', 'next'],
    [fetchErpLockout, 'chief-of-staff', 'yes'],
  ]) {
    const loopThread = 'loop:00000000-0000-4000-8000-000000000001:' + assistant;
    const fake = async (_, init) => {
      assert.deepEqual(JSON.parse(init.body), { loopRecipient: '1@c.us', loopThread, text });
      return Response.json({ handled: true, messages: ['reply'] });
    };
    assert.deepEqual(await forward({ chatId: '1@c.us', text, loopThread }, fake), ['reply']);
  }
});

test('Loop mirrors only production report pages WhatsApp has confirmed', () => {
  assert.deepEqual(deliveredReportPages([
    { period_start: '2026-12-11', sent_at: '2026-12-11 04:30:06.720461+00', messages: ['a', 'b', 'c'], next_message: 2 },
    { period_start: '2026-12-10', sent_at: '2026-12-10 04:30:05.926019+00', messages: ['x'], next_message: 1 },
    { period_start: '2026-12-09', sent_at: '2026-12-09 04:30:07.265734+00', messages: null, next_message: 0 },
  ]), [
    { id: '2026-12-10:0', period: '2026-12-10', at: '2026-12-10T04:30:05.926Z', body: 'x' },
    { id: '2026-12-11:0', period: '2026-12-11', at: '2026-12-11T04:30:06.720Z', body: 'a' },
    { id: '2026-12-11:1', period: '2026-12-11', at: '2026-12-11T04:30:06.720Z', body: 'b' },
  ]);
});

test('Harmony feasibility goes to production, assignments stay in Delegation', () => {
  for (const text of ['Harmony 500 pc', 'Can we make Harmony 500 pc?', 'Harmony 500 pc can be made or not?', 'Can 500 pcs of Harmony be made?']) assert.ok(isErpReportRequest(text));
  assert.equal(isErpReportRequest('Assign Vipul to check if Harmony 500 pc can be made'), false);
});

test('ERP sends WhatsApp PDF once and mirrors only confirmed documents in Loop', async () => {
  const file = { caption: 'Daily production', fileName: 'production.pdf', pdf: 'JVBERi0=' };
  const request = { chatId: 'private', text: 'production report' };
  const sent = [];
  const messages = await fetchErpReport({ ...request, onDocument: value => sent.push(value) },
    async () => Response.json({ documentSent: true, messages: [file.caption] }));
  assert.deepEqual(messages, []);
  assert.deepEqual(sent, [{ caption: file.caption }]);
  await fetchErpReport({ ...request, loopThread: 'thread', onDocument: value => sent.push(value) },
    async () => Response.json({ document: file, messages: [file.caption] }));
  assert.deepEqual(sent[1], file);
  const row = { period_start: '2026-12-16', sent_at: '2026-12-16T06:00:00Z', messages: [JSON.stringify(file)] };
  assert.equal(deliveredReportPages([{ ...row, next_message: 0 }]).length, 0);
  assert.equal(deliveredReportPages([{ ...row, next_message: 1 }])[0].pdf, file.pdf);
});

test('batch questions support sizes, numeric brands, quantity first and product codes', () => {
  for (const text of ['9Greens Airy 500 pcs', '32" CLOUD TV 100 units', '500 pcs of ATPL-3400', 'SF-0004 40 pcs', 'How many coolers can we make?']) {
    assert.equal(isErpReportRequest(text), true, text);
  }
  for (const text of ['500 pcs', 'for 500 pcs', 'Assign Vipul to assemble 500 pcs of ATPL-3400']) assert.equal(isErpReportRequest(text), false);
});

test('Loop: a follow-up goes to the ERP only when the last reply came from it', async () => {
  const history = (body) => [{ direction: 'out', body: 'older' }, { direction: 'in', body: 'q' }, { direction: 'out', body }];
  const route = (body) => routesToErp('white', async () => lastLoopReply(history(body)));
  assert.equal(await route('No.\nStock as of 16/12/2026'), true);
  assert.equal(await route('Morning figures · 10 Dec'), true);
  assert.equal(await route('Which Vipul?'), false);
  assert.equal(await routesToErp('white', async () => lastLoopReply([])), false);
  for (const text of ['production fms', 'which production plans are late', 'overdue production plans']) assert.equal(isErpReportRequest(text), false, text);
  assert.equal(isErpReportRequest('latest production plans'), true);
});
