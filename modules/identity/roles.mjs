const workManagerRoles = new Set(['super_admin', 'assigner', 'ea']);

export function canManageWork(role) {
  return workManagerRoles.has(role);
}

// Specific EA roles for granular access control
const eaRoles = {
  ravi: 'ea_ravi',
  pallavi: 'ea_pallavi',
};

export function isEaRole(role) {
  return role === 'ea' || role === 'ea_ravi' || role === 'ea_pallavi';
}

export function canViewChecklists(role) {
  // ea_ravi can only view checklists; other EAs and work managers can also view
  return role === 'ea_ravi' || workManagerRoles.has(role);
}

export function canViewTasks(role) {
  // ea_pallavi can view tasks and FMS; other EAs and work managers can also view
  return role === 'ea_pallavi' || workManagerRoles.has(role);
}

export function canViewFms(role) {
  // ea_pallavi can view FMS; other EAs and work managers can also view
  return role === 'ea_pallavi' || workManagerRoles.has(role);
}
