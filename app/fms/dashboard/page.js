import FmsDashboardView from './FmsDashboardView';
import { createSupabaseAdminClient } from '../../../lib/supabase-server';
import { loadFmsDashboard } from '../../../modules/fms/fms-data';
import { getWorkspaceSession } from '../../../modules/identity/server-session';

export const metadata = { title: 'FMS Dashboard' };

export default async function FmsDashboardPage() {
  const session = await getWorkspaceSession('/fms/dashboard');
  // No server session: the view loads in the browser instead.
  const initial = session ? await loadFmsDashboard(createSupabaseAdminClient()).catch(() => null) : null;
  return <FmsDashboardView initialData={initial} />;
}
