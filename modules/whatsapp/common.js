import { canManageWork, canViewChecklists, canViewTasks, canViewFms } from '../identity/roles.mjs';
import { getWorkspaceDate, localDateTimeToIso } from '../../lib/business-time';

// Shared by the read handlers and the proposal builders.
export const taskSelect = 'id,short_code,title,status,priority,eta,original_eta,completed_at,half_day,proof_required,assignee_id,assignee:employees!tasks_assignee_id_fkey(name)';
export const openStatusFilter = '(closed,not_required)';
export const defaultDueTime = '18:30';

export function dueToIso(dateValue, timeValue) {
  const iso = localDateTimeToIso(dateValue, timeValue);
  return iso && getWorkspaceDate(new Date(iso)) === dateValue ? iso : null;
}

export async function loadAssignees(admin) {
  const { data, error } = await admin
    .from('employees')
    .select('id,name,role,active,email,department:departments(name)')
    .eq('active', true)
    // Only roles in the database enum: ea_ravi and ea_pallavi are display roles and make Postgres reject the query.
    .not('role', 'in', '("super_admin","assigner","ea")')
    .order('name');
  if (error) throw error;
  return (data || []).filter((employee) => employee.active === true && !canManageWork(employee.role) && !canViewChecklists(employee.role) && !canViewTasks(employee.role) && !canViewFms(employee.role))
    .map(({ email, ...employee }) => ({
      ...employee,
      // Some imported staff have only a departmental mailbox. Never send addresses to Claude.
      department: employee.department ?? (/^hr@/i.test(email ?? '') ? { name: 'HR' } : null),
    }));
}
