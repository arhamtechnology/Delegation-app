import assert from 'node:assert/strict';
import test from 'node:test';
import { etaFields, updateTaskEta } from '../modules/tasks/task-eta.mjs';

const task = { id: 'task-1', eta: '2026-12-15T19:00:00Z' };

test('task ETA uses India time across midnight and rejects invalid dates', async () => {
  assert.deepEqual(etaFields(task.eta), { date: '2026-12-16', time: '00:30' });
  await assert.rejects(updateTaskEta(null, task, '2026-02-30', '10:00'), /valid due/);
  await assert.rejects(updateTaskEta(null, task, '2026-12-15', '24:00'), /valid due/);
});

test('task ETA targets only the displayed revision and reports stale edits', async () => {
  const filters = {};
  let patch;
  const client = {
    from(table) { assert.equal(table, 'tasks'); return this; },
    update(values) { patch = values; return this; },
    eq(key, value) { filters[key] = value; return this; },
    select() { return this; },
    maybeSingle() { return { data: null }; },
  };
  await assert.rejects(updateTaskEta(client, task, '2026-12-17', '01:00'), /task changed/);
  assert.deepEqual(filters, task);
  assert.equal(patch.eta, '2026-12-16T19:30:00.000Z');
  assert.deepEqual(Object.keys(patch).sort(), ['eta', 'updated_at']);
});
