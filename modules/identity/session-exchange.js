import { createClient } from '@supabase/supabase-js';
import { createSupabaseAdminClient } from '../../lib/supabase-server';

// Before December 2026 Delegation and Stash had their own Supabase project. Browsers and the mobile app
// still hold sessions from it. This swaps such a session for one in the ERP project, so moving the data
// signed nobody out. The anon key below is the retired project's public key (it shipped in the app).
// shortcut: keep while old sessions may still be in use; remove with the old project.
const legacyUrl = 'https://manzuvzslewsiucqrawm.supabase.co';
const legacyAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hbnp1dnpzbGV3c2l1Y3FyYXdtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU5MTY2NTAsImV4cCI6MjEwMTQ5MjY1MH0.OVvGOaD7Poi5aJPLC1aVL0onVkNKZB4ODfjB3IuBsV0';
const noSession = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };

function errorResponse(message, status) {
  return Response.json({ error: message }, { status });
}

export async function exchangeLegacySession(request) {
  let payload;
  try {
    payload = await request.json();
  } catch {
    return errorResponse('A refresh token is required.', 400);
  }
  const refreshToken = typeof payload?.refresh_token === 'string' ? payload.refresh_token.trim() : '';
  if (!refreshToken || refreshToken.length > 512) return errorResponse('A refresh token is required.', 400);

  // Refreshing against the old project proves the caller holds a live session there.
  const legacy = createClient(legacyUrl, legacyAnonKey, noSession);
  const { data: legacyData, error: legacyError } = await legacy.auth.refreshSession({ refresh_token: refreshToken });
  const legacyUser = legacyData?.user;
  if (legacyError || !legacyUser) return errorResponse('The previous session has ended. Please sign in.', 401);

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return errorResponse('Sign-in is not configured on the server.', 503);
  }

  // People who already had an ERP login were merged into it; everyone else kept their user id.
  const { data: mapped, error: mapError } = await admin.from('delegation_login_map').select('erp_id').eq('old_id', legacyUser.id).maybeSingle();
  if (mapError) return errorResponse('Unable to sign in. Please try again.', 500);
  const { data: account, error: accountError } = await admin.auth.admin.getUserById(mapped?.erp_id || legacyUser.id);
  const email = account?.user?.email;
  if (accountError || !email) return errorResponse('The previous session has ended. Please sign in.', 401);

  // An admin magic-link token, verified at once: a fresh ERP session, no email sent.
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkError || !tokenHash) return errorResponse('Unable to sign in. Please try again.', 500);
  const erp = createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, noSession);
  const { data: verified, error: verifyError } = await erp.auth.verifyOtp({ type: 'magiclink', token_hash: tokenHash });
  if (verifyError || !verified?.session) return errorResponse('Unable to sign in. Please try again.', 500);

  // The old session is no longer needed; ending it stops a second exchange with the same token.
  await legacy.auth.signOut({ scope: 'local' }).catch(() => {});
  return Response.json(verified.session);
}
