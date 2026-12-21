import MisView from './MisView';
import { loadMisData } from '../../modules/work/mis';
import { withRenderTime } from '../../lib/render-freshness';
import { getWorkspaceSession } from '../../modules/identity/server-session';
import { getWorkspaceDate } from '../../lib/business-time';
import { getPeriodRange } from '../../modules/work/mis-period.mjs';

export const metadata = { title: 'MIS reports' };

export default async function MisPage() {
  const session = await getWorkspaceSession('/mis');
  const initial = session ? await loadMisData({ employee: session.employee, client: session.client, filters: getPeriodRange('month', getWorkspaceDate()) }).catch(() => null) : null;
  return <MisView initialData={withRenderTime(initial?.data || null)} />;
}
