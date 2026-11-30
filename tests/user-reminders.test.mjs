import assert from 'node:assert/strict';
import test from 'node:test';
import { planChecklistReminders, planFmsReminders, planTaskReminders, userReminderStage } from '../modules/reminders/reminders.mjs';

const due = '2026-11-26T06:00:00.000Z';
const at = (minutes) => new Date(Date.parse(due) + minutes * 60000);

test('user reminders 1: 30 min before the ETA, at the ETA, 5 min after, never stale', () => {
  assert.equal(userReminderStage(due, at(-31)), null);
  assert.equal(userReminderStage(due, at(-30)), 'due_soon');
  assert.equal(userReminderStage(due, at(-1)), 'due_soon');
  assert.equal(userReminderStage(due, at(0)), 'overdue');
  assert.equal(userReminderStage(due, at(4)), 'overdue');
  assert.equal(userReminderStage(due, at(5)), 'still_overdue');
  assert.equal(userReminderStage(due, at(60)), null);
});

test('user reminders 2: checklist reminders go to the employee, keyed by the ETA', () => {
  const item = { id: 'c1', task: 'Daily report', due_at: due, employee_id: 'e1' };
  const [notice] = planChecklistReminders([item, { ...item, id: 'c2', employee_id: null }], at(-10));
  assert.equal(notice.recipient_employee_id, 'e1');
  assert.equal(notice.kind, 'checklist_due_soon');
  assert.equal(notice.entity_id, 'c1');
  const later = planChecklistReminders([{ ...item, due_at: at(60).toISOString() }], at(50));
  assert.notEqual(later[0].dedupe_key, notice.dedupe_key);
  assert.deepEqual(planChecklistReminders([item], at(120)), []);
});

test('user reminders 3: FMS doer hears about new work and each ETA stage', () => {
  const steps = new Map([['approval', { name: 'Order approval', eta_minutes: 120, doer_id: 'tuk' }], ['invoice', { name: 'Invoice', eta_minutes: 180, doer_id: null }]]);
  const start = at(-120).toISOString();
  const item = { key: 'approval:o1', step: 'approval', order_no: 'OD-29', customer: 'Sharma Traders', started_at: start };
  const kinds = (minutes) => planFmsReminders([item, { ...item, key: 'invoice:d1', step: 'invoice' }], steps, at(minutes), 'Order FMS').map((n) => n.kind);
  assert.deepEqual(kinds(-119), ['fms_created']);
  assert.deepEqual(kinds(-60), []);
  assert.deepEqual(kinds(-20), ['fms_due_soon']);
  assert.deepEqual(kinds(1), ['fms_overdue']);
  assert.deepEqual(kinds(6), ['fms_still_overdue']);
  const [notice] = planFmsReminders([item], steps, at(-119), 'Order FMS');
  assert.equal(notice.recipient_employee_id, 'tuk');
  assert.equal(notice.title, 'New Order FMS work');
  assert.match(notice.body, /Order approval · Order OD-29 · Sharma Traders · Due /);
});

test('user reminders 4: delegated task reminders go to the assignee at each ETA stage', () => {
  const task = { id: 't1', title: 'Send quotation', eta: due, assignee_id: 'e2' };
  const kinds = (minutes) => planTaskReminders([task, { ...task, id: 't2', assignee_id: null }], at(minutes)).map((n) => n.kind);
  assert.deepEqual(kinds(-20), ['task_due_soon']);
  assert.deepEqual(kinds(2), ['task_overdue']);
  assert.deepEqual(kinds(10), ['task_still_overdue']);
  assert.deepEqual(kinds(90), []);
  const [notice] = planTaskReminders([task], at(-20));
  assert.equal(notice.recipient_employee_id, 'e2');
  assert.equal(notice.task_id, 't1');
  assert.equal(notice.entity_type, 'task');
  assert.match(notice.body, /^Send quotation · Due /);
});
