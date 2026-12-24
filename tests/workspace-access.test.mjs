import test from 'node:test';
import assert from 'node:assert/strict';
import { canOpenWorkspace, workspaceRole, workspaceWorkType } from '../modules/identity/workspace-access.mjs';

const ravi = { id: '83265888-4a3e-4725-b918-7725c6059828', role: 'ea' };
const pallavi = { id: '801240a8-f4f7-45c6-b1f8-d61e3fc9e1c8', role: 'ea' };
const admin = { id: '3bf0cf93-07ab-4175-9ccf-84459a2dfeb8', role: 'super_admin' };
const tabs = ['/dashboard', '/tasks', '/checklist', '/fms/dashboard', '/fms/order', '/fms/tollfree', '/fms/leads', '/calendar', '/employees', '/mis'];
const visible = (profile) => tabs.filter((path) => canOpenWorkspace(profile, path));

test('ERP EA accounts have distinct tabs and dashboard queries', () => {
  assert.deepEqual(visible(ravi), ['/dashboard', '/checklist', '/calendar', '/mis']);
  assert.deepEqual(visible(pallavi), ['/dashboard', '/tasks', '/fms/dashboard', '/fms/order', '/fms/tollfree', '/fms/leads', '/calendar', '/mis']);
  assert.equal(workspaceWorkType(workspaceRole(ravi)), 'checklist');
  assert.equal(workspaceWorkType(workspaceRole(pallavi)), 'task');
});

test('detail links follow the work type, including checklist links nested under tasks', () => {
  for (const profile of [ravi, pallavi]) {
    assert.equal(canOpenWorkspace(profile, '/tasks/checklist/123'), profile === ravi);
    assert.equal(canOpenWorkspace(profile, '/tasks/123'), profile === pallavi);
    for (const path of ['/follow-up-tasks', '/notifications', '/employees/123']) assert.equal(canOpenWorkspace(profile, path), false);
  }
});

test('only the designated active admin sees every tab', () => {
  assert.deepEqual(visible(admin), tabs);
  assert.deepEqual(visible({ ...admin, active: false }), []);
  for (const role of ['super_admin', 'ea', 'assigner', 'doer']) {
    assert.equal(canOpenWorkspace({ id: 'other', role, email: 'admin123@gmail.com' }, '/employees'), false);
  }
  assert.deepEqual(visible({ ...admin, role: 'doer' }), ['/dashboard', '/tasks', '/checklist']);
});
