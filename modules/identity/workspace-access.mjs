import { canManageWork, canViewFms, isEaRole } from './roles.mjs';

// The ERP stores both accounts as 'ea'. Keep these display permissions separate
// from the database role used by existing workflows and row-level policies.
const raviId = '83265888-4a3e-4725-b918-7725c6059828';
const pallaviId = '801240a8-f4f7-45c6-b1f8-d61e3fc9e1c8';
const adminId = '3bf0cf93-07ab-4175-9ccf-84459a2dfeb8';

export function workspaceRole(employee) {
  if (employee?.role === 'ea') {
    if (employee.id === raviId) return 'ea_ravi';
    if (employee.id === pallaviId) return 'ea_pallavi';
  }
  return employee?.role;
}

export function workspaceWorkType(role) {
  if (role === 'ea_ravi') return 'checklist';
  if (role === 'ea_pallavi') return 'task';
  return 'all';
}

export function canOpenWorkspace(employee, pathname) {
  const role = workspaceRole(employee);
  if (!role || employee.active === false) return false;
  const [, section, detail] = pathname.split('/');
  const type = workspaceWorkType(role);
  switch (section) {
    case 'dashboard': return true;
    case 'tasks': return detail === 'checklist' ? type !== 'task' : type !== 'checklist';
    case 'checklist': return type !== 'task';
    case 'fms': return canViewFms(role);
    case 'calendar': return role === 'super_admin' || isEaRole(role);
    case 'mis': return canManageWork(role) || isEaRole(role);
    case 'employees': return employee.id === adminId && role === 'super_admin';
    case 'notifications':
    case 'follow-up-tasks': return type === 'all';
    default: return false;
  }
}
