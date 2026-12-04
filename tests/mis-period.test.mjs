import test from 'node:test';
import assert from 'node:assert/strict';
import { getMisScore, getPeriodRange, getTrendBuckets, shiftPeriod } from '../modules/work/mis-period.mjs';

test('MIS periods cover the right dates', () => {
  assert.deepEqual(getPeriodRange('day', '2026-12-04'), { from: '2026-12-04', to: '2026-12-04' });
  assert.deepEqual(getPeriodRange('week', '2026-12-06'), { from: '2026-11-30', to: '2026-12-06' }); // Sunday stays in its Monday week
  assert.deepEqual(getPeriodRange('15days', '2026-12-04'), { from: '2026-11-20', to: '2026-12-04' });
  assert.deepEqual(getPeriodRange('month', '2026-02-14'), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(getPeriodRange('custom', '2026-12-04', { from: '2026-12-10', to: '2026-12-01' }), { from: '2026-12-01', to: '2026-12-10' });
  assert.equal(shiftPeriod('month', '2026-01-31', 1), '2026-02-01');
  assert.equal(shiftPeriod('week', '2026-12-04', -1), '2026-11-27');
});

test('MIS scores count only work that is done or past due', () => {
  assert.deepEqual(getMisScore({ completed: 6, overdue: 2, onTime: 5 }), { planned: 8, notDone: 2, notOnTime: 3, notDonePercent: 25, notOnTimePercent: 38 });
  assert.equal(getMisScore({}).notDonePercent, null);
});

test('MIS trend fills empty days and rolls long ranges into months', () => {
  const daily = [{ date: '2026-12-02', total: 4, completed: 3, overdue: 1, onTime: 2 }];
  const days = getTrendBuckets(daily, { from: '2026-12-01', to: '2026-12-03' });
  assert.deepEqual(days.map((bucket) => [bucket.key, bucket.notDonePercent]), [['2026-12-01', null], ['2026-12-02', 25], ['2026-12-03', null]]);
  const months = getTrendBuckets(daily, { from: '2026-09-15', to: '2026-12-31' });
  assert.deepEqual(months.map((bucket) => bucket.key), ['2026-09', '2026-10', '2026-11', '2026-12']);
  assert.equal(months[3].notOnTimePercent, 50);
});
