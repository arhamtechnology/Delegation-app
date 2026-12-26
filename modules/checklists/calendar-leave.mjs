export function formatClock(value) {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return String(value || '');
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? 'AM' : 'PM'}`;
}

export const formatAwayTime = (from, to) => `${formatClock(from)} to ${formatClock(to)}`;

const clockPattern = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Why the picked half-day times cannot be saved, or '' when they can. */
export function getAwayTimeError(from, to) {
  if (!clockPattern.test(from || '') || !clockPattern.test(to || '')) return 'Choose the time the employee is away from and until.';
  return from < to ? '' : 'Choose an "away until" time later than the "away from" time.';
}

const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeLeaveDate(value) {
  if (typeof value !== 'string') return '';
  const normalized = value.slice(0, 10);
  return dateOnlyPattern.test(normalized) ? normalized : '';
}

export function getEmployeeLeaveEntries(groups) {
  return (groups || []).flatMap((group) => (group.dates || []).flatMap((value) => {
    const dateValue = normalizeLeaveDate(value);
    return dateValue ? [{ group, dateValue }] : [];
  }));
}

export function classifyEmployeeLeave(groups, today) {
  const normalizedToday = normalizeLeaveDate(today);
  const all = getEmployeeLeaveEntries(groups);
  return {
    all,
    today: all.filter(({ dateValue }) => dateValue === normalizedToday),
    earlier: all.filter(({ dateValue }) => dateValue < normalizedToday),
    future: all.filter(({ dateValue }) => dateValue > normalizedToday),
  };
}

export function getSavedLeaveDates(existingDates, submittedDates, { editing = false } = {}) {
  const existing = (existingDates || []).map(normalizeLeaveDate).filter(Boolean);
  const submitted = (submittedDates || []).map(normalizeLeaveDate).filter(Boolean);
  return [...new Set(editing ? submitted : [...existing, ...submitted])].sort();
}
