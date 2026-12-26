import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAwayTime, getAwayTimeError } from '../modules/checklists/calendar-leave.mjs';
import { itemStatus, planFmsAlerts, summarizeFmsSteps } from '../modules/fms/fms.mjs';
import { planFmsReminders } from '../modules/reminders/reminders.mjs';
import { planTaskAlerts } from '../modules/whatsapp/alerts.mjs';
import { formatDailyReport } from '../modules/whatsapp/daily-report.mjs';
import { validateWorkReportPayload } from '../modules/work-model/work-list.mjs';
import { getUnifiedWorkItemStatus, getWorkSummary } from '../modules/work-model/work-summary.mjs';

const now = new Date('2026-09-16T06:30:00.000Z');
const late = { id: 't', kind: 'task', title: 'Report', assignee_id: 'a', status: 'pending', eta: '2026-09-16T06:20:00.000Z', half_day: true };

test('half day: open work due in the away time is neither overdue nor pending', () => {
  assert.equal(getUnifiedWorkItemStatus(late, now), 'half_day');
  assert.equal(getUnifiedWorkItemStatus({ ...late, half_day: false }, now), 'overdue');
  assert.equal(getUnifiedWorkItemStatus({ kind: 'checklist', checklistItem: { status: 'overdue', due_at: late.eta, half_day: true } }, now), 'half_day');
  assert.deepEqual(getWorkSummary([late], now), { total: 1, pending: 0, overdue: 0, completed: 0, halfDay: 1 });
});

test('half day: finished, full-leave and carried-over work keeps its own status', () => {
  assert.equal(getUnifiedWorkItemStatus({ ...late, status: 'closed' }, now), 'completed');
  assert.equal(getUnifiedWorkItemStatus({ kind: 'checklist', status: 'deactivated', half_day: true }, now), 'deactivated');
  assert.equal(getUnifiedWorkItemStatus({ ...late, isFollowUp: true, followUpDueAt: late.eta }, now), 'overdue');
});

test('half day: the MIS payload total includes excused work', () => {
  const summary = { total: 3, pending: 0, overdue: 1, completed: 1, halfDay: 1, onTime: 1, tasks: 3, checklist: 0 };
  assert.equal(validateWorkReportPayload({ summary, employees: [] }).error, null);
  assert.ok(validateWorkReportPayload({ summary: { ...summary, halfDay: 0 }, employees: [] }).error);
});

test('half day: FMS work is excused and gets no late alerts, but new work is still announced', () => {
  const step = { process: 'p', code: 's', name: 'Step', eta_minutes: 10, doer_id: 'a' };
  const item = { key: 'k', process: 'p', step: 's', order_no: '1', started_at: '2026-09-16T06:15:00.000Z', half_day: true };
  assert.equal(itemStatus(item, step, now), 'half_day');
  assert.equal(itemStatus({ ...item, done_at: now.toISOString() }, step, now), 'done');
  assert.equal(itemStatus({ ...item, half_day: false, done_at: now.toISOString() }, step, now), 'late');
  assert.deepEqual(summarizeFmsSteps([step], [item], now).map(({ open, overdue }) => [open, overdue]), [[1, 0]]);
  const steps = new Map([['s', step]]);
  assert.deepEqual(planFmsAlerts([item], steps, now).map(({ stage }) => stage), ['assigned']);
  assert.deepEqual(planFmsReminders([item], steps, now).map(({ kind }) => kind), ['fms_created']);
});

test('half day: WhatsApp does not chase the task, and the 6 PM report leaves it out of the score', () => {
  const task = { ...late, created_at: '2026-09-15T06:00:00.000Z', assigneeName: 'A', director: null };
  assert.deepEqual(planTaskAlerts([task], now), []);
  assert.equal(planTaskAlerts([{ ...task, half_day: false }], now)[0].stage, 'overdue');
  const [report] = formatDailyReport({ date: '2026-09-16', now, employees: [{ id: 'a', name: 'A' }], tasks: [late], checklist: [] });
  assert.match(report, /Tasks 0\/0 done/);
  assert.match(report, /🌗 Report/);
  assert.doesNotMatch(report, /❌/);
});

test('half day: the EA must pick both away times, in order', () => {
  assert.equal(getAwayTimeError('09:30', '13:15'), '');
  for (const [from, to] of [['', '13:15'], ['09:30', undefined], ['9:30', '13:15'], ['25:00', '26:00'], ['13:15', '13:15'], ['14:00', '09:30']]) assert.match(getAwayTimeError(from, to), /^Choose /);
  assert.equal(formatAwayTime('09:30:00', '13:15:00'), '9:30 AM to 1:15 PM');
});
