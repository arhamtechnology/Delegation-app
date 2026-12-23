import { canManageWork } from '../identity/roles.mjs';
import { canOpenWorkspace } from '../identity/workspace-access.mjs';
import { getTaskAssignees } from '../identity/employee-directory';
import { getWorkReport } from './work-report';
import { supabaseBrowser } from '../../lib/supabase-browser';

export async function loadMisData({ employee, client, filters = {}, signal, includeStartDates = true }) {
  const manager = canManageWork(employee.role);
  const [assigneeResponse, reportResponse, startedOn] = await Promise.all([
    manager ? getTaskAssignees({ client }) : Promise.resolve({ data: [employee], error: null }),
    getWorkReport({ ...filters, mis: true, signal, client }),
    includeStartDates ? getWorkStartDates({ client, signal }) : null,
  ]);
  const error = assigneeResponse.error || reportResponse.error;
  if (error) return { data: null, error };
  return { data: { employees: assigneeResponse.data || [], employeeRows: reportResponse.data.employees, counts: reportResponse.data.summary, daily: reportResponse.data.daily, startedOn, showFms: canOpenWorkspace(employee, '/fms') }, error: null };
}

/** FMS scores per flow, step and doer for steps due in the period, on the original ETA. */
export async function loadMisFms({ from, to, employeeId, signal, client }) {
  let query = (client || supabaseBrowser()).rpc('get_mis_fms_report', { p_from: from || null, p_to: to || null, p_employee_id: employeeId || null });
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query;
  return { data: data || [], error };
}

// The first time work was registered and the first time any was marked complete, across tasks and checklist.
async function getWorkStartDates({ client, signal }) {
  const db = client || supabaseBrowser();
  const earliest = async (table, column) => {
    let query = db.from(table).select(column).not(column, 'is', null).order(column, { ascending: true }).limit(1);
    if (signal) query = query.abortSignal(signal);
    const { data } = await query;
    return data?.[0]?.[column] || null;
  };
  const min = (...values) => values.filter(Boolean).sort()[0] || null;
  const [taskCreated, taskCompleted, checklistCreated, checklistCompleted] = await Promise.all([
    earliest('tasks', 'created_at'), earliest('tasks', 'completed_at'),
    earliest('checklist_items', 'created_at'), earliest('checklist_items', 'completed_at'),
  ]).catch(() => []);
  return { registered: min(taskCreated, checklistCreated), completed: min(taskCompleted, checklistCompleted) };
}
