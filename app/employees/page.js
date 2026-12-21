import EmployeesView from './EmployeesView';
import { loadEmployeesData } from '../../modules/identity/employee-directory';
import { withRenderTime } from '../../lib/render-freshness';
import { getWorkspaceSession } from '../../modules/identity/server-session';

export const metadata = { title: 'People' };

export default async function EmployeesPage() {
  const session = await getWorkspaceSession('/employees');
  const initial = session ? await loadEmployeesData({ employee: session.employee, client: session.client }).catch(() => null) : null;
  return <EmployeesView initialData={withRenderTime(initial?.data || null)} />;
}
