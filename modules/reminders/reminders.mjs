import { formatChecklistDueAt } from '../checklists/checklist-time.js';
import { doerOf, dueAt } from '../fms/fms.mjs';

// Reminders for the person who does the work, in their app notifications (doers have no WhatsApp).
// Pure planning and wording only; reminders-run.js does the I/O.
export const newWorkLookbackMs = 30 * 60000;
export const dueSoonMinutes = 5;
export const overdueAfterMinutes = 5;
export const repeatEveryMinutes = 10;
// Overdue reminders stop 24 hours after the ETA, so long-forgotten work does not alert every 10 minutes for ever.
export const reminderLookbackMs = 24 * 60 * 60000;
export const reminderLookaheadMs = 30 * 60000;

/**
 * The reminder owed at `now`: 5 min before the ETA, 5 min after it (overdue), then every 10 min (still_overdue)
 * until the work is completed, for up to 24 hours. `slot` numbers the 10-minute repeats; one per slot, so an outage never floods.
 * @returns {{ stage: 'due_soon' | 'overdue' | 'still_overdue', slot: number } | null}
 */
export function userReminder(due, now) {
  const minutes = (now.getTime() - Date.parse(due)) / 60000;
  if (Number.isNaN(minutes)) return null;
  if (minutes >= -dueSoonMinutes && minutes < 0) return { stage: 'due_soon', slot: 0 };
  if (minutes < overdueAfterMinutes || minutes * 60000 >= reminderLookbackMs) return null;
  const slot = Math.floor((minutes - overdueAfterMinutes) / repeatEveryMinutes);
  return { stage: slot === 0 ? 'overdue' : 'still_overdue', slot };
}

function lateBy(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes} minutes`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function title(reminder) {
  if (reminder.stage === 'due_soon') return `due in ${dueSoonMinutes} minutes`;
  return `overdue by ${lateBy(overdueAfterMinutes + reminder.slot * repeatEveryMinutes)}`;
}

// The due time is in the dedupe key, so a changed ETA earns fresh reminders; the slot makes each repeat its own notice.
const key = (reminder, entity, id, due) => `reminder:${reminder.stage}:${entity}:${id}:${Date.parse(due)}${reminder.slot ? `:${reminder.slot}` : ''}`;

/**
 * Reminder notifications for open checklist items.
 * @param {{ id: string, task: string, due_at: string | null, employee_id: string | null }[]} items
 */
export function planChecklistReminders(items, now) {
  return items.flatMap((item) => {
    const reminder = item.employee_id && item.due_at ? userReminder(item.due_at, now) : null;
    if (!reminder) return [];
    return [{
      recipient_employee_id: item.employee_id,
      kind: `checklist_${reminder.stage}`,
      title: `Checklist task ${title(reminder)}`,
      body: `${item.task} · Due ${formatChecklistDueAt(item.due_at)}`,
      entity_type: 'checklist_item',
      entity_id: item.id,
      dedupe_key: key(reminder, 'checklist_item', item.id, item.due_at),
    }];
  });
}

/**
 * Reminder notifications for open delegated tasks, to the assignee. Assignment itself is notified by the tasks trigger.
 * @param {{ id: string, title: string, eta: string | null, assignee_id: string | null }[]} tasks
 */
export function planTaskReminders(tasks, now) {
  return tasks.flatMap((task) => {
    const reminder = task.assignee_id && task.eta ? userReminder(task.eta, now) : null;
    if (!reminder) return [];
    return [{
      recipient_employee_id: task.assignee_id,
      kind: `task_${reminder.stage}`,
      title: `Task ${title(reminder)}`,
      body: `${task.title} · Due ${formatChecklistDueAt(task.eta)}`,
      entity_type: 'task',
      entity_id: task.id,
      task_id: task.id,
      dedupe_key: key(reminder, 'task', task.id, task.eta),
    }];
  });
}

/**
 * New-work and reminder notifications for open FMS items, to the item's doer (lead follow-ups: the BDM) or the step's.
 * @param {{ key: string, step: string, order_no: string, customer?: string | null, started_at: string, half_day?: boolean }[]} items
 * @param {Map<string, { name: string, eta_minutes: number, doer_id: string | null }>} steps
 */
export function planFmsReminders(items, steps, now, flowTitle = 'FMS', itemLabel = 'Order') {
  const notices = [];
  for (const item of items) {
    const step = steps.get(item.step);
    const doerId = doerOf(item, step);
    if (!step || !doerId) continue;
    const due = dueAt(item, step);
    const body = `${step.name} · ${itemLabel} ${item.order_no}${item.customer ? ` · ${item.customer}` : ''} · Due ${formatChecklistDueAt(due)}`;
    const base = { recipient_employee_id: doerId, body, entity_type: 'fms_item' };
    const sinceStart = now.getTime() - Date.parse(item.started_at);
    if (sinceStart >= 0 && sinceStart <= newWorkLookbackMs) {
      notices.push({ ...base, kind: 'fms_created', title: `New ${flowTitle} work`, dedupe_key: `fms_created:${item.key}:${doerId}` });
    }
    const reminder = item.half_day ? null : userReminder(due, now);
    if (reminder) notices.push({ ...base, kind: `fms_${reminder.stage}`, title: `${flowTitle} work ${title(reminder)}`, dedupe_key: key(reminder, 'fms_item', item.key, due) });
  }
  return notices;
}
