// Delegation and Stash share their logins with the ERP (one Supabase project since the 2026-12 merge).
// A login that holds an ERP role is managed in the ERP: Delegation must never delete it or change its
// password or email, or a Delegation admin could lock out or take over an ERP account.
export async function isErpLogin(adminClient, authUserId) {
  const { count, error } = await adminClient
    .from('user_roles')
    .select('user_id', { count: 'exact', head: true })
    .eq('user_id', authUserId);
  if (error) {
    console.error('Unable to check ERP roles for a login; treating it as an ERP login.', { code: error.code, message: error.message });
    return true;
  }
  return (count || 0) > 0;
}

export const erpLoginMessage = 'This person signs in with their ERP account. Change their password or email in the ERP.';
