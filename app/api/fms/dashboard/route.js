import { canOpenWorkspace } from '../../../../modules/identity/workspace-access.mjs';
import { authorizeChecklistEmployee, checklistApiError } from '../../../../modules/checklists/checklist-server';
import { loadFmsDashboard } from '../../../../modules/fms/fms-data';

export const runtime = 'nodejs';

export async function GET(request) {
  const authorization = await authorizeChecklistEmployee(request, 'You must be signed in to view FMS.');
  if (authorization.response) return authorization.response;
  if (!canOpenWorkspace(authorization.employee, '/fms')) return checklistApiError('FMS is for directors and EAs.', 403);
  try {
    return Response.json({ success: true, ...(await loadFmsDashboard(authorization.admin)) });
  } catch (error) {
    console.error('FMS dashboard load failed.', { code: error?.code, message: error?.message });
    return checklistApiError('The FMS dashboard could not be loaded.', 500);
  }
}
