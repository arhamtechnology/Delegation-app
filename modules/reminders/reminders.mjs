import { formatChecklistDueAt } from '../checklists/checklist-time.js';
import { dueAt } from '../fms/fms.mjs';

// Reminders for the person who does the work, in their app notifications (doers have no WhatsApp).
// Pure planning and wording only; reminders-run.js does the I/O.
export const newWorkLookbackMs = 30 * 60000;
export const reminderLookbackMs = 60 * 60000;
export const reminderLookaheadMs = 30 * 60000;

/** The reminder owed at `now`: 30 min before the ETA, at the ETA, then 5 min after. Bounded so an outage never floods. */
export function userReminderStage(due, now) {
  const minutes = (now.getTime() - Date.parse(due)) / 60000;
  if (Number.isNaN(minutes)) return null;
  if (minutes >= -30 && minutes < 0) return 'due_soon';
  if (minutes >= 0 && minutes < 5) return 'overdue';
  if (minutes >= 5 && minutes < 60) return 'still_overdue';
  return null;
}

const titles = {
  due_soon: 'due in 30 minutes',
  overdue: 'overdue',
  still_overdue: 'still pending 5 minutes after the ETA',
};

// The due time is in the dedupe key, so a changed ETA earns fresh reminders.
const key = (stage, entity, id, due) => `reminder:${stage}:${entity}:${id}:${Date.parse(due)}`;

/**
 * Reminder notifications for open checklist items.
 * @param {{ id: string, task: string, due_at: string | null, employee_id: string | null }[]} items
 */
export function planChecklistReminders(items, now) {
  return items.flatMap((item) => {
    const stage = item.employee_id && item.due_at ? userReminderStage(item.due_at, now) : null;
    if (!stage) return [];
    return [{
      recipient_employee_id: item.employee_id,
      kind: `checklist_${stage}`,
      title: `Checklist task ${titles[stage]}`,
      body: `${item.task} · Due ${formatChecklistDueAt(item.due_at)}`,
      entity_type: 'checklist_item',
      entity_id: item.id,
      dedupe_key: key(stage, 'checklist_item', item.id, item.due_at),
    }];
  });
}

/**
 * Reminder notifications for open delegated tasks, to the assignee. Assignment itself is notified by the tasks trigger.
 * @param {{ id: string, title: string, eta: string | null, assignee_id: string | null }[]} tasks
 */
export function planTaskReminders(tasks, now) {
  return tasks.flatMap((task) => {
    const stage = task.assignee_id && task.eta ? userReminderStage(task.eta, now) : null;
    if (!stage) return [];
    return [{
      recipient_employee_id: task.assignee_id,
      kind: `task_${stage}`,
      title: `Task ${titles[stage]}`,
      body: `${task.title} · Due ${formatChecklistDueAt(task.eta)}`,
      entity_type: 'task',
      entity_id: task.id,
      task_id: task.id,
      dedupe_key: key(stage, 'task', task.id, task.eta),
    }];
  });
}

/**
 * New-work and reminder notifications for open FMS items, to the doer of each step.
 * @param {{ key: string, step: string, order_no: string, customer?: string | null, started_at: string }[]} items
 * @param {Map<string, { name: string, eta_minutes: number, doer_id: string | null }>} steps
 */
export function planFmsReminders(items, steps, now, flowTitle = 'FMS', itemLabel = 'Order') {
  const notices = [];
  for (const item of items) {
    const step = steps.get(item.step);
    if (!step?.doer_id) continue;
    const due = dueAt(item, step);
    const body = `${step.name} · ${itemLabel} ${item.order_no}${item.customer ? ` · ${item.customer}` : ''} · Due ${formatChecklistDueAt(due)}`;
    const base = { recipient_employee_id: step.doer_id, body, entity_type: 'fms_item' };
    const sinceStart = now.getTime() - Date.parse(item.started_at);
    if (sinceStart >= 0 && sinceStart <= newWorkLookbackMs) {
      notices.push({ ...base, kind: 'fms_created', title: `New ${flowTitle} work`, dedupe_key: `fms_created:${item.key}:${step.doer_id}` });
    }
    const stage = userReminderStage(due, now);
    if (stage) notices.push({ ...base, kind: `fms_${stage}`, title: `${flowTitle} work ${titles[stage]}`, dedupe_key: key(stage, 'fms_item', item.key, due) });
  }
  return notices;
}
