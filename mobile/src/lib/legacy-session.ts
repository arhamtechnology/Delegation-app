// Copy of ../../../lib/legacy-session.js (Metro bundles only mobile/). Keep both in step.
// Sessions saved before the move to the ERP project sit under the old project's storage key. When the
// client finds no session under its own key, the old one is swapped (once) for an ERP session by
// /api/auth/exchange, so nobody is signed out by the move. See modules/identity/session-exchange.js.
// shortcut: remove after old sessions have aged out (a few months after December 2026).
export const legacyStorageKey = 'sb-manzuvzslewsiucqrawm-auth-token';

// store: { getItem, setItem, removeItem } (sync or async). exchange(refreshToken) -> session | null;
// it throws when the server could not be reached, so the old session is kept for the next try.
type Store = { getItem(key: string): Promise<string | null> | string | null; setItem(key: string, value: string): Promise<void> | void; removeItem(key: string): Promise<void> | void };

export function withLegacySession(store: Store, exchange: (refreshToken: string) => Promise<object | null>) {
  let pending: Promise<string | null> | null = null;
  async function migrate(key: string) {
    const legacy = await store.getItem(legacyStorageKey);
    if (!legacy) return null;
    let refreshToken: string | null = null;
    try { refreshToken = JSON.parse(legacy)?.refresh_token || null; } catch { /* unreadable: dropped below */ }
    const session = refreshToken ? await exchange(refreshToken) : null;
    await store.removeItem(legacyStorageKey);
    if (!session) return null;
    const value = JSON.stringify(session);
    await store.setItem(key, value);
    return value;
  }
  return {
    async getItem(key: string) {
      const current = await store.getItem(key);
      // Only the main session key: supabase-js also reads <key>-code-verifier and <key>-user.
      if (current || key === legacyStorageKey || !/^sb-[a-z0-9]+-auth-token$/.test(key)) return current;
      pending ||= migrate(key).catch(() => null).finally(() => { pending = null; });
      return pending;
    },
    setItem: (key: string, value: string) => store.setItem(key, value),
    removeItem: (key: string) => store.removeItem(key),
  };
}

export async function exchangeAt(url: string, refreshToken: string) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: refreshToken }) });
  if (response.status === 401 || response.status === 400) return null; // old session is over: sign in normally
  if (!response.ok) throw new Error('Session exchange unavailable.');
  return response.json();
}
