import assert from 'node:assert/strict';
import test from 'node:test';
import { conversationMessages, buildDynamicContext, buildSystem, missingFields, staticSystemPrompt, toolDefinitions, toolSchemas } from '../modules/whatsapp/tools.mjs';

const now = new Date('2026-10-27T06:00:00.000Z');
const actor = { name: 'Director', role: 'ea' };

test('wa prompt 1: the cached part has no date, names or history', () => {
  assert.doesNotMatch(staticSystemPrompt, /\d{4}-\d{2}-\d{2}/);
  const context = buildDynamicContext({ actor, assigneeNames: ['Vipul Kumar', 'Varun'], history: [], now });
  assert.match(context, /Vipul Kumar, Varun/);
  assert.ok(!staticSystemPrompt.includes('Vipul Kumar'));
  assert.match(context, /2026-10-27/);
});

test('wa prompt 2: six grouped tools; the cache marker sits on the static system block, after the tools', () => {
  assert.deepEqual(toolDefinitions.map((tool) => tool.name), ['tasks', 'task_change', 'checklist', 'reports', 'fms', 'leave']);
  assert.ok(toolDefinitions.every((tool) => !tool.cache_control));
  const system = buildSystem('today is X');
  assert.equal(system.length, 2);
  assert.deepEqual(system[0], { type: 'text', text: staticSystemPrompt, cache_control: { type: 'ephemeral', ttl: '1h' } });
  assert.deepEqual(system[1], { type: 'text', text: 'today is X' });
  for (const tool of toolDefinitions) assert.ok(!tool.description.includes('\n'), `${tool.name} description is one line`);
});

test('wa prompt 3: tool definitions stay small (about 2,000 tokens)', () => {
  assert.ok(JSON.stringify(toolDefinitions).length < 9000, String(JSON.stringify(toolDefinitions).length));
});

test('clarification preserves the full assignment and all choices as conversation turns', () => {
  const request = 'Assign Vipul ' + 'details '.repeat(80) + 'tomorrow 5pm proof optional';
  const question = 'Which Vipul?\nVipul (HR)\nVipul (Sales)';
  assert.deepEqual(conversationMessages([{ direction: 'in', body: request }, { direction: 'out', body: question }], 'Vipul HR'), [
    { role: 'user', content: request }, { role: 'assistant', content: question }, { role: 'user', content: 'Vipul HR' },
  ]);
});

test('wa prompt 5: actions are an enum; "remove" is not an action but delete is', () => {
  assert.equal(toolSchemas.task_change.safeParse({ action: 'delete', task: 12 }).success, true);
  assert.equal(toolSchemas.task_change.safeParse({ action: 'remove', task: 12 }).success, false);
});

test('wa prompt 6: required fields per action are reported by name', () => {
  assert.deepEqual(missingFields('task_change', { action: 'delete' }), ['task']);
  assert.deepEqual(missingFields('task_change', { action: 'create', title: 'x', assignee: 'a' }), ['due_date', 'due_time', 'proof_required']);
  assert.deepEqual(missingFields('task_change', { action: 'create' }), ['assignee', 'title', 'due_date', 'due_time', 'proof_required']);
  assert.deepEqual(missingFields('task_change', { action: 'create', title: 'x', assignee: 'a', description: 'd', due_date: '2026-10-30', due_time: '17:00', proof_required: false }), [], 'optional proof (false) counts as answered');
  assert.deepEqual(missingFields('checklist', { action: 'done', item: 4 }), []);
  assert.deepEqual(missingFields('leave', { action: 'add', assignee: 'a' }), ['dates']);
});
