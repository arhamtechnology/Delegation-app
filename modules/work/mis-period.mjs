// MIS periods and the two MIS scores. Dates are workspace dates as YYYY-MM-DD strings.

export const misPeriods = [['day', 'Day'], ['week', 'Week'], ['15days', '15 days'], ['month', 'Month'], ['custom', 'Custom']];

const toDate = (value) => new Date(`${value}T00:00:00Z`);
const toKey = (date) => date.toISOString().slice(0, 10);
const addDays = (value, days) => { const date = toDate(value); date.setUTCDate(date.getUTCDate() + days); return toKey(date); };

export function getPeriodRange(mode, anchor, custom = {}) {
  const date = toDate(anchor);
  if (mode === 'day') return { from: anchor, to: anchor };
  if (mode === 'week') {
    const from = addDays(anchor, -((date.getUTCDay() + 6) % 7)); // weeks start on Monday
    return { from, to: addDays(from, 6) };
  }
  if (mode === '15days') return { from: addDays(anchor, -14), to: anchor };
  if (mode === 'custom') return custom.from && custom.to && custom.from > custom.to ? { from: custom.to, to: custom.from } : { from: custom.from || '', to: custom.to || '' };
  const from = toKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)));
  return { from, to: toKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))) };
}

// Move the anchor one whole period back (-1) or forward (+1).
export function shiftPeriod(mode, anchor, direction) {
  if (mode === 'month') {
    const date = toDate(anchor);
    return toKey(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + direction, 1)));
  }
  return addDays(anchor, direction * ({ day: 1, week: 7, '15days': 15 }[mode] || 0));
}

const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function formatPeriod(mode, { from, to }) {
  if (!from || !to) return 'All dates';
  if (mode === 'month') return monthFormat.format(toDate(from));
  if (from === to) return dayFormat.format(toDate(from));
  return `${dayFormat.format(toDate(from))} – ${dayFormat.format(toDate(to))}`;
}

// Classic MIS scores. Only work that is done or already past due counts as planned:
// work not yet due cannot be "not done" yet, so it would only inflate the score.
export function getMisScore({ completed = 0, overdue = 0, onTime = 0 } = {}) {
  const planned = completed + overdue;
  if (!planned) return { planned: 0, notDone: 0, notOnTime: 0, notDonePercent: null, notOnTimePercent: null };
  const notOnTime = planned - onTime;
  return { planned, notDone: overdue, notOnTime, notDonePercent: Math.round((overdue / planned) * 100), notOnTimePercent: Math.round((notOnTime / planned) * 100) };
}

// One bar group per day for ranges up to ~2 months, otherwise one per month. Empty days stay in so gaps show.
export function getTrendBuckets(daily, { from, to }) {
  const rows = daily || [];
  const start = from || rows[0]?.date;
  const end = to || rows[rows.length - 1]?.date;
  if (!start || !end) return [];
  const byMonth = (toDate(end) - toDate(start)) / 86400000 > 62;
  const keyOf = (value) => (byMonth ? value.slice(0, 7) : value);
  const buckets = new Map();
  for (let day = start; day <= end; day = byMonth ? shiftPeriod('month', day, 1) : addDays(day, 1)) {
    buckets.set(keyOf(day), { key: keyOf(day), label: byMonth ? monthFormat.format(toDate(`${keyOf(day)}-01`)).replace(/ \d{4}$/, '') : String(toDate(day).getUTCDate()), completed: 0, overdue: 0, onTime: 0 });
  }
  rows.forEach((row) => {
    const bucket = buckets.get(keyOf(row.date));
    if (!bucket) return;
    bucket.completed += row.completed;
    bucket.overdue += row.overdue;
    bucket.onTime += row.onTime;
  });
  return [...buckets.values()].map((bucket) => ({ ...bucket, ...getMisScore(bucket) }));
}
