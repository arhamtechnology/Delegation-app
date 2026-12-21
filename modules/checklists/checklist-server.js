import { canOpenWorkspace } from '../identity/workspace-access.mjs';
import { canViewChecklists } from '../identity/roles.mjs';
import { canManageCalendar } from './checklist-permissions.mjs';
import { createSupabaseAdminClient, createSupabaseUserClient, getBearerToken } from '../../lib/supabase-server';

export function checklistApiError(message, status) {
  return Response.json({ success: false, error: message }, { status });
}

export async function authorizeChecklistEmployee(request, signedOutMessage = 'You must be signed in to view checklists.') {
  const token = getBearerToken(request);
  if (!token) return { response: checklistApiError(signedOutMessage, 401) };
  let userClient;
  try {
    userClient = createSupabaseUserClient(token);
  } catch {
    return { response: checklistApiError('Server authentication is not configured.', 503) };
  }
  const { data: { user } = {}, error: userError } = await userClient.auth.getUser(token);
  if (userError || !user) return { response: checklistApiError('Your session is invalid or has expired.', 401) };
  const { data: employee, error: employeeError } = await userClient.from('employees').select('id,name,role').eq('auth_user_id', user.id).maybeSingle();
  if (employeeError) {
    console.error('Checklist employee lookup failed.', { code: employeeError.code, message: employeeError.message });
    return { response: checklistApiError('Your workspace role could not be verified.', 500) };
  }
  if (!employee) return { response: checklistApiError('Your workspace profile could not be found.', 403) };
  try {
    return { token, user, employee, userClient, admin: createSupabaseAdminClient() };
  } catch {
    return { response: checklistApiError('Server database access is not configured.', 503) };
  }
}

export async function authorizeChecklistManager(request) {
  const authorization = await authorizeChecklistEmployee(request, 'You must be signed in to manage checklists.');
  if (authorization.response) return authorization;
  const employeeRole = authorization.employee.role;
  if (!canOpenWorkspace(authorization.employee, '/checklist') || !canViewChecklists(employeeRole)) return { response: checklistApiError('You do not have permission to manage checklists.', 403) };
  return authorization;
}

export async function authorizeNonWorkingDayManager(request) {
  const authorization = await authorizeChecklistEmployee(request);
  if (authorization.response) return authorization;
  if (!canManageCalendar(authorization.employee.role)) {
    return { response: checklistApiError('Only Super Admins and EAs can deactivate non-working-day checklist tasks.', 403) };
  }
  return authorization;
}
