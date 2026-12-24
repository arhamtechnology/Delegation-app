import assert from 'node:assert/strict';
import test from 'node:test';
import { dueAt, itemStatus, originalDueAt, planFmsAlerts, summarizeFmsSteps } from '../modules/fms/fms.mjs';
import { planFmsReminders } from '../modules/reminders/reminders.mjs';
import { formatFmsEta, formatFmsLate } from '../modules/work-model/fms-flows.mjs';

const now = new Date('2026-12-24T08:00:00.000Z');

test('fms dashboard 1: open and overdue work is counted per flow and step', () => {
  const steps = [
    { process: 'service_tollfree', code: 'assign', eta_minutes: 120 },
    { process: 'service_walkin', code: 'assign', eta_minutes: 180 },
    { process: 'production', code: 'plan_tv', eta_minutes: 60 },
    { process: 'purchase', code: 'po', eta_minutes: 1440 },
  ];
  const started_at = '2026-12-24T05:30:00.000Z'; // 2.5 hours ago
  const items = [
    { process: 'service_tollfree', step: 'assign', started_at },
    { process: 'service_walkin', step: 'assign', started_at },
    { process: 'production', step: 'plan_tv', started_at, due_at: '2026-12-24T12:30:00.000Z' }, // its own due time wins over the ETA
    { process: 'purchase', step: 'removed_step', started_at },
  ];
  assert.deepEqual(summarizeFmsSteps(steps, items, now).map(({ open, overdue }) => [open, overdue]), [[1, 1], [1, 0], [1, 0], [0, 0]]);
});

test('fms dashboard 2: ETAs read in days when whole, else hours or minutes', () => {
  assert.deepEqual([1440, 5760, 60, 720, 2160, 90, 30].map(formatFmsEta), ['1 day', '4 days', '1 hour', '12 hours', '36 hours', '1.5 hours', '30 minutes']);
});

test('fms dashboard 3: lateness reads in its largest whole unit', () => {
  const late = (minutes) => formatFmsLate(new Date(now.getTime() - minutes * 60000).toISOString(), now);
  assert.deepEqual([0.5, 59, 60, 1439, 1440, 4400].map(late), ['1 minute late', '59 minutes late', '1 hour late', '23 hours late', '1 day late', '3 days late']);
});

test('fms dashboard 4: a follow-up deadline wins over the ERP due time and the ETA', () => {
  const steps = [{ process: 'service_tollfree', code: 'payment', eta_minutes: 60 }];
  const base = { process: 'service_tollfree', step: 'payment', started_at: '2026-12-20T05:30:00.000Z', due_at: '2026-12-21T05:30:00.000Z' };
  const items = [base, { ...base, follow_up_due_at: '2026-12-25T05:30:00.000Z' }, { ...base, due_at: null, follow_up_due_at: '2026-12-24T07:59:00.000Z' }];
  assert.deepEqual(summarizeFmsSteps(steps, items, now).map(({ open, overdue }) => [open, overdue]), [[3, 2]]);
  assert.equal(dueAt(items[1], steps[0]), '2026-12-25T05:30:00.000Z');
  assert.equal(originalDueAt(items[1], steps[0]), base.due_at);
  assert.equal(itemStatus({ ...items[1], done_at: '2026-12-24T06:00:00.000Z' }, steps[0], now), 'done');
});

test('fms dashboard 5: reminders and alerts follow the new deadline', () => {
  const step = { code: 'dispatch', name: 'Dispatch', eta_minutes: 60, doer_id: 'd1' };
  const item = { key: 'k', step: 'dispatch', order_no: 'OD-1', started_at: '2026-12-24T06:50:00.000Z' }; // was due 07:50
  const bySteps = new Map([['dispatch', step]]);
  assert.equal(planFmsReminders([item], bySteps, now)[0].kind, 'fms_overdue');
  assert.equal(planFmsAlerts([item], bySteps, now)[0].stage, 'overdue');
  const moved = { ...item, follow_up_due_at: '2026-12-24T08:04:00.000Z' };
  assert.equal(planFmsReminders([moved], bySteps, now)[0].kind, 'fms_due_soon');
  assert.equal(planFmsAlerts([moved], bySteps, now)[0].stage, 'due_soon');
});
