import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyStorageKey, withLegacySession } from '../lib/legacy-session.js';

const key = 'sb-tmtxjbsxizhsmxufynhc-auth-token';
const memory = (entries = {}) => {
  const data = new Map(Object.entries(entries));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: (k) => { data.delete(k); } };
};
const legacy = JSON.stringify({ access_token: 'old', refresh_token: 'r1' });

test('an old session is swapped once for an ERP session', async () => {
  const store = memory({ [legacyStorageKey]: legacy });
  let calls = 0;
  const storage = withLegacySession(store, async (token) => { calls += 1; assert.equal(token, 'r1'); return { access_token: 'new', refresh_token: 'r2' }; });
  const [a, b] = await Promise.all([storage.getItem(key), storage.getItem(key)]);
  assert.equal(JSON.parse(a).access_token, 'new');
  assert.equal(a, b);
  assert.equal(calls, 1);
  assert.equal(store.data.has(legacyStorageKey), false);
  assert.equal(JSON.parse(store.data.get(key)).refresh_token, 'r2');
});

test('an ended old session is dropped and the user signs in normally', async () => {
  const store = memory({ [legacyStorageKey]: legacy });
  const storage = withLegacySession(store, async () => null);
  assert.equal(await storage.getItem(key), null);
  assert.equal(store.data.has(legacyStorageKey), false);
});

test('an unreachable server keeps the old session for the next try', async () => {
  const store = memory({ [legacyStorageKey]: legacy });
  const storage = withLegacySession(store, async () => { throw new Error('offline'); });
  assert.equal(await storage.getItem(key), null);
  assert.equal(store.data.get(legacyStorageKey), legacy);
});

test('a current session and other keys are left alone', async () => {
  const store = memory({ [key]: 'current', [legacyStorageKey]: legacy });
  const storage = withLegacySession(store, async () => assert.fail('no exchange'));
  assert.equal(await storage.getItem(key), 'current');
  assert.equal(await storage.getItem(`${key}-code-verifier`), null);
  assert.equal(store.data.get(legacyStorageKey), legacy);
});
