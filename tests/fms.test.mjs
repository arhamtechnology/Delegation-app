import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFmsMessages, dueAt, feedRowToItem, fetchFmsFeed, itemStatus, planFmsAlerts } from '../modules/fms/fms.mjs';

const steps = new Map([
  ['approval', { name: 'Order approval', eta_minutes: 120, doer_id: 'tuk', doerName: 'Tukeshwar' }],
  ['invoice', { name: 'Invoice', eta_minutes: 180, doer_id: null, doerName: null }],
]);
const start = '2026-11-26T04:00:00.000Z'; // 9:30 AM India
const item = { key: 'approval:o1', step: 'approval', order_no: 'OD-29', customer: 'Sharma Traders', ref: null, started_at: start };
const at = (minutes) => new Date(Date.parse(start) + minutes * 60000);
const stages = (minutes, list = [item]) => planFmsAlerts(list, steps, at(minutes)).map((alert) => alert.stage);

test('fms 1: due time and status follow the step ETA', () => {
  const step = steps.get('approval');
  assert.equal(dueAt(item, step), '2026-11-26T06:00:00.000Z');
  assert.equal(itemStatus(item, step, at(119)), 'pending');
  assert.equal(itemStatus(item, step, at(121)), 'overdue');
  assert.equal(itemStatus({ ...item, done_at: at(100).toISOString() }, step, at(500)), 'done');
  assert.equal(itemStatus({ ...item, done_at: at(130).toISOString() }, step, at(500)), 'late');
  assert.equal(itemStatus({ ...item, cancelled: true }, step, at(10)), 'cancelled');
});

test('fms 2: alerts at start, 30 min before the ETA, at the ETA and 1 hour after, never for stale work', () => {
  assert.deepEqual(stages(1), ['assigned']);
  assert.deepEqual(stages(31), []);
  assert.deepEqual(stages(95), ['due_soon']);
  assert.deepEqual(stages(120), ['overdue']);
  assert.deepEqual(stages(181), ['escalated']);
  assert.deepEqual(stages(300), []);
  assert.deepEqual(planFmsAlerts([{ ...item, step: 'unknown' }], steps, at(1)), []);
});

test('fms 3: EAs get every stage, directors only the escalation, doers nothing', () => {
  const invoice = { ...item, key: 'invoice:d1', step: 'invoice', ref: 'DSP-7' };
  const fresh = [...planFmsAlerts([item], steps, at(1)), ...planFmsAlerts([invoice], steps, at(1))];
  const late = planFmsAlerts([item], steps, at(181));
  const messages = buildFmsMessages([...fresh, ...late], ['92222@c.us'], ['93333@c.us'], 'Order FMS');
  assert.deepEqual(messages.map((message) => message.chatId).sort(), ['92222@c.us', '93333@c.us']);
  const ea = messages.find((message) => message.chatId === '92222@c.us').text;
  const director = messages.find((message) => message.chatId === '93333@c.us').text;
  assert.match(ea, /🆕 Order FMS · New pending work/);
  assert.match(ea, /Step: Invoice\nOrder: OD-29 · Sharma Traders\nDispatch: DSP-7/);
  assert.match(ea, /Doer: Not assigned/);
  assert.match(ea, /Still pending 1 hour[^]*Doer: Tukeshwar/);
  assert.doesNotMatch(director, /New pending work/);
  assert.match(director, /Still pending 1 hour/);
  // A director who is also an EA hears once.
  assert.equal(buildFmsMessages(late, ['92222@c.us'], ['92222@c.us']).length, 1);
});

test('fms 4: feed rows are validated and the feed call carries the secret', async () => {
  assert.equal(feedRowToItem({ key: 'x', step: 'bogus', order_id: 'o', order_no: '1', started_at: start }, 'sales_order', start), null);
  const row = feedRowToItem({ key: 'approval:o', step: 'approval', order_id: 'o', order_no: 'OD-1', started_at: start, done_at: null, cancelled: false }, 'sales_order', start);
  assert.equal(row.process, 'sales_order');
  assert.equal(row.done_at, null);

  delete process.env.ERP_FMS_URL;
  assert.equal(await fetchFmsFeed({ from: start, since: start }), null);
  process.env.ERP_FMS_URL = 'https://erp.example/functions/v1/fms-feed';
  process.env.ERP_FORWARD_SECRET = 's3';
  let seen;
  const steps = await fetchFmsFeed({ from: start, since: start }, async (url, init) => {
    seen = { url, init };
    return { ok: true, json: async () => ({ ok: true, steps: [{ key: 'a' }] }) };
  });
  assert.equal(seen.init.headers['x-wa-forward'], 's3');
  assert.deepEqual(JSON.parse(seen.init.body), { from: start, since: start });
  assert.equal(steps.length, 1);
  await assert.rejects(fetchFmsFeed({ from: start, since: start }, async () => ({ ok: false, status: 401 })), /401/);
});

test('fms 5: toll-free alerts name the job card and technician; the feed call names the flow', async () => {
  const tfSteps = new Map([['cust_call', { name: 'Customer call after resolution', eta_minutes: 1440, doer_id: null }]]);
  const call = { key: 'call:c1', step: 'cust_call', order_no: 'TF-12', customer: 'Ravi', ref: 'Ramesh', started_at: start };
  const [message] = buildFmsMessages(planFmsAlerts([call], tfSteps, at(1)), ['92222@c.us'], [], 'Toll-Free FMS', 'service_tollfree');
  assert.match(message.text, /🆕 Toll-Free FMS · New pending work\n\nStep: Customer call after resolution\nJob card: TF-12 · Ravi\nTechnician: Ramesh/);
  for (const step of ['resolution_inhouse', 'resolution_outsource', 'return', 'claim_inhouse', 'claim_outsource']) {
    assert.ok(feedRowToItem({ key: 'svc:1', step, order_id: 'c1', order_no: 'TF-12', started_at: start }, 'service_tollfree', start), step);
  }
  let body;
  await fetchFmsFeed({ from: start, since: start, process: 'service_tollfree' }, async (url, init) => {
    body = JSON.parse(init.body);
    return { ok: true, json: async () => ({ ok: true, steps: [] }) };
  });
  assert.equal(body.process, 'service_tollfree');
});

test('fms 6: lead follow-ups carry their own due time and doer (the BDM, matched by first name)', async () => {
  const { doerOf, employeeForName } = await import('../modules/fms/fms.mjs');
  const { planFmsReminders } = await import('../modules/reminders/reminders.mjs');
  const employees = [{ id: 'shr', name: 'Shreyansh Barh' }, { id: 'mon', name: 'Monika Tandon' }, { id: 'a1', name: 'Amit A' }, { id: 'a2', name: 'amit B' }];
  assert.equal(employeeForName('Shreyansh Barha', employees), 'shr');
  assert.equal(employeeForName('MONIKA', employees), 'mon');
  assert.equal(employeeForName('Amit Kumar', employees), null); // two Amits: nobody
  assert.equal(employeeForName(null, employees), null);

  const due = '2026-12-05T09:00:00.000Z'; // 2:30 PM India
  const row = feedRowToItem({ key: 'lead_fu:1', step: 'follow_up', order_id: 'l1', order_no: 'Sharma Electronics', customer: 'Ravi · +9190', ref: 'AJAY TIWARI', started_at: start, due_at: due, doer: 'Monika Tandon' }, 'lead_follow_up', start, 'mon');
  assert.equal(row.due_at, due);
  assert.equal(row.doer_id, 'mon');
  const step = { name: 'Lead follow-up call', eta_minutes: 1440, doer_id: null };
  assert.equal(dueAt(row, step), due);
  assert.equal(doerOf(row, step), 'mon');
  assert.equal(doerOf({ ...row, doer_id: null }, { ...step, doer_id: 'ea' }), 'ea');

  const minus = (minutes) => new Date(Date.parse(due) - minutes * 60000);
  const leadSteps = new Map([['follow_up', step]]);
  const [notice] = planFmsReminders([row], leadSteps, minus(4), 'Leads FMS', 'Shop');
  assert.equal(notice.kind, 'fms_due_soon');
  assert.equal(notice.recipient_employee_id, 'mon');
  assert.match(notice.body, /Lead follow-up call · Shop Sharma Electronics · Ravi/);
  assert.deepEqual(planFmsReminders([row], leadSteps, minus(10), 'Leads FMS', 'Shop').filter((n) => n.kind !== 'fms_created'), []);
  assert.deepEqual(planFmsReminders([{ ...row, doer_id: null }], leadSteps, minus(4)), []);
});

test('fms 7: purchase and production rows come from the shared database feed and show before their deadline', async () => {
  const { fmsFlows, isScheduledLater } = await import('../modules/work-model/fms-flows.mjs');
  const row = (step, process) => feedRowToItem({ key: `k:${step}`, step, order_id: 'x1', order_no: 'N-1', started_at: start }, process, start);
  for (const step of ['po', 'po_partial', 'grn', 'grn_partial']) assert.equal(row(step, 'purchase').process, 'purchase');
  for (const step of ['plan_fan', 'plan_tv', 'plan_ac', 'plan_tpw']) assert.equal(row(step, 'production').process, 'production');
  assert.equal(fmsFlows.purchase.feed, 'fms_purchase_feed');
  assert.equal(fmsFlows.production.feed, 'fms_production_feed');

  // 24 h for the PO, 7 days for the GRN, from the feed's start time.
  assert.equal(itemStatus(row('po', 'purchase'), { eta_minutes: 1440 }, at(1441)), 'overdue');
  assert.equal(itemStatus(row('grn', 'purchase'), { eta_minutes: 10080 }, at(10079)), 'pending');

  const plan = { process: 'production', due_at: '2026-12-25T12:30:00.000Z' };
  assert.equal(isScheduledLater(plan, '2026-12-22'), false);
  assert.equal(isScheduledLater({ ...plan, process: 'lead_follow_up' }, '2026-12-22'), true);

  const [message] = buildFmsMessages(planFmsAlerts([{ ...row('grn', 'purchase'), ref: 'IND/1' }], new Map([['grn', { name: 'GRN pending', eta_minutes: 10080, doer_id: null }]]), at(1)), ['92222@c.us'], [], 'Purchase FMS', 'purchase');
  assert.match(message.text, /Step: GRN pending\nDocument: N-1\nIndent: IND\/1/);
});

test('fms 8: walk-in job cards from both places come from the shared database feed', async () => {
  const { fmsFlows } = await import('../modules/work-model/fms-flows.mjs');
  assert.equal(fmsFlows.walkin.feed, 'fms_walkin_feed');
  const row = (step) => feedRowToItem({ key: `svc:${step}`, step, order_id: 'c1', order_no: 'WAN-12', ref: 'City office · Ravi', started_at: start }, 'service_walkin', start);
  for (const step of ['to_factory', 'at_factory', 'assign', 'parts', 'resolution', 'wdispatch', 'office', 'delivery', 'call_office', 'call_factory']) assert.equal(row(step)?.step, step);
  const [message] = buildFmsMessages(planFmsAlerts([row('to_factory')], new Map([['to_factory', { name: 'Dispatch to factory', eta_minutes: 1440, doer_id: null }]]), at(1)), ['92222@c.us'], [], 'Walk-In FMS', 'service_walkin');
  assert.match(message.text, /Step: Dispatch to factory\nJob card: WAN-12\nMade at: City office · Ravi/);
});

test('fms 9: a technician payment is due by its billing cycle and shows before then', async () => {
  const { isScheduledLater } = await import('../modules/work-model/fms-flows.mjs');
  const step = { eta_minutes: 1440 };
  const payment = feedRowToItem({ key: 'svc:1', step: 'payment', order_id: 'c1', order_no: 'TOFR-1', started_at: '2026-12-04T05:00:00Z', due_at: '2026-12-16T18:29:00Z' }, 'service_tollfree', start);
  assert.equal(itemStatus(payment, step, new Date('2026-12-16T18:00:00Z')), 'pending'); // 16 Dec, 11:30 PM India
  assert.equal(itemStatus(payment, step, new Date('2026-12-16T18:30:00Z')), 'overdue'); // 17 Dec, midnight India
  assert.equal(isScheduledLater(payment, '2026-12-05'), false);
});

test('a follow-up scheduled for a later day waits for that day', async () => {
  const { isScheduledLater } = await import('../modules/work-model/fms-flows.mjs');
  const today = '2026-12-04';
  assert.equal(isScheduledLater({ due_at: '2026-12-08T04:30:00.000Z' }, today), true); // 8 Dec, 10:00 India
  assert.equal(isScheduledLater({ due_at: '2026-12-04T19:00:00.000Z' }, today), true); // 7 PM UTC = 12:30 AM 5 Dec India
  assert.equal(isScheduledLater({ due_at: '2026-12-04T12:00:00.000Z' }, today), false); // due today
  assert.equal(isScheduledLater({ due_at: '2026-12-01T04:30:00.000Z' }, today), false); // overdue stays
  assert.equal(isScheduledLater({ due_at: '2026-12-08T04:30:00.000Z', done_at: '2026-12-04T05:00:00.000Z' }, today), false); // done early today shows as done
  assert.equal(isScheduledLater({ due_at: null, started_at: '2026-12-04T04:00:00.000Z' }, today), false); // order steps: due from start + ETA
});

test('assistant FMS answers count, filter and order work', async () => {
  const { formatFmsWork } = await import('../modules/fms/fms.mjs');
  const item = (order_no, extra) => ({ process: 'sales_order', step: 'dispatch', stepName: 'Dispatch', seq: 2, order_no, customer: 'Ganpati Electricals', ref: null, done_at: null, doerName: 'Gulshan Joshi', due_at: '2026-12-22T07:49:00Z', status: 'overdue', ...extra });
  const boards = [{ process: 'sales_order', items: [
    item('OD-113'), item('OD-112', { due_at: '2026-12-21T07:49:00Z' }),
    item('OD-114', { status: 'pending', step: 'approval', stepName: 'Order approval', seq: 1, doerName: null }),
    item('OD-100', { status: 'late', done_at: '2026-12-22T07:50:00Z' }),
  ] }, { process: 'purchase', items: [] }];
  const summary = formatFmsWork(boards, { action: 'summary' });
  assert.match(summary, /Order FMS: 3 \(2 overdue\)\*\n• Order approval: 1\n• Dispatch: 2 \(2 overdue\)/);
  assert.doesNotMatch(summary, /Purchase/);
  const overdue = formatFmsWork(boards, { action: 'find', status: 'overdue', person: 'Gulshan Joshi' });
  assert.ok(overdue.indexOf('OD-112') < overdue.indexOf('OD-113'), 'oldest due first');
  assert.doesNotMatch(overdue, /OD-114|OD-100/);
  assert.match(formatFmsWork(boards, { action: 'find', text: 'od 100', status: 'all' }), /OD-100 .* \(late\)/);
  assert.match(formatFmsWork(boards, { action: 'find', text: 'OD-999', status: 'all' }), /No matching work/);
});

test('fms 11: the sync hands the whole feed to one database call, and a failed call is an error', async () => {
  const { saveFmsItems } = await import('../modules/fms/fms.mjs');
  const calls = [];
  const admin = { rpc: async (name, args) => { calls.push({ name, args }); return { data: { synced: 1200, changed: 2, closed: 1 }, error: null }; } };
  const items = Array.from({ length: 1200 }, (_, index) => ({ key: `k${index}` }));
  assert.deepEqual(await saveFmsItems(admin, 'sales_order', items, start), { synced: 1200, changed: 2, closed: 1 });
  assert.deepEqual(calls, [{ name: 'fms_items_sync', args: { p_process: 'sales_order', p_rows: items, p_synced_at: start } }]);
  await assert.rejects(saveFmsItems({ rpc: async () => ({ data: null, error: new Error('down') }) }, 'sales_order', items, start), /down/);
});
