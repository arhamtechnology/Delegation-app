import AppShell from '../../components/AppShell';
import CalendarSettings from '../../components/CalendarSettings';
import { withRenderTime } from '../../lib/render-freshness';
import { getConfiguredDays } from '../../modules/checklists/non-working-day-rules';
import { getWorkspaceSession } from '../../modules/identity/server-session';
import { createSupabaseAdminClient } from '../../lib/supabase-server';

export const metadata = { title: 'Calendar' };

// Holidays and leave come through the service-role client, so the caller is verified with Supabase Auth first,
// exactly like /api/checklist/non-working-days does.
async function loadCalendarData(session) {
  const { data: { user } = {}, error } = await session.client.auth.getUser(session.token);
  if (error || user?.id !== session.userId) return null;
  const [configured, employeeResponse] = await Promise.all([
    getConfiguredDays(createSupabaseAdminClient()),
    session.client.from('employees').select('id,name,email,active,role').order('name'),
  ]);
  if (employeeResponse.error) return null;
  return { employee: session.employee, employees: employeeResponse.data || [], holidays: configured.holidays || [], employeeLeave: configured.employeeLeave || [], halfDays: configured.halfDays || [] };
}

export default async function CalendarPage() {
  const session = await getWorkspaceSession('/calendar');
  const initialData = session ? await loadCalendarData(session).catch(() => null) : null;
  return <AppShell title="Calendar" description="National holidays and employee non-working days used by checklist scheduling."><CalendarSettings initialData={withRenderTime(initialData)} /></AppShell>;
}
