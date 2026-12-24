import { getNextBusinessDate, getWorkspaceDate, localDateTimeToIso } from '../../lib/business-time.js';

// Follow-up ETAs: what the doer answered when a director, admin or EA asked when open work will be done.
// Kept in work_followups; the work's own ETA never changes, so MIS scores stay on the original.
// On an FMS step the latest one is also the deadline (fms_items.follow_up_due_at, set by the database), and the
// step's own doer can add one; tasks and checklists keep their ETA and only managers follow up.
// Not the Sunday/holiday carry-over that follow-up-tasks.mjs calls a follow-up.
const workColumns = { task: 'task_id', checklist: 'checklist_item_id', fms: 'fms_key' };
const historySelect = 'id,work_id,kind,title,employee_id,employee_name,original_eta,follow_up_eta,remark,created_by_name,created_at';
export const followUpReportLimit = 1000;

/** @param {{ kind: 'task' | 'checklist' | 'fms', id: string }} work An FMS item's id is its key. */
export async function addFollowUpEta(client, work, date, time, remark, now = new Date()) {
  const eta = localDateTimeToIso(date, time);
  if (!eta || getWorkspaceDate(new Date(eta)) !== date) throw new Error('Enter a valid follow-up date and time.');
  if (Date.parse(eta) <= now.getTime()) throw new Error('Pick a follow-up ETA in the future.');
  // The database checks who may add it and records the original ETA, the doer and who asked.
  const { error } = await client.from('work_followups')
    .insert({ [workColumns[work.kind]]: work.id, follow_up_eta: eta, remark: remark.trim() || null });
  if (error) throw new Error(error.message);
}

/** Adds `etaFollowUp` (the latest one) to the items that have any. A failure only hides it: the list still loads. */
export async function attachEtaFollowUps(client, items, idOf = (item) => item.id) {
  if (!items?.length) return items;
  const { data, error } = await client.rpc('get_latest_work_followups', { p_work_ids: items.map(idOf) });
  if (error) {
    console.error('Follow-up ETAs could not be loaded.', { code: error.code, message: error.message });
    return items;
  }
  const latest = new Map(data.map((row) => [row.work_id, row]));
  return items.map((item) => (latest.has(idOf(item)) ? { ...item, etaFollowUp: latest.get(idOf(item)) } : item));
}

export async function getEtaFollowUpHistory(client, workId) {
  return client.from('work_followups').select(historySelect).eq('work_id', workId).order('created_at', { ascending: false });
}

/** Follow-ups on work whose original ETA is in the period, as MIS groups work, one row per work item. */
export async function loadEtaFollowUpReport(client, { from, to, workType = 'all', employeeId, signal }) {
  let query = client.from('work_followups')
    .select(`${historySelect},task:tasks(status,completed_at),checklist:checklist_items(completed_at),fms:fms_items(cancelled,done_at)`)
    .order('created_at', { ascending: false }).limit(followUpReportLimit);
  if (from) query = query.gte('original_eta', localDateTimeToIso(from, '00:00'));
  if (to) query = query.lt('original_eta', localDateTimeToIso(getNextBusinessDate(to), '00:00'));
  if (workType !== 'all') query = query.eq('kind', workType);
  if (employeeId) query = query.eq('employee_id', employeeId);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  return error ? { data: [], truncated: false, error } : { data: groupEtaFollowUps(data), truncated: data.length === followUpReportLimit, error: null };
}

/**
 * Rows (newest first) as one entry per work item with its changes oldest first.
 * outcome, against the latest follow-up ETA: waiting | missed | kept (done by then) | late (done after) | closed (cancelled or not required).
 */
export function groupEtaFollowUps(rows, now = new Date()) {
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.work_id)) groups.set(row.work_id, []);
    groups.get(row.work_id).unshift(row);
  }
  return [...groups.values()].map((changes) => {
    const latest = changes.at(-1);
    const completedAt = latest.task?.completed_at || latest.checklist?.completed_at || latest.fms?.done_at || null;
    const closed = ['closed', 'not_required'].includes(latest.task?.status) || latest.fms?.cancelled === true;
    const due = Date.parse(latest.follow_up_eta);
    const outcome = completedAt ? (Date.parse(completedAt) <= due ? 'kept' : 'late') : closed ? 'closed' : now.getTime() > due ? 'missed' : 'waiting';
    return { workId: latest.work_id, kind: latest.kind, title: latest.title, employeeName: latest.employee_name, originalEta: changes[0].original_eta, changes, completedAt, outcome };
  });
}
