import { getServerSession } from '../../../../modules/identity/server-session';
import { canOpenWorkspace } from '../../../../modules/identity/workspace-access.mjs';
import { createSupabaseAdminClient } from '../../../../lib/supabase-server';

export const runtime = 'nodejs';

const page = (message, status) => new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });

/** Opens one FMS item in the ERP without an ERP login: a new 1-hour link to that item only. */
export async function GET(request) {
  const session = await getServerSession();
  if (!session) return page('Your session has expired. Go back to the FMS page, reload it and open the item again.', 401);
  if (!canOpenWorkspace(session.employee, '/fms')) return page('FMS is for directors and EAs.', 403);
  const key = new URL(request.url).searchParams.get('key');
  if (!key) return page('No FMS item was given.', 400);
  const { data: token, error } = await createSupabaseAdminClient().rpc('fms_item_link', { p_key: key, p_employee: session.employee.id });
  if (error) {
    console.error('FMS item link failed.', { code: error.code, message: error.message });
    return page('The item could not be opened. Try again.', 500);
  }
  if (!token) return page('That FMS item was not found.', 404);
  return new Response(null, { status: 302, headers: { Location: `https://erp.arham.app/fms-item#${token}`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });
}
