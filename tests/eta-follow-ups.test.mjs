import assert from 'node:assert/strict';
import test from 'node:test';
import { addFollowUpEta, attachEtaFollowUps, groupEtaFollowUps, loadEtaFollowUpReport } from '../modules/work-model/eta-follow-ups.mjs';

const now = new Date('2026-12-17T06:00:00Z');

test('a follow-up is added to its own table in India time, never to the work itself', async () => {
  const calls = [];
  const client = { from: (table) => ({ insert: async (row) => { calls.push([table, row]); return { error: null }; } }) };
  await addFollowUpEta(client, { kind: 'fms', id: 'o1:dispatch' }, '2026-12-18', '00:30', '  Truck tomorrow ', now);
  await addFollowUpEta(client, { kind: 'checklist', id: 'c1' }, '2026-12-18', '10:00', ' ', now);
  assert.deepEqual(calls, [
    ['work_followups', { fms_key: 'o1:dispatch', follow_up_eta: '2026-12-17T19:00:00.000Z', remark: 'Truck tomorrow' }],
    ['work_followups', { checklist_item_id: 'c1', follow_up_eta: '2026-12-18T04:30:00.000Z', remark: null }],
  ]);
  await assert.rejects(addFollowUpEta(client, { kind: 'task', id: 't1' }, '2026-02-30', '10:00', '', now), /valid follow-up/);
  await assert.rejects(addFollowUpEta(client, { kind: 'task', id: 't1' }, '2026-12-17', '11:30', '', now), /future/);
  assert.equal(calls.length, 2);
});

test('lists show the latest follow-up, and still load when follow-ups fail', async () => {
  const items = [{ id: 'a', eta: 'x' }, { id: 'b', eta: 'y' }];
  const row = { work_id: 'b', follow_up_eta: 'z', changes: 2 };
  assert.deepEqual(await attachEtaFollowUps({ rpc: async () => ({ data: [row], error: null }) }, items), [items[0], { ...items[1], etaFollowUp: row }]);
  const log = console.error;
  console.error = () => {};
  try { assert.equal(await attachEtaFollowUps({ rpc: async () => ({ data: null, error: { message: 'down' } }) }, items), items); } finally { console.error = log; }
});

test('the MIS list keeps every change and judges the result by the latest follow-up ETA', () => {
  const row = (work_id, follow_up_eta, extra) => ({ work_id, follow_up_eta, original_eta: '2026-12-10T06:00:00Z', ...extra });
  const groups = groupEtaFollowUps([
    row('a', '2026-12-18T06:00:00Z', { task: { status: 'pending', completed_at: null } }),
    row('b', '2026-12-16T06:00:00Z', { fms: { done_at: null, cancelled: false } }),
    row('a', '2026-12-12T06:00:00Z', { task: { status: 'pending', completed_at: null } }),
    row('c', '2026-12-16T06:00:00Z', { checklist: { status: 'completed', completed_at: '2026-12-16T06:00:00Z' } }),
    row('d', '2026-12-16T06:00:00Z', { task: { status: 'closed', completed_at: '2026-12-16T07:00:00Z' } }),
    row('e', '2026-12-18T06:00:00Z', { task: { status: 'not_required', completed_at: null } }),
  ], now);
  assert.deepEqual(groups.map((group) => [group.workId, group.outcome]), [['a', 'waiting'], ['b', 'missed'], ['c', 'kept'], ['d', 'late'], ['e', 'closed']]);
  assert.deepEqual(groups[0].changes.map((change) => change.follow_up_eta), ['2026-12-12T06:00:00Z', '2026-12-18T06:00:00Z']);
});

test('the MIS period covers whole India days of the original ETA', async () => {
  const filters = [];
  const query = { then: (resolve) => resolve({ data: [], error: null }) };
  for (const name of ['select', 'order', 'limit', 'gte', 'lt', 'eq']) query[name] = (...args) => { if (['gte', 'lt', 'eq'].includes(name)) filters.push([name, ...args]); return query; };
  await loadEtaFollowUpReport({ from: () => query }, { from: '2026-12-01', to: '2026-12-31', employeeId: 'e1' });
  assert.deepEqual(filters, [['gte', 'original_eta', '2026-11-30T18:30:00.000Z'], ['lt', 'original_eta', '2026-12-31T18:30:00.000Z'], ['eq', 'employee_id', 'e1']]);
});
