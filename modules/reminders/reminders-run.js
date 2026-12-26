import { createSupabaseAdminClient } from '../../lib/supabase-server';
import { fmsFlowTitle, fmsItemLabel } from '../work-model/fms-flows.mjs';
import { createServerNotifications } from '../notifications/notifications-server';
import { planChecklistReminders, planFmsReminders, planTaskReminders, reminderLookaheadMs, reminderLookbackMs } from './reminders.mjs';

async function checklistReminders(admin, now) {
  const { data, error } = await admin.from('checklist_items').select('id,task,due_at,employee_id')
    .neq('status', 'completed').neq('status', 'deactivated').is('completed_at', null).eq('half_day', false)
    .gte('due_at', new Date(now.getTime() - reminderLookbackMs).toISOString())
    .lte('due_at', new Date(now.getTime() + reminderLookaheadMs).toISOString())
    .limit(2000);
  if (error) throw error;
  return planChecklistReminders(data, now);
}

async function taskReminders(admin, now) {
  const { data, error } = await admin.from('tasks').select('id,title,eta,assignee_id')
    .not('status', 'in', '(closed,not_required)').is('completed_at', null).eq('half_day', false)
    .gte('eta', new Date(now.getTime() - reminderLookbackMs).toISOString())
    .lte('eta', new Date(now.getTime() + reminderLookaheadMs).toISOString())
    .limit(2000);
  if (error) throw error;
  return planTaskReminders(data, now);
}

async function fmsReminders(admin, now) {
  const { data: flows, error } = await admin.from('fms_processes').select('code').eq('active', true);
  if (error) throw error;
  const notices = [];
  for (const flow of flows) {
    const [steps, open] = await Promise.all([
      admin.from('fms_steps').select('code,name,eta_minutes,doer_id').eq('process', flow.code),
      admin.from('fms_items').select('key,step,order_no,customer,started_at,due_at,doer_id,half_day').eq('process', flow.code).is('done_at', null).eq('cancelled', false).limit(2000),
    ]);
    if (steps.error) throw steps.error;
    if (open.error) throw open.error;
    notices.push(...planFmsReminders(open.data, new Map(steps.data.map((step) => [step.code, step])), now, fmsFlowTitle(flow.code), fmsItemLabel(flow.code)));
  }
  return notices;
}

/** One scheduler tick: new-FMS-work notices and ETA reminders in each doer's app notifications. Duplicates are dropped by dedupe_key. */
export async function runUserReminders(now = new Date()) {
  const admin = createSupabaseAdminClient();
  const result = {};
  for (const [name, plan] of [['task', taskReminders], ['checklist', checklistReminders], ['fms', fmsReminders]]) {
    // One source failing never stops the other.
    try {
      const notices = await plan(admin, now);
      const { error } = await createServerNotifications(admin, notices);
      result[name] = error ? { failed: true } : notices.length;
    } catch (error) {
      console.error('User reminders failed.', { source: name, code: error?.code, message: error?.message });
      result[name] = { failed: true };
    }
  }
  return result;
}
