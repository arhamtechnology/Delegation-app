import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeFmsSteps } from '../modules/fms/fms.mjs';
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
