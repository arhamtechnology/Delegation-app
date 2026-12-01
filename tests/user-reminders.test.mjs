import assert from 'node:assert/strict';
import test from 'node:test';
import { planChecklistReminders, planFmsReminders, planTaskReminders, userReminder } from '../modules/reminders/reminders.mjs';

const due = '2026-11-26T06:00:00.000Z';
const at = (minutes) => new Date(Date.parse(due) + minutes * 60000);

test('user reminders 1: 5 min before the ETA, 5 min after, then every 10 min for 24 hours', () => {
  const stage = (minutes) => userReminder(due, at(minutes));
  assert.equal(stage(-6), null);
  assert.deepEqual(stage(-5), { stage: 'due_soon', slot: 0 });
  assert.deepEqual(stage(-1), { stage: 'due_soon', slot: 0 });
  assert.equal(stage(0), null);
  assert.equal(stage(4), null);
  assert.deepEqual(stage(5), { stage: 'overdue', slot: 0 });
  assert.deepEqual(stage(14), { stage: 'overdue', slot: 0 });
  assert.deepEqual(stage(15), { stage: 'still_overdue', slot: 1 });
  assert.deepEqual(stage(25), { stage: 'still_overdue', slot: 2 });
  assert.equal(stage(24 * 60 - 1).stage, 'still_overdue');
  assert.equal(stage(24 * 60), null);
});

test('user reminders 1b: each 10-minute repeat is its own notice, titled with how late it is', () => {
  const task = { id: 't9', title: 'Call vendor', eta: due, assignee_id: 'e2' };
  const notices = [5, 9, 15, 25, 125].map((minutes) => planTaskReminders([task], at(minutes))[0]);
  assert.deepEqual(notices.map((n) => n.title), ['Task overdue by 5 minutes', 'Task overdue by 5 minutes', 'Task overdue by 15 minutes', 'Task overdue by 25 minutes', 'Task overdue by 2 h 5 min']);
  assert.equal(notices[0].dedupe_key, notices[1].dedupe_key);
  assert.equal(new Set(notices.map((n) => n.dedupe_key)).size, 4);
  assert.equal(planTaskReminders([task], at(-3))[0].title, 'Task due in 5 minutes');
});

test('user reminders 2: checklist reminders go to the employee, keyed by the ETA', () => {
  const item = { id: 'c1', task: 'Daily report', due_at: due, employee_id: 'e1' };
  const [notice] = planChecklistReminders([item, { ...item, id: 'c2', employee_id: null }], at(-4));
  assert.equal(notice.recipient_employee_id, 'e1');
  assert.equal(notice.kind, 'checklist_due_soon');
  assert.equal(notice.entity_id, 'c1');
  const later = planChecklistReminders([{ ...item, due_at: at(60).toISOString() }], at(56));
  assert.notEqual(later[0].dedupe_key, notice.dedupe_key);
  assert.deepEqual(planChecklistReminders([item], at(24 * 60 + 1)), []);
});

test('user reminders 3: FMS doer hears about new work and each ETA stage', () => {
  const steps = new Map([['approval', { name: 'Order approval', eta_minutes: 120, doer_id: 'tuk' }], ['invoice', { name: 'Invoice', eta_minutes: 180, doer_id: null }]]);
  const start = at(-120).toISOString();
  const item = { key: 'approval:o1', step: 'approval', order_no: 'OD-29', customer: 'Sharma Traders', started_at: start };
  const kinds = (minutes) => planFmsReminders([item, { ...item, key: 'invoice:d1', step: 'invoice' }], steps, at(minutes), 'Order FMS').map((n) => n.kind);
  assert.deepEqual(kinds(-119), ['fms_created']);
  assert.deepEqual(kinds(-60), []);
  assert.deepEqual(kinds(-20), []);
  assert.deepEqual(kinds(-4), ['fms_due_soon']);
  assert.deepEqual(kinds(1), []);
  assert.deepEqual(kinds(6), ['fms_overdue']);
  assert.deepEqual(kinds(16), ['fms_still_overdue']);
  const [notice] = planFmsReminders([item], steps, at(-119), 'Order FMS');
  assert.equal(notice.recipient_employee_id, 'tuk');
  assert.equal(notice.title, 'New Order FMS work');
  assert.match(notice.body, /Order approval · Order OD-29 · Sharma Traders · Due /);
});

test('user reminders 4: delegated task reminders go to the assignee at each ETA stage', () => {
  const task = { id: 't1', title: 'Send quotation', eta: due, assignee_id: 'e2' };
  const kinds = (minutes) => planTaskReminders([task, { ...task, id: 't2', assignee_id: null }], at(minutes)).map((n) => n.kind);
  assert.deepEqual(kinds(-4), ['task_due_soon']);
  assert.deepEqual(kinds(7), ['task_overdue']);
  assert.deepEqual(kinds(17), ['task_still_overdue']);
  assert.deepEqual(kinds(24 * 60 + 5), []);
  const [notice] = planTaskReminders([task], at(-4));
  assert.equal(notice.recipient_employee_id, 'e2');
  assert.equal(notice.task_id, 't1');
  assert.equal(notice.entity_type, 'task');
  assert.match(notice.body, /^Send quotation · Due /);
});
