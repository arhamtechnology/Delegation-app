import FollowUpView from './FollowUpView';
import { loadFollowUpData } from '../../modules/work/follow-up-page';
import { withRenderTime } from '../../lib/render-freshness';
import { getWorkspaceSession } from '../../modules/identity/server-session';

export const metadata = { title: 'Follow-ups' };

export default async function FollowUpPage() {
  const session = await getWorkspaceSession('/follow-up-tasks');
  const initial = session ? await loadFollowUpData({ employee: session.employee, client: session.client }).catch(() => null) : null;
  return <FollowUpView initialData={withRenderTime(initial?.data || null)} />;
}
