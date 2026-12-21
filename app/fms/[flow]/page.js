import { notFound } from 'next/navigation';
import FmsView from '../FmsView';
import { loadFmsBoard } from '../../../modules/fms/fms-data';
import { fmsFlows } from '../../../modules/work-model/fms-flows.mjs';
import { createSupabaseAdminClient } from '../../../lib/supabase-server';
import { getWorkspaceSession } from '../../../modules/identity/server-session';

export async function generateMetadata({ params }) {
  return { title: fmsFlows[(await params).flow]?.title || 'FMS' };
}

export default async function FmsFlowPage({ params }) {
  const { flow: slug } = await params;
  const flow = fmsFlows[slug];
  if (!flow) notFound();
  const session = await getWorkspaceSession('/fms/[flow]');
  // No server session: the view loads in the browser instead.
  const initial = session ? await loadFmsBoard(createSupabaseAdminClient(), flow.process).catch(() => null) : null;
  return <FmsView flow={{ slug, ...flow }} initialData={initial} />;
}
