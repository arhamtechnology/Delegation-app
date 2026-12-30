import { getWorkspaceDate } from '../../lib/business-time.js';
import { splitByPerson } from '../../lib/export-file.mjs';
import { fmsFlowOf, fmsFlowTitle, fmsFlows, fmsRefLabel, formatFmsEta, formatFmsLate } from '../work-model/fms-flows.mjs';
import { getWorkItemDueDateTime, getWorkItemStatus, hasTaskDueTime } from '../work-model/work-items.mjs';

// Column definitions for the task and MIS exports. See lib/export-file.mjs for the shape.

const statusLabels = { pending: 'Pending', overdue: 'Overdue', half_day: 'Half day', completed: 'Completed', deactivated: 'Deactivated' };
const kindLabels = { task: 'Task', checklist: 'Checklist', fms: 'FMS' };
export const outcomeLabels = { waiting: 'Waiting', missed: 'Follow-up ETA missed', kept: 'Done by follow-up ETA', late: 'Done after follow-up ETA', closed: 'Closed, not done' };
const capitalize = (value) => (value ? value[0].toUpperCase() + value.slice(1) : '');

// A task saved without a time carries 23:59:59.999, which must not print as a deadline of 11:59 PM.
function getDue(workItem) {
  const due = getWorkItemDueDateTime(workItem);
  if (!due) return null;
  return workItem.kind !== 'checklist' && !workItem.isFollowUp && !hasTaskDueTime(workItem) ? getWorkspaceDate(due) : due;
}

const type = { label: 'Type', width: 11, value: (row) => kindLabels[row.kind] };
const work = { label: 'Task', width: 40, value: (row) => row.title };
const person = { label: 'Person', width: 20, value: (row) => row.employeeName || 'Not assigned' };
const priority = { label: 'Priority', width: 10, value: (row) => capitalize(row.priority || 'normal') };
const status = { label: 'Status', width: 12, value: (row) => statusLabels[getWorkItemStatus(row)] };
const completed = { label: 'Completed', width: 20, type: 'date', value: (row) => row.completedAt };

const taskColumns = [
  type, work,
  { label: 'Description', width: 34, value: (row) => (row.kind === 'checklist' ? '' : row.description) },
  person,
  { label: 'Assigned by', width: 18, value: (row) => row.assignedByName },
  priority,
  { label: 'Category', width: 13, value: (row) => row.category },
  status,
  { label: 'Due', width: 20, type: 'date', value: getDue },
  { label: 'Follow-up ETA', width: 20, type: 'date', value: (row) => row.etaFollowUp?.follow_up_eta },
  { label: 'Follow-up remarks', width: 26, value: (row) => row.etaFollowUp?.remark },
  { label: 'Created', width: 20, type: 'date', value: (row) => row.createdAt },
  completed,
];

export function getTaskTables(workItems, byPerson) {
  const table = { name: 'Tasks', columns: taskColumns, rows: workItems };
  return byPerson ? splitByPerson(table, (row) => ({ id: row.employeeId, name: row.employeeName })) : [table];
}

const scoreColumns = [
  { label: 'Planned', width: 11, value: (row) => row.score.planned },
  { label: 'Done', width: 11, value: (row) => row.score.planned - row.score.notDone },
  { label: 'Not done', width: 11, value: (row) => row.score.notDone },
  { label: 'Work not done %', width: 13, type: 'percent', value: (row) => row.score.notDonePercent },
  { label: 'Not done on time', width: 13, value: (row) => row.score.notOnTime },
  { label: 'Not done on time %', width: 13, type: 'percent', value: (row) => row.score.notOnTimePercent },
];

const peopleColumns = [
  { label: 'Person', width: 28, value: (row) => row.employee_name },
  ...scoreColumns,
  { label: 'Upcoming (not counted)', width: 14, value: (row) => row.pending_work },
  { label: 'Half day (not counted)', width: 14, value: (row) => row.half_day_work || 0 },
  { label: 'Tasks with ETA changes', width: 14, value: (row) => row.revised_tasks || 0 },
];

const personWorkColumns = [
  type, work, person, priority, status,
  { label: 'Half day leave', width: 10, value: (row) => (row.half_day ? 'Yes' : 'No') },
  { label: 'MIS due', width: 20, type: 'date', value: getDue },
  { label: 'ETA changed', width: 10, value: (row) => (row.eta_revised ? 'Yes' : 'No') },
  { label: 'Revised ETA', width: 20, type: 'date', value: (row) => (row.eta_revised ? row.current_eta : null) },
  completed,
];

const fmsColumns = [
  { label: 'Flow', width: 22, value: (row) => row.flow.title },
  { label: 'Step', width: 32, value: (row) => row.step_name },
  { label: 'Person', width: 22, value: (row) => row.doer_name || 'Not assigned' },
  ...scoreColumns,
  { label: 'Upcoming (not counted)', width: 14, value: (row) => row.pending },
  { label: 'Half day (not counted)', width: 14, value: (row) => row.halfDay || 0 },
];

const followUpColumns = [
  type, { ...work, label: 'Work' }, person,
  { label: 'Original ETA', width: 20, type: 'date', value: (row) => row.originalEta },
  { label: 'Follow-up ETA', width: 20, type: 'date', value: (row) => row.change.follow_up_eta },
  { label: 'Remarks', width: 32, value: (row) => row.change.remark },
  { label: 'Followed up by', width: 20, value: (row) => row.change.created_by_name || 'Former employee' },
  { label: 'Followed up on', width: 20, type: 'date', value: (row) => row.change.created_at },
  { label: 'Result', width: 22, value: (row) => outcomeLabels[row.outcome] },
  completed,
];

const trendColumns = [{ label: 'Period starting', width: 18, type: 'date', value: (row) => (row.key.length === 7 ? `${row.key}-01` : row.key) }, ...scoreColumns.map((column) => ({ ...column, value: (row) => column.value({ score: row }) }))];

/** Every section of the MIS page, in page order. personWork is null unless one person is picked. */
export function getMisTables({ summary, score, buckets, peopleRows, personWork, fmsRows, followUps }) {
  const summaryRows = [
    ['Planned work', score.planned], ['Done', score.planned - score.notDone], ['Work not done', score.notDone], ['Work not done %', score.notDonePercent, true],
    ['Not done on time', score.notOnTime], ['Not done on time %', score.notOnTimePercent, true],
    ['Upcoming (not counted)', summary.pending || 0], ['Half day (not counted)', summary.halfDay || 0], ['Tasks with ETA changes', summary.revisedTasks || 0],
  ];
  return [
    { name: 'Summary', columns: [{ label: 'Measure', width: 32, value: (row) => row[0] }, { label: 'Value', width: 16, value: (row) => (row[2] ? (row[1] === null ? '' : `${row[1]}%`) : row[1]) }], rows: summaryRows },
    { name: 'Trend', columns: trendColumns, rows: buckets.filter((bucket) => bucket.planned) },
    { name: 'People', columns: peopleColumns, rows: peopleRows },
    { name: 'Work', columns: personWorkColumns, rows: personWork || [] },
    { name: 'FMS', columns: fmsColumns, rows: fmsRows },
    { name: 'Follow-up ETAs', columns: followUpColumns, rows: followUps.flatMap((item) => item.changes.map((change) => ({ ...item, change }))) },
  ];
}

// FMS tasks, as rows from loadFmsBoard.
const fmsStatusLabels = { overdue: 'Overdue', pending: 'Pending', half_day: 'Half day', done: 'Done on time', late: 'Done late' };

/** What the FMS export is ticked by. */
export const fmsExportGroups = [
  { id: 'doer', title: 'Doers', key: (row) => (row.doerName && row.doerId) || 'none', label: (row) => row.doerName || 'Not assigned' },
  { id: 'flow', title: 'FMS', key: (row) => row.process, label: (row) => fmsFlowTitle(row.process), order: Object.values(fmsFlows).map((flow) => flow.process) },
  { id: 'status', title: 'Status', key: (row) => row.status, label: (row) => fmsStatusLabels[row.status], order: Object.keys(fmsStatusLabels) },
];

/** @param {Record<string, Set<string>>} off unticked keys per group */
export const filterFmsRows = (rows, off) => rows.filter((row) => fmsExportGroups.every(({ id, key }) => !off[id].has(key(row))));

function getFmsLateBy(row, now = new Date()) {
  if (!['overdue', 'late'].includes(row.status)) return '';
  return formatFmsLate(row.due_at, row.done_at ? new Date(row.done_at) : now).replace(/ late$/, '');
}

export const fmsWorkColumns = [
  { key: 'doer', label: 'Doer', width: 18, value: (row) => row.doerName || 'Not assigned' },
  { key: 'flow', label: 'FMS', width: 16, value: (row) => fmsFlowTitle(row.process) },
  { key: 'step', label: 'Step', width: 24, value: (row) => row.stepName },
  { key: 'number', label: 'Order / card / shop', width: 22, value: (row) => row.order_no },
  { key: 'customer', label: 'Customer / item', width: 28, value: (row) => row.customer },
  { key: 'ref', label: 'Reference', width: 22, value: (row) => {
    const label = fmsRefLabel(row.process, row.step);
    return label && row.ref ? `${label}: ${row.ref}` : '';
  } },
  { key: 'eta', label: 'Time allowed', width: 16, value: (row) => {
    const flow = fmsFlowOf(row.process);
    return flow?.when || flow?.stepWhen?.[row.step] || formatFmsEta(row.etaMinutes);
  } },
  { key: 'started', label: 'Started', width: 20, type: 'date', value: (row) => row.started_at },
  { key: 'due', label: 'Due', width: 20, type: 'date', value: (row) => row.due_at },
  { key: 'status', label: 'Status', width: 13, value: (row) => fmsStatusLabels[row.status] },
  { key: 'late', label: 'Late by', width: 12, value: (row) => getFmsLateBy(row) },
  { key: 'done', label: 'Done on', width: 20, type: 'date', value: (row) => row.done_at },
  { key: 'followUp', label: 'Follow-up ETA', width: 20, type: 'date', value: (row) => row.etaFollowUp?.follow_up_eta },
  { key: 'remark', label: 'Follow-up remarks', width: 28, value: (row) => row.etaFollowUp?.remark },
  { key: 'followUpBy', label: 'Followed up by', width: 18, value: (row) => row.etaFollowUp?.created_by_name },
];

/** Rows by doer, open work before done, earliest due first. */
export function getFmsTables(rows, columns, byDoer) {
  const [{ key, label }] = fmsExportGroups;
  const sorted = [...rows].sort((left, right) => label(left).localeCompare(label(right)) || Boolean(left.done_at) - Boolean(right.done_at) || Date.parse(left.due_at) - Date.parse(right.due_at));
  const table = { name: 'FMS tasks', columns, rows: sorted };
  return byDoer ? splitByPerson(table, (row) => ({ id: key(row), name: label(row) })) : [table];
}
