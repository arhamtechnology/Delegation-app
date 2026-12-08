import test from 'node:test';
import assert from 'node:assert/strict';
import { isErpLogin } from '../modules/identity/erp-account.js';

function client(result) {
  const query = { select: () => query, eq: async () => result };
  return { from: (table) => { assert.equal(table, 'user_roles'); return query; } };
}

test('a login with an ERP role is an ERP login', async () => {
  assert.equal(await isErpLogin(client({ count: 2, error: null }), 'u1'), true);
});

test('a login without ERP roles is not', async () => {
  assert.equal(await isErpLogin(client({ count: 0, error: null }), 'u1'), false);
});

test('a failed role lookup is treated as an ERP login so nothing is changed', async () => {
  const quiet = console.error; console.error = () => {};
  try { assert.equal(await isErpLogin(client({ count: null, error: { code: 'x', message: 'down' } }), 'u1'), true); }
  finally { console.error = quiet; }
});
